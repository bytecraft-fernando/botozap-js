import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { buildServer, type ApiIdentity } from "../src/server.js";
import { EVENT_RESOURCE_POLICY, MCP_TOOL_POLICIES } from "../src/permissions.js";
import {
  AMBIENTE_DO_CATALOGO,
  contratoDiferenteEntrePerfis,
  escoposERotas,
  listarFerramentas,
  listarPorPerfil,
} from "../scripts/catalogo-por-perfil.mjs";
import { quebrasDeDicas, quebrasDeEntrada, quebrasDeSaida } from "./helpers/compatibilidade-de-schema.js";
import { MESSAGE_ID, CONVERSATION_ID, PHONE_ID } from "./contract-fixtures.js";
import { fullAccessIdentity } from "./helpers/identity.js";
import { validadorSobDemanda } from "./helpers/validador-sob-demanda.js";

// Os catálogos com telas leem o HTML das telas do `dist`; o contrato das
// ferramentas não depende dele, e o teste não depende do build.
vi.mock("node:fs/promises", async (original) => ({
  ...(await original<typeof import("node:fs/promises")>()),
  readFile: vi.fn(async () => '<main id="app"></main>'),
}));

type Schema = Record<string, any>;
type Ferramenta = { name: string; inputSchema: Schema; outputSchema?: Schema; annotations?: Record<string, unknown> };
type Perfil = { identidade: ApiIdentity; telas: boolean; env?: Record<string, string> };
type Base = {
  provenance: Record<string, unknown>;
  perfis: Record<string, Perfil>;
  tools: Array<Ferramenta & { perfis: string[] }>;
};

/**
 * A versão publicada que a base guarda, em tests/fixtures/mcp-publicado.json.
 * Sobe para a 1.0.0 quando ela for publicada: o README da pasta diz como.
 */
const PUBLICADA = {
  version: "0.28.0",
  sha256: "de72497531aa33d61acc34a72230d94ef2a12dcd68bf1ad01d587d3897061945",
};

/**
 * Diferenças de propósito entre a versão publicada e a de hoje, uma por linha,
 * com o motivo e onde estão escritas. Qualquer outra diferença derruba o teste,
 * e cada uma desta lista tem de continuar acontecendo, para não sobrar exceção
 * velha. Quando a base sobe de versão, sai daqui o que a versão nova já publicou.
 */
const MUDANCAS_DE_PROPOSITO = [
  {
    quebra: "configure_radar_stage_rule perfil: saiu de sandbox",
    motivo:
      "A API sempre recusou a chave sandbox nessa rota (403 sandbox_forbidden): a ferramenta deixou de aparecer para quem nunca pôde usá-la.",
    onde:
      "docs/migracao-1.0.md (MCP: A chave sandbox deixa de ver configure_radar_stage_rule) e .changeset/menores-revisoes-118-119.md (fase 2 da botozap#423)",
  },
  {
    quebra: "configure_radar_stage_rule perfil: saiu de sandbox_com_telas",
    motivo: "A mesma mudança, no catálogo da chave sandbox com as telas negociadas.",
    onde: "docs/migracao-1.0.md e .changeset/menores-revisoes-118-119.md, os mesmos da linha acima",
  },
  {
    quebra: "ai_memory_create_entry dica: destructiveHint: false → true",
    motivo:
      "A entrada manual nasce ativa, sem aprovação nem publicação, e vale na hora: sem contact_id, nas instruções do agente; com contact_id, como dado do contato. É a regra de ai-tool-effects.ts, que já punha editar, aprovar, reativar e publicar entre as destrutivas.",
    onde:
      "docs/migracao-1.0.md (MCP: Criar entrada de memória passa a ser destrutiva) e .changeset/mcp-memoria-destrutiva-e-orientacao.md (botozap#423)",
  },
];

const base = JSON.parse(readFileSync(new URL("./fixtures/mcp-publicado.json", import.meta.url), "utf8")) as Base;
const mcp = { buildServer, Client, InMemoryTransport };

type Tipo = "entrada" | "saída" | "dica" | "perfil";
type Quebra = { tipo: Tipo; texto: string };

/**
 * O catálogo mais largo de hoje (chave de produção, telas negociadas), com os
 * escopos da versão publicada mais os de hoje: diz que ferramentas existem nas
 * duas versões e traz o contrato de cada uma.
 */
