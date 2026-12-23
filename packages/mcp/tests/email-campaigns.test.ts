/** As ferramentas das campanhas de e-mail (`/v1/email_campaigns`): rota, escopo, anotações e o que chega à API. */
import { describe, expect, it } from "vitest";
import { ASSISTANT_TOOLS } from "../src/catalog-profile.js";
import { MCP_TOOL_POLICIES } from "../src/permissions.js";
import { connectWithFakeApi } from "./helpers/fake-api.js";

const CUSTOMER = "c1000000-0000-4000-8000-0000000000c1";
const CAMPAIGN = {
  id: "ca000000-0000-4000-8000-0000000000c1", customer_id: CUSTOMER, name: "Natal", subject: "Oi", preheader: "", button_color: "#1f5f4f", audience: { kind: "all" },
  status: "draft", revision: 1, scheduled_at: null, started_at: null, finished_at: null, paused_at: null, pause_reason: null, stopped: false, next_wave_at: null,
  created_at: "2026-12-22T12:00:00+00:00", updated_at: "2026-12-22T12:00:00+00:00", blocks: [{ type: "text", text: "Chegou!" }], audience_count: 12, links: [],
  results: { sent: 0, delivered: 0, bounced: 0, bounced_permanent: 0, complained: 0, unsubscribed: 0, clicked: 0, total: 0, pending: 0, failed: 0, skipped: 0, unknown: 0 },
  sending: { daily_limit: 1000, sent_today: 0, slow: false, held_reason: null },
  quota: { monthly_limit: 5000, sent_this_month: 0, included_left: 5000, pack_balance: 0, available: 5000 },
};
const id = CAMPAIGN.id;
const PATH = `/v1/email_campaigns/${id}`;
const paging = { cursors: { before: null, after: null }, next: null, previous: null };

const responder = (method: string) => (method === "DELETE" ? new Response(null, { status: 204 }) : Response.json({ data: CAMPAIGN }));

