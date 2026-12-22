/** As ferramentas do pacote de e-mails: rota, escopo, o QR como imagem e o que não chega à API. */
import { expect, it } from "vitest";
import { ASSISTANT_TOOLS } from "../src/catalog-profile.js";
import { MCP_TOOL_POLICIES } from "../src/permissions.js";
import { connectWithFakeApi } from "./helpers/fake-api.js";

const CUSTOMER = "c1000000-0000-4000-8000-0000000000c1";
const PACK = { id: "ba000000-0000-4000-8000-0000000000c1", customer_id: CUSTOMER, emails: 10000, amount_cents: 2900, status: "open", expires_at: "2026-12-24T12:00:00+00:00" };
const pix = { payload: "PIX-FICTICIO", encoded_image: "UE5H" };
const { id } = PACK;
const DO_CLIENTE = `/v1/customers/${CUSTOMER}/email_packs`;

it("pedem o escopo de cobrança, fora do sandbox e do perfil assistant", async () => {
  const { client } = await connectWithFakeApi(() => Response.json({ data: PACK }));
  const tools = (await client.listTools()).tools.filter((t) => t.name.includes("email_pack"));
  expect(tools).toHaveLength(5);
  for (const { name, annotations } of tools) {
    expect(MCP_TOOL_POLICIES[name]).toMatchObject({ sandbox: false, requiredScopes: [annotations?.readOnlyHint ? "billing:read" : "billing:write"] });
    expect(ASSISTANT_TOOLS.has(name)).toBe(false);
  }
});

it.each([
  ["create_email_pack", { customer_id: CUSTOMER, cpf_cnpj: "52998224725", email: "voce@loja.com.br" }, { method: "POST", path: DO_CLIENTE, body: { cpf_cnpj: "52998224725", email: "voce@loja.com.br" } }],
  ["get_email_pack_pix", { id }, { method: "GET", path: `/v1/email_packs/${id}/pix`, body: undefined }],
])("%s: o copia e cola no texto, o QR só na imagem", async (name, args, pedido) => {
  const { client, captured } = await connectWithFakeApi(() => Response.json({ data: { ...PACK, pix } }));
  await client.listTools();
  const result = await client.callTool({ name, arguments: args });
  const esperado = { data: { ...PACK, pix: { payload: pix.payload } } };
  expect(result.structuredContent).toEqual(esperado);
  expect(result.content).toEqual([{ type: "text", text: JSON.stringify(esperado) }, { type: "image", mimeType: "image/png", data: pix.encoded_image }]);
  expect(captured).toEqual([pedido]);
});

it.each([
  ["list_email_packs", { customer_id: CUSTOMER }, "GET", DO_CLIENTE, [PACK]],
  ["get_email_pack", { id }, "GET", `/v1/email_packs/${id}`, PACK],
  ["check_email_pack", { id }, "POST", `/v1/email_packs/${id}/check`, PACK],
])("%s", async (name, args, method, path, data) => {
  const { client, captured } = await connectWithFakeApi(() => Response.json({ data }));
  await client.listTools();
  expect((await client.callTool({ name, arguments: args })).structuredContent).toEqual({ data });
  expect(captured).toEqual([{ method, path, body: undefined }]);
});

it("argumento a mais não cobra, e a recusa não repete os dados de quem paga", async () => {
  const { client, captured } = await connectWithFakeApi(() => Response.json({ error: { code: "invalid_document", message: "Recusado: 52998224725" } }, { status: 422 }));
  expect((await client.callTool({ name: "create_email_pack", arguments: { customer_id: CUSTOMER, account_id: CUSTOMER } })).isError).toBe(true);
  expect(captured).toEqual([]);
  const recusa = await client.callTool({ name: "create_email_pack", arguments: { customer_id: CUSTOMER, cpf_cnpj: "529.982.247-25" } });
  expect(recusa.isError).toBe(true);
  expect(JSON.stringify(recusa)).not.toContain("52998224725");
});
