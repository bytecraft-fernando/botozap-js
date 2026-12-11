/**
 * Operações de IA que o MCP expõe como ferramenta. Vêm do `AI_OPERATIONS` do
 * SDK instalado, que pode ser mais novo que este MCP (dependência `^1`, e o
 * `npx` resolve sem lockfile). Operação que esta versão não classificou fica de
 * fora, com um aviso no stderr, e o MCP sobe com as demais.
 */
import { AI_OPERATIONS } from "@botozap/sdk";
import { aiToolEffects, type AiToolEffects } from "./ai-tool-effects.js";

/** Uma operação de IA do SDK, como `AI_OPERATIONS` a descreve. */
export type AiOperation = (typeof AI_OPERATIONS)[number];

/** Operação de IA classificada, com as dicas de efeito revisadas. */
export type ClassifiedAiOperation = { op: AiOperation; effects: AiToolEffects };

/** Nome da operação no catálogo de efeitos: `grupo.nome`. */
export function aiOperationName(op: AiOperation): string {
  return `${op.group}.${op.name}`;
}

const snake = (value: string) => value.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

/** Nome da ferramenta MCP da operação: `ai_<grupo>_<nome>` em snake_case. */
export function aiToolName(op: AiOperation): string {
  return `ai_${snake(op.group)}_${snake(op.name)}`;
}

/** Separa as operações em classificadas e não classificadas (estas pelo nome). */
export function classifyAiOperations(operations: readonly AiOperation[]): {
  classified: ClassifiedAiOperation[];
  unclassified: string[];
} {
  const classified: ClassifiedAiOperation[] = [];
  const unclassified: string[] = [];
  for (const op of operations) {
    const effects = aiToolEffects(aiOperationName(op));
    if (effects) classified.push({ op, effects });
    else unclassified.push(aiOperationName(op));
  }
  return { classified, unclassified };
}

/** Aviso do catálogo de IA. Vai no stderr, porque o stdout é do protocolo MCP. */
export function warnAiCatalog(message: string): void {
  console.error(`[botozap-mcp] aviso: ${message}`);
}

const catalog = classifyAiOperations(AI_OPERATIONS);
for (const name of catalog.unclassified) {
  warnAiCatalog(`a operação de IA ${name} veio de um SDK mais novo e esta versão do MCP não a classificou; ela fica sem ferramenta.`);
}

/** As operações de IA do SDK instalado que esta versão do MCP classificou. */
export const AI_TOOL_OPERATIONS: readonly ClassifiedAiOperation[] = catalog.classified;
