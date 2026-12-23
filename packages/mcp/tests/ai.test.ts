import { afterEach, it, expect, vi } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { AI_OPERATIONS } from "@botozap/sdk";
import { buildServer } from "../src/server.js";
import { fullAccessIdentity } from "./helpers/identity.js";
import { validadorSobDemanda } from "./helpers/validador-sob-demanda.js";
const id = "11111111-1111-4111-8111-111111111111",
  revision = "9007199254740993",
  clients: Client[] = [];
async function connect(payload: unknown = { data: { id } }, status = 200) {
  const fetch = vi.fn(async (url: RequestInfo | URL, options?: RequestInit) => {
    if (String(url).endsWith("/ai/uploads"))
      return Response.json({
        data: {
          upload_id: id,
          upload_url: "https://storage.test/file",
          headers: {
            "Content-Type": JSON.parse(String(options?.body)).mime_type,
          },
          expires_at: "2999-01-01T00:00:00Z",
        },
      });
    if (String(url) === "https://storage.test/file")
      return new Response(null, { status: 200 });
    return status === 204
      ? new Response(null, { status })
      : Response.json(payload, { status });
  });
  const server = await buildServer({
    apiKey: "bz_live_fake",
    baseUrl: "https://example.test/v1",
    fetch,
  }, fullAccessIdentity);
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "ai-test", version: "1" }, { jsonSchemaValidator: validadorSobDemanda() });
  await Promise.all([server.connect(b), client.connect(a)]);
  clients.push(client);
  return { client, fetch };
}
afterEach(async () => {
  await Promise.all(clients.splice(0).map((c) => c.close()));
});
it("discovers every explicit AI operation and no discarded managed tools", async () => {
  const { client } = await connect();
  const tools = (await client.listTools()).tools;
  // `ai_files_upload` é o único fora da tabela: sobe pelo mesmo POST /ai/uploads (#1447).
  const ai = tools.filter((t) => t.name.startsWith("ai_") && t.name !== "ai_files_upload");
  expect(ai).toHaveLength(AI_OPERATIONS.length);
  expect(tools.some((t) => t.name === "ai_files_upload")).toBe(true);
  expect(ai.every((t) => t.outputSchema)).toBe(true);
  expect(
    tools.some(
      (t) => t.name === "create_agent" || t.name === "list_agent_models",
    ),
  ).toBe(false);
  expect(
    ai.find((t) => t.name === "ai_proposals_decide")!.description,
  ).toContain("NOVA versão");
  expect(
    ai.find((t) => t.name === "ai_notices_test")!.inputSchema.properties,
  ).toHaveProperty("confirm_send");
});
it("listTools distingue recusas da busca e explica last_error nas fontes", async () => {
  const { client } = await connect();
  const descriptions = new Map((await client.listTools()).tools.map((tool) => [tool.name, tool.description]));
  for (const action of ["search", "search_diagnostics", "get", "list"]) {
    const name = `ai_knowledge_${action}`;
    const expected = action === "get" || action === "list"
      ? ["last_error"]
      : ["embedding_quota_exhausted", "embedding_key_rejected", "invalid", "embedding_unavailable", "unavailable"];
    // Procura palavras inteiras para que embedding_unavailable não cubra unavailable.
    expect(descriptions.get(name)?.split(/\W+/), name).toEqual(
      expect.arrayContaining(["insufficient_credit", "budget_exceeded", ...expected]),
    );
  }
});
it.each([
  [422, "insufficient_credit", "O saldo de IA acabou."],
  [422, "budget_exceeded", "O limite mensal de gasto de IA deste Cliente foi atingido."],
  [503, "embedding_unavailable", "A busca no conhecimento não está disponível agora. Tente de novo em alguns minutos."],
] as const)("busca e diagnóstico preservam %i %s e a mensagem da API", async (status, code, message) => {
  const { client, fetch } = await connect({ error: { code, message } }, status);
  for (const name of ["ai_knowledge_search", "ai_knowledge_search_diagnostics"]) {
    const result = await client.callTool({ name, arguments: { customer_id: id, source_ids: [id], query: "Horários" } });
    expect(result.isError).toBe(true);
    expect(result.structuredContent).toEqual({ error: { code, message, status } });
    expect(result.content).toMatchObject([{ type: "text", text: expect.stringContaining(message) }]);
  }
  expect(fetch).toHaveBeenCalledTimes(2);
});

