import { expect, it, vi } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { AjvJsonSchemaValidator } from "@modelcontextprotocol/sdk/validation/ajv";
import { buildServer } from "../src/server.js";
import { EVENT_RESOURCE_POLICY, MCP_TOOL_POLICIES } from "../src/permissions.js";
import { escoposERotas, listarFerramentas, perfisDoCatalogo } from "../scripts/catalogo-por-perfil.mjs";
import { validadorSobDemanda } from "./helpers/validador-sob-demanda.js";

/**
 * Compila no `AjvJsonSchemaValidator` do SDK o `outputSchema` de cada
 * ferramenta dos seis catálogos do `scripts/catalogo-por-perfil.mjs` (chave de
 * produção, chave sandbox e sessão OAuth do perfil assistant, cada um sem e com
 * as telas negociadas) e nomeia a ferramenta cujo schema o AJV recusa. Também
 * cai se uma ferramenta deixa de anunciar `outputSchema` ou se um catálogo
 * anuncia menos ferramentas que hoje.
 */

// Os catálogos com telas leem o HTML das telas do `dist`; os schemas não
// dependem dele, e o teste não depende do build.
vi.mock("node:fs/promises", async (original) => ({
  ...(await original<typeof import("node:fs/promises")>()),
  readFile: vi.fn(async () => '<main id="app"></main>'),
}));

const perfis = perfisDoCatalogo(escoposERotas({ MCP_TOOL_POLICIES, EVENT_RESOURCE_POLICY }));

/** Ferramentas que cada catálogo anuncia hoje: um catálogo menor que isso cai aqui. */
const MINIMO_DE_FERRAMENTAS: Record<keyof typeof perfis, number> = {
  completo: 334,
  completo_com_telas: 342,
  sandbox: 55,
  sandbox_com_telas: 56,
  assistant: 35,
  assistant_com_telas: 44,
};

/** Lista sem compilar nada: a compilação é a do teste, uma ferramenta por vez. */
class ClienteSemCompilar extends Client {
  constructor(info: ConstructorParameters<typeof Client>[0], options: ConstructorParameters<typeof Client>[1] = {}) {
    super(info, { ...options, jsonSchemaValidator: validadorSobDemanda() });
  }
}
const mcp = { buildServer, Client: ClienteSemCompilar, InMemoryTransport };

it.each(Object.keys(perfis) as (keyof typeof perfis)[])(
  "todo outputSchema do catálogo %s compila no AJV do SDK",
  async (perfil) => {
    const tools = await listarFerramentas(mcp, perfis[perfil]);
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
    expect(compilados).toBe(tools.length);
    expect(tools.length).toBeGreaterThanOrEqual(MINIMO_DE_FERRAMENTAS[perfil]);
  },
);
