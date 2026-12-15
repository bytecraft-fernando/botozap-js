import { afterEach, expect, it, vi } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { buildServer } from "../src/server.js";
import { fullAccessIdentity } from "./helpers/identity.js";
import { validadorSobDemanda } from "./helpers/validador-sob-demanda.js";
const id = "11111111-1111-4111-8111-111111111111",
  clients: Client[] = [];
async function connect(payload: unknown = { data: { id } }, status = 200) {
  const fetch = vi.fn(async () =>
    status === 204
      ? new Response(null, { status })
      : Response.json(payload, { status }),
  );
  const server = await buildServer({
    apiKey: "bz_live_fake",
    baseUrl: "https://example.test/v1",
    fetch,
  }, fullAccessIdentity);
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "ai-parity", version: "1" }, { jsonSchemaValidator: validadorSobDemanda() });
  await Promise.all([server.connect(b), client.connect(a)]);
  clients.push(client);
  return { client, fetch };
}
afterEach(async () => {
  await Promise.all(clients.splice(0).map((c) => c.close()));
});
const body = (fetch: ReturnType<typeof vi.fn>, n = 0) =>
  JSON.parse(String(fetch.mock.calls[n]![1]?.body));

it("announces #498 tools with the scope each route requires", async () => {
  const { client } = await connect();
  const tools = (await client.listTools()).tools;
  const find = (name: string) => tools.find((t) => t.name === name)!;
  for (const name of [
    "ai_commercial_proposals_decide",
    "ai_eligibility_save_channel",
    "ai_eligibility_revoke_authorization",
    "ai_inferences_list",
    "ai_operator_metrics",
    "ai_operator_promises",
    "ai_knowledge_sync_catalog",
    "ai_skills_decide_near_miss",
    "ai_providers_sync_catalog",
    "ai_alerts_resolve_bulk",
    "ai_cases_events",
    "ai_notices_effect",
  ])
    expect(find(name), name).toBeDefined();
  expect(find("ai_knowledge_coverage").description).toContain("agents:read");
  expect(find("ai_knowledge_search_diagnostics").description).toContain(
    "agents:read",
  );
  expect(find("ai_knowledge_search").description).toContain("agents:read");
  expect(find("ai_eligibility_save_channel").description).toContain(
    "confirm_open_to_all",
  );
  expect(
    find("ai_eligibility_save_channel").inputSchema.properties,
  ).toHaveProperty("confirm_open_to_all");
});

it.each([
  [
    "ai_commercial_proposals_decide",
    { customer_id: id, id, decision: "approve" },
  ],
  [
    "ai_commercial_proposals_request",
    { customer_id: id, opportunity_id: id, request_key: "has space" },
  ],
  ["ai_alerts_resolve_bulk", { customer_id: id, filters: { status: "resolved" } }],
  [
    "ai_eligibility_save_channel",
    {
      customer_id: id,
      id,
      expected_revision: "1",
      mode: "everyone",
      test_phone_numbers: [],
    },
  ],
  [
    "ai_skills_decide_near_miss",
    { customer_id: id, id, expected_revision: 3, decision: "accept" },
  ],
  [
    "ai_knowledge_sync_catalog",
    { customer_id: id, id, event_key: "e1", integration: "Loja Virtual" },
  ],
])("rejects incomplete or unsafe %s before HTTP", async (name, args) => {
  const { client, fetch } = await connect();
  const result = await client.callTool({ name, arguments: args });
  expect(result.isError).toBe(true);
  expect(fetch).not.toHaveBeenCalled();
});

it("forwards open-to-all confirmation only when the caller sends it", async () => {
  const { client, fetch } = await connect({ data: { mode: "open" } });
  const args = {
    customer_id: id,
    id,
    expected_revision: "7",
    mode: "open",
    test_phone_numbers: [],
  };
  await client.callTool({ name: "ai_eligibility_save_channel", arguments: args });
  expect(body(fetch)).not.toHaveProperty("confirm_open_to_all");
  await client.callTool({
    name: "ai_eligibility_save_channel",
    arguments: { ...args, confirm_open_to_all: true },
  });
  expect(body(fetch, 1)).toEqual({
    customer_id: id,
    expected_revision: "7",
    mode: "open",
    test_phone_numbers: [],
    confirm_open_to_all: true,
  });
});

