/**
 * get_email_domain, connect_email_domain, check_email_domain e disconnect_email_domain: o domínio
 * de e-mail do Cliente pelo MCP (`/v1/customers/:id/email_domain`), como no painel.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { ASSISTANT_TOOLS } from "../src/catalog-profile.js";
import { MCP_TOOL_POLICIES } from "../src/permissions.js";
import { TOOL_ROUTES } from "../src/tool-routes.js";
import { connectWithFakeApi } from "./helpers/fake-api.js";
import { fullAccessIdentity } from "./helpers/identity.js";

const CUSTOMER = "c1000000-0000-4000-8000-0000000000c1";
const PATH = `/v1/customers/${CUSTOMER}/email_domain`;
const DOMAIN = {
  id: "e1000000-0000-4000-8000-0000000000e1",
  customer_id: CUSTOMER,
  domain: "loja.com.br",
  status: "pending",
  sender: { address: "novidades@loja.com.br", local_part: "novidades", name: "Loja", reply_to: "contato@loja.com.br" },
  dns_records: [
    { key: "mx", type: "MX", name: "envio.loja.com.br", value: "feedback-smtp.us-east-1.amazonses.com", priority: 10, found: false },
    { key: "proof", type: "TXT", name: "_botozap.loja.com.br", value: "botozap-verificacao=abc", priority: null, found: true },
  ],
  check_until: "2026-12-25T12:00:00.000Z",
  last_checked_at: null,
  verified_at: null,
};
const SENDER = { domain: "loja.com.br", from_local_part: "novidades", from_name: "Loja", reply_to: "contato@loja.com.br" };

afterEach(() => vi.unstubAllEnvs());

describe("domínio de e-mail pelo MCP", () => {
  it.each([
    ["get_email_domain", "GET /v1/customers/:id/email_domain", ["numbers:read"], { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }],
    ["connect_email_domain", "POST /v1/customers/:id/email_domain", ["numbers:write"], { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false }],
    ["check_email_domain", "POST /v1/customers/:id/email_domain/check", ["numbers:write"], { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true }],
    ["disconnect_email_domain", "DELETE /v1/customers/:id/email_domain", ["numbers:write"], { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false }],
  ])("%s tem a rota, o escopo e as anotações do contrato, fora do sandbox e do perfil assistant", async (name, route, scopes, hints) => {
    const { client } = await connectWithFakeApi(() => Response.json({ data: DOMAIN }));
    const tool = (await client.listTools()).tools.find((t) => t.name === name);
    expect(tool?.annotations).toEqual(hints);
    expect(TOOL_ROUTES[name]).toEqual([route]);
    expect(MCP_TOOL_POLICIES[name]).toMatchObject({ requiredScopes: scopes, requiredRoutes: [route], sandbox: false });
    expect(ASSISTANT_TOOLS.has(name)).toBe(false);
  });

  it("connect_email_domain manda o domínio e o remetente e devolve os registros, com valor novo aceito", async () => {
    const novo = { ...DOMAIN, dns_records: [...DOMAIN.dns_records, { key: "bimi", type: "TXT", name: "x", value: "y", priority: null, found: false }] };
    const { client, captured } = await connectWithFakeApi(() => Response.json({ data: novo }, { status: 201 }));
    await client.listTools(); // o cliente guarda o outputSchema e passa a validar a resposta
    const result = await client.callTool({ name: "connect_email_domain", arguments: { customer_id: CUSTOMER, ...SENDER } });
    expect(result.isError).not.toBe(true);
    expect(result.structuredContent).toEqual({ data: novo });
    expect(captured).toEqual([{ method: "POST", path: PATH, body: SENDER }]);
  });

  it("get, check e disconnect vão às rotas certas, sem corpo", async () => {
    const { client, captured } = await connectWithFakeApi((method) =>
      method === "DELETE" ? new Response(null, { status: 204 }) : Response.json({ data: DOMAIN }),
    );
    await client.listTools();
    expect((await client.callTool({ name: "get_email_domain", arguments: { customer_id: CUSTOMER } })).structuredContent).toEqual({ data: DOMAIN });
    expect((await client.callTool({ name: "check_email_domain", arguments: { customer_id: CUSTOMER } })).structuredContent).toEqual({ data: DOMAIN });
    expect((await client.callTool({ name: "disconnect_email_domain", arguments: { customer_id: CUSTOMER } })).structuredContent).toEqual({ success: true });
    expect(captured).toEqual([
      { method: "GET", path: PATH, body: undefined },
      { method: "POST", path: `${PATH}/check`, body: undefined },
      { method: "DELETE", path: PATH, body: undefined },
    ]);
  });

  it("apara as pontas como a API, antes de medir", async () => {
    const { client, captured } = await connectWithFakeApi(() => Response.json({ data: DOMAIN }, { status: 201 }));
    await client.listTools();
    const nome = "n".repeat(80);
    const result = await client.callTool({ name: "connect_email_domain", arguments: { customer_id: CUSTOMER, ...SENDER, from_name: ` ${nome}\n` } });
    expect(result.isError).not.toBe(true);
    expect(captured).toEqual([{ method: "POST", path: PATH, body: { ...SENDER, from_name: nome } }]);
  });

  it("recusa antes da API o pedido fora do contrato", async () => {
    const { client, captured } = await connectWithFakeApi(() => Response.json({ data: DOMAIN }));
    for (const args of [
      { customer_id: "loja", ...SENDER },
      { customer_id: CUSTOMER, ...SENDER, from_name: "n".repeat(81) },
      { customer_id: CUSTOMER, ...SENDER, from_local_part: "" },
      { customer_id: CUSTOMER, domain: "loja.com.br" },
    ]) {
      expect((await client.callTool({ name: "connect_email_domain", arguments: args })).isError).toBe(true);
    }
    expect(captured).toEqual([]);
  });

  it("pelo OAuth, só ler e conferir: conectar e desconectar ficam no painel", async () => {
    const id = "11111111-1111-4111-8111-111111111111";
    vi.stubEnv("BOTOZAP_MCP_OAUTH_CLIENT_PROFILES", `${id}:full`);
    const oauth = {
      ...fullAccessIdentity, auth_type: "oauth" as const, client_id: id, user_id: "user", grant_id: "grant",
      allowed_routes: ["GET /v1/customers/:id/email_domain", "POST /v1/customers/:id/email_domain/check"],
    };
    const { client } = await connectWithFakeApi(() => Response.json({ data: DOMAIN }), oauth);
    const names = (await client.listTools()).tools.map((t) => t.name).filter((n) => n.includes("email_domain")).sort();
    expect(names).toEqual(["check_email_domain", "get_email_domain"]);
  });
});
