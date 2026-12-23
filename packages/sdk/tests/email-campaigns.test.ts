/** As campanhas de e-mail (`/v1/email_campaigns`): cada método na sua rota, com o seu corpo. */
import { describe, expect, it, vi } from "vitest";
import { BotoZap, type EmailCampaignBlock } from "../src/index.js";

const ID = "ca000000-0000-4000-8000-0000000000c1";
const CUSTOMER = "c1000000-0000-4000-8000-0000000000c1";
const blocks: EmailCampaignBlock[] = [{ type: "text", text: "Chegou!" }, { type: "divider" }];

function setup(response: () => Response = () => Response.json({ data: { id: ID } })) {
  const fetch = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => response());
  const { emailCampaigns } = new BotoZap({ apiKey: "bz_live_secret_for_test", baseUrl: "https://example.test/v1", fetch });
  const call = () => {
    const [url, init] = fetch.mock.calls[0]!;
    const { pathname, search } = new URL(String(url));
    return [init?.method, pathname + search, init?.body === undefined ? undefined : JSON.parse(String(init.body))];
  };
  return { emailCampaigns, call };
}
type Resource = ReturnType<typeof setup>["emailCampaigns"];

describe("campanhas de e-mail", () => {
  it.each<[string, (r: Resource) => Promise<unknown>, unknown[]]>([
    ["get", (r) => r.get(ID), ["GET", `/v1/email_campaigns/${ID}`, undefined]],
    ["create", (r) => r.create({ customer_id: CUSTOMER, name: "Natal", blocks }), ["POST", "/v1/email_campaigns", { customer_id: CUSTOMER, name: "Natal", blocks }]],
    ["update", (r) => r.update(ID, { subject: "Oi", revision: 2 }), ["PATCH", `/v1/email_campaigns/${ID}`, { subject: "Oi", revision: 2 }]],
    ["duplicate", (r) => r.duplicate(ID), ["POST", `/v1/email_campaigns/${ID}/duplicate`, undefined]],
    ["sendTest", (r) => r.sendTest(ID, "ana@loja.com.br"), ["POST", `/v1/email_campaigns/${ID}/test`, { to: "ana@loja.com.br" }]],
    ["schedule", (r) => r.schedule(ID, { scheduled_at: "2026-12-24T09:00:00-03:00" }), ["POST", `/v1/email_campaigns/${ID}/schedule`, { scheduled_at: "2026-12-24T09:00:00-03:00" }]],
    ["schedule agora", (r) => r.schedule(ID, { start_now: true }), ["POST", `/v1/email_campaigns/${ID}/schedule`, { start_now: true }]],
    ["unschedule", (r) => r.unschedule(ID), ["POST", `/v1/email_campaigns/${ID}/unschedule`, undefined]],
    ["pause", (r) => r.pause(ID), ["POST", `/v1/email_campaigns/${ID}/pause`, undefined]],
    ["resume", (r) => r.resume(ID), ["POST", `/v1/email_campaigns/${ID}/resume`, undefined]],
    ["cancel", (r) => r.cancel(ID), ["POST", `/v1/email_campaigns/${ID}/cancel`, undefined]],
  ])("%s", async (_nome, run, esperado) => {
    const { emailCampaigns, call } = setup();
    await expect(run(emailCampaigns)).resolves.toEqual({ id: ID });
    expect(call()).toEqual(esperado);
  });

  it("delete resolve sem corpo", async () => {
    const { emailCampaigns, call } = setup(() => new Response(null, { status: 204 }));
    await expect(emailCampaigns.delete(ID)).resolves.toBeUndefined();
    expect(call()).toEqual(["DELETE", `/v1/email_campaigns/${ID}`, undefined]);
  });

  it("as listas mandam os filtros e o cursor e devolvem a página", async () => {
    const pagina = { data: [{ id: ID }], paging: { cursors: { before: null, after: "x" }, next: "x", previous: null } };
    const lista = setup(() => Response.json(pagina));
    await expect(lista.emailCampaigns.list({ customer_id: CUSTOMER, status: "draft", limit: 5, after: "x" })).resolves.toMatchObject(pagina);
    expect(lista.call().slice(0, 2)).toEqual(["GET", `/v1/email_campaigns?customer_id=${CUSTOMER}&status=draft&limit=5&after=x`]);
    const quem = setup(() => Response.json(pagina));
    await quem.emailCampaigns.listRecipients(ID, { filter: "bounced", limit: 5 });
    expect(quem.call().slice(0, 2)).toEqual(["GET", `/v1/email_campaigns/${ID}/recipients?filter=bounced&limit=5`]);
  });
});
