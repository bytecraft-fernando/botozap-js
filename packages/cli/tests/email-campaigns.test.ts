/** CLI `email-campaigns`: as campanhas de e-mail (`/v1/email_campaigns`). */
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerEmailCampaigns } from "../src/commands/email-campaigns.js";
import { run } from "./helpers.js";

const fetch = vi.fn();
const CUSTOMER = "33333333-3333-4333-8333-333333333333";
const API = ["--api-key", "bz_live_fake", "--api-url", "https://example.test/v1"];
const CAMPAIGN = {
  id: "ca000000-0000-4000-8000-0000000000c1", customer_id: CUSTOMER, name: "Natal", subject: "Oi", preheader: "", button_color: "#1f5f4f", audience: { kind: "all" },
  status: "draft", revision: 1, scheduled_at: null, started_at: null, finished_at: null, paused_at: null, pause_reason: null, stopped: false, next_wave_at: null,
  created_at: "2026-12-22T12:00:00+00:00", updated_at: "2026-12-22T12:00:00+00:00", blocks: [{ type: "text", text: "Chegou!" }], audience_count: 12, links: [],
  results: { sent: 0, delivered: 0, bounced: 0, bounced_permanent: 0, complained: 0, unsubscribed: 0, clicked: 0, total: 0, pending: 0, failed: 0, skipped: 0, unknown: 0 },
  sending: { daily_limit: 1000, sent_today: 0, slow: false, held_reason: null },
  quota: { monthly_limit: 5000, sent_this_month: 0, included_left: 5000, pack_balance: 0, available: 5000 },
};
const ID = CAMPAIGN.id;
const cli = (...args: string[]) => run(registerEmailCampaigns, ["email-campaigns", ...args, ...API]);

function request() {
  const [url, init] = fetch.mock.calls[0]!;
  const { pathname, search } = new URL(String(url));
  return [init?.method, pathname + search, init?.body === undefined ? undefined : JSON.parse(String(init.body))];
}

beforeEach(() => {
  fetch.mockReset().mockImplementation(async () => Response.json({ data: CAMPAIGN }));
  vi.stubGlobal("fetch", fetch);
});
afterEach(() => vi.unstubAllGlobals());

describe("email-campaigns", () => {
  it("create junta o cliente e o nome ao conteúdo do arquivo", async () => {
    const pasta = await mkdtemp(join(tmpdir(), "botozap-campanha-"));
    try {
      const arquivo = join(pasta, "natal.json");
      await writeFile(arquivo, JSON.stringify({ subject: "Oi", blocks: CAMPAIGN.blocks }));
      const result = await cli("create", "--customer", CUSTOMER, "--name", "Natal", "--input-file", arquivo);
      expect(result.error).toBeUndefined();
      expect(request()).toEqual(["POST", "/v1/email_campaigns", { subject: "Oi", blocks: CAMPAIGN.blocks, customer_id: CUSTOMER, name: "Natal" }]);
      expect(result.stdout).toContain("Rascunho criado.");
    } finally {
      await rm(pasta, { recursive: true });
    }
  });

  it("schedule pede --at ou --now, e nunca dispara por esquecimento", async () => {
    for (const args of [[], ["--at", "2026-12-24T09:00:00-03:00", "--now"], ["--now", "--revision", ""], ["--now", "--revision", "3abc"]]) {
      const result = await cli("schedule", ID, ...args);
      expect(result.error).toBeDefined();
    }
    expect(fetch).not.toHaveBeenCalled();
    const result = await cli("schedule", ID, "--at", "2026-12-24T09:00:00-03:00", "--revision", "3");
    expect(request()).toEqual(["POST", `/v1/email_campaigns/${ID}/schedule`, { scheduled_at: "2026-12-24T09:00:00-03:00", revision: 3 }]);
    expect(result.stdout).toContain("Campanha agendada.");
  });

  it("schedule --now começa agora", async () => {
    await cli("schedule", ID, "--now");
    expect(request()).toEqual(["POST", `/v1/email_campaigns/${ID}/schedule`, { start_now: true }]);
  });

  it.each(["duplicate", "unschedule", "pause", "resume"])("%s chama a rota da ação", async (acao) => {
    expect((await cli(acao, ID)).error).toBeUndefined();
    expect(request()).toEqual(["POST", `/v1/email_campaigns/${ID}/${acao}`, undefined]);
  });

  it("cancel com --yes encerra", async () => {
    expect((await cli("cancel", ID, "--yes")).stdout).toContain("Campanha encerrada.");
    expect(request()).toEqual(["POST", `/v1/email_campaigns/${ID}/cancel`, undefined]);
  });

  it("get diz que o envio do cliente está parado; em JSON, o retorno inteiro", async () => {
    const parada = { ...CAMPAIGN, sending: { ...CAMPAIGN.sending, held_reason: "complaint" } };
    fetch.mockImplementation(async () => Response.json({ data: parada }));
    expect((await cli("get", ID)).stdout).toContain("está parado. Fale com o suporte.");
    expect(JSON.parse((await cli("get", ID, "-o", "json")).stdout)).toEqual(parada);
  });

  it("list e recipients mandam os filtros", async () => {
    const paging = { cursors: { before: null, after: null }, next: null, previous: null };
    fetch.mockImplementation(async () => Response.json({ data: [CAMPAIGN], paging }));
    expect((await cli("list", "--customer", CUSTOMER, "--status", "draft", "--limit", "5")).stdout).toContain("Natal");
    expect(request()[1]).toBe(`/v1/email_campaigns?customer_id=${CUSTOMER}&status=draft&limit=5`);
    fetch.mockClear();
    fetch.mockImplementation(async () => Response.json({ data: [{ id: ID, email: "ana@exemplo.com.br", status: "sent" }], paging }));
    expect((await cli("recipients", ID, "--filter", "bounced")).stdout).toContain("ana@exemplo.com.br");
    expect(request()[1]).toBe(`/v1/email_campaigns/${ID}/recipients?filter=bounced`);
  });
});
