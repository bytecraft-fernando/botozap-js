import {assistantArgs, assistantDescriptor, assistantInputShape, assistantOutputSchema, catalogAllows, catalogProfile, fullCatalogDescription, parseClientProfiles} from './catalog-profile.js';
import { uiDescription, uiInvocation } from './ui-routing.js';
import { globalToolMetadata } from './resources/global-panel.js';
import { getUiCapability, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import { screenMetadata } from "./resources/screen-resource.js";
/**
 * Helper de registro de ferramentas: encapsula o padrão comum de
 *  1. validar args (zod, feito pelo SDK a partir do `inputSchema`),
 *  2. chamar a API via cliente do `@botozap/sdk`,
 *  3. devolver JSON compacto como conteúdo de texto,
 *  4. nas tools migradas, validar a saída forte e devolvê-la também como
 *     `structuredContent`, com `outputSchema` compatível com MCP SDK 1.29,
 *  5. converter `BotoZapError`/exceções em resultado `isError` com mensagem PT-BR.
 */

import { reviewToolMetadata, replyToolMetadata, radarToolMetadata } from "./resources/review-panel.js";
import { requestAuthContext } from "./auth-context.js";
import type { ApiIdentity } from "./server.js";
import type { McpServer, RegisteredTool } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z, type AnyZodObject, type ZodRawShape } from "zod/v3";
import { BotoZapError, type Client } from "./client.js";
import {
  compatibleOutputSchema,
  fullStructuredErrorSchema,
  isReviewedOutcome,
  isReviewedRetry,
  structuredError,
  structuredErrorSchema,
  type StructuredError,
} from "./schemas.js";
import { getToolPolicy, isToolAllowed, toolAnnotations } from "./permissions.js";

/** Assinatura do handler de uma ferramenta: recebe o client + args validados. */
export type ToolHandler<Args> = (
  client: Client,
  args: Args,
  identity: ApiIdentity,
) => Promise<unknown>;

const STRUCTURED_RESULT = Symbol("structured-result");

type StructuredToolResult = {
  [STRUCTURED_RESULT]: true;
  textFallback: unknown;
  content?: CallToolResult["content"];
  structuredContent: Record<string, unknown>;
};

/**
 * Mantém o valor textual legado quando a API não tem corpo, mas permite que a
 * tool publique um contrato estruturado explícito para clientes novos.
 */
function structuredToolResult(
  textFallback: unknown,
  structuredContent: Record<string, unknown>,
): StructuredToolResult {
  return { [STRUCTURED_RESULT]: true, textFallback, structuredContent };
}

/** Imagem PNG acompanhada de saída estruturada validada e fallback textual. */
export function imageToolResult(data: Record<string, unknown>, image: ArrayBuffer | string): StructuredToolResult {
  const base64 = typeof image === "string" ? image : Buffer.from(image).toString("base64");
  return { ...structuredToolResult(data, data), content: [{ type: "image", mimeType: "image/png", data: base64 }] };
}

/** As escritas da recarga da IA e do pacote de e-mails: geram ou conferem cobrança. */
const PIX_WRITES = new Set(["ai_credit_create_topup", "ai_credit_check_topup", "create_email_pack", "check_email_pack"]);

/** Resultado compatível de uma operação que concluiu sem corpo HTTP. */
export function emptyOperationResult(): StructuredToolResult {
  return structuredToolResult(null, { success: true });
}

export interface Register {
  readonly uiEnabled?: boolean;
  onUiChange?(listener: (enabled: boolean) => void): void;
  (
    name: string,
    description: string,
    inputSchema: ZodRawShape,
    handler: ToolHandler<Record<string, unknown>>,
  ): void;
  (
    name: string,
    description: string,
    inputSchema: ZodRawShape,
    outputSchema: AnyZodObject,
    handler: ToolHandler<Record<string, unknown>>,
  ): void;
}

const API_KEY_PATTERN = /\bbz_(?:live|sandbox)_[A-Za-z0-9._-]+\b/g;
const JWT_PATTERN = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g;
const BEARER_PATTERN = /\bBearer\s+\S+/gi;

