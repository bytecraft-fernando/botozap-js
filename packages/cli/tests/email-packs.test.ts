/** CLI `email-packs`: a compra de pacotes de e-mails por Pix. */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { registerEmailPacks } from "../src/commands/email-packs.js";
import { run } from "./helpers.js";

const fetch = vi.fn();
const CUSTOMER = "33333333-3333-4333-8333-333333333333";
const PACK = { id: "ba000000-0000-4000-8000-0000000000c1", customer_id: CUSTOMER, emails: 10000, amount_cents: 2900, status: "open", expires_at: "2026-12-24T12:00:00+00:00" };
const COM_PIX = { ...PACK, pix: { payload: "PIX-FICTICIO", encoded_image: "UE5H" } };
const cli = (...args: string[]) => run(registerEmailPacks, ["email-packs", ...args, "--api-key", "bz_live_fake", "--api-url", "https://example.test/v1"]);
const pedido = () => {
  const [url, init] = fetch.mock.calls[0]!;
  return [init?.method, new URL(String(url)).pathname, init?.body === undefined ? undefined : JSON.parse(String(init.body))];
};

beforeEach(() => {
  fetch.mockReset().mockImplementation(async () => Response.json({ data: COM_PIX }));
  vi.stubGlobal("fetch", fetch);
});
afterEach(() => vi.unstubAllGlobals());

it("create mostra o copia e cola; o QR só sai no JSON", async () => {
  const { stdout } = await cli("create", "--customer", CUSTOMER, "--cpf-cnpj", "52998224725", "--email", "voce@loja.com.br");
  expect(pedido()).toEqual(["POST", `/v1/customers/${CUSTOMER}/email_packs`, { cpf_cnpj: "52998224725", email: "voce@loja.com.br" }]);
  expect(stdout).toContain("PIX-FICTICIO");
  expect(stdout).not.toContain("UE5H");
  expect(JSON.parse((await cli("create", "--customer", CUSTOMER, "-o", "json")).stdout)).toEqual(COM_PIX);
});

it("create sem o cliente não chega à API", async () => {
  expect((await cli("create")).error).toBeDefined();
  expect(fetch).not.toHaveBeenCalled();
});

it.each([["get", "GET", ""], ["pix", "GET", "/pix"], ["check", "POST", "/check"]])("%s", async (nome, metodo, fim) => {
  expect((await cli(nome, PACK.id)).stdout).toContain("open");
  expect(pedido()).toEqual([metodo, `/v1/email_packs/${PACK.id}${fim}`, undefined]);
});

it("list mostra os Pix abertos", async () => {
  fetch.mockImplementation(async () => Response.json({ data: [PACK] }));
  expect((await cli("list", "--customer", CUSTOMER)).stdout).toContain(PACK.id);
  expect(pedido().slice(0, 2)).toEqual(["GET", `/v1/customers/${CUSTOMER}/email_packs`]);
});
