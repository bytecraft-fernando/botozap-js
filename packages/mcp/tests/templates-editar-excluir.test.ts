/**
 * Editar e excluir template pelo MCP, como no painel (29/10/2026: "tudo que se
 * faz no painel se faz na API"): update_template com components e delete_template.
 * As recusas da Meta seguem o contrato da botozap#2075: 409 reconnect_required
 * quando o número perdeu o acesso, 404 not_found quando o template saiu da Meta
 * e 502 meta_error no resto.
 */
import { describe, expect, it } from "vitest";
import { ASSISTANT_TOOLS } from "../src/catalog-profile.js";
import { MCP_TOOL_POLICIES } from "../src/permissions.js";
import { TOOL_ROUTES } from "../src/tool-routes.js";
import { connectWithFakeApi } from "./helpers/fake-api.js";

const ID = "d1000000-0000-4000-8000-0000000000d1";
const BODY = [{ type: "BODY", text: "Oi!" }];
const TEMPLATE = {
  id: ID,
  name: "regua_2h",
  language: "pt_BR",
  category: "MARKETING",
  status: "PENDING",
  components: BODY,
  waba_connection_id: "e1000000-0000-4000-8000-0000000000e1",
  meta_template_id: "1",
  rejection_reason: null,
  opt_out_buttons: [],
  last_synced_at: null,
  created_at: "2026-10-30T00:00:00Z",
  updated_at: "2026-10-30T00:00:00Z",
};

describe("templates: editar e excluir", () => {
  it("update_template com components faz PATCH com os componentes e a categoria", async () => {
    const { client, captured } = await connectWithFakeApi(() => Response.json({ data: TEMPLATE }));
    const result = await client.callTool({ name: "update_template", arguments: { id: ID, components: BODY, category: "UTILITY" } });
    expect(result.isError, JSON.stringify(result.content)).toBeFalsy();
    expect(captured).toEqual([{ method: "PATCH", path: `/v1/templates/${ID}`, body: { components: BODY, category: "UTILITY" } }]);
  });

  it("delete_template faz DELETE e devolve { id, deleted }", async () => {
    const { client, captured } = await connectWithFakeApi(() => Response.json({ data: { id: ID, deleted: true } }));
    const result = await client.callTool({ name: "delete_template", arguments: { id: ID } });
    expect(result.structuredContent).toEqual({ data: { id: ID, deleted: true } });
    expect(captured).toEqual([{ method: "DELETE", path: `/v1/templates/${ID}`, body: undefined }]);
    const tool = (await client.listTools()).tools.find((t) => t.name === "delete_template");
    expect(tool?.annotations).toEqual({ readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true });
    expect(MCP_TOOL_POLICIES.delete_template?.requiredScopes).toEqual(["templates:write"]);
    expect(TOOL_ROUTES.delete_template).toEqual(["DELETE /v1/templates/:id"]);
    expect(ASSISTANT_TOOLS.has("delete_template")).toBe(false);
  });

  it.each([
    [
      "update_template",
      "com acesso ou sem resposta, 404 not_found",
      "no 404 not_found que diz que a Meta não encontra mais o template, rode sync_templates, que tira o template daqui se ele saiu da Meta ou responde 409 reconnect_required se o número perdeu o acesso",
    ],
    [
      "delete_template",
      "sem acesso ou sem resposta, 409 reconnect_required",
      "no 404 not_found que diz que a Meta não encontra mais o template, rode sync_templates para tirá-lo daqui também",
    ],
  ])("a descrição de %s diz o que fazer com as recusas da Meta, pelo code (botozap#2075)", async (name, semResposta, no404) => {
    const { client } = await connectWithFakeApi(() => Response.json({ data: TEMPLATE }));
    const description = (await client.listTools()).tools.find((t) => t.name === name)?.description ?? "";
    for (const trecho of [
      "erro 190",
      "100/33 ou 404",
      semResposta,
      "A ferramenta tem outros 409 e 404: decida pelo code e pela mensagem.",
      "No 409 reconnect_required, peça para, em Configurações › Canais, clicar em Reconectar (ou Conectar de novo) na linha do número",
      no404,
      "502 meta_error; quando a Meta informa o código do erro, ele vem no texto da mensagem, só para leitura.",
    ]) {
      expect(description).toContain(trecho);
    }
    expect(description).not.toContain("metaCode");
  });

  it("o excluir diz que nada é apagado aqui quando a Meta recusa", async () => {
    const { client } = await connectWithFakeApi(() => Response.json({ data: TEMPLATE }));
    const description = (await client.listTools()).tools.find((t) => t.name === "delete_template")?.description ?? "";
    expect(description).toContain("Quando a Meta recusa, nada é apagado aqui");
    expect(description).toContain("com acesso, 404 not_found, com a mensagem de que a Meta não encontra mais o template, porque ele já saiu de lá");
  });

  it.each([
    ["update_template", 409, "reconnect_required", { id: ID, components: BODY }],
    ["update_template", 404, "not_found", { id: ID, components: BODY }],
    ["update_template", 502, "meta_error", { id: ID, components: BODY }],
    ["delete_template", 409, "reconnect_required", { id: ID }],
    ["delete_template", 404, "not_found", { id: ID }],
    ["delete_template", 502, "meta_error", { id: ID }],
  ])("%s: o %i %s da API vira erro estruturado", async (name, status, code, args) => {
    const { client } = await connectWithFakeApi(() => Response.json({ error: { code, message: "recusa" } }, { status }));
    const result = await client.callTool({ name, arguments: args });
    expect(result.isError).toBe(true);
    expect(result.structuredContent).toMatchObject({ error: { code, status } });
  });
});
