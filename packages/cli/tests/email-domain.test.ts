/** CLI `email-domain`: o domínio de e-mail de um cliente (`/v1/customers/:id/email_domain`). */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerEmailDomain } from "../src/commands/email-domain.js";
import { run } from "./helpers.js";

const fetch = vi.fn();
const CUSTOMER = "33333333-3333-4333-8333-333333333333";
const API = ["--api-key", "bz_live_fake", "--api-url", "https://example.test/v1"];
const DOMAIN = {
  id: "e1000000-0000-4000-8000-0000000000e1",
  customer_id: CUSTOMER,
  domain: "loja.com.br",
  status: "pending",
  sender: { address: "novidades@loja.com.br", local_part: "novidades", name: "Loja", reply_to: "contato@loja.com.br" },
  dns_records: [
    { key: "mx", type: "MX", name: "envio.loja.com.br", value: "feedback-smtp.us-east-1.amazonses.com", priority: 10, found: false },
    { key: "proof", type: "TXT", name: "_botozap.loja.com.br", value: `botozap-verificacao=${"p".repeat(32)}`, priority: null, found: true },
    { key: "dkim1", type: "CNAME", name: `${"k".repeat(32)}._domainkey.loja.com.br`, value: `${"k".repeat(32)}.dkim.amazonses.com`, priority: null, found: false },
  ],
  check_until: "2026-12-25T12:00:00.000Z",
  last_checked_at: null,
  verified_at: null,
};

function request() {
  const [url, init] = fetch.mock.calls[0]!;
  return {
    method: init?.method as string | undefined,
    path: new URL(String(url)).pathname,
    body: init?.body === undefined ? undefined : JSON.parse(String(init.body)),
  };
}

beforeEach(() => {
  fetch.mockReset().mockImplementation(async () => Response.json({ data: DOMAIN }));
  vi.stubGlobal("fetch", fetch);
});
afterEach(() => vi.unstubAllGlobals());

describe("email-domain", () => {
  it("connect manda o domínio e o remetente e mostra os registros a colocar no DNS", async () => {
    const result = await run(registerEmailDomain, [
      "email-domain", "connect", "--customer", CUSTOMER, "--domain", "loja.com.br",
      "--from-local-part", "novidades", "--from-name", "Loja", "--reply-to", "contato@loja.com.br", ...API,
    ]);
    expect(result.error).toBeUndefined();
    expect(request()).toEqual({
      method: "POST",
      path: `/v1/customers/${CUSTOMER}/email_domain`,
      body: { domain: "loja.com.br", from_local_part: "novidades", from_name: "Loja", reply_to: "contato@loja.com.br" },
    });
    expect(result.stdout).toContain("Coloque os registros abaixo no DNS");
    expect(result.stdout).toContain("Loja <novidades@loja.com.br>");
    expect(result.stdout).toContain("feedback-smtp.us-east-1.amazonses.com");
    expect(result.stdout).toContain("_botozap.loja.com.br");
    // Inteiros, do tamanho real: o valor cortado na tela não prova nada no DNS.
    expect(result.stdout).toContain(`botozap-verificacao=${"p".repeat(32)}`);
    expect(result.stdout).toContain(`${"k".repeat(32)}._domainkey.loja.com.br`);
    expect(result.stdout).toContain(`${"k".repeat(32)}.dkim.amazonses.com`);
  });

  it("connect pede o remetente inteiro antes de chamar a API", async () => {
    const result = await run(registerEmailDomain, ["email-domain", "connect", "--customer", CUSTOMER, "--domain", "loja.com.br", ...API]);
    expect(result.error).toBeDefined();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("get lê o domínio; em JSON, o retorno inteiro", async () => {
    const result = await run(registerEmailDomain, ["email-domain", "get", "--customer", CUSTOMER, ...API, "-o", "json"]);
    expect(request()).toEqual({ method: "GET", path: `/v1/customers/${CUSTOMER}/email_domain`, body: undefined });
    expect(JSON.parse(result.stdout)).toEqual(DOMAIN);
  });

  it("check confere e diz se o domínio está pronto", async () => {
    fetch.mockImplementation(async () => Response.json({ data: { ...DOMAIN, status: "active" } }));
    const result = await run(registerEmailDomain, ["email-domain", "check", "--customer", CUSTOMER, ...API]);
    expect(request()).toEqual({ method: "POST", path: `/v1/customers/${CUSTOMER}/email_domain/check`, body: undefined });
    expect(result.stdout).toContain("Domínio pronto para enviar.");
  });

  it("check diz o que falta: registro no DNS ou o envio confirmar", async () => {
    const tudoAchado = DOMAIN.dns_records.map((r) => ({ ...r, found: true }));
    fetch.mockImplementationOnce(async () => Response.json({ data: { ...DOMAIN, dns_records: tudoAchado } }));
    const confirmando = await run(registerEmailDomain, ["email-domain", "check", "--customer", CUSTOMER, ...API]);
    expect(confirmando.stdout).toContain("Os registros estão no DNS; falta o envio confirmar o domínio.");
    const faltando = await run(registerEmailDomain, ["email-domain", "check", "--customer", CUSTOMER, ...API]);
    expect(faltando.stdout).toContain("Ainda faltam registros no DNS.");
  });

  it("disconnect com --yes desconecta; em JSON, success e disconnected", async () => {
    fetch.mockImplementation(async () => new Response(null, { status: 204 }));
    const result = await run(registerEmailDomain, ["email-domain", "disconnect", "--customer", CUSTOMER, "--yes", ...API, "-o", "json"]);
    expect(result.error).toBeUndefined();
    expect(request()).toEqual({ method: "DELETE", path: `/v1/customers/${CUSTOMER}/email_domain`, body: undefined });
    expect(JSON.parse(result.stdout)).toEqual({ success: true, disconnected: true });
  });
});
