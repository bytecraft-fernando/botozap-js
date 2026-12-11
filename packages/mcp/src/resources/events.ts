import { withoutRequestAuth } from "../auth-context.js";
import {
  ErrorCode,
  McpError,
  SubscribeRequestSchema,
  UnsubscribeRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import {
  ResourceTemplate,
  type McpServer,
} from "@modelcontextprotocol/sdk/server/mcp.js";
import { isApiRefusal, type Client } from "../client.js";

export const EVENTS_URI_TEMPLATE = "botozap://events{?after,limit}";
const DEFAULT_LIMIT = 100;
/** Teto do recuo entre leituras que falham (a não ser que o intervalo seja maior). */
const MAX_BACKOFF_MS = 5 * 60_000;

type EventCursor = {
  after: string;
  limit: number;
};

type Subscription = {
  cursor: string;
  /**
   * Houve aviso desde que o GET/SSE da sessão abriu pela última vez: só esse
   * aviso pode ter se perdido, e só ele se repete.
   */
  hinted: boolean;
};

export interface EventSignalSource {
  subscribe(listener: () => void): () => void;
}

/**
 * Por que as assinaturas pararam sem reagendar: a API recusou a credencial
 * (`401`, ou ela não serve mais a esta sessão) ou a leitura (`403`).
 */
type Stop = "credential" | "forbidden";

/**
 * Tail de baixa latência ativo somente enquanto o cliente stdio mantém uma
 * assinatura. A notification é apenas um sinal; o payload continua vindo do
 * resource, que relê o stream durável da API pelo cursor informado na URI.
 * A leitura que falha por rede, `429`, `5xx` ou com um 401 ou 403 sem o
 * envelope da API dobra o intervalo até o teto, e a que dá certo o devolve ao
 * normal. A recusa da API (`401` ou `403`) para o tail até um pedido com a
 * credencial aceita (`credentialAccepted`).
 */
class EventSubscriptions {
  private readonly subscriptions = new Map<string, Subscription>();
  private pollAbortController: AbortController | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private polling = false;
  private signalPending = false;
  private closed = false;
  private stopped: Stop | undefined;
  /** Rodadas seguidas que falharam sem recusa da API: medem o recuo. */
  private failedRounds = 0;
  /** Conta as credenciais aceitas: a recusa de uma leitura anterior a elas não para nada. */
  private acceptedCredentials = 0;
  private readonly unsubscribeEventSignal: (() => void) | undefined;

  constructor(
    private readonly server: McpServer,
    private readonly client: Client,
    private readonly pollIntervalMs: number,
    private readonly maxSubscriptions: number,
    eventSignal?: EventSignalSource,
    private readonly onCredentialRejected?: () => void,
  ) {
    this.unsubscribeEventSignal = eventSignal?.subscribe(() => {
      this.signalPending = true;
      this.schedule(0);
    });
  }

  subscribe(uri: string): void {
    const { after } = parseEventsUri(uri);
    if (!this.subscriptions.has(uri)) {
      if (this.subscriptions.size >= this.maxSubscriptions) {
        throw new McpError(
          ErrorCode.InvalidRequest,
          `Limite de assinaturas de Eventos atingido (${this.maxSubscriptions}).`,
        );
      }
      this.subscriptions.set(uri, { cursor: after, hinted: false });
    }
    // A leitura em voo não vê a assinatura nova: o probe dela vem logo depois,
    // sem esperar o heartbeat.
    if (this.polling) this.signalPending = true;
    this.schedule(0);
  }

  /**
   * Repete o aviso de cada assinatura que teve um desde a última repetição.
   * São no máximo `maxSubscriptions` avisos, e o contrato já deixa o aviso se
   * repetir. Um GET que volta sem Evento novo no meio não repete nada.
   */
  repeatHints(): void {
    if (this.closed) return;
    for (const [uri, subscription] of this.subscriptions) {
      if (!subscription.hinted) continue;
      subscription.hinted = false;
      void this.server.server.sendResourceUpdated({ uri }).catch(() => {});
    }
  }

  unsubscribe(uri: string): void {
    parseEventsUri(uri);
    if (this.subscriptions.delete(uri) && this.polling) {
      this.pollAbortController?.abort();
      if (this.subscriptions.size > 0) this.signalPending = true;
    }
    if (this.subscriptions.size === 0 && this.timer) {
      clearTimeout(this.timer);
      this.timer = undefined;
      this.signalPending = false;
    }
  }

  /**
   * Um pedido com a credencial aceita atualizou a sessão. As assinaturas paradas
   * voltam se a identidade lê Eventos; se não lê, ficam paradas até ler.
   */
  credentialAccepted(canRead: boolean): void {
    this.acceptedCredentials += 1;
    if (this.closed || !this.stopped) return;
    if (!canRead) {
      this.stopped = "forbidden";
      return;
    }
    this.stopped = undefined;
    this.schedule(0);
  }

  close(): void {
    this.closed = true;
    this.subscriptions.clear();
    this.unsubscribeEventSignal?.();
    this.pollAbortController?.abort();
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
  }

  private schedule(delayMs: number): void {
    if (this.closed || this.stopped || this.subscriptions.size === 0) {
      return;
    }
    if (this.polling) return;
    // Depois de uma falha, nem o sinal nem a assinatura nova adiantam a leitura.
    const delay = this.failedRounds > 0 ? this.backoffMs() : delayMs;
    if (this.timer) {
      if (delay > 0) return;
      clearTimeout(this.timer);
      this.timer = undefined;
    }
    this.timer = withoutRequestAuth(() => setTimeout(() => {
      this.timer = undefined;
      void this.poll();
    }, delay));
    this.timer.unref?.();
  }

  /** O dobro do intervalo a cada rodada que falha, até o teto. */
  private backoffMs(): number {
    const ceiling = Math.max(MAX_BACKOFF_MS, this.pollIntervalMs);
    return Math.min(ceiling, this.pollIntervalMs * 2 ** Math.min(this.failedRounds, 30));
  }

  private async poll(): Promise<void> {
    if (this.closed || this.polling || this.subscriptions.size === 0) return;
    this.polling = true;
    this.signalPending = false;
    const abortController = new AbortController();
    this.pollAbortController = abortController;
    const acceptedBefore = this.acceptedCredentials;
    let read = false;
    let failure: Stop | "failed" | undefined;
    try {
      for (const [uri, subscription] of [...this.subscriptions]) {
        try {
          const page = await this.client.events.list({
            after: subscription.cursor,
            limit: DEFAULT_LIMIT,
            signal: abortController.signal,
          });
          read = true;

          // A assinatura pode ter sido cancelada enquanto o fetch estava no ar.
          if (this.closed || this.subscriptions.get(uri) !== subscription) continue;
          if (page.data.length === 0) continue;

          // Marca antes de enviar: um aviso que o transporte descarta agora
          // ainda entra na repetição pedida enquanto o envio está no ar.
          subscription.hinted = true;
          await this.server.server.sendResourceUpdated({ uri });
          subscription.cursor = page.paging.cursor;
          if (page.paging.has_more) this.signalPending = true;
        } catch (error) {
          // O cancelamento (`unsubscribe` ou fim da sessão) não é falha da API.
          // A leitura explícita continua expondo o erro estruturado do SDK ao
          // cliente.
          if (abortController.signal.aborted) break;
          failure = failureOf(error);
          break;
        }
      }
    } finally {
      if (this.pollAbortController === abortController) {
        this.pollAbortController = undefined;
      }
      this.polling = false;
      this.settle(failure, read, acceptedBefore);
    }
  }

  /**
   * Fecha a rodada. A recusa da credencial ou o `403` param as assinaturas sem
   * reagendar, a não ser que uma credencial tenha sido aceita durante a rodada:
   * aí a leitura se repete com ela. As outras falhas recuam.
   */
  private settle(failure: Stop | "failed" | undefined, read: boolean, acceptedBefore: number): void {
    if (failure === "credential" || failure === "forbidden") {
      // A API respondeu: as falhas de antes não atrasam a leitura que volta.
      this.failedRounds = 0;
      if (this.acceptedCredentials !== acceptedBefore) {
        this.schedule(0);
        return;
      }
      this.stopped = failure;
      if (failure === "credential") this.onCredentialRejected?.();
      return;
    }
    if (failure === "failed") this.failedRounds += 1;
    else if (read) this.failedRounds = 0;
    this.schedule(this.signalPending ? 0 : this.pollIntervalMs);
  }
}

/**
 * A recusa da API (`401` ou `403` com código) para as assinaturas; o resto
 * recua, inclusive o 401 ou o 403 sem o envelope da API, que vem de algo no
 * caminho (WAF, CDN, proxy) e não diz nada da credencial.
 */
function failureOf(error: unknown): Stop | "failed" {
  return isApiRefusal(error, 401) ? "credential" : isApiRefusal(error, 403) ? "forbidden" : "failed";
}

const subscriptionsByServer = new WeakMap<McpServer, EventSubscriptions>();

/**
 * Repete o aviso das assinaturas de Eventos do servidor. O transporte HTTP
 * chama quando o GET/SSE da sessão abre: o aviso enviado sem esse stream
 * aberto foi descartado, e o cursor da assinatura já tinha avançado.
 */
export function repeatEventHints(server: McpServer): void {
  subscriptionsByServer.get(server)?.repeatHints();
}

/**
 * O transporte HTTP chama quando um pedido com a credencial aceita atualiza a
 * sessão: as assinaturas paradas pela credencial recusada ou pelo `403` voltam,
 * se `canRead`.
 */
export function eventCredentialAccepted(server: McpServer, canRead: boolean): void {
  subscriptionsByServer.get(server)?.credentialAccepted(canRead);
}

export interface RegisterEventResourcesOptions {
  maxSubscriptions?: number;
  pollIntervalMs: number;
  eventSignal?: EventSignalSource;
  /**
   * A API recusou a credencial de uma leitura (`401`, ou a credencial não serve
   * mais a esta sessão) e as assinaturas pararam.
   */
  onCredentialRejected?: () => void;
}

export function registerEventResources(
  server: McpServer,
  client: Client,
  options: RegisterEventResourcesOptions,
): () => void {
  const subscriptions = new EventSubscriptions(
    server,
    client,
    Math.max(1, options.pollIntervalMs),
    Math.max(1, options.maxSubscriptions ?? 8),
    options.eventSignal,
    options.onCredentialRejected,
  );
  subscriptionsByServer.set(server, subscriptions);

  server.registerResource(
    "events",
    new ResourceTemplate(EVENTS_URI_TEMPLATE, { list: undefined }),
    {
      title: "Eventos do WhatsApp",
      description:
        "Stream durável de Eventos da Conta e ambiente autenticados, lido em ordem crescente pelo cursor `after`. Cada Evento fica 90 dias; um cursor anterior ao mais antigo guardado continua dele.",
      mimeType: "application/json",
    },
    async (uri) => {
      const params = parseEventsUri(uri.href);
      const page = await client.events.list(params);
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify(page),
          },
        ],
      };
    },
  );

  server.server.setRequestHandler(
    SubscribeRequestSchema,
    (request) => {
      subscriptions.subscribe(request.params.uri);
      return {};
    },
  );
  server.server.setRequestHandler(
    UnsubscribeRequestSchema,
    (request) => {
      subscriptions.unsubscribe(request.params.uri);
      return {};
    },
  );

  return () => subscriptions.close();
}