it("returns structured success for bodyless revocation", async () => {
  const { client, fetch } = await connect(undefined, 204);
  const result = await client.callTool({
    name: "ai_eligibility_revoke_authorization",
    arguments: { customer_id: id, id },
  });
  expect(result.isError).not.toBe(true);
  expect(result.structuredContent).toEqual({ success: true });
  expect(fetch.mock.calls[0]![1]?.method).toBe("POST");
});

it("keeps inference summary in structured offset output", async () => {
  const page = {
    data: [],
    meta: {
      page: 1,
      per_page: 20,
      total_count: 0,
      total_pages: 0,
      summary: { failures: [], points: [] },
    },
  };
  const { client } = await connect(page);
  const result = await client.callTool({
    name: "ai_inferences_list",
    arguments: { customer_id: id, purpose: "evaluator", outcome: "unknown" },
  });
  expect(result.isError).not.toBe(true);
  expect(result.structuredContent).toEqual(page);
});

it("accepts #498 agent configuration and granular binding purposes", async () => {
  const { client, fetch } = await connect({
    data: { agent_id: id, version_id: id, revision: "2" },
  });
  const config = {
    tool_ids: ["knowledge.search", "crm.search", "cases.close"],
    platform_skills: "all",
    data_access: { other_contacts: true },
    accountability: { enabled: true, classification: false },
    safety: {
      additional_rules: ["Nunca prometa prazo sem conferir a agenda."],
      disclosure_text: "Sou a assistente virtual.",
      commercial_limits: {
        min_price_brl: 100,
        max_discount_percent: 10,
        max_installments: null,
      },
      guard_sensitivity: "strict",
      semantic_evaluator: true,
    },
  };
  const saved = await client.callTool({
    name: "ai_agents_create",
    arguments: { customer_id: id, name: "Agente", config },
  });
  expect(saved.isError).not.toBe(true);
  expect(body(fetch).config).toEqual(config);
  const binding = await client.callTool({
    name: "ai_providers_save_binding",
    arguments: {
      customer_id: id,
      purpose: "vision",
      provider: "openai",
      model: "gpt-4.1-mini",
      credential_id: id,
    },
  });
  expect(binding.isError).not.toBe(true);
  expect(body(fetch, 1).purpose).toBe("vision");
  const owned = await client.callTool({
    name: "ai_providers_save_binding",
    arguments: {
      customer_id: id,
      purpose: "agent_turn",
      provider: "openai",
      model: "gpt-4.1-mini",
      credential_id: id,
    },
  });
  expect(owned.isError).toBe(true);
  expect(fetch).toHaveBeenCalledTimes(2);
});

it("validates promised returns before HTTP and forwards the exact schedule", async () => {
  const { client, fetch } = await connect({ data: { id, status: "scheduled" } });
  const base = {
    customer_id: id,
    contact_id: id,
    conversation_id: id,
    agent_id: id,
    operation_key: id,
    reason: "Pediu retorno",
    promise: "Retornar amanhã com o orçamento",
    promised_at: "2026-09-25T13:00:00-04:00",
  };
  const bad = await client.callTool({
    name: "ai_followups_schedule_promise",
    arguments: { ...base, promised_at: "amanhã" },
  });
  expect(bad.isError).toBe(true);
  const weak = await client.callTool({
    name: "ai_followups_resolve_promise",
    arguments: { customer_id: id, id, outcome: "sent", note: "ok" },
  });
  expect(weak.isError).toBe(true);
  expect(fetch).not.toHaveBeenCalled();
  const ok = await client.callTool({
    name: "ai_followups_schedule_promise",
    arguments: { ...base, outside_window: "template", template_id: id, template_variables: { "body:1": "Ana" } },
  });
  expect(ok.isError).not.toBe(true);
  expect(body(fetch).template_variables).toEqual({ "body:1": "Ana" });
  const queue = await client.callTool({
    name: "ai_followups_queue",
    arguments: { customer_id: id, kind: "enrollment", limit: 10 },
  });
  expect(queue.isError).not.toBe(true);
});