it.each(["insufficient_credit", "budget_exceeded"])("ai_knowledge_get e list preservam last_error %s", async (last_error) => {
  const source = { id, status: "failed", last_error };
  const { client, fetch } = await connect({ data: [source] });
  fetch.mockResolvedValueOnce(Response.json({ data: { source } }));
  const detail = await client.callTool({ name: "ai_knowledge_get", arguments: { customer_id: id, id } });
  const list = await client.callTool({ name: "ai_knowledge_list", arguments: { customer_id: id } });
  expect(detail.structuredContent).toEqual({ data: { source } });
  expect(list.structuredContent).toEqual({ data: [source] });
});

it("o rascunho do agente aceita fechar a conversa parada só nos tempos da lista (botozap#2438)", async () => {
  const { client, fetch } = await connect({ data: { agent_id: id, version_id: id, revision } });
  const rascunho = (idle_close_hours: unknown) =>
    client.callTool({ name: "ai_agents_save_draft", arguments: { customer_id: id, id, name: "Atendente", expected_revision: revision, config: { system_prompt: "Atenda o núcleo.", idle_close_hours } } });
  expect((await rascunho(2)).isError).not.toBe(true);
  expect(JSON.parse(fetch.mock.calls[0]![1]?.body as string).config).toEqual({ system_prompt: "Atenda o núcleo.", idle_close_hours: 2 });
  for (const errado of [3, 0, 1.5, "2"]) expect((await rascunho(errado)).isError, JSON.stringify(errado)).toBe(true);
  expect(fetch).toHaveBeenCalledOnce();
});
it("o rascunho do agente aceita a volta da IA depois da equipe só nos tempos da lista", async () => {
  const { client, fetch } = await connect({ data: { agent_id: id, version_id: id, revision } });
  const rascunho = (resume_after_team_hours: unknown) =>
    client.callTool({ name: "ai_agents_save_draft", arguments: { customer_id: id, id, name: "Atendente", expected_revision: revision, config: { system_prompt: "Atenda o Direct.", resume_after_team_hours } } });
  expect((await rascunho(24)).isError).not.toBe(true);
  expect(JSON.parse(fetch.mock.calls[0]![1]?.body as string).config).toEqual({ system_prompt: "Atenda o Direct.", resume_after_team_hours: 24 });
  for (const errado of [3, 0, 1.5, "24"]) expect((await rascunho(errado)).isError, JSON.stringify(errado)).toBe(true);
  expect(fetch).toHaveBeenCalledOnce();
});
it("o rascunho do agente aceita vários horários de atendimento e recusa horário malformado", async () => {
  const { client, fetch } = await connect({ data: { agent_id: id, version_id: id, revision } });
  const semana = [1, 2, 3, 4, 5];
  const rascunho = (extra_business_hours: unknown) =>
    client.callTool({ name: "ai_agents_save_draft", arguments: { customer_id: id, id, name: "Atendente", expected_revision: revision, config: { business_hours: { start: "06:00", end: "08:00", weekdays: semana }, extra_business_hours } } });
  const outros = [{ start: "18:00", end: "23:59", weekdays: semana }, { start: "06:00", end: "23:59", weekdays: [0, 6] }];
  expect((await rascunho(outros)).isError).not.toBe(true);
  expect(JSON.parse(fetch.mock.calls[0]![1]?.body as string).config.extra_business_hours).toEqual(outros);
  for (const errado of [[{ start: "18h", end: "23:59", weekdays: semana }], [{ start: "18:00", end: "23:59", weekdays: [] }]]) expect((await rascunho(errado)).isError, JSON.stringify(errado)).toBe(true);
  expect(fetch).toHaveBeenCalledOnce();
});
it("keeps opaque revision, version and nested tools exactly; no implicit activation", async () => {
  const { client, fetch } = await connect({
    data: { agent_id: id, version_id: id, revision },
  });
  const args = {
    customer_id: id,
    id,
    name: "Agente",
    expected_revision: revision,
    config: {
      system_prompt: "Olá\n🌊",
      tool_ids: ["knowledge.search"],
      operator: { enabled: false },
    },
  };
  const result = await client.callTool({
    name: "ai_agents_save_draft",
    arguments: args,
  });
  expect(result.isError).not.toBe(true);
  expect(result.structuredContent).toEqual({
    data: { agent_id: id, version_id: id, revision },
  });
  const { id: _, ...body } = args;
  expect(JSON.parse(fetch.mock.calls[0]![1]?.body as string)).toEqual(body);
  expect(fetch).toHaveBeenCalledOnce();
});
it.each([
  [
    "ai_agents_preview",
    {
      customer_id: id,
      id,
      version_id: id,
      messages: [{ role: "user", content: "Oi" }],
    },
  ],
  [
    "ai_notices_test",
    { customer_id: id, operation_key: id, confirm_send: false },
  ],
  [
    "ai_credentials_revalidate",
    { customer_id: id, id, expected_revision: 9007199254740992 },
  ],
  [
    "ai_proposals_decide",
    { customer_id: id, id, expected_revision: 1, decision: "auto" },
  ],
])("rejects incomplete or unsafe %s before HTTP", async (name, args) => {
  const { client, fetch } = await connect();
  const result = await client.callTool({ name, arguments: args });
  expect(result.isError).toBe(true);
  expect(fetch).not.toHaveBeenCalled();
});
it("passes API approvals without spoofed user identity and never retries unknown", async () => {
  const { client, fetch } = await connect(
    { error: { code: "unknown", message: "Confira recibo" } },
    409,
  );
  const result = await client.callTool({
    name: "ai_followups_resolve_effect",
    arguments: {
      customer_id: id,
      id,
      outcome: "sent",
      note: "Recibo confirmado na Meta",
      wamid: "wamid.real",
    },
  });
  expect(result.isError).toBe(true);
  expect(fetch).toHaveBeenCalledOnce();
  expect(
    JSON.parse(fetch.mock.calls[0]![1]?.body as string),
  ).not.toHaveProperty("actor_id");
});
it("imports authorized bytes without access to server filesystem and returns safe 204", async () => {
  const { client, fetch } = await connect();
  const result = await client.callTool({
    name: "ai_skills_import_zip",
    arguments: {
      customer_id: id,
      file_name: "skill.zip",
      file_base64: "UEsA/w==",
    },
  });
  expect(result.isError).not.toBe(true);
  expect(
    new Uint8Array(await (fetch.mock.calls[1]![1]!.body as Blob).arrayBuffer()),
  ).toEqual(new Uint8Array([80, 75, 0, 255]));
  expect(fetch.mock.calls[1]![1]!.headers).not.toHaveProperty("Authorization");
  const empty = await connect(undefined, 204);
  const removed = await empty.client.callTool({
    name: "ai_credentials_remove",
    arguments: { customer_id: id, id, expected_revision: revision },
  });
  expect(removed.isError).not.toBe(true);
  expect(removed.structuredContent).toEqual({ success: true });
});
it("accepts the real manual follow-up wire graph and explicit allow policy", async () => {
  const { client, fetch } = await connect();
  const graph = {
    nodes: [
      {
        id: "start",
        type: "trigger",
        label: "Início",
        position: { x: 0, y: 0 },
        config: {},
      },
      {
        id: "end",
        type: "end",
        label: "Fim",
        position: { x: 200, y: 0 },
        config: { outcome: "exhausted" },
      },
    ],
    edges: [
      {
        id: "edge",
        source: "start",
        target: "end",
        priority: 0,
        condition: { type: "always" },
      },
    ],
  };
  const args = {
    customer_id: id,
    name: "Retorno",
    graph,
    settings: {
      trigger: { kind: "manual" },
      handoff_policy: "allow",
      send_start_hour: 9,
      send_end_hour: 18,
      send_days: [1],
      timezone: "America/Sao_Paulo",
      purpose: "utility",
      environment: "live",
    },
  };
  const result = await client.callTool({
    name: "ai_followup_flows_create",
    arguments: args,
  });
  expect(result.isError).not.toBe(true);
  expect(JSON.parse(fetch.mock.calls[0]![1]?.body as string)).toEqual(args);
});

