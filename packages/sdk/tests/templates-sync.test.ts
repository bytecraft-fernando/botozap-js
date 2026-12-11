/**
 * `templates.sync()`, o Sincronizar da tela de Templates (botozap#408). A Meta
 * que recusa a autorização (190) ou não deixa mais ler a conta (100/33 ou 404)
 * vira 409 `reconnect_required`; outra falha dela, 502 `meta_error`. As duas
 * chegam como `BotoZapError` com o código e o status da API.
 */
import { describe, expect, it, vi } from "vitest";
import { BotoZap, BotoZapError } from "../src/index.js";

const RESULT = { connections: 1, synced: 6, removed: 0, skipped_without_token: 0, automations_outdated: false };

function setup(response: () => Response) {
  const fetch = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => response());
  const client = new BotoZap({ apiKey: "bz_live_secret_for_test", baseUrl: "https://example.test/v1", fetch });
  return { client, fetch };
}

describe("templates.sync", () => {
  it("faz POST em /templates/sync com o customer_id e devolve o resultado", async () => {
    const { client, fetch } = setup(() => Response.json({ data: RESULT }));
    await expect(client.templates.sync({ customer_id: "c" })).resolves.toEqual(RESULT);
    const [url, init] = fetch.mock.calls[0]!;
    expect(String(url)).toBe("https://example.test/v1/templates/sync");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({ customer_id: "c" });
  });

  it.each([
    [409, "reconnect_required"],
    [502, "meta_error"],
  ])("recusa da Meta: %i %s vira BotoZapError", async (status, code) => {
    const { client } = setup(() => Response.json({ error: { code, message: "recusa" } }, { status }));
    const error = await client.templates.sync().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BotoZapError);
    expect(error).toMatchObject({ code, status });
  });
});
