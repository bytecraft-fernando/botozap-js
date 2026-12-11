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
    [
      "422 feature_unavailable (proposta comercial, pedido)",
      422,
      "feature_unavailable",
      (c: BotoZap) => c.ai.commercialProposals.request({ customer_id: "c1", opportunity_id: "o1", request_key: "k1" }),
    ],
    [
      "422 feature_unavailable (proposta comercial, decisão)",
      422,
      "feature_unavailable",
      (c: BotoZap) => c.ai.commercialProposals.decide({ customer_id: "c1", id: "p1", decision: "approve", seq: 1 }),
    ],
  ])("reconhece %s", async (_nome, status, code, chamar) => {
    const erro = await erroDe(chamar(recusa(status, code)));

    expect(erro).toBeInstanceOf(BotoZapError);
    expect(erro).toMatchObject({ status, code });
    expect(isPlanError(erro)).toBe(true);
  });

  // O mesmo 422 feature_unavailable das propostas, sem ser plano: a Regra de comentário com
  // live: true enquanto as lives estão em liberação. O JSDoc e o README dizem que ali isPlanError
  // é true e que só a chamada separa os dois casos.
  it.each([
    ["createCommentRule", (c: BotoZap) => c.channelAccounts.createCommentRule("ca1", { dm_text: "Oi! Segue o link.", live: true })],
    ["updateCommentRule", (c: BotoZap) => c.channelAccounts.updateCommentRule("ca1", "r1", { live: true })],
  ])("dá true no 422 feature_unavailable da live em %s, onde assinar não resolve", async (_nome, chamar) => {
    const erro = await erroDe(chamar(recusa(422, "feature_unavailable")));

    expect(erro).toMatchObject({ status: 422, code: "feature_unavailable" });
    expect(isPlanError(erro)).toBe(true);
  });

  it.each([
    [403, "forbidden_scope", (c: BotoZap) => c.contacts.list()],
    // A saúde do número não abre com chave sandbox; o CRM abre.
    [403, "sandbox_forbidden", (c: BotoZap) => c.phoneNumbers.health("p1")],
    [403, "ip_not_allowed", (c: BotoZap) => c.journeys.delete("j1", 1)],
    [422, "invalid_request", (c: BotoZap) => c.contactStages.create({ label: "", color: "pink" })],
  ])("não reconhece o %i %s, que não é de plano", async (status, code, chamar) => {
    const erro = await erroDe(chamar(recusa(status, code)));

    expect(erro).toMatchObject({ status, code });
    expect(isPlanError(erro)).toBe(false);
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
