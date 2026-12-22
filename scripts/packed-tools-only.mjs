import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AI_OPERATIONS } from "@botozap/sdk";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import {
  getDefaultEnvironment,
  StdioClientTransport,
} from "@modelcontextprotocol/sdk/client/stdio.js";

const API_KEY = "bz_live_packed_tools_only";
const requests = [];
/**
 * A base do MCP publicado (packages/mcp/tests/fixtures/mcp-publicado.json),
 * copiada para o consumidor. O tarball sobe com a credencial do catálogo
 * `completo` da base (chave de produção, sem telas) e os mesmos escopos.
 */
const baseline = JSON.parse(readFileSync(new URL("./mcp-publicado.json", import.meta.url), "utf8"));
const credencial = baseline.perfis.completo.identidade;

const api = createServer((request, response) => {
  const url = new URL(request.url ?? "/", "http://127.0.0.1");
  requests.push({
    authorization: request.headers.authorization,
    pathname: url.pathname,
  });

  if (request.method === "GET" && url.pathname === "/me") {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ data: {
      account_id: credencial.account_id,
      environment: credencial.environment,
      scopes: credencial.scopes,
    } }));
    return;
  }
  if (request.method === "GET" && url.pathname === "/ai/agents") {
    assert.equal(url.searchParams.get("customer_id"), "11111111-1111-4111-8111-111111111111");
    response.writeHead(200,{"content-type":"application/json"});
    response.end(JSON.stringify({data:[],meta:{page:1,per_page:20,total_count:0,total_pages:0}}));return;
  }
  if (request.method === "GET" && url.pathname === "/messages") {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(
      JSON.stringify({
        data: [],
        paging: {
          cursors: { before: null, after: null },
          next: null,
          previous: null,
        },
      }),
    );
    return;
  }

  response.writeHead(404, { "content-type": "application/json" });
  response.end(
    JSON.stringify({
      error: { code: "not_found", message: "fixture sem esta rota" },
    }),
  );
});

await new Promise((resolve, reject) => {
  api.once("error", reject);
  api.listen(0, "127.0.0.1", resolve);
});

const address = api.address();
assert(address && typeof address !== "string", "fixture HTTP sem porta");

const consumerRoot = path.dirname(fileURLToPath(import.meta.url));
const serverCommand = path.join(consumerRoot, "node_modules/.bin/botozap-mcp");
const transport = new StdioClientTransport({
  command: serverCommand,
  args: [],
  env: {
    ...getDefaultEnvironment(),
    BOTOZAP_MCP_UI_ENABLED: "false",
    OAUTH_ENABLED: "false",
    BOTOZAP_API_KEY: API_KEY,
    BOTOZAP_API_URL: `http://127.0.0.1:${address.port}`,
  },
  stderr: "pipe",
});
const client = new Client({ name: "packed-tools-only", version: "0.0.0" });
const watchdog = setTimeout(() => {
  process.stderr.write("clean tarball tools-only: timeout após 30s\n");
  process.exit(1);
}, 30_000);

