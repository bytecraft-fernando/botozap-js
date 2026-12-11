/**
 * Trava do monorepo para o tipo dos campos de IA que já existem. O MCP publicado
 * monta o argumento pelo nome do tipo que o SDK declara no `AI_OPERATIONS`
 * (tools/ai.ts). Com o SDK em `^1`, uma minor do SDK que troque o tipo de um
 * campo, tire o campo ou tire a operação faz o MCP já publicado perder o
 * argumento (campo opcional) ou a ferramenta (campo obrigatório), embora a
 * assinatura do método no SDK não mude.
 *
 * `fixtures/ia-tipos-de-campo.json` guarda o tipo de cada campo. O que está
 * nele não muda nem sai. Operação e campo novos entram com
 * `BOTOZAP_ACRESCENTAR_TIPOS_IA=1 pnpm --filter @botozap/mcp exec vitest run tests/ia-tipo-de-campo-congelado.test.ts`,
 * que só acrescenta.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { AI_OPERATIONS } from "@botozap/sdk";
import { describe, expect, it } from "vitest";
import { aiOperationName, type AiOperation } from "../src/ai-operations.js";
import { aiFieldUsesType } from "../src/tools/ai.js";

/** `grupo.nome` → campo → tipo. */
type FieldTypes = Record<string, Record<string, string>>;

const FIXTURE = new URL("./fixtures/ia-tipos-de-campo.json", import.meta.url);
const ACRESCENTAR = process.env.BOTOZAP_ACRESCENTAR_TIPOS_IA === "1";

/** Os tipos que o MCP usa para montar a entrada de cada operação. */
function fieldTypes(operations: readonly AiOperation[]): FieldTypes {
  return Object.fromEntries(operations.map((op) => [
    aiOperationName(op),
    Object.fromEntries(Object.entries(op.fields)
      .filter(([name]) => aiFieldUsesType(name))
      .map(([name, f]) => [name, f.type])),
  ]));
}

/** Valor da própria chave, sem cair num nome do `Object.prototype`. */
function own<T>(record: Record<string, T> | undefined, key: string): T | undefined {
  return record && Object.hasOwn(record, key) ? record[key] : undefined;
}

/** O que mudou ou saiu de `frozen` em `current`, uma linha por diferença. */
function changed(frozen: FieldTypes, current: FieldTypes): string[] {
  return Object.entries(frozen).flatMap(([op, fields]) => {
    const now = own(current, op);
    if (!now) return [`${op}: a operação saiu`];
    return Object.entries(fields).flatMap(([field, type]) => {
      const nowType = own(now, field);
      if (nowType === undefined) return [`${op}.${field}: o campo (${type}) saiu`];
      return nowType === type ? [] : [`${op}.${field}: ${type} virou ${nowType}`];
    });
  });
}

const byKey = ([a]: [string, unknown], [b]: [string, unknown]) => (a < b ? -1 : a > b ? 1 : 0);

/** `frozen` com as operações e os campos de `current` que ainda não estão nele, em ordem. */
function withAdditions(frozen: FieldTypes, current: FieldTypes): FieldTypes {
  const ops = { ...current, ...frozen };
  return Object.fromEntries(Object.entries(ops).sort(byKey).map(([op]) => {
    const fields: Record<string, string> = { ...own(current, op), ...own(frozen, op) };
    return [op, Object.fromEntries(Object.entries(fields).sort(byKey))];
  }));
}

describe("SDK do workspace", () => {
  const frozen = JSON.parse(readFileSync(FIXTURE, "utf8")) as FieldTypes;
  const current = fieldTypes(AI_OPERATIONS);

  it("o tipo de campo de IA que já existia não muda, e o campo e a operação não saem", () => {
    expect(
      changed(frozen, current),
      "O MCP já publicado perde o argumento ou a ferramenta. Na 1.x, crie um campo ou uma operação nova em vez de mudar a que existe.",
    ).toEqual([]);
  });

  it("operação e campo de IA novos entram na lista congelada", () => {
    const next = withAdditions(frozen, current);
    if (ACRESCENTAR) writeFileSync(FIXTURE, `${JSON.stringify(next, null, 2)}\n`);
    else expect(frozen, "Rode o teste com BOTOZAP_ACRESCENTAR_TIPOS_IA=1 para acrescentá-los.").toEqual(next);
  });
});

describe("o que a trava confere", () => {
  const frozen: FieldTypes = { "agents.list": { customer_id: "uuid", status: "string" } };

  it("tipo trocado, campo e operação que saíram aparecem um por um", () => {
    expect(changed(frozen, { "agents.list": { customer_id: "agentId" } })).toEqual([
      "agents.list.customer_id: uuid virou agentId",
      "agents.list.status: o campo (string) saiu",
    ]);
    expect(changed(frozen, {})).toEqual(["agents.list: a operação saiu"]);
  });

  it("operação e campo novos só se acrescentam, e o tipo congelado fica", () => {
    const current = { "agents.list": { customer_id: "agentId", page_size: "number" }, "agents.get": { id: "uuid" } };
    expect(withAdditions(frozen, current)).toEqual({
      "agents.get": { id: "uuid" },
      "agents.list": { customer_id: "uuid", page_size: "number", status: "string" },
    });
  });

  it("file e paginação ficam fora, porque o MCP não os monta pelo tipo", () => {
    const op: AiOperation = {
      group: "files", name: "upload", method: "POST", path: "/ai/files", shape: "multipart", description: "",
      fields: {
        file: { type: "file", optional: false },
        page: { type: "number", optional: true },
        per_page: { type: "number", optional: true },
        name: { type: "string", optional: false },
      },
    };
    expect(fieldTypes([op])).toEqual({ "files.upload": { name: "string" } });
  });
});
