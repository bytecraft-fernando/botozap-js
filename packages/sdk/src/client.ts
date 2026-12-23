import { Ai } from "./resources/ai/index.js";
import { Calendar } from "./resources/calendar.js";
import {
  ContactStages,
  ContactFields,
} from "./resources/contact-configuration.js";
import { Appointments } from "./resources/appointments.js";
import { Journeys } from "./resources/journeys.js";
import { SavedReplies } from "./resources/saved-replies.js";
import { Inbox } from "./resources/inbox.js";
import {
  CrmResource,
  Radar,
  type OpportunityFields,
  type Opportunity,
  type DemandFields,
  type Demand,
} from "./resources/crm.js";
import { BotoZapError, invalidRequest } from "./errors.js";
import { Messages } from "./resources/messages.js";
import { Customers } from "./resources/customers.js";
import { Templates } from "./resources/templates.js";
import { Broadcasts } from "./resources/broadcasts.js";
import { EmailCampaigns } from "./resources/email-campaigns.js";
import { EmailPacks } from "./resources/email-packs.js";
import { Contacts } from "./resources/contacts.js";
import { Conversations } from "./resources/conversations.js";
import { Webhooks } from "./resources/webhooks.js";
import { PhoneNumbers } from "./resources/phone-numbers.js";
import { ChannelAccounts } from "./resources/channel-accounts.js";
import { Media } from "./resources/media.js";
import { Events } from "./resources/events.js";
import { Usage } from "./resources/usage.js";
import { BillingResource } from "./resources/billing.js";
import { Exports } from "./resources/exports.js";
import { TeamEvents } from "./resources/team-events.js";
import { Users, ApiLogs, WebhookDeliveries } from "./resources/read-only.js";
import { MeResource } from "./resources/me.js";

export interface BotoZapOptions {
  /** Chave de API da conta. Use apenas uma credencial: apiKey ou accessToken. */
  apiKey?: string;
  /** Token OAuth, ou provider chamado em cada requisição para usar o token atualizado. */
  accessToken?: string | (() => string | Promise<string>);
  /** Sobrescreve a URL base. Padrão: https://botozap.com.br/api/v1 */
  baseUrl?: string;
  /** Injeta um fetch (testes, runtimes sem fetch global). */
  fetch?: typeof fetch;
}

export interface RequestOptions {
  /** Chave estável da operação para endpoints que suportam idempotência. */
  idempotencyKey?: string;
  query?: Record<string, string | number | undefined>;
  body?: unknown;
  /** Cancela o I/O HTTP sem alterar o envelope de erro do SDK. */
  signal?: AbortSignal;
}

const DEFAULT_BASE_URL = "https://botozap.com.br/api/v1";

/**
 * Cliente da API da BotoZap.
 *
 * ```ts
 * const boto = new BotoZap({ apiKey: process.env.BOTOZAP_KEY! });
 * await boto.messages.send({ to: "+5531988887777", text: "Olá!" });
 * ```
 */
export class BotoZap {
  readonly messages: Messages;
  readonly customers: Customers;
  readonly templates: Templates;
  readonly broadcasts: Broadcasts;
  readonly emailCampaigns: EmailCampaigns;
  readonly emailPacks: EmailPacks;
  readonly contacts: Contacts;
  readonly conversations: Conversations;
  readonly webhooks: Webhooks;
  readonly phoneNumbers: PhoneNumbers;
  /** Contas de canal (WhatsApp e Instagram) e Regras de comentário do Instagram. */
  readonly channelAccounts: ChannelAccounts;
  readonly contactStages: ContactStages;
  readonly contactFields: ContactFields;
  readonly calendar: Calendar;
  readonly ai: Ai;
  readonly appointments: Appointments;
  readonly journeys: Journeys;
  readonly savedReplies: SavedReplies;
  readonly inbox: Inbox;
  readonly opportunities: CrmResource<OpportunityFields, Opportunity>;
  readonly demands: CrmResource<DemandFields, Demand>;
  readonly radar: Radar;
  readonly media: Media;
  readonly events: Events;
  readonly usage: Usage;
  /** Plano da Conta e slots adicionais (só chave de API). */
  readonly billing: BillingResource;
  /** Exportação de dados da Conta (`/v1/exports`). */
  readonly exports: Exports;
  /** Registro de atividades da equipe (`/v1/team_events`, só Administrador). */
  readonly teamEvents: TeamEvents;
  readonly users: Users;
  readonly apiLogs: ApiLogs;
  readonly webhookDeliveries: WebhookDeliveries;
  readonly me: MeResource;

