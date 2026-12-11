import { afterEach, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { buildServer } from "../src/server.js";
import { fullAccessIdentity } from "./helpers/identity.js";
import { validadorSobDemanda } from "./helpers/validador-sob-demanda.js";

/** A voz das respostas (#2101) no MCP: as dicas de cada ferramenta, que são contrato na 1.x. */
const clients: Client[] = [];
afterEach(async () => {
  await Promise.all(clients.splice(0).map((c) => c.close()));
});

it("cada ferramenta da voz diz o que faz: ler, chamar a ElevenLabs, trocar a chave guardada", async () => {
  const server = await buildServer({ apiKey: "bz_live_fake", baseUrl: "https://example.test/v1", fetch: async () => Response.json({ data: null }) }, fullAccessIdentity);
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "ai-voice-test", version: "1" }, { jsonSchemaValidator: validadorSobDemanda() });
  clients.push(client);
  await Promise.all([server.connect(a), client.connect(b)]);
  const tools = new Map((await client.listTools()).tools.map((t) => [t.name, t.annotations]));
  expect(tools.get("ai_voice_get")).toMatchObject({ readOnlyHint: true, openWorldHint: false });
  expect(tools.get("ai_voice_voices")).toMatchObject({ readOnlyHint: true, openWorldHint: true });
  // Grava a chave nova no lugar da anterior e a valida na ElevenLabs; repetir volta a validação a pendente.
  expect(tools.get("ai_voice_save_key")).toMatchObject({ readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true });
  expect(tools.get("ai_voice_set_model")).toMatchObject({ readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false });
  expect(tools.get("ai_voice_remove")).toMatchObject({ readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false });
  expect(tools.get("ai_voice_revalidate")).toMatchObject({ readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true });
});

it("o rascunho do agente aceita a resposta em áudio e recusa voz fora do formato da ElevenLabs", async () => {
  const id = "11111111-1111-4111-8111-111111111111";
  const bodies: unknown[] = [];
  const fetch = async (_url: string | URL | Request, init?: RequestInit) => {
    bodies.push(JSON.parse(String(init?.body)));
    return Response.json({ data: { id, revision: "2" } });
  };
  const server = await buildServer({ apiKey: "bz_live_fake", baseUrl: "https://example.test/v1", fetch }, fullAccessIdentity);
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "ai-voice-test", version: "1" }, { jsonSchemaValidator: validadorSobDemanda() });
  clients.push(client);
  await Promise.all([server.connect(a), client.connect(b)]);
  const rascunho = (voice_reply: unknown) => client.callTool({ name: "ai_agents_save_draft", arguments: { customer_id: id, id, name: "Mari", expected_revision: "1", config: { system_prompt: "Atenda a loja.", voice_reply } } });
  const config = { mode: "when_audio", voice_id: "21m00Tcm4TlvDq8ikWAM", voice_name: "Rachel" };
  expect((await rascunho(config)).isError).not.toBe(true);
  expect(bodies).toEqual([expect.objectContaining({ config: { system_prompt: "Atenda a loja.", voice_reply: config } })]);
  for (const errado of [{ mode: "sometimes" }, { mode: "always", voice_id: "voz com espaço" }, { mode: "always", pitch: 2 }]) {
    expect((await rascunho(errado)).isError, JSON.stringify(errado)).toBe(true);
  }
  expect(bodies).toHaveLength(1);
});