it("accepts the follow-up trigger agent and promise tools in configuration", async () => {
  const { client, fetch } = await connect({ data: { id } });
  const agent = await client.callTool({
    name: "ai_agents_create",
    arguments: {
      customer_id: id,
      name: "Agente",
      config: { tool_ids: ["followups.schedule", "followups.list"] },
    },
  });
  expect(agent.isError).not.toBe(true);
  expect(body(fetch).config.tool_ids).toEqual(["followups.schedule", "followups.list"]);
});

// Trava por campo do contato (botozap, 14/12/2026): o esquema estrito do agente recusava a chave nova.
it("o rascunho aceita a trava por campo e recusa trava fora do formato antes do HTTP", async () => {
  const { client, fetch } = await connect({ data: { id } });
  const rascunho = (tool_conditions: unknown) =>
    client.callTool({ name: "ai_agents_save_draft", arguments: { customer_id: id, id, name: "Atendente", expected_revision: "1", config: { tool_ids: ["crm.demands.read"], tool_conditions } } });
  const travas = [
    { tool_id: "crm.demands.read", field_key: "identidade_verificada", equals: true },
    { tool_id: "crm.demands.read", field_key: "autorizacao_de_consulta", equals: true },
  ];
  expect((await rascunho(travas)).isError).not.toBe(true);
  expect(body(fetch).config.tool_conditions).toEqual(travas);
  for (const errada of [
    { tool_id: "crm.tudo", field_key: "identidade_verificada", equals: true },
    { tool_id: "knowledge.search", field_key: "identidade_verificada", equals: true },
    { tool_id: "crm.search", field_key: "identidade_verificada", equals: true },
    { tool_id: "crm.demands.read", field_key: "__proto__", equals: true },
    { tool_id: "crm.demands.read", field_key: "Identidade", equals: true },
    { tool_id: "crm.demands.read", field_key: "identidade_verificada", equals: "sim" },
    { tool_id: "crm.demands.read", field_key: "identidade_verificada", equals: true, role: "operator" },
  ]) {
    expect((await rascunho([errada])).isError, JSON.stringify(errada)).toBe(true);
  }
  expect((await rascunho(Array.from({ length: 31 }, (_, i) => ({ ...travas[0], field_key: `campo_${i}` })))).isError).toBe(true);
  expect(fetch).toHaveBeenCalledTimes(1);
});

it("forwards contact tag edits and accepts tags in the contact output", async () => {
  const contact = {
    id,
    wa_id: "5592999990000",
    profile_name: null,
    phone: null,
    user_id: null,
    username: null,
    parent_user_id: null,
    phone_number_id: id,
    last_seen_at: null,
    created_at: "2026-09-24T00:00:00Z",
    notes: null,
    metadata: { tags: ["vip"] },
    tags: ["vip"],
    stage: null,
  };
  const { client, fetch } = await connect({ data: contact });
  const result = await client.callTool({
    name: "update_contact",
    arguments: { id, add_tags: ["vip"], remove_tags: ["frio"] },
  });
  expect(result.isError).not.toBe(true);
  expect(result.structuredContent).toEqual({ data: contact });
  expect(body(fetch)).toEqual({ add_tags: ["vip"], remove_tags: ["frio"] });
  const created = await client.callTool({
    name: "create_contact",
    arguments: { wa_id: "5592999990000", customer_id: id, tags: ["vip"] },
  });
  expect(created.isError).not.toBe(true);
  expect(body(fetch, 1).tags).toEqual(["vip"]);
});

it("announces final-round tools and validates their closed inputs before HTTP", async () => {
  const { client, fetch } = await connect({ data: {} });
  const names = (await client.listTools()).tools.map((t) => t.name);
  for (const name of ["ai_agents_capability_usage", "ai_evolution_get", "ai_style_adjustments_list", "ai_style_adjustments_save"])
    expect(names).toContain(name);
  const badDays = await client.callTool({ name: "ai_evolution_get", arguments: { customer_id: id, days: 45 } });
  const badStyle = await client.callTool({
    name: "ai_style_adjustments_save",
    arguments: { customer_id: id, adjustment: "sem_emoji", enabled: true, expected_revision: "0" },
  });
  expect(badDays.isError).toBe(true);
  expect(badStyle.isError).toBe(true);
  expect(fetch).not.toHaveBeenCalled();
  const ok = await client.callTool({
    name: "ai_style_adjustments_save",
    arguments: { customer_id: id, adjustment: "sem_travessao_longo", enabled: false, expected_revision: "3" },
  });
  expect(ok.isError).not.toBe(true);
  expect(body(fetch)).toEqual({ customer_id: id, adjustment: "sem_travessao_longo", enabled: false, expected_revision: "3" });
});