  private readonly credential: string | (() => string | Promise<string>);
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: BotoZapOptions) {
    if (!options || Boolean(options.apiKey) === Boolean(options.accessToken)) {
      throw new Error("BotoZap: informe apenas apiKey ou accessToken.");
    }
    this.credential = options.accessToken ?? options.apiKey!;
    this.baseUrl = normalizeBaseUrl(options.baseUrl ?? DEFAULT_BASE_URL);

    const resolvedFetch = options.fetch ?? globalThis.fetch;
    if (typeof resolvedFetch !== "function") {
      throw new Error(
        "BotoZap: fetch global não encontrado. Use Node 22.12+ ou passe a opção `fetch`.",
      );
    }
    this.fetchImpl = resolvedFetch;

    this.contactStages = new ContactStages(this);
    this.contactFields = new ContactFields(this);
    this.calendar = new Calendar(this);
    this.ai = new Ai(this);
    this.appointments = new Appointments(this);
    this.journeys = new Journeys(this);
    this.savedReplies = new SavedReplies(this);
    this.inbox = new Inbox(this);
    this.opportunities = new CrmResource(this, "/opportunities");
    this.demands = new CrmResource(this, "/demands");
    this.radar = new Radar(this);
    this.messages = new Messages(this);
    this.customers = new Customers(this);
    this.templates = new Templates(this);
    this.broadcasts = new Broadcasts(this);
    this.emailCampaigns = new EmailCampaigns(this);
    this.emailPacks = new EmailPacks(this);
    this.contacts = new Contacts(this);
    this.conversations = new Conversations(this);
    this.webhooks = new Webhooks(this);
    this.phoneNumbers = new PhoneNumbers(this);
    this.channelAccounts = new ChannelAccounts(this);
    this.media = new Media(this);
    this.events = new Events(this);
    this.usage = new Usage(this);
    this.billing = new BillingResource(this);
    this.exports = new Exports(this);
    this.teamEvents = new TeamEvents(this);
    this.users = new Users(this);
    this.apiLogs = new ApiLogs(this);
    this.webhookDeliveries = new WebhookDeliveries(this);
    this.me = new MeResource(this);
  }

  /**
   * PUT de artefato em URL assinada, sem token BotoZap nem cookies. Não segue redirecionamentos.
   * @internal Usado pelos recursos do SDK; fora do contrato e pode mudar em
   * qualquer versão. Para uma rota sem método, use {@link BotoZap.request}.
   */
  async putArtifact(
    url: string,
    contentType: string,
    file: Blob,
  ): Promise<void> {
    const target = parseUrl(url);
    if (!target || target.protocol !== "https:" || target.username || target.password)
      throw new BotoZapError(
        "invalid_upload_url",
        "URL de upload inválida.",
        0,
      );
    let response: Response;
    try {
      response = await this.fetchImpl(target.toString(), {
        method: "PUT",
        headers: { "Content-Type": contentType },
        body: file,
        credentials: "omit",
        redirect: "error",
      });
    } catch {
      throw new BotoZapError(
        "upload_transport_error",
        "Falha ao enviar arquivo ao armazenamento; repita com o mesmo arquivo.",
        0,
      );
    }
    if (!response.ok)
      throw new BotoZapError(
        "upload_transport_error",
        "Armazenamento não confirmou o arquivo; repita com o mesmo arquivo.",
        response.status,
      );
  }

  /**
   * Faz uma requisição autenticada a uma rota da API e devolve o corpo já
   * parseado, como a API mandou, sem validar o formato. Serve para a rota que
   * ainda não tem método. Erro HTTP e envelope `{ error }` viram `BotoZapError`
   * como nos outros métodos.
   */
  async request<T>(
    method: string,
    path: string,
    opts: RequestOptions = {},
  ): Promise<T> {
    return this.requestResponse<T>(method, path, opts);
  }

  /**
   * Baixa um arquivo autenticado, preservando os erros JSON e headers da API.
   * @internal Usado pelos recursos do SDK; fora do contrato e pode mudar em
   * qualquer versão. Para uma rota sem método, use {@link BotoZap.request}.
   */
  requestBinary(method: string, path: string, opts: RequestOptions = {}): Promise<ArrayBuffer> {
    return this.requestResponse<ArrayBuffer>(method, path, opts, true);
  }

  private async requestResponse<T>(method: string, path: string, opts: RequestOptions, binary = false): Promise<T> {
    const url = this.buildUrl(path, opts.query);
    const credential = await this.resolveCredential();
    const init = {
      method,
      headers: requestHeaders(credential, opts, binary),
      body: serializeBody(opts.body),
      signal: opts.signal,
    };
    const res = await transport(opts.signal, () => this.fetchImpl(url, init));
    if (binary && res.ok && !res.headers.get("content-type")?.includes("json")) {
      return await transport(opts.signal, () => res.arrayBuffer()) as T;
    }
    // A leitura do corpo também é rede: queda no meio ou cancelamento depois dos
    // headers chegam aqui, e não podem sair crus.
    const raw = await transport(opts.signal, () => res.text());
    const data = raw ? safeJson(raw) : undefined;
    throwIfErrorResponse(res, data);
    if (binary) throw malformed("resposta JSON em endpoint de arquivo binário");
    return data as T;
  }

  private buildUrl(path: string, query: RequestOptions["query"]): string {
    const url = parseUrl(this.baseUrl + path);
    if (!url) throw invalidRequest(`caminho inválido para a API: ${path}`);
    for (const [key, value] of Object.entries(query ?? {})) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }
    return url.toString();
  }

  /** A chave, ou o token atual do provider de `accessToken`. */
  private async resolveCredential(): Promise<string> {
    const source = this.credential;
    const credential: unknown = typeof source === "function" ? await callAccessTokenProvider(source) : source;
    if (typeof credential !== "string" || !credential || /[\s,]/.test(credential)) {
      throw new BotoZapError("invalid_credential", "Credencial Bearer inválida.", 401);
    }
    return credential;
  }

  /**
   * Requisição a um endpoint de ITEM (singular). A API embrulha essas respostas
   * em `{ data: <obj> }` (helper `ok`); este método desempacota e devolve a
   * entidade. NÃO é uma heurística "se tem .data desempacota" — o desempacote é
   * o contrato conhecido do endpoint, declarado por quem chama este método (as
   * rotas de LISTA usam `request` e devolvem `{ data, paging|meta }` inteiro; a
   * rota POST /messages responde direto e também usa `request`).
   * @internal Usado pelos recursos do SDK; fora do contrato e pode mudar em
   * qualquer versão. Para uma rota sem método, use {@link BotoZap.request}.
   */
  async requestItem<T>(
    method: string,
    path: string,
    opts: RequestOptions = {},
  ): Promise<T> {
    const env = await this.request<{ data: T }>(method, path, opts);
    // Contrato: endpoints de ITEM respondem `{ data: <obj> }`. Sem a chave
    // `data`, `(env).data` seria `undefined` SILENCIOSO — o chamador recebe
    // undefined e só quebra lá na frente, longe da causa. Falha alto e claro
    // aqui. (`data: null` explícito PASSA — a chave existe; é 200-sem-envelope
    // que é violação.) status 0 = erro de contrato do cliente, não HTTP.
    if (env == null || typeof env !== "object" || !("data" in env)) {
      throw new BotoZapError(
        "malformed_response",
        "resposta sem envelope data — contrato violado",
        0,
      );
    }
    return (env as { data: T }).data;
  }

  /**
   * Resposta JSON direta que precisa ser um objeto (ex.: POST /messages).
   * @internal Usado pelos recursos do SDK; fora do contrato e pode mudar em
   * qualquer versão. Para uma rota sem método, use {@link BotoZap.request}.
   */
  async requestObject<T>(
    method: string,
    path: string,
    opts: RequestOptions = {},
  ): Promise<T> {
    const value = await this.request<unknown>(method, path, opts);
    if (!isObject(value)) {
      throw malformed("resposta deveria ser um objeto JSON");
    }
    return value as T;
  }

  /**
   * Lista paginada por cursor: exige `{ data: [], paging: {} }`.
   * @internal Usado pelos recursos do SDK; fora do contrato e pode mudar em
   * qualquer versão. Para uma rota sem método, use {@link BotoZap.request}.
   */
  async requestCursorList<T>(
    method: string,
    path: string,
    opts: RequestOptions = {},
  ): Promise<T> {
    const value = await this.request<unknown>(method, path, opts);
    if (
      !isObject(value) ||
      !Array.isArray(value.data) ||
      !isObject(value.paging)
    ) {
      throw malformed(
        "resposta sem data[]/paging — contrato de cursor violado",
      );
    }
    return value as T;
  }

  /**
   * Lista paginada por offset: exige `{ data: [], meta: {} }`.
   * @internal Usado pelos recursos do SDK; fora do contrato e pode mudar em
   * qualquer versão. Para uma rota sem método, use {@link BotoZap.request}.
   */
  async requestOffsetList<T>(
    method: string,
    path: string,
    opts: RequestOptions = {},
  ): Promise<T> {
    const value = await this.request<unknown>(method, path, opts);
    if (
      !isObject(value) ||
      !Array.isArray(value.data) ||
      !isObject(value.meta)
    ) {
      throw malformed("resposta sem data[]/meta — contrato de offset violado");
    }
    return value as T;
  }
}

