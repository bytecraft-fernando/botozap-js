/**
 * `phoneNumbers.sync()`: o Sincronizar da tela de Canais pela API
 * (`POST /v1/phone_numbers/sync`).
 */
import { describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  BotoZap,
  BotoZapError,
  type PhoneNumberSyncFailure,
  type PhoneNumberSyncResult,
  type SyncPhoneNumbersParams,
} from "../src/index.js";

const CUSTOMER = "c1000000-0000-4000-8000-0000000000c1";
const CONNECTION = "c2000000-0000-4000-8000-0000000000c2";
const RESULT: PhoneNumberSyncResult = { connections: 2, synced: 2, failed: 0, updated: 3, failures: [] };
const FAILURE: PhoneNumberSyncFailure = {
  waba_connection_id: CONNECTION,
  customer_id: CUSTOMER,
  code: "reconnect_required",
  message: "O BotoZap não tem mais acesso aos números na Meta. Reconecte em Canais.",
};
const PARTIAL: PhoneNumberSyncResult = { connections: 2, synced: 1, failed: 1, updated: 1, failures: [FAILURE] };

function setup(response: () => Response) {
  const fetch = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => response());
  const client = new BotoZap({ apiKey: "bz_live_secret_for_test", baseUrl: "https://example.test/v1", fetch });
  const call = (i = 0) => {
    const init = fetch.mock.calls[i]?.[1] as RequestInit | undefined;
    return {
      url: fetch.mock.calls[i]?.[0] as string,
      method: init?.method,
      body: init?.body === undefined ? undefined : JSON.parse(String(init.body)),
    };
  };
  return { client, call };
}

describe("phoneNumbers.sync", () => {
  it("sem argumento faz POST em /phone_numbers/sync com a conta toda e devolve o resumo", async () => {
    const { client, call } = setup(() => Response.json({ data: RESULT }));
    expect(await client.phoneNumbers.sync()).toEqual(RESULT);
    expect(call()).toEqual({ url: "https://example.test/v1/phone_numbers/sync", method: "POST", body: {} });
  });

  it("com customer_id, só as conexões do Cliente", async () => {
    const { client, call } = setup(() => Response.json({ data: RESULT }));
    await client.phoneNumbers.sync({ customer_id: CUSTOMER });
    expect(call().body).toEqual({ customer_id: CUSTOMER });
    expectTypeOf<SyncPhoneNumbersParams>().toEqualTypeOf<{ customer_id?: string }>();
  });

  // Resposta parcial (botozap#2173): continua 200, e failures diz qual conexão falhou e por quê.
  it("resposta parcial: failures traz a conexão, o Cliente, o código e a mensagem", async () => {
    const { client } = setup(() => Response.json({ data: PARTIAL }));
    const result = await client.phoneNumbers.sync();
    expect(result).toEqual(PARTIAL);
    expect(result.failed).toBe(result.failures.length);
    expectTypeOf(result.failures).toEqualTypeOf<PhoneNumberSyncFailure[]>();
  });

  it("o code da falha é a lista conhecida aberta: um código novo da API não quebra a compilação", async () => {
    const novo = { ...FAILURE, code: "meta_rate_limited" };
    const { client } = setup(() => Response.json({ data: { ...PARTIAL, failures: [novo] } }));
    const [failure] = (await client.phoneNumbers.sync()).failures;
    expect(failure?.code).toBe("meta_rate_limited");
    expectTypeOf<PhoneNumberSyncFailure["code"]>().toEqualTypeOf<"reconnect_required" | "meta_error" | (string & {})>();
    expectTypeOf<PhoneNumberSyncFailure>().toEqualTypeOf<{
      waba_connection_id: string;
      customer_id: string;
      code: "reconnect_required" | "meta_error" | (string & {});
      message: string;
    }>();
  });

  // Todas as falhas por acesso (sem autorização, 190, 100/33 ou 404): 409; alguma por outro erro da Meta: 502 (botozap#2075).
  it.each([
    [409, "reconnect_required"],
    [502, "meta_error"],
  ])("nenhuma conexão sincronizou: o %i %s chega como BotoZapError", async (status, code) => {
    const { client } = setup(() => Response.json({ error: { code, message: "recusa" } }, { status }));
    const error = await client.phoneNumbers.sync().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BotoZapError);
    expect((error as BotoZapError).status).toBe(status);
    expect((error as BotoZapError).code).toBe(code);
  });
});
