/**
 * Contrato protocolar das saídas estruturadas do MCP.
 *
 * O seam é público: um Client MCP real descobre as tools e as chama por um
 * transporte em memória. O fetch é o único adapter substituído e responde com
 * fixtures fiéis às rotas /v1 do core.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { buildServer } from "../src/server.js";
import { fullAccessIdentity } from "./helpers/identity.js";
import {
  CONNECTION_ID,
  CONTACT_ID,
  CONVERSATION_ID,
  CUSTOMER_ID,
  MESSAGE_ID,
  PHONE_ID,
  TEMPLATE_ID,
  cursorPagingFixture,
  messageFixture,
  offsetMetaFixture,
} from "./contract-fixtures.js";
import { validadorSobDemanda } from "./helpers/validador-sob-demanda.js";

const API_KEY = "bz_live_integração_secreta_123";
const BASE_URL = "https://api.test/v1";

const phoneNumber = {
  id: PHONE_ID,
  phone_number_id: "1279498075235551",
  display_phone_number: "+55 11 99999-9999",
  verified_name: "BotoZap",
  quality_rating: "GREEN",
  type: "customer_owned",
  waba_connection_id: CONNECTION_ID,
  customer_id: CUSTOMER_ID,
  waba_id: "4207187232868022",
  connection_status: "active",
  token_status: "valid",
  created_at: "2026-08-25T12:00:00.000Z",
};

const template = {
  id: TEMPLATE_ID,
  name: "boas_vindas",
  language: "pt_BR",
  category: "UTILITY",
  status: "APPROVED",
  meta_template_id: "987654321",
  components: [{ type: "BODY", text: "Olá" }],
  waba_connection_id: CONNECTION_ID,
  created_at: "2026-08-25T12:00:00.000Z",
  last_synced_at: "2026-08-25T12:01:00.000Z",
};

const contact = {
  id: CONTACT_ID,
  wa_id: "5511999999999",
  profile_name: "Contato Teste",
  phone: "5511999999999",
  user_id: null,
  username: "contato.teste",
  parent_user_id: null,
  phone_number_id: PHONE_ID,
  last_seen_at: "2026-08-25T12:00:00.000Z",
  created_at: "2026-08-25T11:00:00.000Z",
  notes: null,
  metadata: { origem: "mcp" },
  display_name: "Contato (loja centro)",
  stage: null,
};

const conversation = {
  id: CONVERSATION_ID,
  phone_number_id: PHONE_ID,
  phone_number_meta_id: "1279498075235551",
  display_phone_number: "+55 11 99999-9999",
  contact_id: CONTACT_ID,
  contact: {
    name: "Contato Teste",
    phone: "+55 11 99999-9999",
    username: "contato.teste",
    wa_id: "5511999999999",
  },
  status: "active",
  window_expires_at: "2026-08-26T12:00:00.000Z",
  entry_point: "ctwa",
  referral: {
    source_id: "120210000000000000",
    source_url: "https://fb.me/abc",
    headline: "Promoção de setembro",
    ctwa_clid: "ARAkLkA8rmlFeiCktEJQ",
    received_at: "2026-08-25T11:59:00.000Z",
  },
  fep_expires_at: "2026-08-28T12:00:00.000Z",
  fep_reply_by: "2026-08-26T11:59:00.000Z",
  last_message_at: "2026-08-25T12:00:00.000Z",
  last_read_at: null,
  created_at: "2026-08-25T11:00:00.000Z",
};

const customer = {
  id: CUSTOMER_ID,
  name: "Acme",
  external_customer_id: "acme-42",
  created_at: "2026-08-25T10:00:00.000Z",
  updated_at: "2026-08-25T11:00:00.000Z",
};

const SETUP_LINK_ID = "80000000-0000-4000-8000-000000000001";
const setupLink = {
  id: SETUP_LINK_ID,
  channel: "whatsapp",
  status: "active",
  whatsapp_setup_status: "pending",
  url: "https://botozap.com.br/whatsapp/setup/token-opaco",
  allowed_connection_types: ["dedicated"],
  language: "pt_BR",
  success_redirect_url: null,
  failure_redirect_url: null,
  theme_config: null,
  expires_at: "2026-09-25T10:00:00.000Z",
  created_at: "2026-08-25T10:00:00.000Z",
  updated_at: "2026-08-25T10:00:00.000Z",
};

const mediaUpload = {
  ingest_id: "90000000-0000-4000-8000-000000000001",
  target: { kind: "meta_media", media_id: "media-meta-1" },
  resource: {
    filename: "foto.png",
    mime_type: "image/png",
    size_bytes: 1024,
    sha256: "a".repeat(64),
    source_url: "https://cdn.example.test/foto.png",
  },
};

const apiLog = {
  id: "a0000000-0000-4000-8000-000000000001",
  source: "api",
  method: "GET",
  path: "/v1/messages",
  status_code: null,
  error_code: null,
  api_key_id: "b0000000-0000-4000-8000-000000000001",
  duration_ms: 42,
  created_at: "2026-08-25T12:00:00.000Z",
};

const user = {
  id: "c0000000-0000-4000-8000-000000000001",
  user_id: "c0000000-0000-4000-8000-000000000001",
  email: "membro@example.test",
  name: "Membro Teste",
  role: "member",
};

const WEBHOOK_ID = "d0000000-0000-4000-8000-000000000001";
const webhook = {
  id: WEBHOOK_ID,
  url: "https://agent.example.test/webhook",
  events: ["messages"],
  active: true,
  created_at: "2026-08-25T10:00:00.000Z",
  updated_at: "2026-08-25T11:00:00.000Z",
};

const webhookDelivery = {
  id: "e0000000-0000-4000-8000-000000000001",
  endpoint_id: WEBHOOK_ID,
  event_type: "messages",
  status: "success",
  response_code: 200,
  attempts: 1,
  last_attempt_at: "2026-08-25T12:00:00.000Z",
  next_retry_at: null,
  created_at: "2026-08-25T12:00:00.000Z",
};

const metaCosts = {
  customer_id: CUSTOMER_ID,
  source: "meta_pricing_analytics",
  approximate: true,
  from: "2026-09-01",
  to: "2026-09-02",
  unavailable: true,
  unavailable_reason: "cost_not_returned",
  totals: [
    { currency: "BRL", volume: 12, cost: null, estimated_cost: 1.25, cost_source: "mixed" },
  ],
  by_day: [
    { day: "2026-09-01", currency: "BRL", volume: 10, cost: 0.9, estimated_cost: 0.9, cost_source: "meta" },
    { day: "2026-09-02", currency: "BRL", volume: 2, cost: null, estimated_cost: 0.35, cost_source: "estimate" },
  ],
  by_category: [
    {
      pricing_category: "MARKETING",
      pricing_type: "REGULAR",
      currency: "BRL",
      volume: 12,
      cost: null,
      estimated_cost: 1.25,
      cost_source: "mixed",
    },
  ],
  estimate: {
    available: true,
    basis: "published_rates",
    market: "BR",
    rates_effective_from: "2026-07-01",
    rates_as_of: "2026-09-20",
    source_url: "https://developers.facebook.com/docs/whatsapp/pricing",
    excludes: ["volume_tiers", "non_brazil_recipients"],
  },
  sync: {
    connections: 1,
    synced_connections: 1,
    last_synced_at: "2026-09-25T06:00:00.000Z",
    covered_from: "2026-08-01",
  },
};

const calls: Array<{ method: string; path: string; body?: unknown; query?: Record<string, string> }> = [];

const fetchStub = (async (input: unknown, init?: RequestInit) => {
  const url = new URL(typeof input === "string" ? input : String(input));
  const method = (init?.method ?? "GET").toUpperCase();
  const path = url.pathname.replace(/^\/v1/, "");
  calls.push({
    method,
    path,
    body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
    ...(url.search ? { query: Object.fromEntries(url.searchParams) } : {}),
  });

  if (method === "GET" && path === "/templates/missing") {
    return jsonResponse(404, {
      error: {
        code: "not_found",
        message: `Template não encontrado. Credencial ${API_KEY}`,
      },
    });
  }
  if (method === "POST" && path === "/messages") {
    return jsonResponse(201, {
      id: MESSAGE_ID,
      wamid: messageFixture.wamid,
      to: "5511999999999",
      sent_to: "5511999999999",
      status: "sent",
    });
  }
  if (method === "GET" && path === "/messages") {
    return jsonResponse(200, {
      data: [messageFixture],
      paging: cursorPagingFixture,
    });
  }
  if (method === "GET" && path === `/messages/${MESSAGE_ID}`) {
    return jsonResponse(200, { data: messageFixture });
  }
  if (method === "GET" && path === "/phone_numbers") {
    return jsonResponse(200, { data: [phoneNumber], meta: offsetMetaFixture });
  }
  if (method === "GET" && path === `/phone_numbers/${PHONE_ID}/health`) {
    return jsonResponse(200, {
      data: {
        status: "healthy",
        timestamp: "2026-08-25T12:00:00.000Z",
        checks: { token_validity: "valid" },
      },
    });
  }
  if (method === "GET" && path === `/phone_numbers/${PHONE_ID}`) {
    return jsonResponse(200, { data: phoneNumber });
  }
  if (method === "PATCH" && path === `/phone_numbers/${PHONE_ID}`) {
    const body = JSON.parse(String(init?.body)) as { label: string | null };
    return jsonResponse(200, { data: { ...phoneNumber, label: body.label } });
  }
  if (method === "GET" && path === "/usage/meta-costs") {
    return jsonResponse(200, { data: metaCosts });
  }
  if (method === "GET" && path === "/templates") {
    return jsonResponse(200, { data: [template], meta: offsetMetaFixture });
  }
  if (method === "GET" && path === `/templates/${TEMPLATE_ID}`) {
    return jsonResponse(200, { data: template });
  }
  if (method === "POST" && path === "/templates") {
    return jsonResponse(201, { data: template });
  }
  if (method === "GET" && path === "/contacts") {
    return jsonResponse(200, { data: [contact], paging: cursorPagingFixture });
  }
  if (method === "POST" && path === "/contacts") {
    return jsonResponse(201, { data: contact });
  }
  if (method === "GET" && path === `/contacts/${CONTACT_ID}`) {
    return jsonResponse(200, { data: contact });
  }
  if (method === "PATCH" && path === `/contacts/${CONTACT_ID}`) {
    return jsonResponse(200, { data: contact });
  }
  if (method === "DELETE" && path === `/contacts/${CONTACT_ID}`) {
    return new Response(null, { status: 204 });
  }
  if (method === "GET" && path === "/conversations") {
    return jsonResponse(200, {
      data: [conversation],
      paging: cursorPagingFixture,
    });
  }
  if (method === "GET" && path === `/conversations/${CONVERSATION_ID}`) {
    return jsonResponse(200, { data: conversation });
  }
  if (method === "PATCH" && path === `/conversations/${CONVERSATION_ID}`) {
    return jsonResponse(200, { data: { ...conversation, status: "ended" } });
  }
  if (method === "GET" && path === "/customers") {
    return jsonResponse(200, { data: [customer], meta: offsetMetaFixture });
  }
  if (method === "POST" && path === "/customers") {
    return jsonResponse(201, { data: customer });
  }
  if (method === "GET" && path === `/customers/${CUSTOMER_ID}`) {
    return jsonResponse(200, { data: customer });
  }
  if (method === "PATCH" && path === `/customers/${CUSTOMER_ID}`) {
    return jsonResponse(200, { data: customer });
  }
  if (method === "DELETE" && path === `/customers/${CUSTOMER_ID}`) {
    return new Response(null, { status: 204 });
  }
  if (method === "GET" && path === `/customers/${CUSTOMER_ID}/setup_links`) {
    return jsonResponse(200, { data: [setupLink], meta: offsetMetaFixture });
  }
  if (method === "POST" && path === `/customers/${CUSTOMER_ID}/setup_links`) {
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : {};
    const theme = body.theme_config?.primary_color
      ? { theme_config: { primary_color: String(body.theme_config.primary_color).toLowerCase() } }
      : {};
    if (body.channel === "instagram" || body.channel === "messenger") {
      return jsonResponse(201, {
        data: {
          ...setupLink,
          channel: body.channel,
          url: `https://botozap.com.br/${body.channel}/setup/token-opaco`,
          allowed_connection_types: [],
          language: null,
          ...theme,
        },
      });
    }
    return jsonResponse(201, { data: { ...setupLink, ...theme } });
  }
  if (
    method === "PATCH" &&
    path === `/customers/${CUSTOMER_ID}/setup_links/${SETUP_LINK_ID}`
  ) {
    return jsonResponse(200, { data: { ...setupLink, status: "revoked" } });
  }
  if (method === "POST" && path === "/media") {
    return jsonResponse(201, { data: mediaUpload });
  }
  if (method === "GET" && path === "/api_logs") {
    return jsonResponse(200, { data: [apiLog], paging: cursorPagingFixture });
  }
  if (method === "GET" && path === "/users") {
    return jsonResponse(200, { data: [user], meta: offsetMetaFixture });
  }
  if (method === "GET" && path === "/webhooks") {
    return jsonResponse(200, { data: [webhook], paging: cursorPagingFixture });
  }
  if (method === "POST" && path === "/webhooks") {
    return jsonResponse(201, { data: { ...webhook, secret: "whsec_teste" } });
  }
  if (method === "GET" && path === `/webhooks/${WEBHOOK_ID}`) {
    return jsonResponse(200, { data: webhook });
  }
  if (method === "PATCH" && path === `/webhooks/${WEBHOOK_ID}`) {
    return jsonResponse(200, { data: webhook });
  }
  if (method === "DELETE" && path === `/webhooks/${WEBHOOK_ID}`) {
    return new Response(null, { status: 204 });
  }
  if (method === "POST" && path === `/webhooks/${WEBHOOK_ID}/test`) {
    return jsonResponse(200, { data: { success: true } });
  }
  if (method === "GET" && path === "/webhook_deliveries") {
    return jsonResponse(200, {
      data: [webhookDelivery],
      paging: cursorPagingFixture,
    });
  }

  return jsonResponse(500, {
    error: { code: "unexpected_test_request", message: `${method} ${path}` },
  });
}) as typeof fetch;

function jsonResponse(status: number, payload: unknown): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function connect(fetchImpl: typeof fetch = fetchStub): Promise<Client> {
  const server = await buildServer({
    apiKey: API_KEY,
    baseUrl: BASE_URL,
    fetch: fetchImpl,
  }, fullAccessIdentity);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "structured-output-test", version: "0.0.0" }, { jsonSchemaValidator: validadorSobDemanda() });
  await Promise.all([
    server.connect(serverTransport),
    client.connect(clientTransport),
  ]);
  return client;
}

function textOf(result: { content?: Array<{ type: string; text?: string }> }): string {
  return result.content?.find((item) => item.type === "text")?.text ?? "";
}

type ToolCall = readonly [
  name: string,
  args: Readonly<Record<string, unknown>>,
];

async function expectStructuredTools(
  client: Client,
  toolCalls: readonly ToolCall[],
): Promise<void> {
  const discovery = await client.listTools();
  const names = toolCalls.map(([name]) => name);
  const tools = discovery.tools.filter((tool) => names.includes(tool.name));

  expect(tools).toHaveLength(toolCalls.length);
  for (const tool of tools) {
    expect(tool.outputSchema, `${tool.name} outputSchema`).toBeDefined();
    expect(Object.keys(tool.outputSchema?.properties ?? {}), tool.name).not.toHaveLength(0);
  }

  for (const [name, args] of toolCalls) {
    const result = await client.callTool({ name, arguments: args });
    expect(result.isError, name).toBeFalsy();
    expect(result.structuredContent, `${name} structuredContent`).toBeDefined();
    const textFallback = textOf(result);
    expect(textFallback, `${name} fallback textual`).not.toBe("");
    const parsedFallback = JSON.parse(textFallback);
    if (parsedFallback === null) {
      expect(result.structuredContent, name).toEqual({ success: true });
    } else {
      expect(result.structuredContent, name).toEqual(parsedFallback);
    }
  }
}

function listItemProperties(tool: {
  outputSchema?: { properties?: Record<string, unknown> };
}): Record<string, { description?: string }> | undefined {
  const data = tool.outputSchema?.properties?.data as
    | { items?: { properties?: Record<string, { description?: string }> } }
    | undefined;
  return data?.items?.properties;
}

const callsByTool = [
  [
    "send_message",
    { idempotency_key: "intent-fixture-0001", to: "5511999999999", type: "text", text: { body: "olá" } },
  ],
  ["list_messages", { limit: 20 }],
  ["get_message", { id: MESSAGE_ID }],
  ["list_phone_numbers", { page: 1, per_page: 20 }],
  ["get_phone_number", { id: PHONE_ID }],
  ["phone_number_health", { id: PHONE_ID }],
  ["list_templates", { page: 1, per_page: 20 }],
  ["get_template", { id: TEMPLATE_ID }],
  [
    "create_template",
    {
      name: template.name,
      language: template.language,
      category: template.category,
      components: template.components,
      waba_connection_id: CONNECTION_ID,
    },
  ],
] as const;

const contactCalls = [
  ["list_contacts", { limit: 20 }],
  ["get_contact", { id: CONTACT_ID }],
  [
    "create_contact",
    { wa_id: contact.wa_id, phone_number_id: "1279498075235551" },
  ],
  ["update_contact", { id: CONTACT_ID, profile_name: contact.profile_name }],
  ["delete_contact", { id: CONTACT_ID }],
] as const;

const conversationCalls = [
  [
    "reply_to_conversation",
    { idempotency_key: "intent-fixture-0001",
      conversation_id: CONVERSATION_ID,
      text: { body: "Resposta do agente" },
    },
  ],
  ["list_conversations", { limit: 20 }],
  ["get_conversation", { id: CONVERSATION_ID }],
  ["update_conversation", { id: CONVERSATION_ID, status: "ended" }],
] as const;

const customerCalls = [
  ["list_customers", { page: 1, per_page: 20 }],
  ["get_customer", { id: CUSTOMER_ID }],
  ["create_customer", { name: customer.name }],
  ["update_customer", { id: CUSTOMER_ID, name: customer.name }],
  ["delete_customer", { id: CUSTOMER_ID }],
  ["list_setup_links", { customer_id: CUSTOMER_ID, page: 1, per_page: 20 }],
  ["create_setup_link", { customer_id: CUSTOMER_ID }],
  [
    "update_setup_link",
    { customer_id: CUSTOMER_ID, link_id: SETUP_LINK_ID, status: "revoked" },
  ],
] as const;

const utilityCalls = [
  [
    "send_media_message",
    { idempotency_key: "intent-fixture-0001",
      to: "5511999999999",
      type: "image",
      link: "https://cdn.example.test/foto.png",
      caption: "Foto do pedido",
    },
  ],
  [
    "ingest_media",
    {
      phone_number_id: "1279498075235551",
      source: mediaUpload.resource.source_url,
    },
  ],
  ["list_api_logs", { limit: 20 }],
  ["list_users", { page: 1, per_page: 20 }],
  ["update_phone_number", { id: PHONE_ID, label: "Recepção" }],
  [
    "get_meta_costs",
    { customer_id: CUSTOMER_ID, from: "2026-09-01", to: "2026-09-02" },
  ],
] as const;

const webhookCalls = [
  ["list_webhooks", { limit: 20 }],
  ["get_webhook", { id: WEBHOOK_ID }],
  [
    "create_webhook",
    { url: webhook.url, events: webhook.events, active: true },
  ],
  ["update_webhook", { id: WEBHOOK_ID, active: true }],
  ["delete_webhook", { id: WEBHOOK_ID }],
  ["test_webhook", { id: WEBHOOK_ID }],
  ["list_webhook_deliveries", { webhook_id: WEBHOOK_ID, limit: 20 }],
] as const;

const completeCatalog = [
  "send_message",
  "list_messages",
  "get_message",
  "reply_to_conversation",
  "list_conversations",
  "get_conversation",
  "update_conversation",
  "list_contacts",
  "get_contact",
  "create_contact",
  "update_contact",
  "delete_contact",
  "send_media_message",
  "ingest_media",
  "list_customers",
  "get_customer",
  "create_customer",
  "update_customer",
  "delete_customer",
  "list_setup_links",
  "create_setup_link",
  "update_setup_link",
  "list_phone_numbers",
  "get_phone_number",
  "update_phone_number",
  "phone_number_health",
  "list_templates",
  "get_template",
  "create_template",
  "list_webhooks",
  "get_webhook",
  "create_webhook",
  "update_webhook",
  "delete_webhook",
  "test_webhook",
  "list_webhook_deliveries",
  "list_api_logs",
  "list_users",
  "get_meta_costs",
] as const;

const completeCatalogCalls = [
  ...callsByTool,
  ...conversationCalls,
  ...contactCalls,
  ...customerCalls,
  ...utilityCalls,
  ...webhookCalls,
] as const;

describe("MCP — output schemas e structured content", () => {
  beforeEach(() => {
    calls.length = 0;
  });

  it("anuncia schemas não vazios para as nove tools centrais e distingue os IDs de Número", async () => {
    const client = await connect();
    const discovery = await client.listTools();
    const centralNames = callsByTool.map(([name]) => name);
    const centralTools = discovery.tools.filter((tool) => centralNames.includes(tool.name));

    expect(centralTools.map((tool) => tool.name)).toEqual(centralNames);
    for (const tool of centralTools) {
      expect(tool.inputSchema.properties, `${tool.name} inputSchema`).toBeDefined();
      expect(tool.outputSchema, `${tool.name} outputSchema`).toBeDefined();
      expect(tool.outputSchema?.properties, `${tool.name} outputSchema`).toBeDefined();
      expect(Object.keys(tool.outputSchema?.properties ?? {}), `${tool.name} outputSchema`).not.toHaveLength(0);
    }

    const numberList = centralTools.find((tool) => tool.name === "list_phone_numbers");
    const itemProperties = numberList ? listItemProperties(numberList) : undefined;
    expect(itemProperties?.id?.description).toContain("UUID interno");
    expect(itemProperties?.phone_number_id?.description).toContain("ID Meta");

    expect(
      Object.fromEntries(
        centralTools.map((tool) => [
          tool.name,
          { inputSchema: tool.inputSchema, outputSchema: tool.outputSchema },
        ]),
      ),
    ).toMatchSnapshot();
  });

  it("devolve structuredContent validado e mantém o JSON textual idêntico", async () => {
    const client = await connect();
    await client.listTools();

    for (const [name, args] of callsByTool) {
      const result = await client.callTool({ name, arguments: args });
      expect(result.isError, name).toBeFalsy();
      expect(result.structuredContent, name).toEqual(JSON.parse(textOf(result)));
    }
  });

  it("mantém isError e expõe code, message e status sem credencial", async () => {
    const client = await connect();
    await client.listTools();

    const result = await client.callTool({
      name: "get_template",
      arguments: { id: "missing" },
    });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toBe(
      "Erro [not_found]: Template não encontrado. Credencial [credencial removida]",
    );
    expect(result.structuredContent).toEqual({
      error: {
        code: "not_found",
        message: "Template não encontrado. Credencial [credencial removida]",
        status: 404,
      },
    });
    expect(JSON.stringify(result)).not.toContain(API_KEY);
  });

  it("converte uma resposta que viola o output schema em erro da tool", async () => {
    const malformedFetch = (async () =>
      jsonResponse(200, {
        data: [{ id: MESSAGE_ID }],
        paging: cursorPagingFixture,
      })) as typeof fetch;
    const client = await connect(malformedFetch);
    await client.listTools();

    const result = await client.callTool({
      name: "list_messages",
      arguments: {},
    });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("output schema");
  });

  it("estrutura todas as operações de Contatos sem alterar o fallback textual do DELETE", async () => {
    const client = await connect();
    await expectStructuredTools(client, contactCalls);
  });

  it("estrutura listagem, leitura e gestão de Conversas", async () => {
    const client = await connect();
    await expectStructuredTools(client, conversationCalls);
  });

  it("estrutura gestão de Clientes e Setup Links sem alterar o fallback textual do DELETE", async () => {
    const client = await connect();
    await expectStructuredTools(client, customerCalls);
  });

  it("estrutura ingestão de mídia, logs e membros com paginação explícita", async () => {
    const client = await connect();
    await expectStructuredTools(client, utilityCalls);
  });

  it("estrutura gestão de Webhooks e Entregas sem alterar o fallback textual do DELETE", async () => {
    const client = await connect();
    await expectStructuredTools(client, webhookCalls);
  });

  it("enumera o catálogo completo e não deixa nenhuma tool somente textual", async () => {
    const client = await connect();
    const discovery = await client.listTools();

    // Attendance/Agenda/Calendar/Agents additions are catalogued separately.
    expect(discovery.tools.map((tool) => tool.name).filter(name => completeCatalog.includes(name as typeof completeCatalog[number]))).toEqual(completeCatalog);
    for (const tool of discovery.tools) {
      expect(tool.outputSchema, `${tool.name} outputSchema`).toMatchObject({
        type: "object",
      });
      expect(Object.keys(tool.outputSchema?.properties ?? {}), tool.name).not.toHaveLength(0);
    }

    expect(completeCatalogCalls).toHaveLength(completeCatalog.length);
    await expectStructuredTools(client, completeCatalogCalls);
  });

  it("create_webhook/update_webhook aceitam Authorization no input e não vazam no output", async () => {
    const secret = "Bearer test-mcp-wh-auth";
    const client = await connect();
    const discovery = await client.listTools();
    const createTool = discovery.tools.find((tool) => tool.name === "create_webhook");
    const updateTool = discovery.tools.find((tool) => tool.name === "update_webhook");
    expect(createTool?.inputSchema).toMatchObject({
      properties: {
        headers: {
          properties: { Authorization: { type: "string" } },
        },
      },
    });
    expect(updateTool?.inputSchema).toMatchObject({
      properties: {
        headers: {
          properties: { Authorization: {} },
        },
      },
    });
    const createOut = JSON.stringify(createTool?.outputSchema ?? {});
    const updateOut = JSON.stringify(updateTool?.outputSchema ?? {});
    expect(createOut).not.toMatch(/Authorization":\{"type":"string"/);
    expect(updateOut).not.toMatch(/Authorization":\{"type":"string"/);

    const created = await client.callTool({
      name: "create_webhook",
      arguments: {
        url: webhook.url,
        events: webhook.events,
        headers: { Authorization: secret },
      },
    });
    expect(created.isError).toBeFalsy();
    expect(JSON.stringify(created.structuredContent)).not.toContain(secret);
    expect(textOf(created)).not.toContain(secret);

    const updated = await client.callTool({
      name: "update_webhook",
      arguments: {
        id: WEBHOOK_ID,
        headers: { Authorization: secret },
      },
    });
    expect(updated.isError).toBeFalsy();
    expect(JSON.stringify(updated.structuredContent)).not.toContain(secret);
    expect(textOf(updated)).not.toContain(secret);
  });

  it("create_webhook/update_webhook repassam customer_id; null remove o filtro", async () => {
    const client = await connect();
    const created = await client.callTool({
      name: "create_webhook",
      arguments: { url: webhook.url, events: webhook.events, customer_id: CUSTOMER_ID },
    });
    expect(created.isError).toBeFalsy();
    expect(calls.at(-1)).toEqual({
      method: "POST",
      path: "/webhooks",
      body: { url: webhook.url, events: webhook.events, customer_id: CUSTOMER_ID },
    });

    const cleared = await client.callTool({
      name: "update_webhook",
      arguments: { id: WEBHOOK_ID, customer_id: null },
    });
    expect(cleared.isError).toBeFalsy();
    expect(calls.at(-1)).toEqual({
      method: "PATCH",
      path: `/webhooks/${WEBHOOK_ID}`,
      body: { customer_id: null },
    });
  });
  it("create_setup_link repassa redirects e não anuncia nem envia provision_phone_number", async () => {
    const client = await connect();
    const discovery = await client.listTools();
    const tool = discovery.tools.find((t) => t.name === "create_setup_link");
    expect(Object.keys(tool?.inputSchema.properties ?? {})).not.toContain("provision_phone_number");
    expect(JSON.stringify(tool?.outputSchema ?? {})).not.toContain("provision_phone_number");
    expect(tool?.description).toContain("status=cancelled");

    const result = await client.callTool({
      name: "create_setup_link",
      arguments: {
        customer_id: CUSTOMER_ID,
        success_redirect_url: "https://parceiro.example/ok?ref=42",
        failure_redirect_url: "https://parceiro.example/erro",
        provision_phone_number: true,
      },
    });
    expect(result.isError).toBeFalsy();
    expect(calls.at(-1)).toEqual({
      method: "POST",
      path: `/customers/${CUSTOMER_ID}/setup_links`,
      body: {
        success_redirect_url: "https://parceiro.example/ok?ref=42",
        failure_redirect_url: "https://parceiro.example/erro",
      },
    });
  });
  it("create_setup_link e update_setup_link repassam theme_config e devolvem a cor tipada", async () => {
    const client = await connect();
    const discovery = await client.listTools();
    const create = discovery.tools.find((t) => t.name === "create_setup_link");
    const update = discovery.tools.find((t) => t.name === "update_setup_link");
    expect(Object.keys(create?.inputSchema.properties ?? {})).toContain("theme_config");
    expect(Object.keys(update?.inputSchema.properties ?? {})).toContain("theme_config");
    expect(create?.description).toContain("invalid_theme_config");
    expect(JSON.stringify(create?.outputSchema ?? {})).not.toContain("Reservado");

    const criado = await client.callTool({
      name: "create_setup_link",
      arguments: { customer_id: CUSTOMER_ID, theme_config: { primary_color: "#0A66C2", background_color: "#ffffff" } },
    });
    expect(criado.isError).toBeFalsy();
    expect(calls.at(-1)?.body).toEqual({ theme_config: { primary_color: "#0A66C2", background_color: "#ffffff" } });
    expect((criado.structuredContent as { data: { theme_config: unknown } }).data.theme_config).toEqual({
      primary_color: "#0a66c2",
    });

    const limpo = await client.callTool({
      name: "update_setup_link",
      arguments: { customer_id: CUSTOMER_ID, link_id: SETUP_LINK_ID, theme_config: null },
    });
    expect(limpo.isError).toBeFalsy();
    expect(calls.at(-1)).toEqual({
      method: "PATCH",
      path: `/customers/${CUSTOMER_ID}/setup_links/${SETUP_LINK_ID}`,
      body: { theme_config: null },
    });
  });

  it.each(["instagram", "messenger"])("create_setup_link aceita channel %s, explica o canal e devolve channel", async (channel) => {
    const client = await connect();
    const discovery = await client.listTools();
    const tool = discovery.tools.find((t) => t.name === "create_setup_link");
    const channelInput = (tool?.inputSchema.properties as Record<string, { enum?: string[] }>)
      .channel;
    expect(channelInput?.enum).toEqual(["whatsapp", "instagram", "messenger"]);
    expect(tool?.inputSchema.required ?? []).not.toContain("channel");
    expect(tool?.description).toContain(channel);
    expect(tool?.description).toContain("allowed_connection_types não vale");
    const outputLink = (
      tool?.outputSchema?.properties as Record<string, { properties?: Record<string, unknown>; required?: string[] }>
    ).data;
    expect(outputLink?.properties).toHaveProperty("channel");
    expect(outputLink?.required).toContain("channel");

    const result = await client.callTool({
      name: "create_setup_link",
      arguments: { customer_id: CUSTOMER_ID, channel },
    });
    expect(result.isError).toBeFalsy();
    expect(calls.at(-1)).toEqual({
      method: "POST",
      path: `/customers/${CUSTOMER_ID}/setup_links`,
      body: { channel },
    });
    const data = (result.structuredContent as { data: Record<string, unknown> }).data;
    expect(data.channel).toBe(channel);
    expect(data.allowed_connection_types).toEqual([]);

    const invalid = await client.callTool({
      name: "create_setup_link",
      arguments: { customer_id: CUSTOMER_ID, channel: "telegram" },
    });
    expect(invalid.isError).toBe(true);
    expect(calls.at(-1)?.body).toEqual({ channel });
  });

  it("create_contact/update_contact repassam display_name; null limpa", async () => {
    const client = await connect();
    const created = await client.callTool({
      name: "create_contact",
      arguments: { wa_id: contact.wa_id, customer_id: CUSTOMER_ID, display_name: "Ana (loja)" },
    });
    expect(created.isError).toBeFalsy();
    expect(calls.at(-1)?.body).toEqual({
      wa_id: contact.wa_id,
      customer_id: CUSTOMER_ID,
      display_name: "Ana (loja)",
    });

    const cleared = await client.callTool({
      name: "update_contact",
      arguments: { id: CONTACT_ID, display_name: null },
    });
    expect(cleared.isError).toBeFalsy();
    expect(calls.at(-1)).toEqual({
      method: "PATCH",
      path: `/contacts/${CONTACT_ID}`,
      body: { display_name: null },
    });
    expect(
      (cleared.structuredContent as { data: { display_name: string } }).data.display_name,
    ).toBe(contact.display_name);
  });

  it("update_phone_number envia só o label; null limpa", async () => {
    const client = await connect();
    const cleared = await client.callTool({
      name: "update_phone_number",
      arguments: { id: PHONE_ID, label: null },
    });
    expect(cleared.isError).toBeFalsy();
    expect(calls.at(-1)).toEqual({
      method: "PATCH",
      path: `/phone_numbers/${PHONE_ID}`,
      body: { label: null },
    });
    expect(cleared.structuredContent).toEqual({ data: { ...phoneNumber, label: null } });

    const missing = await client.callTool({
      name: "update_phone_number",
      arguments: { id: PHONE_ID },
    });
    expect(missing.isError).toBe(true);
    expect(calls).toHaveLength(1);
  });

  it("get_meta_costs repassa os filtros e mantém custo ausente como null", async () => {
    const client = await connect();
    const result = await client.callTool({
      name: "get_meta_costs",
      arguments: { customer_id: CUSTOMER_ID, from: "2026-09-01", to: "2026-09-02" },
    });
    expect(result.isError).toBeFalsy();
    expect(calls.at(-1)).toEqual({
      method: "GET",
      path: "/usage/meta-costs",
      body: undefined,
      query: { customer_id: CUSTOMER_ID, from: "2026-09-01", to: "2026-09-02" },
    });
    const data = (result.structuredContent as { data: typeof metaCosts }).data;
    expect(data.totals[0]?.cost).toBeNull();
    expect(data.unavailable_reason).toBe("cost_not_returned");
  });

  it("get_meta_costs rejeita data fora de YYYY-MM-DD antes do HTTP", async () => {
    const client = await connect();
    const result = await client.callTool({
      name: "get_meta_costs",
      arguments: { from: "01/09/2026" },
    });
    expect(result.isError).toBe(true);
    expect(calls).toHaveLength(0);
  });

  it("get_message traz as versões da mensagem editada, e a conversa o revoked_at da última mensagem", async () => {
    const versions = [{ type: "text", content: { body: "lote 14" }, replaced_at: "2026-08-25T12:01:00+00:00", edited_by: "contact" }];
    const editada = { ...messageFixture, content: { body: "lote 41", edited: { count: 1, at: "2026-08-25T12:01:00+00:00" } }, versions };
    const lastMessage = { id: MESSAGE_ID, wamid: null, direction: "inbound", type: "text", status: "received", content: { body: "oi" }, event_at: null, wa_timestamp: null, created_at: "2026-08-25T12:00:00.000Z", revoked_at: "2026-08-25T12:02:00+00:00" };
    const client = await connect(async (input) =>
      String(input).includes("/conversations/") ? jsonResponse(200, { data: { ...conversation, last_message: lastMessage } }) : jsonResponse(200, { data: editada }),
    );
    const message = await client.callTool({ name: "get_message", arguments: { id: MESSAGE_ID } });
    const conversa = await client.callTool({ name: "get_conversation", arguments: { id: CONVERSATION_ID } });
    expect((message.structuredContent as { data: { versions: unknown } }).data.versions).toEqual(versions);
    expect((conversa.structuredContent as { data: { last_message: { revoked_at: unknown } } }).data.last_message.revoked_at).toBe("2026-08-25T12:02:00+00:00");
  });

  it("lista, consulta e atualização explicam e repassam o motivo da pausa, inclusive valor novo", async () => {
    const rows = ["app_echo", "panel", "handoff", null, "valor_novo"].map((agent_paused_reason) => ({
      ...conversation, channel: "instagram", agent_paused_at: conversation.created_at, agent_paused_reason,
    }));
    const client = await connect(async (input, init) => {
      if (String(input).endsWith("/conversations")) return jsonResponse(200, { data: rows, paging: cursorPagingFixture });
      return jsonResponse(200, { data: init?.method === "PATCH" ? rows[2] : rows[4] });
    });
    const { tools } = await client.listTools();
    for (const [name, args, data] of [
      ["list_conversations", {}, rows],
      ["get_conversation", { id: CONVERSATION_ID }, rows[4]],
      ["update_conversation", { id: CONVERSATION_ID, status: "active" }, rows[2]],
    ] as const) {
      const tool = tools.find((item) => item.name === name)!;
      for (const term of ["agent_paused_reason", "app_echo", "WhatsApp Business", "Instagram", "panel", "tentada", "handoff", "equipe", "desconhecido como null"]) {
        expect(tool.description, name).toContain(term);
      }
      const path = name === "list_conversations" ? "properties.data.items" : "properties.data";
      expect(tool.outputSchema, name).toHaveProperty(`${path}.properties.agent_paused_reason.anyOf`, [
        { anyOf: [{ type: "string", enum: ["app_echo", "panel", "handoff"] }, { type: "string" }] },
        { type: "null" },
      ]);
      const result = await client.callTool({ name, arguments: args });
      expect(result.isError, name).toBeFalsy();
      expect(result.structuredContent, name).toMatchObject({ data });
      expect(JSON.parse(textOf(result))).toEqual(result.structuredContent);
    }
  });

  it("get_conversation valida entry_point, referral e janela do Free Entry Point", async () => {
    const client = await connect();
    const result = await client.callTool({
      name: "get_conversation",
      arguments: { id: CONVERSATION_ID },
    });
    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toEqual({ data: conversation });
  });
});
