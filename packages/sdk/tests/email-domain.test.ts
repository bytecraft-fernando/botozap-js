/**
 * O domínio de e-mail do Cliente (`/v1/customers/:id/email_domain`): ler,
 * conectar, conferir e desconectar.
 */
import { describe, expect, it, vi } from "vitest";
import { BotoZap, BotoZapError, isPlanError, type EmailDomain } from "../src/index.js";

const CUSTOMER = "c1000000-0000-4000-8000-0000000000c1";
const DOMAIN: EmailDomain = {
  id: "e1000000-0000-4000-8000-0000000000e1",
  customer_id: CUSTOMER,
  domain: "loja.com.br",
  status: "pending",
  sender: { address: "novidades@loja.com.br", local_part: "novidades", name: "Loja", reply_to: "contato@loja.com.br" },
  dns_records: [
    { key: "mx", type: "MX", name: "envio.loja.com.br", value: "feedback-smtp.us-east-1.amazonses.com", priority: 10, found: false },
    { key: "proof", type: "TXT", name: "_botozap.loja.com.br", value: "botozap-verificacao=abc", priority: null, found: true },
  ],
  check_until: "2026-12-25T12:00:00.000Z",
  last_checked_at: null,
  verified_at: null,
};

function setup(response: () => Response) {
  const fetch = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => response());
  const client = new BotoZap({ apiKey: "bz_live_secret_for_test", baseUrl: "https://example.test/v1", fetch });
  const call = () => {
    const init = fetch.mock.calls[0]?.[1] as RequestInit | undefined;
    return {
      url: fetch.mock.calls[0]?.[0] as string,
      method: init?.method,
      body: init?.body === undefined ? undefined : JSON.parse(String(init.body)),
    };
  };
  return { client, call };
}

describe("domínio de e-mail do Cliente", () => {
  it("getEmailDomain lê em GET /customers/:id/email_domain", async () => {
    const { client, call } = setup(() => Response.json({ data: DOMAIN }));
    expect(await client.customers.getEmailDomain(CUSTOMER)).toEqual(DOMAIN);
    expect(call()).toEqual({ url: `https://example.test/v1/customers/${CUSTOMER}/email_domain`, method: "GET", body: undefined });
  });

  it("connectEmailDomain manda o domínio e o remetente e devolve os registros do DNS", async () => {
    const { client, call } = setup(() => Response.json({ data: DOMAIN }, { status: 201 }));
    const body = { domain: "loja.com.br", from_local_part: "novidades", from_name: "Loja", reply_to: "contato@loja.com.br" };
    expect(await client.customers.connectEmailDomain(CUSTOMER, body)).toEqual(DOMAIN);
    expect(call()).toEqual({ url: `https://example.test/v1/customers/${CUSTOMER}/email_domain`, method: "POST", body });
  });

  it("checkEmailDomain confere em POST .../check, sem corpo", async () => {
    const { client, call } = setup(() => Response.json({ data: { ...DOMAIN, status: "active" } }));
    expect((await client.customers.checkEmailDomain(CUSTOMER)).status).toBe("active");
    expect(call()).toEqual({ url: `https://example.test/v1/customers/${CUSTOMER}/email_domain/check`, method: "POST", body: undefined });
  });

  it("disconnectEmailDomain desconecta em DELETE e o 204 resolve sem valor", async () => {
    const { client, call } = setup(() => new Response(null, { status: 204 }));
    expect(await client.customers.disconnectEmailDomain(CUSTOMER)).toBeUndefined();
    expect(call()).toMatchObject({ url: `https://example.test/v1/customers/${CUSTOMER}/email_domain`, method: "DELETE" });
  });

  it("a conferência cedo demais traz o Retry-After nos headers do erro", async () => {
    const { client } = setup(() =>
      Response.json(
        { error: { code: "checked_recently", message: "Acabamos de conferir. Tente de novo em alguns segundos." } },
        { status: 429, headers: { "Retry-After": "7" } },
      ),
    );
    const error = await client.customers.checkEmailDomain(CUSTOMER).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BotoZapError);
    expect(error).toMatchObject({ status: 429, code: "checked_recently", headers: { "retry-after": "7" } });
  });

  it("fora da prévia não é recusa de plano: assinar não libera", async () => {
    const { client } = setup(() =>
      Response.json({ error: { code: "email_not_enabled", message: "O e-mail ainda não está liberado para esta conta." } }, { status: 403 }),
    );
    const error = await client.customers
      .connectEmailDomain(CUSTOMER, { domain: "loja.com.br", from_local_part: "novidades", from_name: "Loja", reply_to: "contato@loja.com.br" })
      .catch((e: unknown) => e);
    expect(error).toMatchObject({ status: 403, code: "email_not_enabled" });
    expect(isPlanError(error)).toBe(false);
  });
});
