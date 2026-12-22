/**
 * Valores novos nas respostas (política de compatibilidade da 1.0): campos de
 * lista conhecida (status, tipo, papel, origem) podem ganhar valor direto pela
 * API. No catálogo completo a saída aceita o valor novo em vez de responder
 * `isError`; uma união por `type` aceita tipo novo (chega só com `type`) e campo
 * novo fica de fora. O cliente MCP oficial valida `structuredContent` contra o
 * `outputSchema` anunciado, então cada chamada abaixo prova também o anúncio.
 */
import { afterEach, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod/v3";
import { BotoZapError, createClient } from "../src/client.js";
import { getToolPolicy } from "../src/permissions.js";
import { createRegister } from "../src/register.js";
import { buildServer, type ApiIdentity } from "../src/server.js";
import { CONTACT_ID, CONVERSATION_ID, CUSTOMER_ID, MESSAGE_ID, PHONE_ID, offsetMetaFixture } from "./contract-fixtures.js";
import { fullAccessIdentity } from "./helpers/identity.js";
import { validadorSobDemanda } from "./helpers/validador-sob-demanda.js";

type Schema = Record<string, any>;
const UI_CAPABILITIES = { extensions: { "io.modelcontextprotocol/ui": { mimeTypes: ["text/html;profile=mcp-app"] } } } as any;
const ACCOUNT_ID = "80000000-0000-4000-8000-000000000001";
const RULE_ID = "90000000-0000-4000-8000-000000000001";
const AT = "2026-12-10T12:00:00.000Z";
const clients: Client[] = [];

afterEach(async () => {
  await Promise.allSettled(clients.splice(0).map((client) => client.close()));
});

async function connect(server: McpServer, capabilities: Record<string, unknown> = {}): Promise<Client> {
  const client = new Client({ name: "valor-novo-test", version: "1" }, { capabilities, jsonSchemaValidator: validadorSobDemanda() });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  clients.push(client);
  return client;
}

/** Servidor do catálogo completo cuja API falsa responde sempre `body`. */
async function connectReturning(body: unknown): Promise<Client> {
  const fetch = async () => Response.json(body);
  const server = await buildServer({ apiKey: "bz_live_valor_novo", baseUrl: "https://api.test/v1", fetch }, fullAccessIdentity);
  const client = await connect(server);
  await client.listTools(); // o cliente guarda os outputSchema e passa a validar as respostas
  return client;
}

// --- Anúncio: nenhuma lista fechada na saída do catálogo completo ----------

const isClosed = (node: Schema) =>
  node.enum !== undefined || (node.const !== undefined && typeof node.const !== "boolean");
const opens = (sibling: Schema, closed: Schema) =>
  !isClosed(sibling) && !sibling.anyOf &&
  (sibling.type === closed.type || (closed.type === "number" && sibling.type === "integer"));

function childLists(node: Schema, path: string): string[] {
  return [
    ...Object.entries<Schema>(node.properties ?? {}).flatMap(([key, value]) => closedLists(value, `${path}.${key}`)),
    ...(node.items ? closedLists(node.items, `${path}[]`) : []),
    ...(typeof node.additionalProperties === "object" ? closedLists(node.additionalProperties, `${path}{}`) : []),
  ];
}

/** Um ramo de `anyOf` fechado só passa se outro ramo aceita qualquer valor no lugar dele. */
function closedBranch(branch: Schema, siblings: Schema[], path: string): string[] {
  if (isClosed(branch)) return siblings.some((sibling) => opens(sibling, branch)) ? [] : [path];
  const type = branch.properties?.type;
  if (!type || !isClosed(type)) return closedLists(branch, path);
  const open = siblings.some((sibling) => sibling.properties?.type && !isClosed(sibling.properties.type));
  const { type: _discriminator, ...rest } = branch.properties;
  return [...(open ? [] : [`${path}.type`]), ...childLists({ ...branch, properties: rest }, path)];
}

/** Caminhos com `enum` ou `const` de texto/número sem alternativa aberta. `$ref` aponta para nó já visitado. */
function closedLists(node: Schema, path: string): string[] {
  if (!node || typeof node !== "object" || node.$ref) return [];
  if (Array.isArray(node.anyOf)) return node.anyOf.flatMap((branch: Schema) => closedBranch(branch, node.anyOf, path));
  return isClosed(node) ? [path] : childLists(node, path);
}

describe("anúncio do catálogo completo", () => {
  it.each([[true], [false]])("nenhuma saída anuncia lista fechada vinda da API (UI=%s)", async (ui) => {
    const server = await buildServer({ apiKey: "bz_live_valor_novo", baseUrl: "https://api.test/v1", uiEnabled: ui, fetch: async () => Response.json({}) }, fullAccessIdentity);
    const client = await connect(server, ui ? UI_CAPABILITIES : {});
    const { tools } = await client.listTools();
    const closed = tools.flatMap((tool) => closedLists(tool.outputSchema ?? {}, tool.name));
    // Montados pelo próprio MCP, não repassados da API: o ambiente vem da
    // identidade (só live ou sandbox passam na introspecção) e o tipo de
    // evento do painel ao vivo é calculado aqui.
    const computed = ui ? ["open_botozap.environment", "open_live_conversation.events[].kind", "open_review_panel.environment"] : [];
    expect(closed.sort()).toEqual(computed);
  });

  it("o erro estruturado do catálogo completo aceita outcome e retry novos", async () => {
    const server = await buildServer({ apiKey: "bz_live_valor_novo", baseUrl: "https://api.test/v1", fetch: async () => Response.json({}) }, fullAccessIdentity);
    const client = await connect(server);
    const tool = (await client.listTools()).tools.find((item) => item.name === "send_message")!;
    const error = tool.outputSchema!.properties!.error as Schema;
    expect(closedLists(error, "error")).toEqual([]);
    expect(error.properties.outcome.anyOf).toEqual([{ type: "string", enum: ["rejected", "accepted", "unknown"] }, { type: "string" }]);
  });
});

// --- Resposta: o valor novo passa, sem isError ------------------------------

const conversationWithNewValues = {
  id: CONVERSATION_ID,
  phone_number_id: PHONE_ID,
  phone_number_meta_id: "100000000000001",
  display_phone_number: "+55 11 99999-9999",
  contact_id: CONTACT_ID,
  contact: { name: "Contato Teste", phone: "+55 11 99999-9999", username: null },
  status: "archived",
  window_expires_at: null,
  entry_point: "instagram_ad",
  last_message: { id: MESSAGE_ID, wamid: null, direction: "system", type: "text", status: "sent", content: { body: "oi" }, event_at: AT, wa_timestamp: null, created_at: AT },
  last_message_at: AT,
  last_read_at: null,
  created_at: AT,
};

const ruleBase = {
  id: RULE_ID, account_id: CUSTOMER_ID, channel_account_id: ACCOUNT_ID, name: "Promo",
  keywords: ["promo"], excluded_keywords: [], story_contains: null, ref: null, ad_id: null,
  priority: 1, is_active: true, created_at: AT, updated_at: AT,
};

const cases: Array<{ name: string; tool: string; args: Record<string, unknown>; body: unknown; expected: unknown }> = [
  {
    name: "status, origem e direção da última mensagem novos na conversa",
    tool: "get_conversation",
    args: { id: CONVERSATION_ID },
    body: { data: conversationWithNewValues },
    expected: { data: { status: "archived", entry_point: "instagram_ad", last_message: { direction: "system" } } },
  },
  {
    name: "papel novo de membro",
    tool: "list_users",
    args: {},
    body: { data: [{ id: CUSTOMER_ID, user_id: CUSTOMER_ID, email: null, name: "Ana", role: "billing" }], meta: offsetMetaFixture },
    expected: { data: [{ role: "billing" }] },
  },
  {
    name: "situação, origem e dias novos na importação do histórico",
    tool: "get_phone_number_history_import",
    args: { id: PHONE_ID },
    body: { data: { phone_id: PHONE_ID, status: "paused_by_meta", window_days: 90, window_source: "partner", window_set_at: null, can_choose: false, default_window_days: 30, default_at: AT, deadline_at: AT, onboarded_at: AT } },
    expected: { data: { status: "paused_by_meta", window_days: 90, window_source: "partner" } },
  },
  {
    name: "formato e escopo de tipo novo na exportação",
    tool: "get_export",
    args: { id: RULE_ID },
    body: { data: { id: RULE_ID, status: "ready", format: "parquet", scope: { type: "channel", channel_account_id: ACCOUNT_ID }, requested_by: "Ana", requested_via: "api", created_at: AT, finished_at: null, expires_at: null, size_bytes: null, counts: null, error: null, download: null } },
    expected: { data: { format: "parquet", scope: { type: "channel" } } },
  },
  {
    name: "gatilho, ação e mensagem de tipo novo na regra de mensagem; campo novo fica de fora",
    tool: "list_message_rules",
    args: { channel_account_id: ACCOUNT_ID },
    body: {
      data: [{
        ...ruleBase,
        trigger: "comment_reply",
        actions: [
          { type: "webhook", url: "https://example.com/hook" },
          { type: "tags", add: ["vip"], color: "pink" },
          { type: "message", message: { type: "sticker", sticker_id: "s1" } },
        ],
      }],
      meta: offsetMetaFixture,
    },
    expected: { data: [{ trigger: "comment_reply", actions: [{ type: "webhook" }, { type: "tags", add: ["vip"] }, { type: "message", message: { type: "sticker" } }] }] },
  },
  {
    name: "item de menu de tipo novo e campo novo na pergunta do Instagram",
    tool: "get_instagram_messenger_profile",
    args: { channel_account_id: ACCOUNT_ID },
    body: { data: { channel_account_id: ACCOUNT_ID, config: { ice_breakers: [{ question: "Horário?", payload: "HORARIO", locale: "pt_BR" }], persistent_menu: [{ type: "phone_number", title: "Ligar", payload: "+5511999999999" }] }, revision: 1, sync_status: "synced", synced_at: null, last_error_code: null, updated_at: null } },
    expected: { data: { config: { ice_breakers: [{ question: "Horário?", payload: "HORARIO" }], persistent_menu: [{ type: "phone_number" }] } } },
  },
  {
    name: "código novo na falha de uma conexão do Sincronizar",
    tool: "sync_phone_numbers",
    args: {},
    body: { data: { connections: 2, synced: 1, failed: 1, updated: 0, failures: [{ waba_connection_id: RULE_ID, customer_id: CUSTOMER_ID, code: "meta_rate_limited", message: "A Meta limitou as chamadas." }] } },
    expected: { data: { failures: [{ code: "meta_rate_limited" }] } },
  },
];

describe("resposta com valor novo", () => {
  it.each(cases)("$name ($tool)", async ({ tool, args, body, expected }) => {
    const client = await connectReturning(body);
    const result = await client.callTool({ name: tool, arguments: args });
    expect(result.isError, JSON.stringify(result.content)).not.toBe(true);
    expect(result.structuredContent).toMatchObject(expected as Record<string, unknown>);
    expect(JSON.parse((result.content as Array<{ text: string }>)[0]!.text)).toEqual(result.structuredContent);
  });

  it("os campos fora do schema somem e o tipo novo chega só com type", async () => {
    const client = await connectReturning(cases[4]!.body);
    const result = await client.callTool({ name: "list_message_rules", arguments: { channel_account_id: ACCOUNT_ID } });
    const [rule] = (result.structuredContent as { data: Array<{ actions: unknown[] }> }).data;
    expect(rule!.actions).toEqual([{ type: "webhook" }, { type: "tags", add: ["vip"] }, { type: "message", message: { type: "sticker" } }]);
  });

  it("um tipo conhecido fora do formato continua recusado", async () => {
    const client = await connectReturning({ data: [{ ...ruleBase, trigger: "keyword", actions: [{ type: "tags", add: "vip" }] }], meta: offsetMetaFixture });
    const result = await client.callTool({ name: "list_message_rules", arguments: { channel_account_id: ACCOUNT_ID } });
    expect(result.isError).toBe(true);
    expect((result.structuredContent as { error: { code: string } }).error.code).toBe("tool_error");
  });
});

// --- Perfil assistant: o erro revisado não ganha valor que ele não anuncia --

describe("erro estruturado por perfil", () => {
  const clientId = "e948ea06-d925-41b6-980c-d7ea3538a4ac";
  const oauth: ApiIdentity = {
    ...fullAccessIdentity, auth_type: "oauth", client_id: clientId, user_id: "operator", grant_id: "grant",
    allowed_routes: [...(getToolPolicy("get_message").requiredRoutes ?? [])],
  };

  /** Ferramenta de teste (nome de uma do perfil assistant) que falha com outcome e retry novos. */
  async function failingTool(identity: ApiIdentity) {
    process.env.BOTOZAP_MCP_OAUTH_CLIENT_PROFILES = `${clientId}:assistant`;
    try {
      const server = new McpServer({ name: "valor-novo", version: "1" });
      const sdk = createClient({ apiKey: "bz_live_valor_novo", baseUrl: "https://api.test/v1", fetch: async () => Response.json({}) });
      const register = createRegister(server, sdk, "bz_live_valor_novo", identity);
      register("get_message", "teste", { id: z.string() }, z.object({ data: z.object({ id: z.string() }) }), async () => {
        throw new BotoZapError("send_failed", "Falhou.", 409, {}, { outcome: "partially_sent" as never, retry: "after_review" as never, metaCode: 131026 });
      });
      const client = await connect(server);
      await client.listTools(); // o cliente passa a validar o erro estruturado contra o anúncio
      return client.callTool({ name: "get_message", arguments: { id: "x" } });
    } finally {
      delete process.env.BOTOZAP_MCP_OAUTH_CLIENT_PROFILES;
    }
  }

  it("catálogo completo repassa outcome, retry e meta_code", async () => {
    const result = await failingTool(fullAccessIdentity);
    expect(result.isError).toBe(true);
    expect(result.structuredContent).toEqual({ error: { code: "send_failed", message: "Falhou.", status: 409, outcome: "partially_sent", retry: "after_review", meta_code: 131026 } });
  });

  it("perfil assistant deixa de fora o que o erro revisado não lista; o texto leva tudo", async () => {
    const result = await failingTool(oauth);
    expect(result.isError).toBe(true);
    expect(result.structuredContent).toEqual({ error: { code: "send_failed", message: "Falhou.", status: 409 } });
    expect((result.content as Array<{ text: string }>)[0]!.text).toContain("Resultado: partially_sent.");
  });
});
