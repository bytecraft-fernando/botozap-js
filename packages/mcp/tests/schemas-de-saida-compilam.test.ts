import { afterEach, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { AjvJsonSchemaValidator } from "@modelcontextprotocol/sdk/validation/ajv";
import { buildServer } from "../src/server.js";
import { fullAccessIdentity } from "./helpers/identity.js";
import { validadorSobDemanda } from "./helpers/validador-sob-demanda.js";

/**
 * O `Client` do SDK compila no AJV o `outputSchema` de cada ferramenta para
 * validar o `structuredContent`; um schema que o AJV não compila derruba o
 * `listTools` de quem usa o validador padrão. Os testes que listam o catálogo
 * com o validador sob demanda não compilam esses schemas, então quem confere
 * todos eles, nos dois catálogos completos, é este arquivo.
 */
const clients: Client[] = [];
afterEach(async () => {
  await Promise.allSettled(clients.splice(0).map((client) => client.close()));
});

const capacidadeUi = { extensions: { "io.modelcontextprotocol/ui": { mimeTypes: ["text/html;profile=mcp-app"] } } };

async function listar(ui: boolean) {
  const fetch = async () => Response.json({ data: [] });
  const server = await buildServer({ apiKey: "bz_live_test", baseUrl: "https://api.test/v1", uiEnabled: ui, fetch }, fullAccessIdentity);
  const client = new Client(
    { name: "schemas-de-saida", version: "1" },
    { capabilities: ui ? (capacidadeUi as object) : {}, jsonSchemaValidator: validadorSobDemanda() },
  );
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  clients.push(client);
  return (await client.listTools()).tools;
}

it.each([
  { catalogo: "sem UI", ui: false },
  { catalogo: "com UI negociada", ui: true },
])("todo outputSchema do catálogo $catalogo compila no AJV do SDK", async ({ ui }) => {
  const tools = await listar(ui);
  if (ui) expect(tools.map((tool) => tool.name)).toContain("open_botozap");
  const ajv = new AjvJsonSchemaValidator();
  const recusados: string[] = [];
  let compilados = 0;
  for (const tool of tools) {
    if (!tool.outputSchema) continue;
    try {
      ajv.getValidator(tool.outputSchema);
      compilados++;
    } catch (error) {
      recusados.push(`${tool.name}: ${(error as Error).message}`);
    }
  }
  expect(recusados).toEqual([]);
  expect(compilados).toBeGreaterThan(0);
});