const router = {
  name: "Entrada", channel_account_id: id,
  members: [{ agent_id: id, intent_name: "vendas", intent_description: "Quer comprar" }],
};

it.each(["ai_routers_create", "ai_routers_update"])("%s preserva as formas do classificador", async (name) => {
  const { client, fetch } = await connect();
  const update = name === "ai_routers_update" ? { id, expected_revision: "1" } : {};
  for (const field of [
    {},
    { classifier: null },
    { classifier: { provider: "openai", model: "", credential_id: "" } },
    { classifier: { provider: "openai", model: "", credential_id: null } },
    { classifier: { provider: "anthropic", model: "modelo", credential_id: id } },
  ]) {
    const config = { ...router, ...field };
    const result = await client.callTool({ name, arguments: { customer_id: id, ...update, config } });
    expect(result.isError).not.toBe(true);
    expect(body(fetch, fetch.mock.calls.length - 1).config).toEqual(config);
  }
});

it("apara o modelo completo antes de medir e exige o literal vazio sem credencial", async () => {
  const { client, fetch } = await connect();
  const create = (model: string, credential_id: string | null) => client.callTool({
    name: "ai_routers_create",
    arguments: { customer_id: id, config: { ...router, classifier: { provider: "openai", model, credential_id } } },
  });
  const limit = "a".repeat(200);
  expect((await create("   ", id)).isError).toBe(true);
  expect((await create("   ", null)).isError).toBe(true);
  expect((await create("   ", "")).isError).toBe(true);
  expect((await create(limit + "a", id)).isError).toBe(true);
  expect(fetch).not.toHaveBeenCalled();
  expect((await create(`  ${limit}  `, id)).isError).not.toBe(true);
  expect(body(fetch).config.classifier.model).toBe(limit);
});

it("recusa classificador parcial, misto ou com campo desconhecido antes do HTTP", async () => {
  const { client, fetch } = await connect();
  for (const classifier of [
    { provider: "openai", model: "" },
    { provider: "google", model: "modelo", credential_id: id },
    { provider: "openai", model: "", credential_id: id },
    { provider: "openai", model: "modelo", credential_id: null },
    { provider: "openai", model: "modelo", credential_id: "" },
    { provider: "openai", model: "", credential_id: null, extra: true },
  ]) {
    const result = await client.callTool({
      name: "ai_routers_create", arguments: { customer_id: id, config: { ...router, classifier } },
    });
    expect(result.isError).toBe(true);
  }
  expect(fetch).not.toHaveBeenCalled();
});

it("lê o roteador sem credencial própria e anuncia as condições do crédito", async () => {
  const data = { classifier: { provider: "openai", model: "", credential_id: null } };
  const { client } = await connect({ data });
  const tools = (await client.listTools()).tools;
  for (const name of ["ai_routers_create", "ai_routers_update"]) {
    const description = tools.find((tool) => tool.name === name)?.description;
    expect(description).toContain("Conta marcada no crédito");
    expect(description).toContain("Conta sem a marca");
  }
  expect(tools.find((tool) => tool.name === "ai_usage_save_budget")?.description).toContain("só vale na Conta no crédito");
  const read = await client.callTool({ name: "ai_routers_get", arguments: { customer_id: id, id } });
  expect(read.structuredContent).toEqual({ data });
});

it("valida os centavos e o intervalo do teto em reais e deixa a decisão de modo para a API", async () => {
  const { client, fetch } = await connect();
  const save = (monthly_limit_brl: unknown) => client.callTool({
    name: "ai_usage_save_budget",
    arguments: { customer_id: id, mode: "warn", expected_revision: 0, alarm_threshold_pct: 80, monthly_limit_usd: null, monthly_limit_brl },
  });
  for (const value of [0, -1, 10.005, 1_000_000_000.01, "1.20"])
    expect((await save(value)).isError).toBe(true);
  expect(fetch).not.toHaveBeenCalled();
  for (const value of [0.01, 10.1, 1_000_000_000, null]) {
    expect((await save(value)).isError).not.toBe(true);
    expect(body(fetch, fetch.mock.calls.length - 1)).toMatchObject({ monthly_limit_brl: value, monthly_limit_usd: null });
  }
});