function normalizeBaseUrl(value: string): string {
  const url = parseUrl(value);
  if (url?.protocol !== "https:" && url?.protocol !== "http:") {
    throw new Error(
      `BotoZap: baseUrl inválida. Use uma URL http(s) absoluta, como ${DEFAULT_BASE_URL}.`,
    );
  }
  return String(value).replace(/\/+$/, "");
}

function requestHeaders(credential: string, opts: RequestOptions, binary: boolean): Record<string, string> {
  return {
    Authorization: `Bearer ${credential}`,
    ...(opts.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
    Accept: binary ? "image/png, image/svg+xml, application/json" : "application/json",
    ...(opts.idempotencyKey ? { "Idempotency-Key": opts.idempotencyKey } : {}),
  };
}

function serializeBody(body: unknown): FormData | string | undefined {
  if (body === undefined || body instanceof FormData) return body;
  try {
    return JSON.stringify(body);
  } catch (cause) {
    throw invalidRequest(`corpo da requisição não serializável em JSON: ${describe(cause)}`);
  }
}

/**
 * Executa uma etapa de I/O (o `fetch` ou a leitura do corpo). `fetch` REJEITA
 * (DNS, conexão recusada, offline, abort) com um TypeError ou AbortError, e a
 * leitura do corpo também pode cair no meio. Nada disso é resposta HTTP: vira
 * `BotoZapError` com status 0, para o chamador tratar um tipo só e distinguir
 * pelo `code`. O `signal` que venceu o prazo (`AbortSignal.timeout`, motivo
 * `TimeoutError`) é `timeout`, que se pode repetir; cancelado por outro motivo,
 * `aborted`, que não se repete; o resto, `network_error`.
 */
async function transport<T>(signal: AbortSignal | undefined, step: () => Promise<T>): Promise<T> {
  try {
    return await step();
  } catch (cause) {
    if (cause instanceof BotoZapError) throw cause;
    if (signal?.aborted) throw abortError(signal.reason);
    throw new BotoZapError(
      "network_error",
      `falha de rede ao chamar a API: ${describe(cause)}`,
      0,
    );
  }
}

/**
 * Um corpo `{ error: {...} }` é um ERRO ainda que o status seja 2xx. A rota
 * `GET /v1/media/:id` usa exatamente isso: quando a mídia ainda está sendo
 * espelhada, responde 202 + `{error:{code:"media_not_ready"}}` + `Retry-After`
 * (o dev deve retentar). Sem tratar o envelope aqui, o 202 passaria como
 * "sucesso" e o desempacote de item viraria um `malformed_response` genérico.
 */
function throwIfErrorResponse(res: Response, data: unknown): void {
  const envelope = data as
    { error?: { code?: string; message?: string; outcome?: unknown; retry?: unknown; meta_code?: unknown } } | undefined;
  const hasErrorEnvelope =
    typeof envelope === "object" &&
    envelope !== null &&
    typeof envelope.error === "object" &&
    envelope.error !== null;
  if (res.ok && !hasErrorEnvelope) return;
  // Expõe os headers da RESPOSTA no erro — num 429 (ou no 202 media_not_ready)
  // o chamador precisa de `Retry-After`/`X-RateLimit-*` para saber quando
  // reenviar. Só headers da resposta; nada do request (que carrega a apiKey)
  // toca este objeto.
  const headers: Record<string, string> = {};
  res.headers.forEach((value, key) => {
    headers[key] = value;
  });
  throw new BotoZapError(
    envelope?.error?.code ?? "http_error",
    envelope?.error?.message ?? `HTTP ${res.status}`,
    res.status,
    headers,
    {
      outcome: envelope?.error?.outcome === "rejected" || envelope?.error?.outcome === "accepted" || envelope?.error?.outcome === "unknown" ? envelope.error.outcome : undefined,
      retry: envelope?.error?.retry === "backoff" || envelope?.error?.retry === "after_correction" || envelope?.error?.retry === "reconcile_first" || envelope?.error?.retry === "unknown" ? envelope.error.retry : undefined,
      metaCode: Number.isSafeInteger(envelope?.error?.meta_code) ? envelope?.error?.meta_code as number : undefined,
    },
  );
}

function abortError(reason: unknown): BotoZapError {
  const name = typeof reason === "object" && reason !== null ? (reason as { name?: unknown }).name : undefined;
  if (name === "TimeoutError") {
    return new BotoZapError("timeout", "tempo esgotado: o AbortSignal venceu o prazo (TimeoutError)", 0);
  }
  const detail = reason === undefined || name === "AbortError" ? "" : `: ${describe(reason)}`;
  return new BotoZapError("aborted", `requisição cancelada pelo AbortSignal${detail}`, 0);
}

function parseUrl(value: unknown): URL | undefined {
  try {
    return new URL(String(value));
  } catch {
    return undefined;
  }
}

/** O erro do provider é do app, mas sai como `BotoZapError`, como toda falha de uma chamada. */
async function callAccessTokenProvider(provider: () => string | Promise<string>): Promise<unknown> {
  try {
    return await provider();
  } catch (cause) {
    throw new BotoZapError(
      "access_token_error",
      `o provider de accessToken falhou: ${describe(cause)}`,
      0,
    );
  }
}

function describe(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function malformed(message: string): BotoZapError {
  return new BotoZapError("malformed_response", message, 0);
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
