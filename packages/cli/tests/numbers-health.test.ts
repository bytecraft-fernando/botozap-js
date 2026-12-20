/**
 * CLI `numbers health`: a saúde do número e, quando o servidor traz, o
 * diagnóstico da saúde da conexão do Início (botozap#2515) em texto.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerNumbers } from "../src/commands/numbers.js";
import { run } from "./helpers.js";

const fetch = vi.fn();
const base = ["--api-key", "bz_live_fake", "--api-url", "https://example.test/v1"];
const ID = "11111111-1111-4111-8111-111111111111";
const BILLING = "https://business.facebook.com/billing_hub/payment_methods";

const SAUDE = {
  status: "unhealthy",
  timestamp: "2026-12-20T15:00:00.000Z",
  checks: { token_validity: "valid", webhook_subscription: "subscribed", meta_payment_method: "blocked" },
  phone_number_id: "109876543210",
};

const DIAGNOSTICO = {
  status: "warning",
  situation: {
    type: "meta_payment_method",
    check: "meta_payment_method",
    title: "Pagamento pendente na Meta",
    summary: "Iniciar conversas parou: templates, transmissões e réguas não saem. Receber e responder continuam.",
    description: "A Meta recusou a forma de pagamento.",
    steps: ["Toque em “Resolver na Meta” para abrir a área de pagamento da Meta.", "Se faltar, cadastre uma forma de pagamento válida."],
    who_acts: "Quem resolve: quem administra a conta na Meta.",
    note: null,
    actions: [
      { type: "open_url", label: "Resolver na Meta", url: BILLING, recommended_action: "resolve_in_meta" },
      { type: "recheck", label: "Já resolvi, verificar de novo", url: null, recommended_action: "recheck" },
    ],
  },
  paths: [
    { id: "receive", direction: "inbound", state: "working", location: null, label: "Funcionando", reason: null },
    { id: "reply", direction: "outbound", state: "working", location: null, label: "Funcionando", reason: null },
    { id: "start_conversations", direction: "outbound", state: "stopped", location: { point: "meta" }, label: "Parado na Meta", reason: "PAGAMENTO PENDENTE" },
  ],
  checks: [
    {
      code: "meta_payment_method", group: "sending", status: "blocked", severity: "critical", title: "Pagamento na Meta",
      result: "Pendente desde 03/12", description: null, impact: null, recommended_action: "resolve_in_meta", action_url: BILLING,
      last_checked_at: "2026-12-20T15:00:00.000Z", last_error_at: "2026-12-03T06:30:42.000Z", evidence_source: "Saúde da conta na Meta",
      affected_features: ["start_conversations", "automations"], can_retry: true, resolved_at: null, location: { point: "meta" },
    },
    {
      code: "receiving", group: "connection", status: "healthy", severity: "info", title: "Recebimento",
      result: "Recebendo", description: null, impact: null, recommended_action: null, action_url: null,
      last_checked_at: "2026-12-20T15:00:00.000Z", last_error_at: null, evidence_source: "Inscrição do app",
      affected_features: ["receive"], can_retry: false, resolved_at: null, location: { between: ["meta", "botozap"] },
    },
  ],
  billing: [],
};

function responder(data: unknown) {
  fetch.mockImplementation(async () => Response.json({ data }));
}

beforeEach(() => {
  fetch.mockReset();
  vi.stubGlobal("fetch", fetch);
});
afterEach(() => vi.unstubAllGlobals());

describe("numbers health", () => {
  it("com o diagnóstico: a situação, as pistas, como resolver e as verificações, sem JSON solto", async () => {
    responder({ ...SAUDE, diagnosis: DIAGNOSTICO });

    const result = await run(registerNumbers, ["numbers", "health", ID, ...base]);

    expect(result.error).toBeUndefined();
    expect(result.stdout).toContain("Saúde da conexão: Pagamento pendente na Meta (warning)");
    expect(result.stdout).toMatch(/start_conversations\s+stopped\s+meta\s+PAGAMENTO PENDENTE/);
    expect(result.stdout).toContain("1. Toque em “Resolver na Meta”");
    expect(result.stdout).toContain(`Resolver na Meta: ${BILLING}`);
    expect(result.stdout).toMatch(/meta_payment_method\s+blocked\s+Pendente desde 03\/12/);
    expect(result.stdout).not.toContain("diagnosis");
    expect(result.stdout).not.toContain("[object Object]");
  });

  it("diagnóstico nulo: diz que não leu, sem dizer que está tudo certo", async () => {
    responder({ ...SAUDE, diagnosis: null });

    const result = await run(registerNumbers, ["numbers", "health", ID, ...base]);

    expect(result.stdout).toContain("Saúde da conexão: não foi possível ler agora. Isso não quer dizer que está tudo certo.");
  });

  it("servidor sem o diagnóstico: a saída de sempre", async () => {
    responder(SAUDE);

    const result = await run(registerNumbers, ["numbers", "health", ID, ...base]);

    expect(result.stdout).toContain("unhealthy");
    expect(result.stdout).not.toContain("Saúde da conexão");
  });

  it("-o json: a resposta inteira, como veio", async () => {
    responder({ ...SAUDE, diagnosis: DIAGNOSTICO });

    const result = await run(registerNumbers, ["numbers", "health", ID, ...base, "-o", "json"]);

    expect(JSON.parse(result.stdout)).toEqual({ ...SAUDE, diagnosis: DIAGNOSTICO });
  });
});