function safeMessage(value: unknown, apiKey?: string): string {
  let message = String(value).replace(
    BEARER_PATTERN,
    "Bearer [credencial removida]",
  );
  if (apiKey) message = message.split(apiKey).join("[credencial removida]");
  return message.replace(API_KEY_PATTERN, "[credencial removida]").replace(JWT_PATTERN, "[credencial removida]");
}

/**
 * `outcome`, `retry` e `meta_code` do erro estruturado. O catálogo completo
 * repassa o que veio, inclusive valor novo. O perfil assistant anuncia o erro
 * revisado: sem `meta_code` e só com os valores de `outcome` e `retry` que ele
 * lista. O texto do erro leva tudo nos dois.
 */
function sendFailureDetails(err: BotoZapError, assistantProfile: boolean): Pick<StructuredError["error"], "outcome" | "retry" | "meta_code"> {
  const outcome = err.outcome && (!assistantProfile || isReviewedOutcome(err.outcome)) ? err.outcome : undefined;
  const retry = err.retry && (!assistantProfile || isReviewedRetry(err.retry)) ? err.retry : undefined;
  return {
    ...(outcome ? { outcome } : {}),
    ...(retry ? { retry } : {}),
    ...(err.metaCode !== undefined && !assistantProfile ? { meta_code: err.metaCode } : {}),
  };
}

