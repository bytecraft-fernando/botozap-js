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
import type { Client } from "../client.js";

export const EVENTS_URI_TEMPLATE = "botozap://events{?after,limit}";
const DEFAULT_LIMIT = 100;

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
 * Tail de baixa latência ativo somente enquanto o cliente stdio mantém uma
 * assinatura. A notification é apenas um sinal; o payload continua vindo do
 * resource, que relê o stream durável da API pelo cursor informado na URI.
 */
class EventSubscriptions {
  private readonly subscriptions = new Map<string, Subscription>();
  private pollAbortController: AbortController | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private polling = false;
  private signalPending = false;
  private closed = false;
  private readonly unsubscribeEventSignal: (() => void) | undefined;

  constructor(
    private readonly server: McpServer,
    private readonly client: Client,
    private readonly pollIntervalMs: number,
    private readonly maxSubscriptions: number,
    eventSignal?: EventSignalSource,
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

  close(): void {
    this.closed = true;
    this.subscriptions.clear();
    this.unsubscribeEventSignal?.();
    this.pollAbortController?.abort();
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
  }

  private schedule(delayMs: number): void {
    if (this.closed || this.subscriptions.size === 0) {
      return;
    }
    if (this.polling) return;
    if (this.timer) {
      if (delayMs > 0) return;
      clearTimeout(this.timer);
      this.timer = undefined;
    }
    this.timer = withoutRequestAuth(() => setTimeout(() => {
      this.timer = undefined;
      void this.poll();
    }, delayMs));
    this.timer.unref?.();
  }

  private async poll(): Promise<void> {
    if (this.closed || this.polling || this.subscriptions.size === 0) return;
    this.polling = true;
    this.signalPending = false;
    const abortController = new AbortController();
    this.pollAbortController = abortController;
    try {
      for (const [uri, subscription] of [...this.subscriptions]) {
        try {
          const page = await this.client.events.list({
            after: subscription.cursor,
            limit: DEFAULT_LIMIT,
            signal: abortController.signal,
          });

          // A assinatura pode ter sido cancelada enquanto o fetch estava no ar.
          if (this.closed || this.subscriptions.get(uri) !== subscription) continue;
          if (page.data.length === 0) continue;

          // Marca antes de enviar: um aviso que o transporte descarta agora
          // ainda entra na repetição pedida enquanto o envio está no ar.
          subscription.hinted = true;
          await this.server.server.sendResourceUpdated({ uri });
          subscription.cursor = page.paging.cursor;
          if (page.paging.has_more) this.signalPending = true;
        } catch {
          // Falhas transitórias não encerram a sessão MCP. A leitura explícita
          // continua expondo o erro estruturado do SDK ao cliente.
        }
      }
    } finally {
      if (this.pollAbortController === abortController) {
        this.pollAbortController = undefined;
      }
      this.polling = false;
      this.schedule(this.signalPending ? 0 : this.pollIntervalMs);
    }
  }
}

const hintRepeaters = new WeakMap<McpServer, () => void>();

/**
 * Repete o aviso das assinaturas de Eventos do servidor. O transporte HTTP
 * chama quando o GET/SSE da sessão abre: o aviso enviado sem esse stream
 * aberto foi descartado, e o cursor da assinatura já tinha avançado.
 */
export function repeatEventHints(server: McpServer): void {
  hintRepeaters.get(server)?.();
}

export interface RegisterEventResourcesOptions {
  maxSubscriptions?: number;
  pollIntervalMs: number;
  eventSignal?: EventSignalSource;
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
  );
  hintRepeaters.set(server, () => subscriptions.repeatHints());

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
