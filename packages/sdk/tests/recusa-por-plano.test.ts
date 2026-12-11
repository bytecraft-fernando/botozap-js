import { describe, expect, it, vi } from "vitest";
import { BotoZap, BotoZapError, isPlanError, PLAN_ERROR_CODES } from "../src/index.js";

// botozap#865: a API recusa o recurso fora do plano com plan_restricted ou
// feature_unavailable, em 403 ou 422 conforme a rota. isPlanError decide pelo code.
function recusa(status: number, code: string) {
  const fetch = vi.fn(async () =>
    Response.json({ error: { code, message: "Recusado." } }, { status }),
  );
  return new BotoZap({ apiKey: "bz_live_secret_for_test", baseUrl: "https://example.test/v1", fetch });
}

const erroDe = (chamada: Promise<unknown>) => chamada.then(() => undefined, (e: unknown) => e);

describe("isPlanError nas recusas por plano", () => {
  it.each([
    ["403 plan_restricted (Jornadas)", 403, "plan_restricted", (c: BotoZap) => c.journeys.delete("j1", 1)],
    ["422 plan_restricted (funil)", 422, "plan_restricted", (c: BotoZap) => c.contactStages.create({ label: "Proposta", color: "pink" })],
    ["422 plan_restricted (transmissão)", 422, "plan_restricted", (c: BotoZap) => c.broadcasts.send("b1")],
    ["403 feature_unavailable (CRM, leitura)", 403, "feature_unavailable", (c: BotoZap) => c.opportunities.list({ customer_id: "c1" })],
    ["403 feature_unavailable (Radar)", 403, "feature_unavailable", (c: BotoZap) => c.radar.list({ customer_id: "c1" })],
  ])("reconhece %s", async (_nome, status, code, chamar) => {
    const erro = await erroDe(chamar(recusa(status, code)));

    expect(erro).toBeInstanceOf(BotoZapError);
    expect(erro).toMatchObject({ status, code });
    expect(isPlanError(erro)).toBe(true);
  });

  it("reconhece o 422 feature_unavailable das propostas comerciais", () => {
    expect(isPlanError(new BotoZapError("feature_unavailable", "Recusado.", 422))).toBe(true);
  });

  it.each([
    ["forbidden_scope", (c: BotoZap) => c.contacts.list()],
    ["sandbox_forbidden", (c: BotoZap) => c.opportunities.list({ customer_id: "c1" })],
    ["ip_not_allowed", (c: BotoZap) => c.journeys.delete("j1", 1)],
  ])("não reconhece o 403 %s, que é de permissão", async (code, chamar) => {
    const erro = await erroDe(chamar(recusa(403, code)));

    expect(erro).toMatchObject({ status: 403, code });
    expect(isPlanError(erro)).toBe(false);
  });

  it("não reconhece o 422 de campo inválido", () => {
    expect(isPlanError(new BotoZapError("invalid_request", "Recusado.", 422))).toBe(false);
  });

  it("PLAN_ERROR_CODES acrescenta feature_unavailable no fim, sem mexer nos outros", () => {
    expect(PLAN_ERROR_CODES).toEqual([
      "plan_restricted",
      "free_form_limit_reached",
      "free_number_cap",
      "free_cap",
      "feature_unavailable",
    ]);
  });
});
