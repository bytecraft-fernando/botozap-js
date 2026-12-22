import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ServerRequest } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod/v3";

/**
 * Formulário nativo do host pela extensão `openai/elicitation`
 * (https://github.com/openai/mcp-extensions/blob/main/docs/spec.md), só com
 * campos de texto, todos obrigatórios: é o que a revisão do template usa.
 */
export interface TextFormField {
  type: "string";
  title: string;
  minLength: number;
  maxLength: number;
  "x-openai-suggestions"?: { const: string; title: string }[];
}

export type TextFormResult =
  | { action: "accept"; content: Record<string, string> }
  | { action: "cancel" | "decline" };

const clientCapabilitiesSchema = z.object({
  extensions: z.object({ "openai/elicitation": z.object({ form: z.object({}) }) }),
});

/**
 * A resposta vem do host e é limitada pelo formulário pedido: só os campos dele,
 * cada um com o próprio teto de texto. O que vier a mais é ignorado sem ser
 * validado, e um campo gera no máximo um punhado de erros, sem repetir o valor.
 */
function resultSchema(fields: Record<string, TextFormField>) {
  const content = Object.fromEntries(
    Object.entries(fields).map(([key, field]) => [key, answerSchema(field)]),
  );
  return z.discriminatedUnion("action", [
    z.object({ action: z.literal("accept"), content: z.object(content) }),
    z.object({ action: z.enum(["cancel", "decline"]) }),
  ]);
}

/**
 * O `maxLength` do JSON Schema conta caracteres Unicode, e o `length` do
 * JavaScript conta até dois por emoji: a primeira comparação barra o texto
 * grande sem percorrê-lo.
 */
function answerSchema({ minLength, maxLength }: TextFormField) {
  return z.string().min(minLength).refine(
    (text) => text.length <= maxLength || (text.length <= maxLength * 2 && [...text].length <= maxLength),
    `Máximo de ${maxLength} caracteres.`,
  );
}

/** Pede os campos ao host e devolve a resposta validada; falha se ele não anunciou a extensão. */
export async function requestTextForm(
  server: McpServer,
  message: string,
  fields: Record<string, TextFormField>,
): Promise<TextFormResult> {
  if (!clientCapabilitiesSchema.safeParse(server.server.getClientCapabilities()).success) {
    throw new Error("O cliente MCP não oferece o formulário de openai/elicitation.");
  }
  const request = {
    method: "openai/elicitation/create",
    params: {
      mode: "form",
      message,
      requestedSchema: { type: "object", required: Object.keys(fields), properties: fields },
    },
  };
  // O SDK do MCP só tipa os métodos do protocolo; o da extensão passa como veio.
  return server.server.request(request as unknown as ServerRequest, resultSchema(fields));
}