it("rejects purpose bindings owned by versioned agents and routers", async () => {
  const { client, fetch } = await connect();
  for (const purpose of ["agent_turn", "agent_operator", "router"]) {
    const r = await client.callTool({
      name: "ai_providers_save_binding",
      arguments: {
        customer_id: id,
        purpose,
        provider: "openai",
        model: "gpt-4.1-mini",
        credential_id: id,
      },
    });
    expect(r.isError).toBe(true);
  }
  expect(fetch).not.toHaveBeenCalled();
});
it("preserves PDF media type so the knowledge extractor can index it", async () => {
  const { client, fetch } = await connect();
  const r = await client.callTool({
    name: "ai_knowledge_upload",
    arguments: {
      customer_id: id,
      name: "Documento",
      file_name: "catalogo.pdf",
      file_base64: Buffer.from("%PDF-1.4 test").toString("base64"),
    },
  });
  expect(r.isError).not.toBe(true);
  expect(JSON.parse(String(fetch.mock.calls[0]![1]!.body)).mime_type).toBe(
    "application/pdf",
  );
});
it("discovers explicit case reply/consult and reviewed knowledge tools with public schemas", async () => {
  const { client, fetch } = await connect();
  const listed = await client.listTools();
  const names = listed.tools.map((t) => t.name);
  expect(names).toContain("ai_cases_reply");
  expect(names).toContain("ai_cases_consult");
  expect(names).toContain("ai_knowledge_conversation_preview");
  expect(names).toContain("ai_skills_install");
  const reply = listed.tools.find((t) => t.name === "ai_cases_reply")!;
  expect(reply.description).toContain("Decisão humana explícita");
  expect(
    (
      await client.callTool({
        name: "ai_cases_reply",
        arguments: {
          customer_id: id,
          id,
          expected_revision: 1,
          operation_key: id,
          action: "need_lead_info",
          body: "Qual é o pedido?",
        },
      })
    ).isError,
  ).not.toBe(true);
  expect(JSON.parse(String(fetch.mock.calls[0]![1]?.body))).toMatchObject({
    operation_key: id,
    action: "need_lead_info",
  });
  expect(
    (
      await client.callTool({
        name: "ai_cases_consult",
        arguments: { customer_id: id, id, operation_key: id, question: "x" },
      })
    ).isError,
  ).toBe(true);
  expect(fetch).toHaveBeenCalledOnce();
});
it("accepts case capability and explicit media settings in version configuration", async () => {
  const { client, fetch } = await connect();
  expect(
    (
      await client.callTool({
        name: "ai_agents_create",
        arguments: {
          customer_id: id,
          name: "Suporte",
          config: {
            tool_ids: ["cases.update"],
            media: {
              images_enabled: true,
              documents_enabled: true,
              video_frames_enabled: false,
            },
          },
        },
      })
    ).isError,
  ).not.toBe(true);
  expect(
    JSON.parse(String(fetch.mock.calls[0]![1]?.body)).config.media
      .video_frames_enabled,
  ).toBe(false);
});

