/**
 * import_opportunities e import_demands: o Importar planilha de Oportunidades e demandas pelo
 * MCP (`POST /v1/{opportunities,demands}/import`). Tudo o que se faz no painel se faz pela API
 * e pelo MCP.
 */
import { describe, expect, it } from "vitest";
import { ASSISTANT_TOOLS } from "../src/catalog-profile.js";
import { MCP_TOOL_POLICIES } from "../src/permissions.js";
import { TOOL_ROUTES } from "../src/tool-routes.js";
import { connectWithFakeApi } from "./helpers/fake-api.js";

const CUSTOMER = "c1000000-0000-4000-8000-0000000000c1";
const CONTACT = "c2000000-0000-4000-8000-0000000000c2";
const RESULT = {
  created: 1,
  updated: 1,
  refused: [{ line: 3, code: "contact_not_found", message: "Nenhum contato com este contact_id neste negócio." }],
  records: [
    { line: 1, id: "d1000000-0000-4000-8000-0000000000d1", outcome: "created" },
    { line: 2, id: "d2000000-0000-4000-8000-0000000000d2", outcome: "updated" },
  ],
};

describe.each([
  ["import_demands", "/v1/demands/import"],
  ["import_opportunities", "/v1/opportunities/import"],
])("%s", (name, path) => {
  it("existe com anotações, scope e rota do contrato, fora do perfil assistant", async () => {
    const { client } = await connectWithFakeApi(() => Response.json({ data: RESULT }));
    const tool = (await client.listTools()).tools.find((t) => t.name === name);
    expect(tool?.annotations).toEqual({ readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false });
    expect(MCP_TOOL_POLICIES[name]?.requiredScopes).toEqual(["crm:write"]);
    expect(MCP_TOOL_POLICIES[name]?.requiredRoutes).toEqual([`POST ${path}`]);
    expect(MCP_TOOL_POLICIES[name]?.sandbox).toBe(true);
    expect(TOOL_ROUTES[name]).toEqual([`POST ${path}`]);
    expect(ASSISTANT_TOOLS.has(name)).toBe(false);
  });

  it("manda o corpo como veio e devolve o resultado de cada linha, com o code aberto a valor novo", async () => {
    const novo = { ...RESULT, refused: [{ line: 3, code: "algo_novo", message: "Outro motivo." }] };
    const { client, captured } = await connectWithFakeApi(() => Response.json({ data: novo }));
    await client.listTools(); // o cliente guarda o outputSchema e passa a validar a resposta
    const args = {
      customer_id: CUSTOMER,
      key_field: "numero_do_processo",
      new_fields: [{ key: "numero_do_processo", label: "Número do processo" }],
      rows: [
        { phone: "+55 66 99999-0001", title: "Lote 45", metadata: { numero_do_processo: "123/2025" } },
        { contact_id: CONTACT, title: "Lote 12", metadata: { numero_do_processo: 98 } },
      ],
    };
    const result = await client.callTool({ name, arguments: args });
    expect(result.isError).not.toBe(true);
    expect(result.structuredContent).toEqual({ data: novo });
    expect(captured).toEqual([{ method: "POST", path, body: args }]);
  });

  it("recusa antes da API o corpo fora do contrato", async () => {
    const { client, captured } = await connectWithFakeApi(() => Response.json({ data: RESULT }));
    for (const args of [
      { customer_id: CUSTOMER, rows: [] },
      { customer_id: CUSTOMER, rows: Array.from({ length: 501 }, () => ({ phone: "66999990001", title: "x" })) },
      { customer_id: CUSTOMER, key_field: "Número", rows: [{ phone: "66999990001", title: "x" }] },
      { customer_id: "loja", rows: [{ phone: "66999990001", title: "x" }] },
    ]) {
      expect((await client.callTool({ name, arguments: args })).isError).toBe(true);
    }
    expect(captured).toEqual([]);
  });

  it("a descrição diz que não cria contato, o que faz a key_field e o que pede new_fields", async () => {
    const { client } = await connectWithFakeApi(() => Response.json({ data: RESULT }));
    const description = (await client.listTools()).tools.find((t) => t.name === name)?.description ?? "";
    for (const trecho of ["não cria contato", "key_field", "sem key_field, importar de novo duplica", "contacts:write e a chave de produção", "Exige scope crm:write"]) {
      expect(description).toContain(trecho);
    }
  });
});