function errorResult(err: unknown, apiKey: string | undefined, assistantProfile: boolean, privateValues: unknown[]): {
  text: string;
  structured: StructuredError;
} {
  let message = safeMessage(err instanceof Error ? err.message : err, apiKey);
  // O serviço pode repetir os dados do pagador. Remova primeiro o valor mais longo
  // se um campo estiver contido no outro, antes de montar as duas saídas.
  const values = privateValues.filter((v): v is string => typeof v === "string" && v.length > 0);
  for (const value of values.sort((a, b) => b.length - a.length))
    message = message.replaceAll(value, "[dado removido]");
  if (err instanceof BotoZapError) {
    const metaCode = err.metaCode !== undefined ? ` Código da Meta: ${err.metaCode}.` : "";
    return {
      text: `Erro [${err.code}]: ${message}${metaCode}${err.outcome ? ` Resultado: ${err.outcome}.` : ""}${err.retry ? ` Retentativa: ${err.retry}.` : ""}`,
      structured: structuredError(err.code, message, err.status, sendFailureDetails(err, assistantProfile)),
    };
  }

  return {
    text: `Erro: ${message}`,
    structured: structuredError("tool_error", message, 0),
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isStructuredToolResult(value: unknown): value is StructuredToolResult {
  return isObject(value) && Reflect.get(value, STRUCTURED_RESULT) === true;
}

/**
 * Fábrica que devolve um `register(...)` ligado a um server + client.
 * `inputSchema` é um *raw shape* zod (objeto de schemas), como o
 * `registerTool` do SDK espera.
 */
export function createRegister(
  server: McpServer,
  client: Client,
  apiKey: string,
  identity: ApiIdentity,
  options: { uiEnabled?: boolean } = {},
) {
  let currentIdentity = identity;
  const profiles = parseClientProfiles(process.env.BOTOZAP_MCP_OAUTH_CLIENT_PROFILES);
  const assistant = (value: ApiIdentity) => catalogProfile(value, profiles) === 'assistant';
  const descriptor = (name: string, original: string, policy: ReturnType<typeof getToolPolicy>, value: ApiIdentity) => {
    const base = uiDescription(name, original, uiAllowed(value));
    return assistant(value) ? assistantDescriptor(name, base, policy) : {description: fullCatalogDescription(name, base), annotations: toolAnnotations(policy)};
  };
  // Perfil assistant: saída congelada (ver assistantOutputSchema).
  const outputFor = (name: string, schema: AnyZodObject | undefined, value: ApiIdentity) =>
    schema && assistant(value) ? assistantOutputSchema(name, schema) : schema;
  // Perfil assistant: erro anunciado congelado; o catálogo completo ganha meta_code.
  const announcedOutput = (schema: AnyZodObject, value: ApiIdentity) =>
    compatibleOutputSchema(schema, assistant(value) ? structuredErrorSchema : fullStructuredErrorSchema);
  // Perfil assistant: entrada congelada (ver assistantInputShape).
  const inputFor = (name: string, shape: ZodRawShape, value: ApiIdentity) =>
    assistant(value) ? assistantInputShape(name, shape) : shape;
  const accounts = process.env.BOTOZAP_MCP_UI_ACCOUNTS;
  const allowedAccounts = accounts === undefined
    ? null
    : new Set(accounts.split(",").map(id => id.trim()).filter(Boolean));
  const supportsUi = () => { const mimeTypes = getUiCapability(server.server.getClientCapabilities())?.mimeTypes; return Array.isArray(mimeTypes) && mimeTypes.includes(RESOURCE_MIME_TYPE); };
  const uiAllowed = (value: ApiIdentity) => !!options.uiEnabled && supportsUi() && (allowedAccounts === null || allowedAccounts.has(value.account_id));
  // get_channel_account é helper de tela no perfil assistant; no catálogo
  // completo (API key) é uma leitura comum e não depende de UI.
  const uiGated = (name: string, value: ApiIdentity) => uiTools.has(name) && (name !== "get_channel_account" || assistant(value));
  const uiTools = new Set(["get_channel_account","open_review_panel", "stage_review_reply", "stage_review_template", "review_template_variables", "open_agent_cases", "stage_appointment_booking", "open_live_conversation", "open_botozap"]);
  const listeners: Array<(enabled: boolean) => void> = [];
  const screenMeta = (name: string) => {
    if (name === "open_review_panel") return reviewToolMetadata();
    if (name === "stage_review_reply") return replyToolMetadata();
    if (name === "list_radar") return radarToolMetadata();
    if (name === "stage_review_template") return screenMetadata("template");
    if (name === "open_agent_cases") return screenMetadata("cases");
    if (name === "open_live_conversation") return screenMetadata("live");
    if (name === "open_botozap") return globalToolMetadata();
    if (name === "stage_appointment_booking") return screenMetadata("booking");
    return { ui: { visibility: ["model", "app"] } };
  };
  const metadata = (name: string, value: ApiIdentity) => ({...screenMeta(name), ...uiInvocation(name), ...(assistant(value) && ['list_users','get_channel_account'].includes(name) ? {ui:{visibility:['app']}} : {})});
  const tools: Array<{ name: string; description: string; tool: RegisteredTool; policy: ReturnType<typeof getToolPolicy>; outputSchema?: AnyZodObject; inputSchema: ZodRawShape }> = [];
  const register: Register = function register(
    name: string,
    description: string,
    inputSchema: ZodRawShape,
    outputOrHandler: AnyZodObject | ToolHandler<Record<string, unknown>>,
    maybeHandler?: ToolHandler<Record<string, unknown>>,
  ): void {
    const policy = getToolPolicy(name);

    const fullOutputSchema = maybeHandler ? (outputOrHandler as AnyZodObject) : undefined;
    const registeredOutput = outputFor(name, fullOutputSchema, currentIdentity);
    const handler = maybeHandler ?? (outputOrHandler as ToolHandler<Record<string, unknown>>);
    // Com o mapa de campos, o SDK descarta chaves desconhecidas antes do handler.
    // Nas escritas que cobram isso poderia cobrar a Conta da chave apesar de um account_id extra.
    const shape = inputFor(name, inputSchema, currentIdentity);
    const registeredInput = PIX_WRITES.has(name) ? z.object(shape).strict() : shape;
    const tool = server.registerTool<AnyZodObject, typeof registeredInput>(
      name,
      {
        ...descriptor(name, description, policy, currentIdentity),
        ...(name === "open_botozap" ? { title: "Pendências", icons: [{ src: "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20"><path d="M4 4h12v9H9l-5 3V4Z" fill="none" stroke="currentColor" stroke-width="1.33"/></svg>'), mimeType:"image/svg+xml", sizes:["20x20"] }] } : {}),
        inputSchema: registeredInput,
        ...(uiAllowed(currentIdentity) ? { _meta: metadata(name, currentIdentity) } : {}),
        ...(registeredOutput
          ? { outputSchema: announcedOutput(registeredOutput, currentIdentity) }
          : {}),
      },
      async (args: unknown): Promise<CallToolResult> => {
        const authority = requestAuthContext.getStore()?.identity ?? currentIdentity;
        const input = (args ?? {}) as Record<string, unknown>;
        try {
          if (!catalogAllows(name, authority, profiles) || !isToolAllowed(policy, authority) || (uiGated(name, authority) && !uiAllowed(authority))) {
            throw new BotoZapError("forbidden_scope", "Esta autorização não permite a ferramenta.", 403);
          }
          const outputSchema = outputFor(name, fullOutputSchema, authority);
          const handlerResult = await handler(
            client,
            assistant(authority) ? assistantArgs(name, input) : input,
            authority,
          );
          const data = isStructuredToolResult(handlerResult)
            ? handlerResult.structuredContent
            : handlerResult;
          const textFallback = isStructuredToolResult(handlerResult)
            ? handlerResult.textFallback
            : handlerResult;
          if (!outputSchema) return {
            content: [{ type: "text", text: JSON.stringify(textFallback) }],
          };

          if (!isObject(data)) {
            throw new Error(
              `Resposta de ${name} viola o output schema: era esperado um objeto.`,
            );
          }
          const parsed = await outputSchema.safeParseAsync(data);
          if (!parsed.success) {
            throw new Error(
              `Resposta de ${name} viola o output schema: ${parsed.error.issues
                .map((issue) => issue.message)
                .join(" ")}`,
            );
          }

          // Publish only the validated projection. Keep the historical null
          // fallback for 204 responses; all other text mirrors structured data.
          return {
            content: [{ type: "text", text: JSON.stringify(
              isStructuredToolResult(handlerResult) ? textFallback : parsed.data,
            ) }, ...(isStructuredToolResult(handlerResult) ? handlerResult.content ?? [] : [])],
            structuredContent: parsed.data,
          };
        } catch (err) {
          // O estruturado valida contra o schema anunciado (currentIdentity) e
          // segue o perfil da requisição: assistant em qualquer um omite meta_code.
          const result = errorResult(
            err, requestAuthContext.getStore()?.credential ?? apiKey, assistant(authority) || assistant(currentIdentity),
            PIX_WRITES.has(name) ? [input.email, input.cpf_cnpj, String(input.cpf_cnpj ?? "").replace(/\D/g, "")] : [],
          );
          return {
            content: [{ type: "text", text: result.text }],
            ...(fullOutputSchema ? { structuredContent: result.structured } : {}),
            isError: true,
          };
        }
      },
    );
    tools.push({ name, description, tool, policy, outputSchema: fullOutputSchema, inputSchema });
    if (!catalogAllows(name, currentIdentity, profiles) || !isToolAllowed(policy, currentIdentity) || (uiGated(name, currentIdentity) && !uiAllowed(currentIdentity))) tool.disable();
  };
  Object.defineProperty(register, "uiEnabled", { get: () => uiAllowed(currentIdentity) });
  const previousInitialized = server.server.oninitialized;
  const configured = Object.assign(register, {
    onUiChange(listener: (enabled: boolean) => void) {
      listeners.push(listener);
      listener(uiAllowed(currentIdentity));
    },
    updateIdentity(next: ApiIdentity) {
      currentIdentity = next;
      for (const { name, description, tool, policy, outputSchema, inputSchema } of tools) {
        const copy = descriptor(name, description, policy, next);
        const output = outputFor(name, outputSchema, next);
        if (output) tool.outputSchema = announcedOutput(output, next);
        const input = inputFor(name, inputSchema, next);
        if (assistantInputShape(name, inputSchema) !== inputSchema) tool.inputSchema = z.object(input) as RegisteredTool["inputSchema"];
        tool.description = copy.description;
        tool.title = 'title' in copy ? copy.title : name === 'open_botozap' ? 'Pendências' : undefined;
        tool.annotations = copy.annotations;
        tool._meta = uiAllowed(next) ? metadata(name, next) : undefined;
        const allowed = catalogAllows(name, next, profiles) && isToolAllowed(policy, next) && (!uiGated(name, next) || uiAllowed(next));
        if (tool.enabled !== allowed) allowed ? tool.enable() : tool.disable();
      }
      for (const listener of listeners) listener(uiAllowed(next));
    },
  });
  server.server.oninitialized = () => { previousInitialized?.(); configured.updateIdentity(currentIdentity); };
  return configured;
}