async function catalogoMaisLargo(): Promise<Map<string, Ferramenta>> {
  const perfil = base.perfis.completo_com_telas!;
  const escopos = [...new Set([...perfil.identidade.scopes, ...escoposERotas({ MCP_TOOL_POLICIES, EVENT_RESOURCE_POLICY }).escopos])];
  const tools: Ferramenta[] = await listarFerramentas(mcp, { ...perfil, identidade: { ...perfil.identidade, scopes: escopos } });
  return new Map(tools.map((tool) => [tool.name, tool]));
}

/** Compara as ferramentas que existem nas duas versões; a que sumiu cai na base da superfície congelada. */
function comparar(hoje: Map<string, Ferramenta>, perfisDeHoje: Record<string, Ferramenta[]>): Quebra[] {
  const quebras: Quebra[] = [];
  const anotar = (tipo: Tipo, nome: string, detalhes: string[]) =>
    quebras.push(...detalhes.map((detalhe) => ({ tipo, texto: `${nome} ${tipo}: ${detalhe}` })));
  const nomesPorPerfil = Object.fromEntries(
    Object.entries(perfisDeHoje).map(([perfil, tools]) => [perfil, new Set(tools.map((tool) => tool.name))]),
  );
  for (const publicada of base.tools) {
    const atual = hoje.get(publicada.name);
    if (!atual) continue;
    anotar("entrada", publicada.name, quebrasDeEntrada(publicada.inputSchema, atual.inputSchema));
    if (publicada.outputSchema) {
      anotar(
        "saída",
        publicada.name,
        atual.outputSchema ? quebrasDeSaida(publicada.outputSchema, atual.outputSchema) : ["o outputSchema saiu"],
      );
    }
    anotar("dica", publicada.name, quebrasDeDicas(publicada.annotations, atual.annotations));
    anotar(
      "perfil",
      publicada.name,
      publicada.perfis.filter((perfil) => !nomesPorPerfil[perfil]?.has(publicada.name)).map((perfil) => `saiu de ${perfil}`),
    );
  }
  return quebras;
}

describe(`@botozap/mcp publicado (${PUBLICADA.version}) contra o de hoje`, () => {
  let quebras: Quebra[] = [];
  let perfisDeHoje: Record<string, Ferramenta[]> = {};
  const deProposito = new Set(MUDANCAS_DE_PROPOSITO.map((mudanca) => mudanca.quebra));
  const inesperadas = (tipo: Tipo) =>
    quebras.filter((quebra) => quebra.tipo === tipo && !deProposito.has(quebra.texto)).map((quebra) => quebra.texto);

  beforeAll(async () => {
    perfisDeHoje = await listarPorPerfil(mcp, base.perfis);
    quebras = comparar(await catalogoMaisLargo(), perfisDeHoje);
  }, 60_000);

  it("a base é o tarball publicado da versão fixada, coletado sem chamar a API", () => {
    expect(base.provenance).toMatchObject({ package: "@botozap/mcp", ...PUBLICADA, apiCalls: 0 });
    const perfis = Object.keys(base.perfis);
    for (const tool of base.tools) {
      expect(tool.perfis, tool.name).toContain("completo_com_telas");
      expect(perfis, tool.name).toEqual(expect.arrayContaining(tool.perfis));
    }
    // Nenhum perfil vazio: a comparação de cada um tem o que comparar.
    for (const perfil of perfis) expect(base.tools.some((tool) => tool.perfis.includes(perfil)), perfil).toBe(true);
  });

  it("toda entrada que a versão publicada aceitava continua aceita", () => {
    expect(inesperadas("entrada")).toEqual([]);
  });

  it("todo campo e tipo da saída publicada continua, e a saída pode crescer", () => {
    expect(inesperadas("saída")).toEqual([]);
  });

  it("as quatro dicas continuam as mesmas", () => {
    expect(inesperadas("dica")).toEqual([]);
  });

  it("a ferramenta continua em cada perfil em que estava", () => {
    expect(inesperadas("perfil")).toEqual([]);
  });

  it("o contrato de cada ferramenta é o mesmo nos perfis fora do assistant, e a comparação de um vale para todos", () => {
    expect(contratoDiferenteEntrePerfis(perfisDeHoje)).toEqual([]);
  });

  it("o ambiente do MCP remoto no shell não muda a coleta, e volta como estava", async () => {
    const shell = {
      BOTOZAP_MCP_UI_ACCOUNTS: "00000000-0000-4000-8000-0000000000bb",
      BOTOZAP_MCP_OAUTH_CLIENT_PROFILES: "00000000-0000-4000-8000-0000000000bb:assistant",
      BOTOZAP_MCP_UI_DOMAIN: "https://telas.example.test",
    };
    expect(Object.keys(shell).sort()).toEqual([...AMBIENTE_DO_CATALOGO].sort());
    const antes = Object.fromEntries(AMBIENTE_DO_CATALOGO.map((nome) => [nome, process.env[nome]]));
    Object.assign(process.env, shell);
    try {
      for (const perfil of ["completo_com_telas", "assistant_com_telas"]) {
        const tools: Ferramenta[] = await listarFerramentas(mcp, base.perfis[perfil]!);
        expect(tools.map((tool) => tool.name), perfil).toEqual(perfisDeHoje[perfil]!.map((tool) => tool.name));
      }
      for (const [nome, valor] of Object.entries(shell)) expect(process.env[nome], nome).toBe(valor);
    } finally {
      for (const [nome, valor] of Object.entries(antes)) {
        if (valor === undefined) delete process.env[nome];
        else process.env[nome] = valor;
      }
    }
  });

  it("cada mudança de propósito da lista ainda acontece e diz o motivo e onde está escrita", () => {
    for (const mudanca of MUDANCAS_DE_PROPOSITO) {
      expect(quebras.map((quebra) => quebra.texto)).toContain(mudanca.quebra);
      expect(mudanca.motivo.trim()).not.toBe("");
      expect(mudanca.onde.trim()).not.toBe("");
    }
  });
});

