/** create_contact com `email` no lugar de `wa_id`, e o aceite no canal email (botozap#2573). */
import { expect, it } from "vitest";
import { connectWithFakeApi } from "./helpers/fake-api.js";

const ID = "c1000000-0000-4000-8000-0000000000c1";
const CONTACT = {
  id: ID, wa_id: "ana@loja.com.br", profile_name: null, display_name: "Ana", phone: null, user_id: null, username: null, parent_user_id: null,
  phone_number_id: null, last_seen_at: null, created_at: "2026-12-22T12:00:00.000Z", notes: null, metadata: {}, tags: [], stage: null,
};
const CONSENT = { channel: "email", purpose: "marketing", state: "granted", evidence: "Cadastro no site" };

it("create_contact manda o email e o aceite como vieram e aceita o contato sem número", async () => {
  const { client, captured } = await connectWithFakeApi(() => Response.json({ data: CONTACT }, { status: 201 }));
  await client.listTools();
  const args = { email: "ana@loja.com.br", customer_id: ID, consents: [CONSENT] };
  const result = await client.callTool({ name: "create_contact", arguments: args });
  expect(result.isError).not.toBe(true);
  expect(result.structuredContent).toEqual({ data: CONTACT });
  expect(captured).toEqual([{ method: "POST", path: "/v1/contacts", body: args }]);
});

it("record_contact_consent aceita o canal email", async () => {
  const record = { id: ID, ...CONSENT, origin: "api", recorded_by: null, created_at: "2026-12-22T12:00:00.000Z" };
  const { client, captured } = await connectWithFakeApi(() => Response.json({ data: record }, { status: 201 }));
  await client.listTools();
  const result = await client.callTool({ name: "record_contact_consent", arguments: { id: ID, ...CONSENT } });
  expect(result.isError).not.toBe(true);
  expect(captured).toEqual([{ method: "POST", path: `/v1/contacts/${ID}/consents`, body: CONSENT }]);
});
