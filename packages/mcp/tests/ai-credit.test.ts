import { afterEach, expect, it, vi } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { buildServer, type ApiIdentity } from "../src/server.js";
import { MCP_TOOL_POLICIES } from "../src/permissions.js";
import { fullAccessIdentity } from "./helpers/identity.js";
import { validadorSobDemanda } from "./helpers/validador-sob-demanda.js";

const id = "11111111-1111-4111-8111-111111111111";
const topup = { id, status: "open", amount_cents: 2000, expires_at: "2026-01-02T00:00:00Z" };
const pix = { payload: "PIX-FICTICIO", encoded_image: "UE5H" };
const clients: Client[] = [];

async function connect(identity: ApiIdentity = fullAccessIdentity) {
  const fetch = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) => Response.json({ data: {} }));
  const server = await buildServer({ apiKey: "bz_live_fake", baseUrl: "https://example.test/v1", fetch }, identity);
  const client = new Client({ name: "ai-credit", version: "1" }, { jsonSchemaValidator: validadorSobDemanda() });
  clients.push(client);
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  const tools = (await client.listTools()).tools.filter((tool) => tool.name.startsWith("ai_credit_"));
  const call = (name: string, args: Record<string, unknown> = {}) =>
    client.callTool({ name: "ai_credit_" + name, arguments: args });
  return { tools, fetch, call };
}

afterEach(async () => {
  vi.unstubAllEnvs();
  await Promise.all(clients.splice(0).map((c) => c.close()));
});

it("anuncia os escopos e os efeitos das sete ferramentas", async () => {
  const { tools } = await connect();
  expect(tools).toHaveLength(7);
  for (const [name, scope, external] of [
    ["get", "agents:read", false], ["entries", "agents:read", false],
    ["list_topups", "billing:read", false], ["get_topup", "billing:read", false],
    ["create_topup", "billing:write", true], ["get_topup_pix", "billing:read", true],
    ["check_topup", "billing:write", true],
  ] as const) {
    const tool = tools.find((t) => t.name === "ai_credit_" + name)!;
    expect(tool.annotations).toEqual({
      readOnlyHint: scope.endsWith(":read"), destructiveHint: false,
      idempotentHint: name !== "create_topup", openWorldHint: external,
    });
    expect(MCP_TOOL_POLICIES[tool.name]).toMatchObject({ requiredScopes: [scope], sandbox: false });
    expect(tool.description).toContain(scope);
    if (name === "create_topup") {
      expect(tool.description).toMatch(/cobrança Pix.*sem movimentar dinheiro.*menos de 30 minutos/);
      expect(tool.description).toMatch(/paga.*outra cobrança.*429.*502.*extrato/);
      expect(tool.description).toContain("primeira cobrança");
      expect(tool.description).not.toContain("customer_id");
    }
  }
});

it("mantém o sandbox e o perfil assistant sem crédito e respeita as rotas do OAuth completo", async () => {
  const sandbox = await connect({ ...fullAccessIdentity, environment: "sandbox" });
  expect(sandbox.tools).toEqual([]);
  expect((await sandbox.call("get")).isError).toBe(true);
  expect(sandbox.fetch).not.toHaveBeenCalled();
  const oauth = {
    ...fullAccessIdentity, auth_type: "oauth" as const, client_id: id, user_id: "user", grant_id: "grant",
    allowed_routes: ["GET /v1/ai/credit", "GET /v1/ai/credit/entries"],
  };
  expect((await connect(oauth)).tools).toEqual([]);
  vi.stubEnv("BOTOZAP_MCP_OAUTH_CLIENT_PROFILES", id + ":full");
  const full = await connect(oauth);
  expect(full.tools.map((t) => t.name).sort()).toEqual(["ai_credit_entries", "ai_credit_get"]);
  expect((await full.call("create_topup", { pack: "20" })).isError).toBe(true);
  expect(full.fetch).not.toHaveBeenCalled();
});

it("mantém o copia e cola no JSON e o QR só no bloco de imagem", async () => {
  const { call, fetch } = await connect();
  const payer = { pack: "20", cpf_cnpj: "documento-ficticio", email: "ignorado" };
  for (const [name, args] of [["create_topup", payer], ["get_topup_pix", { id }]] as const) {
    fetch.mockResolvedValueOnce(Response.json({ data: { ...topup, pix } }, { status: name === "create_topup" ? 201 : 200 }));
    const result = await call(name, args);
    const expected = { data: { ...topup, pix: { payload: pix.payload } } };
    expect(result.structuredContent).toEqual(expected);
    const content = result.content as { type: string; text?: string }[];
    expect(JSON.parse(content[0]!.text!)).toEqual(expected);
    expect(content).toEqual([
      { type: "text", text: expect.any(String) },
      { type: "image", mimeType: "image/png", data: pix.encoded_image },
    ]);
    const closed = { data: { ...topup, status: "future", pix: null } };
    fetch.mockResolvedValueOnce(Response.json(closed));
    const paid = await call(name, args);
    expect(paid.structuredContent).toEqual(closed);
    expect(paid.content).toHaveLength(1);
  }
  expect(JSON.parse(String(fetch.mock.calls[0]![1]?.body))).toEqual(payer);
});

it("valida mês, direção, pacote e tamanhos sem exigir formato dos dados de quem paga", async () => {
  const { call, fetch } = await connect();
  for (const filters of [{ month: "1999-12" }, { month: "3000-01" }, { month: "2026-13" }, { type: "future" }])
    expect((await call("entries", filters)).isError).toBe(true);
  for (const args of [{ pack: 20 }, { pack: "30" }, { pack: "50", email: "x".repeat(255) }, { pack: "20", cpf_cnpj: "x".repeat(33) }])
    expect((await call("create_topup", args)).isError).toBe(true);
  expect(fetch).not.toHaveBeenCalled();
  for (const month of ["2000-01", "2999-12"])
    expect((await call("entries", { month, type: "all" })).isError).not.toBe(true);
});

it("repassa a recusa da API sem repetir nem ecoar o pedido", async () => {
  const { call, fetch } = await connect();
  const error = { code: "rate_limited", message: "Aguarde." };
  fetch.mockResolvedValueOnce(Response.json({ error }, { status: 429, headers: { "Retry-After": "30" } }));
  const result = await call("create_topup", { pack: "100", cpf_cnpj: "dado-privado", email: "dado-privado" });
  expect(result.isError).toBe(true);
  expect(result.structuredContent).toMatchObject({ error: { ...error, status: 429 } });
  expect(JSON.stringify(result)).not.toContain("dado-privado");
  expect(fetch).toHaveBeenCalledOnce();
});
