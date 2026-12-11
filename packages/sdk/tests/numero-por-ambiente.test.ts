/**
 * `/v1/phone_numbers/{id}` por ambiente (botozap#847). A chave sandbox lê o
 * número do sandbox em `phoneNumbers.get`; o número do outro ambiente responde
 * 404 `not_found`. As configurações do número, as conversas antigas, a
 * reinscrição, a saúde, o rótulo e a remoção recusam a chave sandbox com 403
 * `sandbox_forbidden`, e o número do sandbox, com a chave de produção, com 404
 * `not_found` (antes, 409 `sandbox_not_supported`; no rótulo e na remoção, 200
 * e 204).
 */
import { describe, expect, it, vi } from "vitest";
import { BotoZap, BotoZapError, type PhoneNumber } from "../src/index.js";

const PHONE = "c0000000-0000-4000-8000-0000000000b1";
const sandboxPhone: PhoneNumber = {
  id: PHONE,
  phone_number_id: "1001",
  display_phone_number: "+55 00 00000-0000",
  verified_name: "Sandbox",
  label: null,
  quality_rating: "GREEN",
  type: null,
  waba_connection_id: "c0000000-0000-4000-8000-0000000000b2",
  customer_id: null,
  waba_id: null,
  connection_status: "active",
  token_status: null,
  created_at: "2026-12-10T12:00:00.000Z",
};

function setup(apiKey: string, response: () => Response) {
  const fetch = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => response());
  const client = new BotoZap({ apiKey, baseUrl: "https://example.test/v1", fetch });
  const call = () => ({
    url: String(fetch.mock.calls[0]?.[0]),
    method: (fetch.mock.calls[0]?.[1] as RequestInit | undefined)?.method,
  });
  return { client, call };
}

const refusal = (status: number, code: string) => () =>
  Response.json({ error: { code, message: "recusa" } }, { status });

describe("phoneNumbers.get com a chave sandbox", () => {
  it("faz GET no número e devolve o número do sandbox", async () => {
    const { client, call } = setup("bz_sandbox_secret_for_test", () => Response.json({ data: sandboxPhone }));
    await expect(client.phoneNumbers.get(PHONE)).resolves.toEqual(sandboxPhone);
    expect(call()).toEqual({ url: `https://example.test/v1/phone_numbers/${PHONE}`, method: "GET" });
  });

  it("número do outro ambiente: 404 not_found vira BotoZapError", async () => {
    const { client } = setup("bz_sandbox_secret_for_test", refusal(404, "not_found"));
    const error = await client.phoneNumbers.get("1002").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BotoZapError);
    expect(error).toMatchObject({ code: "not_found", status: 404 });
  });
});

describe("rotas do número fora do sandbox", () => {
  const calls: Array<[string, (client: BotoZap) => Promise<unknown>]> = [
    ["getProfile", (client) => client.phoneNumbers.getProfile(PHONE)],
    ["getHistoryImport", (client) => client.phoneNumbers.getHistoryImport(PHONE)],
    ["resubscribeWebhooks", (client) => client.phoneNumbers.resubscribeWebhooks(PHONE)],
    ["health", (client) => client.phoneNumbers.health(PHONE)],
    ["update", (client) => client.phoneNumbers.update(PHONE, { label: "Loja" })],
    ["delete", (client) => client.phoneNumbers.delete(PHONE)],
  ];

  it.each(calls)("%s: o número do sandbox, com a chave de produção, é 404 not_found", async (_name, run) => {
    const { client } = setup("bz_live_secret_for_test", refusal(404, "not_found"));
    const error = await run(client).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BotoZapError);
    expect(error).toMatchObject({ code: "not_found", status: 404 });
  });

  it.each(calls)("%s: a chave sandbox recebe 403 sandbox_forbidden", async (_name, run) => {
    const { client } = setup("bz_sandbox_secret_for_test", refusal(403, "sandbox_forbidden"));
    const error = await run(client).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BotoZapError);
    expect(error).toMatchObject({ code: "sandbox_forbidden", status: 403 });
  });
});