describe("compatibilidade das ferramentas de envio antigas", () => {
  it("executes all three legacy send tools without an idempotency key", async () => {
    const calls: Array<{ method: string; path: string; headers: Headers }> = [];
    const server = await buildServer({ apiKey: "bz_live_compatibility", baseUrl: "https://api.test/v1", fetch: async (input, init) => {
      const path = new URL(String(input)).pathname;
      const method = init?.method ?? "GET";
      calls.push({ method, path, headers: new Headers(init?.headers) });
      if (path === `/v1/conversations/${CONVERSATION_ID}`) return Response.json({ data: { phone_number_id: PHONE_ID, contact: { wa_id: "5511999999999" } } });
      if (path !== "/v1/messages" || method !== "POST") throw new Error("Unexpected legacy API call");
      return Response.json({ id: MESSAGE_ID, wamid: "wamid.compat", to: "5511999999999", status: "sent" });
    } }, fullAccessIdentity);
    const [ct, st] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "legacy-send-compatibility", version: "1" }, { jsonSchemaValidator: validadorSobDemanda() });
    try {
      await Promise.all([server.connect(st), client.connect(ct)]);
      for (const [name, args] of [
        ["send_message", { to: "5511999999999", type: "text", text: { body: "Olá" } }],
        ["send_media_message", { to: "5511999999999", type: "image", link: "https://example.test/image.png" }],
        ["reply_to_conversation", { conversation_id: CONVERSATION_ID, text: { body: "Olá" } }],
      ] as const) {
        const result = await client.callTool({ name, arguments: args });
        expect(result.isError, `${name}: ${JSON.stringify(result)}`).not.toBe(true);
      }
      expect(calls.filter(call => call.method === "POST")).toHaveLength(3);
      expect(calls.every(call => !call.headers.has("idempotency-key"))).toBe(true);
    } finally { await client.close(); await server.close(); }
  });
});

