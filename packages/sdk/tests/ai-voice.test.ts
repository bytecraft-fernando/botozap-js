import { expect, it, vi } from "vitest";
import { AI_OPERATIONS, AI_VOICE_MODELS, BotoZap } from "../src/index.js";

/** A voz das respostas (#2101) no SDK: as rotas, onde vai o Cliente e a recusa local do modelo fora da lista. */
const customer = "11111111-1111-4111-8111-111111111111";
function client(handler: (url: string, init?: RequestInit) => Response) {
  const fetch = vi.fn<typeof globalThis.fetch>(async (target, init) => handler(String(target), init));
  return { fetch, c: new BotoZap({ apiKey: "bz_live_fake", baseUrl: "https://example.test/v1", fetch }) };
}
const json = (init?: RequestInit) => JSON.parse(String(init?.body));
const settings = { customer_id: customer, provider: "elevenlabs", model: "eleven_flash_v2_5", last4: "9f3c", revision: "4", validation_status: "valid", validated_at: null, last_error: null, last_error_message: null, updated_at: "2026-12-11T13:00:00.000Z" };

it("lê, grava, troca o modelo, valida de novo, lista as vozes e remove pelas rotas /ai/voice", async () => {
  const { c, fetch } = client((url, init) =>
    init?.method === "DELETE" ? new Response(null, { status: 204 }) : Response.json({ data: url.includes("/voices") ? [{ voice_id: "v1", name: "Lívia", category: "premade", preview_url: null }] : settings }),
  );
  await expect(c.ai.voice.get({ customer_id: customer })).resolves.toMatchObject({ last4: "9f3c" });
  await c.ai.voice.saveKey({ customer_id: customer, key: "sk_chave_da_elevenlabs" });
  await c.ai.voice.setModel({ customer_id: customer, model: "eleven_v4" });
  await c.ai.voice.revalidate({ customer_id: customer });
  await expect(c.ai.voice.voices({ customer_id: customer })).resolves.toEqual([{ voice_id: "v1", name: "Lívia", category: "premade", preview_url: null }]);
  await c.ai.voice.remove({ customer_id: customer });
  const calls = fetch.mock.calls.map(([u, i]) => `${i?.method} ${new URL(String(u)).pathname}`);
  expect(calls).toEqual(["GET /v1/ai/voice", "PUT /v1/ai/voice", "PATCH /v1/ai/voice", "POST /v1/ai/voice/revalidate", "GET /v1/ai/voice/voices", "DELETE /v1/ai/voice"]);
  expect(new URL(String(fetch.mock.calls[0]![0])).searchParams.get("customer_id")).toBe(customer);
  expect(json(fetch.mock.calls[1]![1])).toEqual({ customer_id: customer, key: "sk_chave_da_elevenlabs" });
  expect(json(fetch.mock.calls[2]![1])).toEqual({ customer_id: customer, model: "eleven_v4" });
  expect(json(fetch.mock.calls[3]![1])).toEqual({ customer_id: customer });
  expect(new URL(String(fetch.mock.calls[4]![0])).searchParams.get("customer_id")).toBe(customer);
  expect(json(fetch.mock.calls[5]![1])).toEqual({ customer_id: customer });
});

it("sem configuração, get volta null; a chave e o modelo ficam na tabela de operações", async () => {
  const { c } = client(() => Response.json({ data: null }));
  await expect(c.ai.voice.get({ customer_id: customer })).resolves.toBeNull();
  const voice = AI_OPERATIONS.filter((o) => o.group === "voice");
  expect(voice.map((o) => o.name)).toEqual(["get", "saveKey", "setModel", "revalidate", "remove", "voices"]);
  expect(voice.find((o) => o.name === "saveKey")!.fields.key!.type).toBe("secret");
  expect(voice.find((o) => o.name === "setModel")!.fields.model!.type).toBe("voiceModel");
  expect(AI_VOICE_MODELS).toEqual(["eleven_flash_v2_5", "eleven_multilingual_v2", "eleven_v4_turbo", "eleven_v4"]);
});
