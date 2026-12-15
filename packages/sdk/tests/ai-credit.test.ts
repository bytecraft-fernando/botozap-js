import { expect, it, vi } from "vitest";
import { BotoZap, type AiCreditResource } from "../src/index.js";

const baseUrl = "https://example.test/v1";
const id = "11111111-1111-4111-8111-111111111111";
const own = { enabled: false, state: "own", wallet: null, month: null, estimate: null, exchange: null, packs: [], prices: [] };
const topup = { id, amount_cents: 2000, status: "open", expires_at: "2026-01-02T00:00:00Z" };
const paid = { ...topup, status: "paid", balance_brl: 24 };
const pix = { payload: "PIX-FICTICIO", encoded_image: "UE5H" };
const input = { pack: "20", cpf_cnpj: "ignorado", email: "ignorado" } as const;
const filters = { month: "2000-01", customer_id: id, type: "out" } as const;

function setup(payload: unknown, status = 200) {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json(payload, { status, headers: status === 429 ? { "Retry-After": "53" } : {} }));
  const { ai } = new BotoZap({ apiKey: "bz_live_fake", baseUrl, fetch });
  return { ai, fetch };
}

type Route = {
  path: string;
  method: string;
  call: (credit: AiCreditResource) => Promise<unknown>;
  body?: object;
  data: unknown;
  errors: [number, string][];
};
const missing: [number, string] = [404, "not_found"];
const unavailable: [number, string] = [503, "unavailable"];
const plan: [number, string] = [403, "plan_restricted"];
const limit: [number, string] = [429, "rate_limited"];
const deletion: [number, string] = [403, "account_deletion_in_progress"];

const routes: Route[] = [
  { path: "", method: "GET", call: (c) => c.get(), data: own, errors: [unavailable] },
  {
    path: `/entries?month=2000-01&customer_id=${id}&type=out`, method: "GET", call: (c) => c.entries(filters),
    data: { ...filters, truncated: true, entries: [{ kind: "debit", amount_brl: -2 }] },
    errors: [missing, unavailable, [422, "invalid"]],
  },
  { path: "/topups", method: "GET", call: (c) => c.listTopups(), data: [topup], errors: [plan, unavailable] },
  {
    path: "/topups", method: "POST", call: (c) => c.createTopup(input), body: input, data: { ...topup, pix },
    errors: [plan, deletion, limit, unavailable, [400, "invalid_json"], [422, "invalid"], [422, "invalid_pack"],
      [422, "invalid_document"], [422, "invalid_email"], [409, "credit_not_enabled"], [502, "provider_error"],
      [503, "billing_not_configured"]],
  },
  { path: `/topups/${id}`, method: "GET", call: (c) => c.getTopup({ id }), data: paid, errors: [missing] },
  {
    path: `/topups/${id}/pix`, method: "GET", call: (c) => c.getTopupPix({ id }), data: { ...topup, pix },
    errors: [missing, plan, limit, unavailable],
  },
  {
    path: `/topups/${id}/check`, method: "POST", call: (c) => c.checkTopup({ id }), data: paid,
    errors: [missing, plan, deletion, limit, unavailable],
  },
];

for (const { path, method, call, data, body, errors } of routes) {
  const label = `${method} /ai/credit${path}`;
  it(`${label} envia só o necessário e desembrulha data`, async () => {
    const { ai, fetch } = setup({ data }, body ? 201 : 200);
    expect(await call(ai.credit)).toEqual(data);
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe(baseUrl + "/ai/credit" + path);
    expect(init.method).toBe(method);
    expect(init.body).toBe(JSON.stringify(body));
  });

  const failures: [number, string][] = [...errors, [403, "sandbox_forbidden"], [403, "forbidden_scope"]];
  if (path.startsWith("/topups")) failures.push([403, "forbidden_oauth_action"]);
  it.each(failures)(`${label} repassa %i %s sem repetir`, async (status, code) => {
    const message = "Erro de teste.";
    const { ai, fetch } = setup({ error: { code, message } }, status);
    await expect(call(ai.credit)).rejects.toMatchObject({
      name: "BotoZapError", status, code, message,
      ...(status === 429 ? { headers: { "retry-after": "53" } } : {}),
    });
    expect(fetch).toHaveBeenCalledOnce();
  });
}

it("deixa os padrões do extrato com a API e aceita valores de resposta novos", async () => {
  const data = { month: "2999-12", customer_id: null, type: "future", truncated: false, entries: [] };
  const { ai, fetch } = setup({ data });
  expect(await ai.credit.entries()).toEqual(data);
  expect(fetch.mock.calls[0]![0]).toBe(baseUrl + "/ai/credit/entries");
  expect(await setup({ data: { ...own, state: "future" } }).ai.credit.get()).toMatchObject({ state: "future" });
});

it("mantém o 422 do mês fora da faixa", async () => {
  const message = "month deve ser um mês no formato AAAA-MM, de 2000 a 2999.";
  const { ai } = setup({ error: { code: "invalid", message } }, 422);
  await expect(ai.credit.entries({ month: "3000-01" })).rejects.toMatchObject({ message, status: 422 });
});

it("preserva pix nulo, mesmo no 200 ao pedir a recarga", async () => {
  const data = { ...topup, status: "paid", pix: null };
  const { ai } = setup({ data });
  expect(await ai.credit.createTopup({ pack: "50" })).toEqual(data);
  expect(await ai.credit.getTopupPix({ id })).toEqual(data);
});

it("não manda a Conta no corpo nem dados de cobrança na URL", async () => {
  const { ai, fetch } = setup({});
  for (const [name, args] of [
    ["createTopup", { pack: "20", account_id: id }],
    ["entries", { email: "ignorado" }],
    ["checkTopup", { id, pack: "100" }],
    ["getTopup", { id: ".." }],
  ] as const) {
    await expect(ai.invoke("credit", name, args)).rejects.toMatchObject({ code: "invalid_request", status: 0 });
  }
  expect(fetch).not.toHaveBeenCalled();
});