it("discovers nullable audio tariffs and preserves token reservation limits", async () => {
  const { client, fetch } = await connect();
  const tool = (await client.listTools()).tools.find(
    (t) => t.name === "ai_usage_save_rate",
  )!;
  expect(tool.inputSchema.properties).toHaveProperty("audio_pricing");
  const base = {
    customer_id: id,
    provider: "openai",
    model: "fixture-transcribe",
    input_usd_per_million: 0,
    output_usd_per_million: 0,
    cache_read_usd_per_million: 0,
    cache_write_usd_per_million: 0,
    expected_revision: 2,
  };
  const audio_pricing = {
    unit: "tokens",
    input_audio_usd_per_million: 2,
    input_text_usd_per_million: 1,
    output_text_usd_per_million: 5,
    max_input_tokens: 16000,
    max_output_tokens: 2000,
  };
  const result = await client.callTool({
    name: "ai_usage_save_rate",
    arguments: { ...base, audio_pricing },
  });
  expect(result.isError).not.toBe(true);
  expect(
    JSON.parse(String(fetch.mock.calls[0]![1]?.body)).audio_pricing,
  ).toEqual(audio_pricing);
  fetch.mockClear();
  const bad = await client.callTool({
    name: "ai_usage_save_rate",
    arguments: {
      ...base,
      audio_pricing: { ...audio_pricing, max_input_tokens: 0 },
    },
  });
  expect(bad.isError).toBe(true);
  expect(fetch).not.toHaveBeenCalled();
  const removed = await client.callTool({
    name: "ai_usage_save_rate",
    arguments: { ...base, audio_pricing: null },
  });
  expect(removed.isError).not.toBe(true);
  expect(
    JSON.parse(String(fetch.mock.calls[0]![1]?.body)).audio_pricing,
  ).toBeNull();
});
