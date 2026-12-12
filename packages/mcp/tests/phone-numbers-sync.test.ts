/**
 * sync_phone_numbers: o Sincronizar da tela de Canais pelo MCP. Tudo o que se faz no painel se
 * faz pela API e pelo MCP (04/12/2026).
 */
import { describe, expect, it } from "vitest";
import { ASSISTANT_TOOLS } from "../src/catalog-profile.js";
import { MCP_TOOL_POLICIES } from "../src/permissions.js";
import { TOOL_ROUTES } from "../src/tool-routes.js";
import { connectWithFakeApi } from "./helpers/fake-api.js";

const ROUTE = "POST /v1/phone_numbers/sync";
const RESULT = { connections: 2, synced: 2, failed: 0, updated: 3, failures: [] };
const CUSTOMER = "c1000000-0000-4000-8000-0000000000c1";
const CONNECTION = "c2000000-0000-4000-8000-0000000000c2";
const FAILURE = {
  waba_connection_id: CONNECTION,
  customer_id: CUSTOMER,
  code: "reconnect_required",
  message: "O BotoZap não tem mais acesso aos números na Meta. Reconecte em Canais.",
};
const PARTIAL = { connections: 2, synced: 1, failed: 1, updated: 1, failures: [FAILURE] };

describe("sync_phone_numbers", () => {
  it("existe com anotações, scope e rota do contrato, fora do perfil assistant", async () => {
    const { client } = await connectWithFakeApi(() => Response.json({ data: RESULT }));
    const tool = (await client.listTools()).tools.find((t) => t.name === "sync_phone_numbers");
    expect(tool?.annotations).toEqual({ readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true });
    expect(tool?.description).toContain("reconnect_required");
    expect(tool?.description).toContain("rate_limited");
    expect(MCP_TOOL_POLICIES.sync_phone_numbers?.requiredScopes).toEqual(["numbers:write"]);
    expect(MCP_TOOL_POLICIES.sync_phone_numbers?.requiredRoutes).toEqual([ROUTE]);
    expect(TOOL_ROUTES.sync_phone_numbers).toEqual([ROUTE]);
    expect(ASSISTANT_TOOLS.has("sync_phone_numbers")).toBe(false);
  });

  it("sem argumento sincroniza a conta toda; com customer_id, só o Cliente", async () => {
    const { client, captured } = await connectWithFakeApi(() => Response.json({ data: RESULT }));
    const all = await client.callTool({ name: "sync_phone_numbers", arguments: {} });
    expect(all.structuredContent).toEqual({ data: RESULT });
    await client.callTool({ name: "sync_phone_numbers", arguments: { customer_id: CUSTOMER } });
    expect(captured).toEqual([
      { method: "POST", path: "/v1/phone_numbers/sync", body: {} },
      { method: "POST", path: "/v1/phone_numbers/sync", body: { customer_id: CUSTOMER } },
    ]);
  });

  it("a descrição separa a falta de acesso das outras falhas da Meta (botozap#2075)", async () => {
    const { client } = await connectWithFakeApi(() => Response.json({ data: RESULT }));
    const description = (await client.listTools()).tools.find((t) => t.name === "sync_phone_numbers")?.description ?? "";
    for (const trecho of [
      "409 reconnect_required se todas falharam por acesso",
      "sem autorização guardada",
      "erro 190",
      "erro 100/33 ou 404",
      "Configurações › Canais",
      "Se alguma falhou por outro erro da Meta, 502 meta_error",
    ]) {
      expect(description).toContain(trecho);
    }
  });

  // Resposta parcial (botozap#2173): continua 200, e failures diz qual conexão falhou e por quê.
  it("resposta parcial: failures chega inteira, com a conexão, o Cliente, o código e a mensagem", async () => {
    const { client } = await connectWithFakeApi(() => Response.json({ data: PARTIAL }));
    await client.listTools(); // o cliente guarda o outputSchema e passa a validar a resposta
    const result = await client.callTool({ name: "sync_phone_numbers", arguments: {} });
    expect(result.isError).not.toBe(true);
    expect(result.structuredContent).toEqual({ data: PARTIAL });
  });

  it("o schema de saída declara failures, com o code aberto a valor novo", async () => {
    const { client } = await connectWithFakeApi(() => Response.json({ data: RESULT }));
    const tool = (await client.listTools()).tools.find((t) => t.name === "sync_phone_numbers");
    const data = (tool?.outputSchema?.properties as Record<string, any>).data;
    expect(data.required).toContain("failures");
    const item = data.properties.failures.items;
    expect(item.required).toEqual(["waba_connection_id", "customer_id", "code", "message"]);
    expect(item.properties.code.anyOf).toEqual([{ type: "string", enum: ["reconnect_required", "meta_error"] }, { type: "string" }]);
  });

  it("a descrição manda olhar failures e reconectar os números com reconnect_required (botozap#2173)", async () => {
    const { client } = await connectWithFakeApi(() => Response.json({ data: RESULT }));
    const description = (await client.listTools()).tools.find((t) => t.name === "sync_phone_numbers")?.description ?? "";
    for (const trecho of [
      "failures",
      "waba_connection_id e customer_id (os mesmos de list_phone_numbers)",
      "Com failed maior que 0, olhe failures",
      "nas linhas com code reconnect_required, peça para reconectar os números daquela conexão",
      "create_setup_link e allowed_connection_types só no modo da conexão",
      "com meta_error, sincronize de novo depois",
    ]) {
      expect(description).toContain(trecho);
    }
  });

  it.each([
    [409, "reconnect_required"],
    [502, "meta_error"],
  ])("nenhuma conexão sincronizou: o %i %s da API vira erro estruturado", async (status, code) => {
    const { client } = await connectWithFakeApi(() => Response.json({ error: { code, message: "recusa" } }, { status }));
    const result = await client.callTool({ name: "sync_phone_numbers", arguments: {} });
    expect(result.isError).toBe(true);
    expect(result.structuredContent).toMatchObject({ error: { code, status } });
  });

  it("customer_id que não é uuid é recusado sem chamar a API", async () => {
    const { client, captured } = await connectWithFakeApi(() => Response.json({ data: RESULT }));
    const result = await client.callTool({ name: "sync_phone_numbers", arguments: { customer_id: "x" } });
    expect(result.isError).toBe(true);
    expect(captured).toEqual([]);
  });
});
