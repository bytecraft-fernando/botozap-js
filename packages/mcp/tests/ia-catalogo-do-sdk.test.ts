/**
 * Trava do monorepo para o catálogo de IA. Fora dele, com o SDK em `^1`, o MCP
 * pula a operação ou o tipo de campo que não conhece (tests/ia-sdk-mais-novo).
 * Aqui, quem acrescenta operação ou tipo de campo no SDK precisa classificar a
 * operação em ai-tool-effects.ts e registrar o tipo em tools/ai.ts. O tipo do
 * campo que já existe fica congelado em tests/ia-tipo-de-campo-congelado.
 */
import { AI_OPERATIONS } from "@botozap/sdk";
import { describe, expect, it } from "vitest";
import { aiOperationName, classifyAiOperations, type AiOperation } from "../src/ai-operations.js";
import { aiToolInput } from "../src/tools/ai.js";

describe("SDK do workspace", () => {
  it("toda operação de IA tem classificação de efeitos", () => {
    expect(classifyAiOperations(AI_OPERATIONS).unclassified).toEqual([]);
  });

  it("todo campo das operações de IA tem tipo conhecido", () => {
    const unknown = AI_OPERATIONS.flatMap((op) =>
      aiToolInput(op).unknown.map((field) => `${aiOperationName(op)}.${field.field}: ${field.type}`));
    expect(unknown).toEqual([]);
  });
});

describe("o que a trava confere", () => {
  const base: AiOperation = {
    group: "agents", name: "list", method: "GET", path: "/ai/agents", shape: "offset", description: "",
    fields: { customer_id: { type: "uuid", optional: false } },
  };

  it("operação não classificada aparece pelo nome", () => {
    const nova = { ...base, name: "novaOperacao" };
    const { classified, unclassified } = classifyAiOperations([base, nova]);
    expect(classified.map(({ op }) => op.name)).toEqual(["list"]);
    expect(unclassified).toEqual(["agents.novaOperacao"]);
  });

  it("campo opcional de tipo desconhecido sai da entrada; o obrigatório tira a ferramenta", () => {
    const optional = aiToolInput({ ...base, fields: { ...base.fields, periodo: { type: "date_range", optional: true } } });
    expect(Object.keys(optional.input ?? {})).toEqual(["customer_id"]);
    expect(optional.unknown).toEqual([{ field: "periodo", type: "date_range", optional: true }]);
    const required = aiToolInput({ ...base, fields: { ...base.fields, periodo: { type: "date_range", optional: false } } });
    expect(required.input).toBeNull();
  });

  it("a paginação fica com o schema fixo, qualquer que seja o tipo declarado", () => {
    const pagination = { page: { type: "pagina", optional: true }, per_page: { type: "pagina", optional: true } };
    const { input, unknown } = aiToolInput({ ...base, fields: { ...base.fields, ...pagination } });
    expect(Object.keys(input ?? {})).toEqual(["customer_id", "page", "per_page"]);
    expect(input?.per_page?.safeParse(100).success).toBe(true);
    expect(input?.per_page?.safeParse(101).success).toBe(false);
    expect(unknown).toEqual([]);
  });

  it("nome de propriedade do Object não passa por tipo conhecido", () => {
    expect(aiToolInput({ ...base, fields: { x: { type: "toString", optional: true } } }).unknown).toHaveLength(1);
  });
});
