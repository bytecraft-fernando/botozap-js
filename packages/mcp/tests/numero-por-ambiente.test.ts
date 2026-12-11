/**
 * `/v1/phone_numbers/{id}` por ambiente (botozap#847): com a chave sandbox, o GET
 * de um número só acha o número do sandbox, como a lista; com a de produção, ele
 * responde 404 `not_found`. As configurações do número, as conversas antigas, a
 * reinscrição e a saúde seguem fora do sandbox: a chave sandbox recebe 403
 * `sandbox_forbidden`, e o número do sandbox, com a chave de produção, 404
 * `not_found` (antes era 409 `sandbox_not_supported`).
 */
import { describe, expect, it } from "vitest";
import type { ApiIdentity } from "../src/server.js";
import { MCP_TOOL_POLICIES } from "../src/permissions.js";
import { fullAccessIdentity } from "./helpers/identity.js";
import { connectWithFakeApi } from "./helpers/fake-api.js";

const PHONE_ID = "a1000000-0000-4000-8000-0000000000e1";
const sandboxPhone = {
  id: PHONE_ID,
  phone_number_id: "1001",
  display_phone_number: "+55 00 00000-0000",
  verified_name: "Sandbox",
  label: null,
  quality_rating: "GREEN",
  type: null,
  waba_connection_id: "a1000000-0000-4000-8000-0000000000e2",
  customer_id: null,
  waba_id: null,
  connection_status: "active",
  token_status: null,
  plan_suspended: false,
  created_at: "2026-12-10T12:00:00.000Z",
};

const sandbox: ApiIdentity = { ...fullAccessIdentity, environment: "sandbox" };

/** Ferramentas de número cujas rotas a API recusa à chave sandbox. */
const FORA_DO_SANDBOX = [
  "update_phone_number",
  "phone_number_health",
  "sync_phone_numbers",
  "resubscribe_phone_number_webhooks",
  "get_phone_number_history_import",
  "set_phone_number_history_import",
  "get_phone_number_profile",
  "update_phone_number_profile",
  "get_conversational_automation",
  "update_conversational_automation",
  "clear_conversational_automation",
  "list_qr_codes",
  "create_qr_code",
  "get_qr_code",
  "update_qr_code",
  "delete_qr_code",
  "list_blocked_users",
  "block_contact",
  "unblock_contact",
];

/** Recusam o número do sandbox; a descrição conta como. */
const RECUSAM_O_NUMERO_DO_SANDBOX = FORA_DO_SANDBOX.filter(
  (name) => !["update_phone_number", "phone_number_health", "sync_phone_numbers"].includes(name),
);

describe("catálogo com a chave sandbox", () => {
  it("mostra a lista e o GET de um número, e nenhuma rota que a API recusa ao sandbox", async () => {
    const { client } = await connectWithFakeApi(() => Response.json({ data: sandboxPhone }), sandbox);
    const names = (await client.listTools()).tools.map((tool) => tool.name);
    expect(names).toContain("list_phone_numbers");
    expect(names).toContain("get_phone_number");
    for (const name of FORA_DO_SANDBOX) expect(names, name).not.toContain(name);
  });

  it("get_phone_number vale no sandbox com o mesmo escopo e as mesmas dicas", () => {
    expect(MCP_TOOL_POLICIES.get_phone_number).toMatchObject({
      requiredScopes: ["numbers:read"],
      sandbox: true,
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    });
    for (const name of FORA_DO_SANDBOX) expect(MCP_TOOL_POLICIES[name]?.sandbox, name).toBe(false);
  });
});

describe("get_phone_number com a chave sandbox", () => {
  it("faz GET no número e devolve o número do sandbox", async () => {
    const { client, captured } = await connectWithFakeApi(() => Response.json({ data: sandboxPhone }), sandbox);
    const result = await client.callTool({ name: "get_phone_number", arguments: { id: PHONE_ID } });
    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toEqual({ data: sandboxPhone });
    expect(captured).toEqual([{ method: "GET", path: `/v1/phone_numbers/${PHONE_ID}`, body: undefined }]);
  });

  it("número do outro ambiente: o 404 not_found da API vira erro estruturado", async () => {
    const { client } = await connectWithFakeApi(
      () => Response.json({ error: { code: "not_found", message: "Número não encontrado." } }, { status: 404 }),
      sandbox,
    );
    const result = await client.callTool({ name: "get_phone_number", arguments: { id: "1002" } });
    expect(result.isError).toBe(true);
    expect(result.structuredContent).toMatchObject({ error: { code: "not_found", status: 404 } });
  });
});

describe("descrições", () => {
  it("o número do sandbox responde 404 not_found, e a chave sandbox, 403 sandbox_forbidden", async () => {
    const { client } = await connectWithFakeApi(() => Response.json({ data: sandboxPhone }));
    const byName = new Map((await client.listTools()).tools.map((tool) => [tool.name, tool.description ?? ""]));
    for (const name of RECUSAM_O_NUMERO_DO_SANDBOX) {
      expect(byName.get(name), name).toContain("404 not_found");
      expect(byName.get(name), name).toContain("403 sandbox_forbidden");
    }
    expect(byName.get("get_phone_number")).toContain("404 not_found");
    for (const [name, description] of byName) expect(description, name).not.toContain("sandbox_not_supported");
  });
});
