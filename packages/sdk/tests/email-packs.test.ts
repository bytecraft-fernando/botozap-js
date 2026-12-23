/** Os pacotes de e-mails (`/v1/customers/{id}/email_packs`): cada método na sua rota, com o seu corpo. */
import { expect, it, vi } from "vitest";
import { BotoZap } from "../src/index.js";

const ID = "ba000000-0000-4000-8000-0000000000c1";
const CUSTOMER = "c1000000-0000-4000-8000-0000000000c1";
type Packs = BotoZap["emailPacks"];

function setup(response: () => Response) {
  const fetch = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => response());
  return { fetch, emailPacks: new BotoZap({ apiKey: "bz_live_secret_for_test", baseUrl: "https://example.test/v1", fetch }).emailPacks };
}

it.each<[string, (r: Packs) => Promise<unknown>, unknown[]]>([
  ["list", (r) => r.list(CUSTOMER), ["GET", `/v1/customers/${CUSTOMER}/email_packs`, undefined]],
  ["create", (r) => r.create(CUSTOMER), ["POST", `/v1/customers/${CUSTOMER}/email_packs`, {}]],
  ["create com quem paga", (r) => r.create(CUSTOMER, { cpf_cnpj: "1", email: "a@b.c" }), ["POST", `/v1/customers/${CUSTOMER}/email_packs`, { cpf_cnpj: "1", email: "a@b.c" }]],
  ["get", (r) => r.get(ID), ["GET", `/v1/email_packs/${ID}`, undefined]],
  ["getPix", (r) => r.getPix(ID), ["GET", `/v1/email_packs/${ID}/pix`, undefined]],
  ["check", (r) => r.check(ID), ["POST", `/v1/email_packs/${ID}/check`, undefined]],
])("%s", async (_nome, run, esperado) => {
  const { fetch, emailPacks } = setup(() => Response.json({ data: { id: ID } }));
  await expect(run(emailPacks)).resolves.toEqual({ id: ID });
  const [url, init] = fetch.mock.calls[0]!;
  expect([init?.method, new URL(String(url)).pathname, init?.body === undefined ? undefined : JSON.parse(String(init.body))]).toEqual(esperado);
});

it("a compra que falhou no caminho não se repete sozinha", async () => {
  const { fetch, emailPacks } = setup(() => Response.json({ error: { code: "provider_error", message: "Fora." } }, { status: 503 }));
  await expect(emailPacks.create(CUSTOMER)).rejects.toMatchObject({ code: "provider_error", status: 503 });
  expect(fetch).toHaveBeenCalledTimes(1);
});