const budgetInput = { customer_id: id, mode: "block", expected_revision: 1, alarm_threshold_pct: 80 };

it("lê os totais e mantém o valor em dólar ao mudar só o de reais", async () => {
  const data = { monthly_limit_usd: 5, monthly_limit_brl: 120, spent_brl: 15.45, reserved_brl: 1.5, revision: 1 };
  const { client, fetch } = await connect({ data });
  const result = await client.callTool({ name: "ai_usage_budget", arguments: { customer_id: id } });
  expect(result.structuredContent).toEqual({ data });
  const current = result.structuredContent!.data as typeof data;
  const saved = await client.callTool({
    name: "ai_usage_save_budget",
    arguments: { ...budgetInput, expected_revision: current.revision, monthly_limit_usd: current.monthly_limit_usd, monthly_limit_brl: 80 },
  });
  expect(saved.isError).not.toBe(true);
  expect(body(fetch, 1)).toEqual({ ...budgetInput, monthly_limit_usd: 5, monthly_limit_brl: 80 });
});

it("exige dólar explícito até em off e só envia null a pedido", async () => {
  const { client, fetch } = await connect();
  const save = (fields: Record<string, unknown>) => client.callTool({
    name: "ai_usage_save_budget", arguments: { ...budgetInput, ...fields },
  });
  expect((await save({ monthly_limit_brl: 50 })).isError).toBe(true);
  expect((await save({ mode: "off" })).isError).toBe(true);
  expect(fetch).not.toHaveBeenCalled();
  const clear = { monthly_limit_usd: null, monthly_limit_brl: 50 };
  const off = { mode: "off", monthly_limit_usd: 5 };
  expect((await save(clear)).isError).not.toBe(true);
  expect((await save(off)).isError).not.toBe(true);
  expect(body(fetch)).toEqual({ ...budgetInput, ...clear });
  expect(body(fetch, 1)).toEqual({ ...budgetInput, ...off });
});

it("devolve o conflito de revisão do teto sem repetir a gravação", async () => {
  const { client, fetch } = await connect({ error: { code: "revision_conflict", message: "Mudou" } }, 409);
  const input = { ...budgetInput, monthly_limit_usd: 5, monthly_limit_brl: 50 };
  const result = await client.callTool({ name: "ai_usage_save_budget", arguments: input });
  expect(result.isError).toBe(true);
  expect(result.structuredContent).toMatchObject({ error: { code: "revision_conflict", status: 409 } });
  expect(fetch).toHaveBeenCalledOnce();
  expect(body(fetch)).toEqual(input);
});

it("roteador: o membro aceita keep_until_closed (agente fixo) e recusa campo desconhecido antes do HTTP", async () => {
  const { client, fetch } = await connect({ data: { id } });
  const config = (member: Record<string, unknown>) => ({
    name: "Menu de entrada",
    channel_account_id: id,
    classifier: { provider: "openai", model: "gpt-mini", credential_id: id },
    members: [{ agent_id: id, intent_name: "comercial", intent_description: "Quer contratar", ...member }],
  });
  const unknown = await client.callTool({ name: "ai_routers_create", arguments: { customer_id: id, config: config({ fixo: true }) } });
  expect(unknown.isError).toBe(true);
  expect(fetch).not.toHaveBeenCalled();
  const ok = await client.callTool({ name: "ai_routers_create", arguments: { customer_id: id, config: config({ keep_until_closed: true }) } });
  expect(ok.isError).not.toBe(true);
  expect(body(fetch).config.members[0]).toMatchObject({ intent_name: "comercial", keep_until_closed: true });
});

it("teste de roteamento: last_sent_message vai junto para o classificador", async () => {
  const { client, fetch } = await connect({ data: { id } });
  const r = await client.callTool({
    name: "ai_routers_test",
    arguments: { customer_id: id, id, text: "Sim", request_key: id, last_sent_message: "Quer ver os planos?" },
  });
  expect(r.isError).not.toBe(true);
  expect(body(fetch)).toMatchObject({ text: "Sim", last_sent_message: "Quer ver os planos?" });
});
