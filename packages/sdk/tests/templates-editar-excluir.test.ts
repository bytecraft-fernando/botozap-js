/**
 * `templates.update()` com `components` e `templates.delete()`: as recusas da
 * Meta (botozap#2075). O número que perdeu o acesso responde 409
 * `reconnect_required`; o template que saiu da Meta, 404 `not_found`; outra
 * recusa, 502 `meta_error`, e o código do erro da Meta, quando ela informa, vem
 * no texto da mensagem. As três chegam como `BotoZapError` com o código e o
 * status da API.
 */
import { describe, expect, it, vi } from "vitest";
import { BotoZap, BotoZapError } from "../src/index.js";

const ID = "d1000000-0000-4000-8000-0000000000d1";
const COMPONENTS = [{ type: "BODY", text: "Oi!" }];

function setup(response: () => Response) {
  const fetch = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => response());
  const client = new BotoZap({ apiKey: "bz_live_secret_for_test", baseUrl: "https://example.test/v1", fetch });
  return { client, fetch };
}

const CHAMADAS = {
  update: (client: BotoZap) => client.templates.update(ID, { components: COMPONENTS }),
  delete: (client: BotoZap) => client.templates.delete(ID),
};

describe("templates.update e templates.delete: recusas da Meta", () => {
  it.each([
    ["update", 409, "reconnect_required"],
    ["update", 404, "not_found"],
    ["update", 502, "meta_error"],
    ["delete", 409, "reconnect_required"],
    ["delete", 404, "not_found"],
    ["delete", 502, "meta_error"],
  ] as const)("%s: o %i %s vira BotoZapError", async (method, status, code) => {
    const { client, fetch } = setup(() => Response.json({ error: { code, message: "recusa" } }, { status }));
    const error = await CHAMADAS[method](client).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BotoZapError);
    expect(error).toMatchObject({ code, status });
    const [url, init] = fetch.mock.calls[0]!;
    expect(String(url)).toBe(`https://example.test/v1/templates/${ID}`);
    expect(init?.method).toBe(method === "update" ? "PATCH" : "DELETE");
  });

  it("o 502 meta_error chega com a mensagem da API, onde vem o código do erro da Meta", async () => {
    const message = "A Meta recusou a mudança (erro 100).";
    const { client } = setup(() => Response.json({ error: { code: "meta_error", message } }, { status: 502 }));
    const error = (await client.templates.delete(ID).catch((e: unknown) => e)) as BotoZapError;
    expect(error).toMatchObject({ code: "meta_error", status: 502, message });
  });
});
