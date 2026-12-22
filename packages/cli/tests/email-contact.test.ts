import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { registerContacts } from "../src/commands/contacts.js";
import { run } from "./helpers.js";

const fetch = vi.fn();
const flags = ["--api-key", "bz_live_fake", "--api-url", "https://example.test/v1", "-o", "json"];
const create = (...args: string[]) => run(registerContacts, ["contacts", "create", ...args, ...flags]);
const body = () => JSON.parse(fetch.mock.calls[0]![1].body);

beforeEach(() => {
  fetch.mockReset().mockImplementation(async () => Response.json({ data: { id: "c1", wa_id: "ana@loja.com.br" } }));
  vi.stubGlobal("fetch", fetch);
});
afterEach(() => vi.unstubAllGlobals());

it("cria o contato de e-mail com o aceite de Marketing", async () => {
  expect((await create("--email", "ana@loja.com.br", "--customer-id", "k1", "--tag", "vip", "--consent-evidence", "Cadastro no site")).error).toBeUndefined();
  expect(body()).toEqual({
    email: "ana@loja.com.br", customer_id: "k1", tags: ["vip"],
    consents: [{ channel: "email", purpose: "marketing", state: "granted", evidence: "Cadastro no site" }],
  });
});

it("sem a evidência, não declara aceite", async () => {
  await create("--email", "ana@loja.com.br");
  expect(body()).toEqual({ email: "ana@loja.com.br" });
});

it.each([
  [["--email", "a@b.com", "--wa-id", "5592999990000"], "--email OU --wa-id"],
  [["--email", "a@b.com", "--phone", "5592999990000"], "--email OU --phone"],
  [["--wa-id", "5592999990000", "--consent-evidence", "x"], "só vale com --email"],
  [[], "Informe --wa-id ou --email"],
])("recusa %j antes da rede", async (args, message) => {
  expect(String((await create(...args)).error)).toContain(message);
  expect(fetch).not.toHaveBeenCalled();
});