describe("as regras da comparação", () => {
  const objeto = (properties: Schema, required: string[] = []) => ({ type: "object", properties, required });
  const texto = { type: "string" };

  it("entrada: recusa obrigatório novo no fundo, enum que encolhe e restrição nova de texto", () => {
    for (const [antes, depois] of [
      [objeto({ x: objeto({ y: texto }) }), objeto({ x: objeto({ y: texto }, ["y"]) })],
      [{ type: "string", enum: ["a", "b"] }, { type: "string", enum: ["a"] }],
      [texto, { type: "string", minLength: 1 }],
    ]) expect(quebrasDeEntrada(antes!, depois!)).not.toEqual([]);
  });

  it("entrada: recusa restrição ao lado da união, campo novo fora dos campos livres e palavra-chave sem prova", () => {
    const ramo = objeto({ a: texto });
    expect(quebrasDeEntrada({ anyOf: [ramo] }, { anyOf: [ramo], required: ["b"], properties: { b: texto } })).toEqual([
      "$: campo obrigatório novo: b",
    ]);
    expect(
      quebrasDeEntrada(
        { type: "object", additionalProperties: texto },
        { type: "object", properties: { x: { type: "number" } }, additionalProperties: texto },
      ),
    ).toEqual(["$.x: o tipo encolheu"]);
    expect(quebrasDeEntrada(objeto({}), { ...objeto({}), patternProperties: { "^x": texto } })).toEqual([
      "$: patternProperties mudou sem prova de compatibilidade",
    ]);
    const anulavel = { anyOf: [texto, { type: "null" }] };
    expect(quebrasDeEntrada(anulavel, { ...anulavel, minLength: 5 })).toEqual([
      "$: minLength ao lado da união mudou sem prova de compatibilidade",
    ]);
    expect(quebrasDeEntrada({ anyOf: [texto] }, { anyOf: [texto], not: { const: "x" } })).toEqual([
      "$: not ao lado da união mudou sem prova de compatibilidade",
    ]);
    expect(quebrasDeEntrada({ ...anulavel, description: "antes" }, { ...anulavel, description: "depois" })).toEqual([]);
  });

  it("saída: recusa campo que sai, tipo trocado, null novo, valor de enum que sai e obrigatório que vira opcional", () => {
    const status = { type: "string", enum: ["active", "ended"] };
    expect(quebrasDeSaida(objeto({ id: texto, nome: texto }), objeto({ id: texto }))).toEqual(["$.nome: o campo saiu"]);
    expect(quebrasDeSaida(objeto({ id: texto }), objeto({ id: { type: "number" } }))).toEqual(["$.id: tipo novo: number"]);
    expect(quebrasDeSaida(objeto({ id: texto }), objeto({ id: { type: ["string", "null"] } }))).toEqual(["$.id: tipo novo: null"]);
    expect(quebrasDeSaida(objeto({ status }), objeto({ status: { type: "string", enum: ["active"] } }))).toEqual([
      '$.status: o valor "ended" saiu',
    ]);
    expect(quebrasDeSaida(objeto({ id: texto }, ["id"]), objeto({ id: texto }))).toEqual(["$.id: deixou de ser obrigatório"]);
  });

  it("saída: recusa objeto que vira união com um ramo mais pobre, e lista que ganha item de outro tipo", () => {
    const completo = objeto({ id: texto, nome: texto }, ["id", "nome"]);
    expect(quebrasDeSaida(objeto({ data: completo }), objeto({ data: { anyOf: [completo, objeto({ id: texto }, ["id"])] } }))).toEqual([
      "$.data: um ramo de hoje perde o que o objeto publicado garantia ($.data.nome: o campo saiu)",
    ]);
    expect(quebrasDeSaida(objeto({ id: texto }, ["id"]), { anyOf: [objeto({ id: texto }, ["id"]), { type: "object" }] })).toEqual([
      "$: um ramo de hoje perde o que o objeto publicado garantia ($.id: o campo saiu)",
    ]);
    // O caso da revisão: o resultado do teste de webhook vira união com um ramo sem `success`.
    const resultado = objeto({ success: { type: "boolean" }, status_code: { type: "integer" } }, ["success", "status_code"]);
    const pobre = objeto({ health_status: texto });
    expect(quebrasDeSaida(objeto({ data: resultado }), objeto({ data: { anyOf: [resultado, pobre] } }))).toEqual([
      "$.data: um ramo de hoje perde o que o objeto publicado garantia ($.data.success: o campo saiu; $.data.status_code: o campo saiu)",
    ]);
    // Um ramo com um formato que já existia, sem os campos dele, não é formato novo.
    const a = objeto({ type: { const: "a" }, x: texto }, ["type", "x"]);
    expect(quebrasDeSaida({ anyOf: [a] }, { anyOf: [a, objeto({ type: { const: "a" } }, ["type"])] })).toEqual([
      "$: um ramo de hoje perde o que o objeto publicado garantia ($.x: o campo saiu)",
    ]);
    // Nem um `type` de outro tipo JSON: quem lê o `type` como texto receberia um número.
    expect(quebrasDeSaida({ anyOf: [a] }, { anyOf: [a, objeto({ type: { type: "number" } }, ["type"])] })).toEqual([
      "$: um ramo de hoje perde o que o objeto publicado garantia ($.type: tipo novo: number; $.x: o campo saiu)",
    ]);
    // Só o `type` escolhe o formato: um campo obrigatório fechado qualquer, não.
    const conversa = objeto({ id: texto, status: { type: "string", enum: ["active", "ended"] } }, ["id", "status"]);
    expect(quebrasDeSaida(objeto({ data: conversa }), objeto({ data: { anyOf: [conversa, objeto({ status: texto }, ["status"])] } }))).toEqual([
      "$.data: um ramo de hoje perde o que o objeto publicado garantia ($.data.id: o campo saiu)",
    ]);
    const apagado = objeto({ id: texto, deleted: { type: "boolean", const: true } }, ["id", "deleted"]);
    expect(
      quebrasDeSaida(apagado, { anyOf: [apagado, objeto({ deleted: { type: "boolean", const: false } }, ["deleted"])] }),
    ).toEqual(["$: um ramo de hoje perde o que o objeto publicado garantia ($.id: o campo saiu; $.deleted: o valor true saiu)"]);
    const lista = (items: Schema) => ({ type: "array", items });
    expect(quebrasDeSaida(lista(texto), { anyOf: [lista(texto), lista({ type: "number" })] })).toEqual([
      "$: um ramo de hoje perde o que a lista publicada garantia ($[]: tipo novo: number)",
    ]);
  });

  it("saída: palavra-chave sem prova só passa igual", () => {
    const a = objeto({ a: texto }, ["a"]);
    const b = objeto({ b: texto }, ["b"]);
    expect(quebrasDeSaida({ allOf: [a, b] }, { allOf: [a, {}] })).toEqual(["$: allOf mudou sem prova de compatibilidade"]);
    expect(quebrasDeSaida({ allOf: [a, b] }, { allOf: [a, b] })).toEqual([]);
  });

  it("saída: aceita campo novo, valor novo, enum aberto da fase 2, formato novo numa união e schema recursivo", () => {
    const status = { type: "string", enum: ["active", "ended"] };
    const json = { anyOf: [texto, { type: "null" }, { type: "array", items: { $ref: "#/properties/meta" } }] };
    for (const [antes, depois] of [
      [objeto({ id: texto }, ["id"]), objeto({ id: texto, novo: texto }, ["id"])],
      [objeto({ status }), objeto({ status: { type: "string", enum: ["active", "ended", "paused"] } })],
      [objeto({ status }), objeto({ status: { anyOf: [status, texto] } })],
      [
        { type: "array", items: { anyOf: [objeto({ type: { const: "a" }, x: texto }, ["type"])] } },
        {
          type: "array",
          items: { anyOf: [objeto({ type: { const: "a" }, x: texto }, ["type"]), objeto({ type: texto }, ["type"])] },
        },
      ],
      [objeto({ meta: json }), objeto({ meta: json })],
      // Formato novo com o valor novo no campo que escolhe o formato.
      [
        { anyOf: [objeto({ type: { const: "a" }, x: texto }, ["type", "x"])] },
        {
          anyOf: [
            objeto({ type: { const: "a" }, x: texto }, ["type", "x"]),
            objeto({ type: { const: "b" }, y: texto }, ["type", "y"]),
          ],
        },
      ],
      // Um ramo que mantém os campos de um publicado e acrescenta outro.
      [objeto({ id: texto }, ["id"]), { anyOf: [objeto({ id: texto }, ["id"]), objeto({ id: texto, extra: texto }, ["id"])] }],
    ]) expect(quebrasDeSaida(antes!, depois!)).toEqual([]);
  });

  it("dicas: qualquer troca das quatro aparece", () => {
    const dicas = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
    expect(quebrasDeDicas(dicas, { ...dicas, openWorldHint: true })).toEqual(["openWorldHint: false → true"]);
    expect(quebrasDeDicas(dicas, { ...dicas })).toEqual([]);
  });
});
