/**
 * Formulário nativo do host (`openai/elicitation/create`): o que vai no fio e o
 * que a resposta pode trazer. A resposta vem do host e é limitada pelo
 * formulário pedido, nos campos e no tamanho de cada texto.
 */
import { afterEach, expect, it, vi } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { JSONRPCMessage } from "@modelcontextprotocol/sdk/types.js";
import { buildServer } from "../src/server.js";
import { fullAccessIdentity } from "./helpers/identity.js";
import { validadorSobDemanda } from "./helpers/validador-sob-demanda.js";

const TEMPLATE = {
  id: "tpl_1", name: "aviso", status: "APPROVED", category: "UTILITY", language: "pt_BR",
  components: [{ type: "HEADER", format: "TEXT", text: "Oi {{1}}" }, { type: "BODY", text: "Pedido {{1}}" }],
};
const VARIABLES = { header_1: "Marina", body_1: "40 lembranças" };
const REVISED = { header_1: "Marina S.", body_1: "41 lembranças" };
const MAX_HEADER = 60;
const MAX_BODY = 4096;

const clients: Client[] = [];
afterEach(async () => { await Promise.allSettled(clients.splice(0).map((client) => client.close())); });

/** Chama a revisão com um host que responde `answer`; devolve o resultado e as mensagens que o servidor enviou. */
async function review(answer: unknown, form: unknown = {}, variables: Record<string, string> = VARIABLES) {
  const server = await buildServer({
    apiKey: "bz_live_test", baseUrl: "https://api.test/v1", uiEnabled: true,
    fetch: vi.fn(async () => Response.json({ data: TEMPLATE })),
  }, fullAccessIdentity);
  const client = new Client({ name: "elicitation", version: "1" }, {
    capabilities: { extensions: {
      "io.modelcontextprotocol/ui": { mimeTypes: ["text/html;profile=mcp-app"] },
      "openai/elicitation": { form },
    } } as never,
    jsonSchemaValidator: validadorSobDemanda(),
  });
  client.fallbackRequestHandler = async () => answer as never;
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const sent: JSONRPCMessage[] = [];
  const send = serverSide.send.bind(serverSide);
  serverSide.send = (message, options) => { sent.push(message); return send(message, options); };
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  clients.push(client);
  const result = await client.callTool({
    name: "review_template_variables", arguments: { template_id: TEMPLATE.id, variables },
  });
  const requests = sent.filter((message) => "method" in message && message.method === "openai/elicitation/create");
  return { result, requests, text: JSON.stringify(result.content) };
}

it("o pedido vai no fio byte a byte no formato da extensão", async () => {
  const { requests } = await review({ action: "decline" }, {}, { header_1: "Marina" });
  expect(requests).toHaveLength(1);
  expect(JSON.stringify((requests[0] as { params: unknown }).params)).toBe(
    '{"mode":"form","message":"Revise os valores que o cliente verá no template aprovado.","requestedSchema":' +
    '{"type":"object","required":["header_1","body_1"],"properties":{' +
    '"header_1":{"type":"string","title":"header · 1","minLength":1,"maxLength":60,"x-openai-suggestions":[{"const":"Marina","title":"Marina"}]},' +
    '"body_1":{"type":"string","title":"body · 1","minLength":1,"maxLength":4096}}}}',
  );
});

it("aceite devolve os valores revisados; recusa e cancelamento mantêm os sugeridos", async () => {
  expect((await review({ action: "accept", content: REVISED })).result.structuredContent)
    .toEqual({ supported: true, action: "accept", variables: REVISED });
  for (const action of ["decline", "cancel"]) {
    expect((await review({ action, content: {} })).result.structuredContent)
      .toEqual({ supported: true, action, variables: VARIABLES });
  }
});

it("o teto do texto conta caracteres Unicode, como o maxLength anunciado", async () => {
  const content = { header_1: "😀".repeat(MAX_HEADER), body_1: "a".repeat(MAX_BODY) };
  expect((await review({ action: "accept", content })).result.structuredContent).toMatchObject({ variables: content });
});

it.each([
  ["texto acima do teto", { ...REVISED, header_1: "a".repeat(MAX_HEADER + 1) }],
  ["emojis acima do teto", { ...REVISED, header_1: "😀".repeat(MAX_HEADER + 1) }],
  ["texto enorme", { ...REVISED, body_1: "a".repeat(1_000_000) }],
  ["texto vazio", { ...REVISED, body_1: "" }],
  ["campo ausente", { header_1: "Marina" }],
  ["lista enorme no lugar do texto", { ...REVISED, body_1: Array.from({ length: 100_000 }, () => 0) }],
  ["lista enorme no lugar do conteúdo", Array.from({ length: 100_000 }, () => 0)],
  ["sem conteúdo", undefined],
])("recusa com erro pequeno: %s", async (_caso, content) => {
  const { result, text } = await review({ action: "accept", content });
  expect(result.isError).toBe(true);
  expect(text.length).toBeLessThan(1_000);
});

it("ignora campos que o formulário não pediu, sem validar um a um", async () => {
  const extras = Object.fromEntries(Array.from({ length: 100_000 }, (_, i) => [`extra_${i}`, 0]));
  const { result } = await review({ action: "accept", content: { ...extras, ...REVISED } });
  expect(result.structuredContent).toEqual({ supported: true, action: "accept", variables: REVISED });
});

it("recusa ação desconhecida e host que anuncia o formulário fora do formato", async () => {
  expect((await review({ action: "outra" })).result.isError).toBe(true);
  const { result, requests } = await review({ action: "accept", content: REVISED }, true);
  expect(result.isError).toBe(true);
  expect(requests).toHaveLength(0);
});
