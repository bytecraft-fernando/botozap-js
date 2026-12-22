import { expect, it, vi } from "vitest";
import { BotoZap, type CreateEmailContactParams } from "../src/index.js";

it("cria o contato de e-mail com o aceite, sem wa_id", async () => {
  const fetch = vi.fn(async () => Response.json({ data: { id: "c1", wa_id: "ana@loja.com.br" } }, { status: 201 }));
  const client = new BotoZap({ apiKey: "bz_live_fake", baseUrl: "https://example.test/v1", fetch });
  const params: CreateEmailContactParams = {
    email: "ana@loja.com.br",
    customer_id: "k1",
    consents: [{ channel: "email", purpose: "marketing", state: "granted", evidence: "Cadastro no site" }],
  };
  expect((await client.contacts.create(params)).wa_id).toBe("ana@loja.com.br");
  const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
  expect(String(url)).toBe("https://example.test/v1/contacts");
  expect(JSON.parse(String(init.body))).toEqual(params);
});