try {
  await client.connect(transport);

  const tools = await client.listTools();
  const publicadas = baseline.tools.filter((tool) => tool.perfis.includes("completo"));
  const oldNames = new Set(publicadas.map((tool) => tool.name));
  const currentNames = new Set(tools.tools.map((tool) => tool.name));
  const added = [...currentNames].filter(name => !oldNames.has(name)).sort();
  const removed = [...oldNames].filter(name => !currentNames.has(name)).sort();
  process.stdout.write(
    `packed tools vs ${baseline.provenance.version} (completo): ${JSON.stringify({ added, removed })}\n`,
  );
  // As ferramentas novas desde a versão publicada da base; quando a base sobe, a lista recomeça.
  assert.deepEqual(added, [
    "ai_credit_check_topup",
    "ai_credit_create_topup",
    "ai_credit_entries",
    "ai_credit_get",
    "ai_credit_get_topup",
    "ai_credit_get_topup_pix",
    "ai_credit_list_topups",
    "check_email_domain",
    "connect_email_domain",
    "control_email_campaign",
    "create_email_campaign",
    "delete_email_campaign",
    "disconnect_email_domain",
    "duplicate_email_campaign",
    "get_email_campaign",
    "get_email_domain",
    "import_demands",
    "import_opportunities",
    "list_email_campaign_recipients",
    "list_email_campaigns",
    "schedule_email_campaign",
    "test_email_campaign",
    "update_email_campaign",
  ]);
  assert.deepEqual(removed, []);
  assert.equal(tools.tools.length, oldNames.size + added.length);
  const soComTelas = baseline.tools
    .filter((tool) => tool.perfis.includes("completo_com_telas") && !tool.perfis.includes("completo"))
    .map((tool) => tool.name);
  assert(soComTelas.length > 0, "a base não tem ferramenta só de tela");
  for (const name of ["open_review_panel", "stage_review_reply", ...soComTelas]) {
    assert(!currentNames.has(name), `UI tool exposed with UI disabled: ${name}`);
  }
  const resources = await client.listResources();
  assert(resources.resources.every(resource => !resource.uri.startsWith("ui://")), "UI resource exposed with UI disabled");
  const snake=(s)=>s.replace(/[A-Z]/g,c=>`_${c.toLowerCase()}`);
  for(const op of AI_OPERATIONS) assert(tools.tools.some(t=>t.name===`ai_${snake(op.group)}_${snake(op.name)}`));
  for (const name of [
    "prepare_send_intent",
    "get_profile",
    "get_inbox_tools",
    "list_saved_replies",
    "list_opportunities",
    "list_radar",
    "list_journeys",
    "list_appointments",
    "list_calendar_connections",
    "ai_agents_list",
    "ai_agents_preview",
    "ai_providers_models",
    "ai_followups_resolve_effect",
    "ai_eligibility_save_channel",
    "ai_commercial_proposals_decide",
    "ai_inferences_list",
    "control_conversation_agent",
  ]) {
    assert.ok(
      tools.tools.some((tool) => tool.name === name),
      `missing packed tool: ${name}`,
    );
  }
  assert(
    tools.tools.every((tool) => tool.outputSchema),
    "tool sem outputSchema",
  );
  assert(tools.tools.every((tool) =>
    ["readOnlyHint", "destructiveHint", "openWorldHint"].every((name) =>
      typeof tool.annotations?.[name] === "boolean")), "tool sem anotação explícita");
  assert.equal(client.getServerCapabilities()?.resources?.subscribe, true);
  const templates = await client.listResourceTemplates();
  assert(
    templates.resourceTemplates.some(
      (item) => item.uriTemplate === "botozap://events{?after,limit}",
    ),
  );
  assert(templates.resourceTemplates.every(resource => !resource.uriTemplate.startsWith("ui://")), "UI resource template exposed with UI disabled");
  const toolNames = new Set(tools.tools.map((tool) => tool.name));
  assert(toolNames.has("list_messages"));
  assert(toolNames.has("send_message"));
  assert(toolNames.has("reply_to_conversation"));
  assert(toolNames.has("send_media_message"));
  assert.equal(
    requests.length,
    1,
    "descoberta deve consultar apenas /me, sem I/O de Eventos",
  );

  assert.equal(requests[0].pathname, "/me");

  const result = await client.callTool({
    name: "list_messages",
    arguments: { limit: 1 },
  });
  assert.notEqual(result.isError, true);

  const expected = {
    data: [],
    paging: {
      cursors: { before: null, after: null },
      next: null,
      previous: null,
    },
  };
  assert.deepEqual(result.structuredContent, expected);

  const firstContent = result.content[0];
  assert(firstContent && firstContent.type === "text");
  assert.deepEqual(JSON.parse(firstContent.text), expected);
  assert.deepEqual(requests, [
    { authorization: `Bearer ${API_KEY}`, pathname: "/me" },
    { authorization: `Bearer ${API_KEY}`, pathname: "/messages" },
  ]);

  const aiResult=await client.callTool({name:"ai_agents_list",arguments:{customer_id:"11111111-1111-4111-8111-111111111111"}});
  assert.notEqual(aiResult.isError,true);
  assert.deepEqual(aiResult.structuredContent,{data:[],meta:{page:1,per_page:20,total_count:0,total_pages:0}});
  // Marca do ensaio: o scripts/ensaio-publicacao.sh conta as linhas com "clean tarball tools-only: ok"
  // para saber que este passo conferiu. Quem mudar a frase muda também a linha dela no MARCAS de lá.
  process.stdout.write(`clean tarball tools-only: ok (${AI_OPERATIONS.length} AI routes discovered)\n`);
} finally {
  await client.close().catch(() => {});
  await new Promise((resolve, reject) => {
    api.close((error) => (error ? reject(error) : resolve()));
  });
  clearTimeout(watchdog);
}
