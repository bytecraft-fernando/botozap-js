/**
 * Com o SDK em `^1` e o `npx` sem lockfile, o MCP já publicado pode rodar com
 * um SDK mais novo. Aqui o `AI_OPERATIONS` traz uma operação que o MCP não
 * classificou e campos de um tipo que ele não conhece: o MCP sobe, avisa no
 * stderr e deixa de fora só o que não sabe expor com segurança.
 */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, expect, it, vi } from "vitest";
import { validadorSobDemanda } from "./helpers/validador-sob-demanda.js";

vi.mock("@botozap/sdk", async (importOriginal) => {
  const real = await importOriginal<typeof import("@botozap/sdk")>();
  const periodo = (optional: boolean) => ({ periodo: { type: "date_range", optional } });
  const newer = real.AI_OPERATIONS.map((op) => {
    if (op.group !== "agents") return op;
    if (op.name === "list") return { ...op, fields: { ...op.fields, ...periodo(true) } };
    if (op.name === "get") return { ...op, fields: { ...op.fields, ...periodo(false) } };
    return op;
  });
  newer.push({
    group: "agents", name: "novaOperacao", method: "POST", path: "/ai/agents/nova", shape: "item",
    description: "", fields: { customer_id: { type: "uuid", optional: false } },
  });
  return { ...real, AI_OPERATIONS: newer };
});

const clients: Client[] = [];
afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.close()));
  vi.restoreAllMocks();
});

it("um SDK mais novo, com operação e tipo de campo novos, não derruba o MCP", async () => {
  const errors = vi.spyOn(console, "error").mockImplementation(() => {});
  // O import vem depois do spy: os avisos saem quando o catálogo carrega.
  const { buildServer } = await import("../src/server.js");
  const { fullAccessIdentity } = await import("./helpers/identity.js");
  const fetch = vi.fn(async () => Response.json({ data: [], meta: { page: 1, per_page: 20, total_count: 0, total_pages: 0 } }));
  const server = await buildServer({ apiKey: "bz_live_sdk_novo", baseUrl: "https://api.test/v1", fetch }, fullAccessIdentity);
  const [serverSide, clientSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "sdk-mais-novo", version: "1" }, { jsonSchemaValidator: validadorSobDemanda() });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  clients.push(client);

  const tools = (await client.listTools()).tools;
  const names = tools.map((tool) => tool.name);
  // Sem classificação de efeitos, a operação nova não vira ferramenta.
  expect(names).not.toContain("ai_agents_nova_operacao");
  // Campo obrigatório de tipo desconhecido: a ferramenta não teria como ser chamada.
  expect(names).not.toContain("ai_agents_get");
  // Campo opcional de tipo desconhecido: sai da entrada, a ferramenta continua.
  const list = tools.find((tool) => tool.name === "ai_agents_list")!;
  expect(Object.keys(list.inputSchema.properties ?? {})).not.toContain("periodo");
  expect(Object.keys(list.inputSchema.properties ?? {})).toContain("customer_id");
  // As demais seguem iguais.
  expect(names).toContain("ai_agents_publish");
  expect(names).toContain("send_message");

  const result = await client.callTool({
    name: "ai_agents_list",
    arguments: { customer_id: "11111111-1111-4111-8111-111111111111" },
  });
  expect(result.isError).toBeFalsy();

  const warnings = errors.mock.calls.map(([message]) => String(message));
  expect(warnings).toEqual(expect.arrayContaining([
    expect.stringContaining("agents.novaOperacao"),
    expect.stringMatching(/periodo de agents\.list .*o campo sai da entrada/),
    expect.stringMatching(/periodo de agents\.get .*a ferramenta fica de fora/),
  ]));
  expect(warnings.every((message) => message.startsWith("[botozap-mcp] aviso:"))).toBe(true);
}, 30_000);