function parseEventsUri(uri: string): EventCursor {
  let parsed: URL;
  try {
    parsed = new URL(uri);
  } catch {
    throw invalidUri();
  }

  const keys = [...parsed.searchParams.keys()];
  const hasUnknownParam = keys.some((key) => key !== "after" && key !== "limit");
  const hasDuplicateParam =
    parsed.searchParams.getAll("after").length > 1 ||
    parsed.searchParams.getAll("limit").length > 1;
  if (
    parsed.protocol !== "botozap:" ||
    parsed.hostname !== "events" ||
    parsed.port !== "" ||
    parsed.pathname !== "" ||
    parsed.username !== "" ||
    parsed.password !== "" ||
    parsed.hash !== "" ||
    hasUnknownParam ||
    hasDuplicateParam
  ) {
    throw invalidUri();
  }

  const after = parsed.searchParams.get("after") ?? "0";
  const afterNumber = Number(after);
  if (!/^\d+$/.test(after) || !Number.isSafeInteger(afterNumber) || afterNumber < 0) {
    throw invalidUri();
  }

  const rawLimit = parsed.searchParams.get("limit");
  const limit = rawLimit === null ? DEFAULT_LIMIT : Number(rawLimit);
  if (
    (rawLimit !== null && !/^\d+$/.test(rawLimit)) ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 100
  ) {
    throw invalidUri();
  }

  return { after, limit };
}

function invalidUri(): McpError {
  return new McpError(
    ErrorCode.InvalidParams,
    "URI de Eventos inválida. Use botozap://events?after=<cursor>&limit=<1..100>.",
  );
}
