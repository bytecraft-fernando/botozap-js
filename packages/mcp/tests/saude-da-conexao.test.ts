/**
 * phone_number_health com o diagnóstico da saúde da conexão (botozap#2515):
 * o mesmo quadro do Início do painel, em `diagnosis`, passa pela saída
 * estruturada; null (leitura que falhou) e ausente (servidor sem o recurso)
 * também passam, e valor novo numa lista conhecida não derruba a resposta.
 */
import { describe, expect, it } from "vitest";
import { connectWithFakeApi } from "./helpers/fake-api.js";

const PHONE = "a1000000-0000-4000-8000-0000000000f3";
const BILLING = "https://business.facebook.com/billing_hub/payment_methods";

const SAUDE = {
  status: "unhealthy",
  timestamp: "2026-12-20T15:00:00.000Z",
  checks: { token_validity: "valid", webhook_subscription: "subscribed", meta_payment_method: "blocked" },
};

const DIAGNOSTICO = {
  status: "warning",
  situation: {
    type: "meta_payment_method",
    check: "meta_payment_method",
    title: "Pagamento pendente na Meta",
    summary: "Iniciar conversas parou: templates, transmissões e réguas não saem. Receber e responder continuam.",
    description: "A Meta recusou a forma de pagamento.",
    steps: ["Toque em “Resolver na Meta” para abrir a área de pagamento da Meta."],
    who_acts: null,
    note: null,
    actions: [
      { type: "open_url", label: "Resolver na Meta", url: BILLING, recommended_action: "resolve_in_meta" },
      { type: "recheck", label: "Já resolvi, verificar de novo", url: null, recommended_action: "recheck" },
    ],
  },
  paths: [
    { id: "receive", direction: "inbound", state: "working", location: null, label: "Funcionando", reason: null },
    { id: "start_conversations", direction: "outbound", state: "stopped", location: { point: "meta" }, label: "Parado na Meta", reason: "PAGAMENTO PENDENTE" },
  ],
  checks: [
    {
      code: "meta_payment_method", group: "sending", status: "blocked", severity: "critical", title: "Pagamento na Meta",
      result: "Pendente desde 03/12", description: null, impact: null, recommended_action: "resolve_in_meta", action_url: BILLING,
      last_checked_at: "2026-12-20T15:00:00.000Z", last_error_at: "2026-12-03T06:30:42.000Z", evidence_source: "Saúde da conta na Meta",
      affected_features: ["start_conversations", "automations"], can_retry: true, resolved_at: null, location: { between: ["meta", "botozap"] },
    },
  ],
  billing: [
    { payer: "meta", title: "Mensagens no WhatsApp", description: "A Meta cobra as mensagens.", state: "Pendente", tone: "attention", url: BILLING },
  ],
};

async function saude(data: unknown) {
  const { client } = await connectWithFakeApi(() => Response.json({ data }));
  return client.callTool({ name: "phone_number_health", arguments: { id: PHONE } });
}

describe("phone_number_health com o diagnóstico", () => {
  it("a descrição ensina a ler o diagnóstico", async () => {
    const { client } = await connectWithFakeApi(() => Response.json({ data: SAUDE }));
    const tool = (await client.listTools()).tools.find((t) => t.name === "phone_number_health");
    expect(tool?.description).toContain("diagnosis");
    expect(tool?.description).toContain("unknown quer dizer sem leitura recente, nunca que está tudo certo");
    expect(tool?.description).toContain("recheck é chamar esta tool de novo");
  });

  it("o diagnóstico passa inteiro pela saída estruturada", async () => {
    const result = await saude({ ...SAUDE, diagnosis: DIAGNOSTICO });
    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toEqual({ data: { ...SAUDE, diagnosis: DIAGNOSTICO } });
  });

  it.each([
    ["nulo, quando a leitura falhou", { ...SAUDE, diagnosis: null }],
    ["ausente, num servidor sem o recurso", SAUDE],
  ])("%s: passa como veio", async (_caso, data) => {
    const result = await saude(data);
    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toEqual({ data });
  });

  it("valor novo numa lista conhecida não derruba a resposta", async () => {
    const novo = {
      ...DIAGNOSTICO,
      status: "degraded",
      checks: [{ ...DIAGNOSTICO.checks[0], code: "whatsapp_calling", status: "paused", location: { point: "carrier" } }],
    };
    const result = await saude({ ...SAUDE, diagnosis: novo });
    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toEqual({ data: { ...SAUDE, diagnosis: novo } });
  });
});