describe("campanhas de e-mail pelo MCP", () => {
  it("cada ferramenta tem escopo de transmissões, fora do sandbox e do perfil assistant; as que enviam se anunciam", async () => {
    const { client } = await connectWithFakeApi(responder);
    const tools = (await client.listTools()).tools.filter((t) => t.name.includes("email_campaign"));
    expect(tools).toHaveLength(10);
    for (const { name, annotations } of tools) {
      expect(MCP_TOOL_POLICIES[name]).toMatchObject({ sandbox: false, requiredScopes: [annotations?.readOnlyHint ? "broadcasts:read" : "broadcasts:write"] });
      expect(ASSISTANT_TOOLS.has(name)).toBe(false);
    }
    const paraFora = tools.filter((t) => t.annotations?.openWorldHint).map((t) => t.name).sort();
    expect(paraFora).toEqual(["control_email_campaign", "schedule_email_campaign", "test_email_campaign"]);
    expect(MCP_TOOL_POLICIES.control_email_campaign?.requiredRoutes).toHaveLength(4);
  });

  it.each([
    ["get_email_campaign", { id }, { method: "GET", path: PATH, body: undefined }],
    ["create_email_campaign", { customer_id: CUSTOMER, name: "Natal", blocks: CAMPAIGN.blocks }, { method: "POST", path: "/v1/email_campaigns", body: { customer_id: CUSTOMER, name: "Natal", blocks: CAMPAIGN.blocks } }],
    ["update_email_campaign", { id, audience: { kind: "selection", tags: ["vip"], contact_ids: [CUSTOMER] } }, { method: "PATCH", path: PATH, body: { audience: { kind: "selection", tags: ["vip"], contact_ids: [CUSTOMER] } } }],
    ["update_email_campaign", { id, audience: { kind: "all", except_tags: ["fornecedor"] } }, { method: "PATCH", path: PATH, body: { audience: { kind: "all", except_tags: ["fornecedor"] } } }],
    ["update_email_campaign", { id, subject: "Outro", revision: 1 }, { method: "PATCH", path: PATH, body: { subject: "Outro", revision: 1 } }],
    ["duplicate_email_campaign", { id }, { method: "POST", path: `${PATH}/duplicate`, body: undefined }],
    ["schedule_email_campaign", { id, when: "now" }, { method: "POST", path: `${PATH}/schedule`, body: { start_now: true } }],
    ["schedule_email_campaign", { id, when: "scheduled", scheduled_at: "2026-12-24T09:00:00-03:00" }, { method: "POST", path: `${PATH}/schedule`, body: { scheduled_at: "2026-12-24T09:00:00-03:00" } }],
    ["control_email_campaign", { id, action: "pause" }, { method: "POST", path: `${PATH}/pause`, body: undefined }],
    ["control_email_campaign", { id, action: "cancel" }, { method: "POST", path: `${PATH}/cancel`, body: undefined }],
  ])("%s %j", async (name, args, pedido) => {
    const { client, captured } = await connectWithFakeApi(responder);
    await client.listTools(); // o cliente guarda o outputSchema e passa a validar a resposta
    const result = await client.callTool({ name, arguments: args });
    expect(result.isError).not.toBe(true);
    expect(result.structuredContent).toEqual({ data: CAMPAIGN });
    expect(captured).toEqual([pedido]);
  });

  it("o público escolhido volta inteiro na resposta", async () => {
    const audience = { kind: "selection", tags: ["vip"], contact_ids: [CUSTOMER] };
    const { client } = await connectWithFakeApi(() => Response.json({ data: { ...CAMPAIGN, audience } }));
    await client.listTools();
    const result = await client.callTool({ name: "get_email_campaign", arguments: { id } });
    expect(result.structuredContent).toEqual({ data: { ...CAMPAIGN, audience } });
  });

  it("agendar sem dizer a hora, ou com hora e agora juntos, não chega à API", async () => {
    const { client, captured } = await connectWithFakeApi(responder);
    for (const args of [{ id }, { id, when: "scheduled" }, { id, when: "now", scheduled_at: "2026-12-24T09:00:00-03:00" }]) {
      expect((await client.callTool({ name: "schedule_email_campaign", arguments: args })).isError).toBe(true);
    }
    expect(captured).toEqual([]);
  });

  it("o teste, a exclusão e as listas", async () => {
    const pessoa = {
      id, contact_id: null, email: "ana@exemplo.com.br", name: null, status: "sent", detail: null, sent_at: null, delivered_at: null, clicked_at: null,
      bounced_at: null, bounce_type: null, complained_at: null, unsubscribed_at: null, unsubscribe_reason: null,
    };
    const { blocks: _blocks, audience_count: _pessoas, links: _links, sending: _ritmo, quota: _cota, ...resumo } = CAMPAIGN;
    const { sent, delivered, bounced, complained, unsubscribed, clicked } = CAMPAIGN.results;
    const naLista = { ...resumo, results: { sent, delivered, bounced, complained, unsubscribed, clicked } };
    const { client } = await connectWithFakeApi((method, path) => {
      if (method === "DELETE") return new Response(null, { status: 204 });
      if (path.endsWith("/test")) return Response.json({ data: { to: "ana@loja.com.br" } });
      return Response.json({ data: [path.includes("/recipients") ? pessoa : naLista], paging });
    });
    await client.listTools();
    const chamar = async (name: string, args: Record<string, unknown>) => (await client.callTool({ name, arguments: args })).structuredContent;
    expect(await chamar("test_email_campaign", { id, to: "ana@loja.com.br" })).toEqual({ data: { to: "ana@loja.com.br" } });
    expect(await chamar("delete_email_campaign", { id })).toEqual({ success: true });
    expect(await chamar("list_email_campaigns", { customer_id: CUSTOMER })).toEqual({ data: [naLista], paging });
    expect(await chamar("list_email_campaign_recipients", { id, filter: "clicked" })).toEqual({ data: [pessoa], paging });
  });
});
