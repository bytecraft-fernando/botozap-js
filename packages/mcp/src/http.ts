import { AsyncLocalStorage } from "node:async_hooks";
import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import { BlockList, isIP } from "node:net";
import { finished } from "node:stream";
import v8 from "node:v8";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isInitializeRequest, type JSONRPCMessage } from "@modelcontextprotocol/sdk/types.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { repeatEventHints, type EventSignalSource } from "./resources/events.js";
import { requestAuthContext, sameOAuthBinding, type RequestAuthContext } from "./auth-context.js";
import { bearerChallenge, protectedResourceConfig, writeProtectedResourceMetadata, type ProtectedResourceConfig } from "./oauth-metadata.js";
import { acceptEventCredential, buildServer, getApiIdentity, IntrospectionError, MAX_TOOL_INPUT_ELEMENTS, refreshServerIdentity, type ApiIdentity } from "./server.js";
import { BotoZapError, DEFAULT_API_URL } from "./client.js";

export type { EventSignalSource } from "./resources/events.js";

const MAX_BODY_BYTES = 1_048_576;
/**
 * Elementos de array mais membros de objeto no corpo JSON inteiro, contados
 * antes de qualquer validação. A folga acima do teto dos argumentos de um
 * `tools/call` cobre o envelope do JSON-RPC, com o `_meta`: o `tools/call` que o
 * teto dos argumentos aceita não é recusado pelo do corpo. Num lote, as
 * mensagens contam juntas.
 */
export const MAX_BODY_ELEMENTS = MAX_TOOL_INPUT_ELEMENTS + 10_000;
/**
 * Caracteres de texto de erro na resposta a um `POST`, somadas as mensagens de
 * um lote: a `message` de cada erro JSON-RPC e o texto de cada resultado
 * `isError`. A validação do SDK escreve uma linha por elemento inválido, e um
 * corpo dentro do teto de elementos pede milhares delas; os erros do BotoZap
 * cabem com folga.
 */
const MAX_ERROR_TEXT = 8_192;
/** O texto de erro que ainda cabe na resposta ao `POST` em atendimento. */
const errorTextBudget = new AsyncLocalStorage<{ remaining: number }>();
const RATE_LIMIT_WINDOW_MS = 60_000;
const DEFAULT_RATE_LIMIT_PER_CLIENT = 120;
const DEFAULT_RATE_LIMIT_GLOBAL = 1_200;
/**
 * Validações de credencial que falham (401 da API) por cliente/IP, por minuto.
 * Cabe com folga na saída compartilhada de um host, em que muitos usuários
 * chegam pelo mesmo IP e cada token vencido dá um 401. Em janela fixa, um
 * cliente chega no máximo ao dobro disso em 60 s corridos.
 */
export const DEFAULT_AUTH_FAILURE_LIMIT_PER_CLIENT = 60;
/** A credencial recusada fica guardada (pela impressão) para a repetição não ir à API. */
const REJECTED_CREDENTIAL_TTL_MS = 10_000;
const REJECTED_CREDENTIAL_MAX_ENTRIES = 2_000;
const MAX_TRACKED_RATE_LIMIT_CLIENTS = 10_000;
const DEFAULT_MAX_SESSIONS = 1_000;
// Hosts remotos (Grok, ChatGPT) abrem sessões novas com frequência sem
// DELETE e continuam usando as antigas; com teto 5, a sessão em uso era
// reciclada e as tools respondiam "Sessão MCP inválida". Com o teto da Conta
// (8) abaixo deste, ele só age quando o operador sobe o da Conta.
const DEFAULT_MAX_SESSIONS_PER_API_KEY = 16;
/** Sessões simultâneas de uma Conta, somadas todas as credenciais dela. */
export const DEFAULT_MAX_SESSIONS_PER_ACCOUNT = 8;
/** Percentual do limite do heap acima do qual o processo recusa sessão nova. */
export const DEFAULT_MAX_HEAP_PERCENT = 70;
/**
 * Acima do percentual do heap, a sessão da própria credencial só cede se estiver
 * sem `POST` nem `DELETE` há pelo menos este tempo: o `initialize` repetido não
 * derruba a sessão usada há pouco. Fechar uma sessão não baixa o heap medido até
 * o GC passar, então sem esse mínimo cada tentativa faria ceder mais uma.
 */
const MEMORY_YIELD_MIN_IDLE_MS = 60_000;
const LOCALHOST_ALLOWED_HOSTS = ["127.0.0.1", "localhost", "[::1]", "::1"] as const;
const LOOPBACK_BINDS = new Set(["127.0.0.1", "::1", "localhost"]);

type HeaderGate = {
  allowedHosts: readonly string[];
  allowedOrigins: readonly string[];
};

type RateBucket = {
  count: number;
  startedAt: number;
  /** A janela já recusou um pedido (e deixou o registro da recusa). */
  refused?: boolean;
};

type Session = {
  /** `POST` e `DELETE` em andamento, contados desde antes da validação da credencial. */
  activeForegroundRequests: number;
  activeRequests: number;
  apiKeyFingerprint: Buffer;
  identity: ApiIdentity;
  identityFingerprint: Buffer;
  identityValidatedAt: number;
  identityRefresh?: Promise<ApiIdentity>;
  identityRefreshFingerprint?: Buffer;
  /** Conta da identidade que abriu a sessão: a vaga dela não muda na renovação. */
  accountKey: string;
  reservationKey: string;
  backgroundCredential: string;
  /**
   * A API recusou a credencial da leitura de Eventos desta sessão OAuth: as
   * assinaturas param até um pedido com a credencial aceita, e a sessão sai na
   * varredura sem `POST` nem `DELETE` no prazo, mesmo com o GET/SSE aberto.
   */
  eventCredentialRejected: boolean;
  closing?: Promise<void>;
  lastActivityAt: number;
  /**
   * Fim do último `POST` ou `DELETE` atendido (ou a abertura da sessão); o
   * GET/SSE não conta. Durante o pedido, `activeForegroundRequests` protege a
   * sessão.
   */
  lastForegroundAt: number;
  server: McpServer;
  transport: StreamableHTTPServerTransport;
};

type SessionReservations = {
  byAccount: Map<string, number>;
  byApiKey: Map<string, number>;
  total: number;
};

type SessionLimits = {
  maxSessions: number;
  perAccount: number;
  perApiKey: number;
};

/** Quem pede a vaga: a credencial (ou o vínculo OAuth) e a Conta dela. */
type SlotOwner = {
  account: string;
  binding: string;
};

type ServerLifecycle = {
  closing: boolean;
};

export interface StreamableHttpServerOptions {
  uiEnabled?: boolean;
  baseUrl: string;
  /** Canonical OAuth resource/issuer; configure both to enable delegation. */
  oauthResourceUrl?: string;
  oauthIssuerUrl?: string;
  eventSignal: EventSignalSource;
  /** Reconciliação periódica que cobre sinais perdidos/indisponibilidade do bus. */
  eventPollIntervalMs?: number;
  fetch?: typeof fetch;
  host?: string;
  /**
   * Hosts permitidos no header `Host` de `/mcp` (match exato do header ou do
   * hostname). Obrigatório fora de localhost.
   */
  allowedHosts?: readonly string[];
  /**
   * Origins permitidas no header `Origin` de `/mcp` (match exato). Ausente
   * continua aceito para clientes server-to-server.
   */
  allowedOrigins?: readonly string[];
  /** Teto de resources de Eventos por sessão. */
  maxEventSubscriptions?: number;
  /** Teto de sessões stateful mantidas por processo. */
  maxSessions?: number;
  /** Teto de sessões simultâneas ligadas à mesma chave. */
  maxSessionsPerApiKey?: number;
  /** Teto de sessões simultâneas da mesma Conta, somadas todas as credenciais dela. */
  maxSessionsPerAccount?: number;
  /**
   * Percentual do limite do heap do processo (`heap_size_limit` do V8) acima do
   * qual a sessão nova é recusada. As sessões abertas seguem, menos as ociosas:
   * a credencial que pede sessão nova cede a dela sem `POST` nem `DELETE` há
   * pelo menos um minuto, e a varredura recolhe a sessão sem `POST` nem
   * `DELETE` no prazo de ociosidade, mesmo com o GET/SSE aberto.
   */
  maxHeapPercent?: number;
  /**
   * Requisições MCP por cliente/IP em uma janela fixa de um minuto, contadas
   * antes da autenticação. No IPv6, os endereços do mesmo /64 contam juntos.
   */
  rateLimitPerClientPerMinute?: number;
  /**
   * Requisições MCP globais por processo em uma janela fixa de um minuto. Conta
   * só o pedido com credencial válida, depois da autenticação.
   */
  rateLimitGlobalPerMinute?: number;
  /**
   * Validações de credencial que a API recusa (401) por cliente/IP em uma
   * janela fixa de um minuto. No teto, a credencial que o processo ainda não
   * validou recebe 429 até a janela virar.
   */
  authFailureLimitPerClientPerMinute?: number;
  /** CIDRs dos proxies autorizados a alcançar `/mcp` (ex.: ranges Cloudflare). */
  trustedProxyCidrs?: readonly string[];
  port?: number;
  /**
   * Tempo sem request ativo antes de recolher uma sessão abandonada. Acima do
   * percentual do heap, e na sessão OAuth com os Eventos parados pela credencial
   * recusada, conta o tempo sem `POST` nem `DELETE`, mesmo com o GET/SSE aberto.
   */
  sessionIdleTimeoutMs?: number;
  /** Frequência da varredura de sessões abandonadas. */
  sessionSweepIntervalMs?: number;
}

export interface RunningStreamableHttpServer {
  url: URL;
  close(): Promise<void>;
}

/** CSV de allowlist: trim, descarta vazio e deduplica na ordem. */
export function parseCsvAllowlist(raw: string | undefined): string[] {
  if (raw === undefined) return [];
  return sanitizeAllowlist(raw.split(","));
}

/**
 * Recusa bind público sem allowlist de Host. Localhost/dev segue sem env
 * explícita, com a lista padrão de loopback.
 */
export function assertSecureHttpBind(
  host: string,
  allowedHosts: readonly string[],
): void {
  if (allowedHosts.length > 0) return;
  if (LOOPBACK_BINDS.has(host)) return;
  throw new Error(
    "BOTOZAP_MCP_ALLOWED_HOSTS é obrigatória quando o bind não é localhost (127.0.0.1/::1).",
  );
}

export function parsePositiveInteger(
  raw: string | undefined,
  fallback: number,
  name: string,
): number {
  if (raw === undefined || raw.trim() === "") return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new Error(`${name} deve ser um inteiro positivo.`);
  }
  return value;
}

/** Inteiro de 1 a 100; vazio ou ausente usa o default. */
export function parsePercent(
  raw: string | undefined,
  fallback: number,
  name: string,
): number {
  const value = raw === undefined || raw.trim() === "" ? fallback : Number(raw);
  if (!Number.isSafeInteger(value) || value < 1 || value > 100) {
    throw new Error(`${name} deve ser um inteiro de 1 a 100.`);
  }
  return value;
}

/**
 * Contagem por chave numa janela fixa de um minuto, com teto de chaves guardadas.
 * `onRefused` roda na primeira recusa de cada janela de cada chave: o registro
 * não cresce com a insistência de quem já está no limite.
 */
class WindowCounter {
  private readonly buckets = new Map<string, RateBucket>();

  constructor(private readonly limit: number, private readonly onRefused: () => void) {}

  /** Conta uma unidade se ela cabe na janela da chave; devolve a janela contada. */
  take(key: string, now = Date.now()): RateBucket | undefined {
    this.compact(now);
    const tracked =
      this.buckets.has(key) || this.buckets.size < MAX_TRACKED_RATE_LIMIT_CLIENTS
        ? key
        : "__overflow__";
    const bucket = currentBucket(this.buckets.get(tracked), now);
    this.buckets.set(tracked, bucket);
    if (bucket.count >= this.limit) {
      if (!bucket.refused) {
        bucket.refused = true;
        this.onRefused();
      }
      return undefined;
    }
    bucket.count += 1;
    return bucket;
  }

  private compact(now: number): void {
    if (this.buckets.size < MAX_TRACKED_RATE_LIMIT_CLIENTS) return;
    for (const [key, bucket] of this.buckets) {
      if (now - bucket.startedAt >= RATE_LIMIT_WINDOW_MS) this.buckets.delete(key);
    }
  }
}

/**
 * Encerra uma validação na API: `rejected` diz se a API recusou a credencial (401).
 * Devolvido só quando a validação cabe no teto de falhas do cliente.
 */
type FinishCredentialLookup = (rejected: boolean) => void;

class HttpRateLimiter {
  private readonly perClient: WindowCounter;
  private readonly global: WindowCounter;
  private readonly authFailures: WindowCounter;

  constructor(perClientLimit: number, globalLimit: number, authFailureLimit: number) {
    this.perClient = new WindowCounter(perClientLimit, () => logRequestRefused("client"));
    this.global = new WindowCounter(globalLimit, () => logRequestRefused("global"));
    this.authFailures = new WindowCounter(authFailureLimit, () => logRequestRefused("auth_failures"));
  }

  /** Antes da autenticação: todo pedido conta no limite do cliente. */
  allowClient(client: string): boolean {
    return this.perClient.take(client) !== undefined;
  }

  /** Depois da autenticação: só o pedido com credencial válida conta no limite global. */
  allowAuthenticated(): boolean {
    return this.global.take("global") !== undefined;
  }

  /**
   * Reserva uma validação na API no teto de falhas do cliente. A reserva vale
   * enquanto a validação está em voo, para pedidos simultâneos não passarem do
   * teto; só a que termina em 401 fica contada.
   */
  beginCredentialLookup(client: string): FinishCredentialLookup | undefined {
    const bucket = this.authFailures.take(client);
    if (!bucket) return undefined;
    return (rejected) => {
      if (!rejected) bucket.count -= 1;
    };
  }
}

/** O cliente do pedido e os limites que ele ainda passa depois do limite por cliente. */
type RequestAccess = { client: string; limiter: HttpRateLimiter };

export function buildTrustedProxyList(
  cidrs: readonly string[],
): BlockList | undefined {
  if (cidrs.length === 0) return undefined;
  const list = new BlockList();
  for (const cidr of sanitizeAllowlist(cidrs)) {
    const separator = cidr.lastIndexOf("/");
    const address = separator > 0 ? cidr.slice(0, separator) : "";
    // Só dígitos decimais: `Number("")` é 0 e transformaria `10.0.0.0/` em `/0`.
    const rawPrefix = separator > 0 ? cidr.slice(separator + 1) : "";
    const prefix = /^\d+$/.test(rawPrefix) ? Number(rawPrefix) : Number.NaN;
    const family = isIP(address);
    const maxPrefix = family === 4 ? 32 : family === 6 ? 128 : -1;
    if (!Number.isInteger(prefix) || prefix < 0 || prefix > maxPrefix) {
      throw new Error(`CIDR de proxy inválido: ${cidr}`);
    }
    list.addSubnet(address, prefix, family === 4 ? "ipv4" : "ipv6");
  }
  return list;
}

/**
 * Inicia um endpoint MCP remoto stateful. Cada sessão é criada a partir da
 * credencial Bearer do initialize. Chaves ficam presas ao fingerprint; OAuth
 * aceita refresh apenas com o mesmo grant, usuário, cliente e Conta. Cada
 * autoridade é atualizada no refresh ou após 60 s; a API autoriza cada operação.
 */
export async function startStreamableHttpServer(
  options: StreamableHttpServerOptions,
): Promise<RunningStreamableHttpServer> {
  const host = options.host ?? "127.0.0.1";
  const oauth = protectedResourceConfig(options.oauthResourceUrl, options.oauthIssuerUrl);
  const allowedHosts = sanitizeAllowlist(options.allowedHosts ?? []);
  const allowedOrigins = sanitizeAllowlist(options.allowedOrigins ?? []);
  assertSecureHttpBind(host, allowedHosts);
  const headerGate: HeaderGate = {
    allowedHosts: allowedHosts.length > 0 ? allowedHosts : LOCALHOST_ALLOWED_HOSTS,
    allowedOrigins,
  };
  const rateLimiter = new HttpRateLimiter(
    options.rateLimitPerClientPerMinute ?? DEFAULT_RATE_LIMIT_PER_CLIENT,
    options.rateLimitGlobalPerMinute ?? DEFAULT_RATE_LIMIT_GLOBAL,
    options.authFailureLimitPerClientPerMinute ?? DEFAULT_AUTH_FAILURE_LIMIT_PER_CLIENT,
  );
  const trustedProxyList = buildTrustedProxyList(options.trustedProxyCidrs ?? []);

  const sessions = new Map<string, Session>();
  const reservations: SessionReservations = { byAccount: new Map(), byApiKey: new Map(), total: 0 };
  const lifecycle: ServerLifecycle = { closing: false };
  // Uma instância por servidor: compartilhada entre TODAS as sessões deste
  // processo/instância, nunca entre instâncias independentes (#629).
  const identityCache = createProcessIdentityCache();
  // Hosts como o Grok mantêm a sessão parada enquanto a pessoa conversa e
  // não reabrem sozinhos após o 404. Cada sessão custa ~6 MB (catálogo
  // completo), então o prazo cresce com cautela.
  const idleTimeoutMs = Math.max(1, options.sessionIdleTimeoutMs ?? 15 * 60_000);
  const sweep = setInterval(() => {
    const now = Date.now();
    // Sem memória, o GET/SSE aberto não segura a sessão sem POST nem DELETE no
    // prazo: hosts que deixam o GET aberto prenderiam a memória até o processo
    // reiniciar. Os Eventos se recuperam pelo cursor. A sessão OAuth com a
    // credencial dos Eventos recusada também não: ela só espera o POST do host.
    const underPressure = heapIsFull(options);
    for (const [sessionId, session] of sessions) {
      const idle = session.activeRequests === 0 && session.activeForegroundRequests === 0 &&
        now - session.lastActivityAt >= idleTimeoutMs;
      const unused = (underPressure || session.eventCredentialRejected) &&
        session.activeForegroundRequests === 0 && now - session.lastForegroundAt >= idleTimeoutMs;
      if (idle || unused) void closeSession(sessions, sessionId, session, session.eventCredentialRejected ? "credential_rejected" : "idle");
    }
  }, Math.max(1, options.sessionSweepIntervalMs ?? 30_000));
  sweep.unref?.();
  const http = createServer((request, response) => {
    void handleRequest(
      request,
      response,
      sessions,
      reservations,
      lifecycle,
      options,
      headerGate,
      rateLimiter,
      trustedProxyList,
      oauth,
      identityCache,
    ).catch((error: unknown) => {
      if (response.headersSent) {
        if (!response.writableEnded) response.end();
      } else if (error instanceof BodyTooLargeError) {
        jsonRpcError(response, 413, -32000, "Corpo da requisição MCP grande demais.");
      } else {
        jsonRpcError(response, 500, -32603, "Erro interno do servidor MCP.");
      }
    });
  });
  http.requestTimeout = 30_000;
  http.headersTimeout = 10_000;
  http.keepAliveTimeout = 5_000;
  http.maxHeadersCount = 64;

  try {
    await listen(http, options.port ?? 0, host);
  } catch (error) {
    clearInterval(sweep);
    throw error;
  }
  const address = http.address();
  if (!address || typeof address === "string") {
    clearInterval(sweep);
    await closeHttp(http);
    throw new Error("Servidor MCP remoto iniciou sem endereço TCP.");
  }

  let closePromise: Promise<void> | undefined;

  return {
    url: new URL(`http://${displayHost(host)}:${address.port}/mcp`),
    close() {
      if (closePromise) return closePromise;
      lifecycle.closing = true;
      clearInterval(sweep);
      const httpClosing = closeHttp(http);
      closePromise = (async () => {
        await closeAllSessions(sessions);
        await httpClosing;
        // Um initialize já autenticado pode ter registrado a sessão enquanto
        // o servidor HTTP drenava o request. A segunda passagem fecha essa janela.
        await closeAllSessions(sessions);
      })();
      return closePromise;
    },
  };
}

async function handleRequest(
  request: IncomingMessage,
  response: ServerResponse,
  sessions: Map<string, Session>,
  reservations: SessionReservations,
  lifecycle: ServerLifecycle,
  options: StreamableHttpServerOptions,
  headerGate: HeaderGate,
  rateLimiter: HttpRateLimiter,
  trustedProxyList: BlockList | undefined,
  oauth: ProtectedResourceConfig | undefined,
  identityCache: ProcessIdentityCache,
): Promise<void> {
  const url = new URL(request.url ?? "/", "http://mcp.invalid");
  // HEAD também: monitores externos (UptimeRobot grátis) checam só com HEAD.
  if (url.pathname === "/healthz" && (request.method === "GET" || request.method === "HEAD")) {
    writeHealthz(response, request.method === "HEAD");
    return;
  }
  if (oauth && request.method === "GET" &&
      [oauth.metadataPath, "/.well-known/oauth-protected-resource"].includes(url.pathname)) {
    if (!acceptTrustedProxy(request, response, trustedProxyList) || !acceptMcpHttpHeaders(request, response, headerGate)) return;
    writeProtectedResourceMetadata(response, oauth);
    return;
  }
  const appsChallenge = url.pathname === "/.well-known/openai-apps-challenge";
  if (url.pathname !== "/mcp" && !appsChallenge) {
    jsonRpcError(response, 404, -32001, "Endpoint MCP não encontrado.");
    return;
  }
  if (!acceptTrustedProxy(request, response, trustedProxyList)) {
    return;
  }
  // O limite por cliente conta antes da autenticação; o global, só depois dela.
  const client = rateLimitClientKey(request, trustedProxyList !== undefined);
  if (!rateLimiter.allowClient(client)) {
    refuseRequestLimit(response);
    return;
  }
  const access: RequestAccess = { client, limiter: rateLimiter };
  if (!acceptMcpHttpHeaders(request, response, headerGate)) {
    return;
  }
  if (lifecycle.closing) {
    jsonRpcError(response, 503, -32000, "Servidor MCP em encerramento.");
    return;
  }

  if (appsChallenge) {
    response.setHeader("Cache-Control", "no-store");
    const token = process.env.OPENAI_APPS_CHALLENGE;
    if (!["GET", "HEAD"].includes(request.method ?? "") || !token) {
      response.writeHead(404); response.end(); return;
    }
    response.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Content-Length": Buffer.byteLength(token) });
    response.end(request.method === "HEAD" ? undefined : token);
    return;
  }

  const apiKey = bearerToken(request);
  if (!apiKey) {
    bearerChallenge(response, oauth);
    jsonRpcError(response, 401, -32001, "Autenticação Bearer obrigatória.");
    return;
  }

  const sessionId = singleHeader(request, "mcp-session-id");
  if (sessionId) {
    const session = sessions.get(sessionId);
    if (!session && request.method === "POST") {
      await handleOrphanSessionRequest(request, response, sessionId, apiKey, lifecycle, options, oauth, identityCache, access);
      return;
    }
    if (!session || (session.identity.auth_type !== "oauth" && !sameFingerprint(session.apiKeyFingerprint, apiKey))) {
      if (!session) logUnknownSession(sessionId, "rejected");
      jsonRpcError(response, 404, -32001, "Sessão MCP inválida.");
      return;
    }
    // O POST ou DELETE conta como uso desde antes da validação da credencial: a
    // sessão não cede nem é recolhida enquanto ele espera a API.
    await whileInUse(session, request, async () => {
      const identity = await authenticateCurrentCredential(apiKey, options, response, identityCache, access, oauth, session);
      if (!identity) return;
      const compatible = session.identity.auth_type === "oauth"
        ? sameOAuthBinding(session.identity, identity)
        : identity.auth_type !== "oauth" && identity.account_id === session.identity.account_id && identity.environment === session.identity.environment;
      if (!compatible) {
        jsonRpcError(response, 404, -32001, "Sessão MCP inválida.");
        return;
      }
      session.backgroundCredential = apiKey;
      session.eventCredentialRejected = false;
      refreshServerIdentity(session.server, identity);
      acceptEventCredential(session.server, identity);
      const body = request.method === "POST" ? await readJsonBody(request) : undefined;
      if (asksInitialize(body)) {
        jsonRpcError(response, 400, -32600, "Sessão MCP já inicializada.");
        return;
      }
      await requestAuthContext.run({ credential: apiKey, identity }, () => handleSessionRequest(session, request, response, body));
    });
    return;
  }

  if (request.method !== "POST") {
    jsonRpcError(response, 400, -32000, "Inicialize uma sessão MCP primeiro.");
    return;
  }

  const body = await readJsonBody(request);
  if (!isInitializeRequest(body)) {
    jsonRpcError(response, 400, -32000, "Requisição initialize obrigatória.");
    return;
  }

  const identity = await authenticateCurrentCredential(apiKey, options, response, identityCache, access, oauth);
  if (!identity) return;

  if (lifecycle.closing) {
    jsonRpcError(response, 503, -32000, "Servidor MCP em encerramento.");
    return;
  }
  const apiKeyFingerprint = fingerprint(apiKey);
  const apiKeyReservationKey = identity.auth_type === "oauth"
    ? "oauth:" + createHash("sha256").update(JSON.stringify([
        identity.grant_id, identity.user_id, identity.client_id, identity.account_id, identity.environment,
      ])).digest("base64url")
    : apiKeyFingerprint.toString("base64url");
  const owner: SlotOwner = { account: identity.account_id, binding: apiKeyReservationKey };

  let releaseReservation = () => {};
  let session: Session | undefined;
  let initializedSessionId: string | undefined;
  const transport = withShortErrors(new StreamableHTTPServerTransport({
    sessionIdGenerator: randomUUID,
    onsessioninitialized: (newSessionId) => {
      initializedSessionId = newSessionId;
      if (session) sessions.set(newSessionId, session);
      releaseReservation();
    },
    onsessionclosed: async (closedSessionId) => {
      const closed = sessions.get(closedSessionId);
      if (closed) await closeSession(sessions, closedSessionId, closed, "deleted");
    },
  }));
  let server: McpServer | undefined;
  try {
    // A checagem do heap, a sessão que cede a vaga e a montagem vêm na mesma vez
    // da fila: nenhuma sessão fecha para dar vaga a um pedido que a memória recusa.
    const opening = await withinBuildQueue(async () => {
      if (heapIsFull(options)) {
        // Sem memória, a sessão da própria credencial sem POST nem DELETE há pelo
        // menos um minuto cede antes da recusa: quem troca de sessão abre a nova
        // quando o heap baixar, sem que as sessões que deixou para trás tranquem
        // a Conta, e a sessão usada há pouco segue.
        const usedBefore = Date.now() - MEMORY_YIELD_MIN_IDLE_MS;
        await reclaimOldestReplaceableSession(
          sessions,
          (s) => s.reservationKey === owner.binding && s.lastForegroundAt <= usedBefore,
        );
        return "memory" as const;
      }
      const slot = await reserveSessionSlot(sessions, reservations, sessionLimits(options), owner, lifecycle);
      if (typeof slot !== "function") return slot;
      releaseReservation = slot;
      return buildServer({
        apiKey,
        uiEnabled: options.uiEnabled,
        baseUrl: options.baseUrl,
        fetch: options.fetch,
        eventPollIntervalMs: options.eventPollIntervalMs ?? 15_000,
        eventSignal: options.eventSignal,
        maxEventSubscriptions: options.maxEventSubscriptions,
        onEventCredentialRejected: () => {
          if (session && initializedSessionId) rejectEventCredential(sessions, initializedSessionId, session);
        },
        resolveRequestAuth: async (): Promise<RequestAuthContext> => {
          const foreground = requestAuthContext.getStore();
          if (foreground) {
            const compatible = identity.auth_type === "oauth"
              ? sameOAuthBinding(identity, foreground.identity)
              : sameFingerprint(apiKeyFingerprint, foreground.credential);
            if (!compatible) throw new IntrospectionError(401, "invalid_session_binding");
            return foreground;
          }
          // Polls share the session cache and use the latest accepted token.
          const credential = session?.backgroundCredential ?? apiKey;
          const current = session
            ? await resolveSessionIdentity(session, credential, options, identityCache).catch(throwWithStatus)
            : identity;
          return { credential, identity: current };
        },
      }, identity);
    });
    if (opening === "memory") {
      refuseForMemory(response);
      return;
    }
    if (opening === "closing") {
      jsonRpcError(response, 503, -32000, "Servidor MCP em encerramento.");
      return;
    }
    if (opening === "full") {
      logSessionRefused("sessions");
      jsonRpcError(response, 429, -32000, "Limite de sessões MCP atingido.");
      return;
    }
    server = opening;
    session = {
      activeForegroundRequests: 0,
      activeRequests: 0,
      apiKeyFingerprint,
      identity,
      identityFingerprint: apiKeyFingerprint,
      identityValidatedAt: Date.now(),
      accountKey: owner.account,
      reservationKey: apiKeyReservationKey,
      backgroundCredential: apiKey,
      eventCredentialRejected: false,
      lastActivityAt: Date.now(),
      lastForegroundAt: Date.now(),
      server,
      transport,
    };
    await server.connect(transport);
    if (lifecycle.closing) {
      jsonRpcError(response, 503, -32000, "Servidor MCP em encerramento.");
      return;
    }
    await whileInUse(session, request, () =>
      requestAuthContext.run({ credential: apiKey, identity }, () => handleSessionRequest(session!, request, response, body)));
  } catch (error) {
    if (initializedSessionId && session) {
      await closeSession(sessions, initializedSessionId, session, "init_failed");
    }
    throw error;
  } finally {
    releaseReservation();
    // Sem sessão aberta (o transporte recusou o initialize, houve erro ou o
    // processo está encerrando), o servidor montado não entra no mapa nem na
    // contagem: fecha aqui para não ficar vivo.
    if (!initializedSessionId) await server?.close().catch(() => {});
  }
}

const IDENTITY_CACHE_TTL_MS = 60_000;

/**
 * Cache de identidade COMPARTILHADO entre sessões do mesmo processo, chaveado
 * pelo hash (fingerprint) da credencial — nunca o segredo em claro — mais o
 * `baseUrl` (não é segredo; só evita reaproveitar identidade validada contra
 * um endpoint diferente). Existe porque hosts como o ChatGPT abrem sessões
 * MCP novas com frequência e cada `initialize` sem sessão prévia introspectava
 * `/v1/me` do zero, mesmo quando outra sessão já tinha validado a MESMA
 * credencial há poucos segundos.
 *
 * Mesmo TTL do cache por sessão (60 s). Uma credencial diferente NUNCA lê a
 * entrada de outra (chave = fingerprint + baseUrl). Das falhas, só o 401 fica
 * guardado, por `REJECTED_CREDENTIAL_TTL_MS`: repetir a mesma credencial
 * recusada nesse prazo não vai de novo à API. Buscas concorrentes da MESMA
 * credencial compartilham uma única requisição em voo.
 * Tamanho limitado por poda LRU (reinserção no acerto, remoção do mais antigo
 * no excedente) para não crescer sem limite com muitas credenciais distintas.
 *
 * Isto só evita chamadas REDUNDANTES a `/v1/me`; a autorização de cada
 * operação continua na API a cada chamada real (revogação/suspensão valem
 * imediatamente nela, cache ou não) e a amarração de sessão OAuth
 * (`sameOAuthBinding`) roda do mesmo jeito sobre a identidade retornada aqui.
 */
const PROCESS_IDENTITY_CACHE_MAX_ENTRIES = 2_000;

function processIdentityKey(credential: string, baseUrl: string | undefined): string {
  // A credencial nunca cruza endpoints diferentes: uma mesma string de chave
  // apontando para APIs distintas (ambientes de teste, por exemplo) não deve
  // reaproveitar a identidade validada contra a outra. `baseUrl` não é
  // segredo — só a credencial precisa do hash.
  return `${fingerprint(credential).toString("base64url")}:${baseUrl ?? DEFAULT_API_URL}`;
}

/**
 * Chamado só quando a validação vai de fato à API (sem cache nem busca em voo).
 * Sem retorno, a validação não sai e o pedido recebe 429.
 */
type AdmitCredentialLookup = () => FinishCredentialLookup | undefined;

type ProcessIdentityCache = {
  resolve(
    credential: string,
    options: Pick<StreamableHttpServerOptions, "baseUrl" | "fetch">,
    admitLookup?: AdmitCredentialLookup,
  ): Promise<ApiIdentity>;
};

/** Uma instância por `startStreamableHttpServer()` — nunca um singleton do
 * módulo. Isso mantém servidores independentes (produção roda um por
 * processo; testes sobem vários no mesmo processo) sem compartilhar cache
 * entre si por engano. */
function createProcessIdentityCache(): ProcessIdentityCache {
  const cache = new Map<string, { identity: ApiIdentity; cachedAt: number }>();
  const rejected = new Map<string, { error: IntrospectionError; rejectedAt: number }>();
  const inflight = new Map<string, Promise<ApiIdentity>>();
  return {
    async resolve(credential, options, admitLookup) {
      const key = processIdentityKey(credential, options.baseUrl);
      const cached = cache.get(key);
      if (cached && Date.now() - cached.cachedAt < IDENTITY_CACHE_TTL_MS) {
        // Reinsere para marcar como recém-usada (ordem de poda LRU).
        cache.delete(key);
        cache.set(key, cached);
        return cached.identity;
      }
      const recentRejection = rejected.get(key);
      if (recentRejection && Date.now() - recentRejection.rejectedAt < REJECTED_CREDENTIAL_TTL_MS) {
        throw recentRejection.error;
      }
      const existing = inflight.get(key);
      if (existing) return existing;
      const finishLookup = admitLookup?.();
      if (admitLookup && !finishLookup) throw new IntrospectionError(429, "credential_failures_limited");

      const request = (async () => {
        try {
          const identity = await getApiIdentity({ apiKey: credential, baseUrl: options.baseUrl, fetch: options.fetch });
          rejected.delete(key);
          rememberBounded(cache, key, { identity, cachedAt: Date.now() }, PROCESS_IDENTITY_CACHE_MAX_ENTRIES);
          finishLookup?.(false);
          return identity;
        } catch (error) {
          const isRejection = error instanceof IntrospectionError && error.httpStatus === 401;
          if (isRejection) {
            rememberBounded(rejected, key, { error, rejectedAt: Date.now() }, REJECTED_CREDENTIAL_MAX_ENTRIES);
          }
          finishLookup?.(isRejection);
          throw error;
        }
      })();
      inflight.set(key, request);
      try {
        return await request;
      } finally {
        if (inflight.get(key) === request) inflight.delete(key);
      }
    },
  };
}

/** Grava no fim do mapa (mais recente) e poda as entradas mais antigas acima do teto. */
function rememberBounded<V>(map: Map<string, V>, key: string, value: V, maxEntries: number): void {
  map.delete(key);
  map.set(key, value);
  while (map.size > maxEntries) {
    const oldestKey = map.keys().next().value;
    if (oldestKey === undefined) break;
    map.delete(oldestKey);
  }
}

/** One refresh at a time per session, shared by foreground requests and polls.
 * An incompatible bearer never updates the cache or the background credential.
 * Background polls pass no `admitLookup`: they have no client request to count. */
async function resolveSessionIdentity(
  session: Session, credential: string, options: StreamableHttpServerOptions,
  identityCache: ProcessIdentityCache, admitLookup?: AdmitCredentialLookup,
): Promise<ApiIdentity> {
  for (;;) {
    if (sameFingerprint(session.identityFingerprint, credential) &&
        Date.now() - session.identityValidatedAt < IDENTITY_CACHE_TTL_MS) {
      return session.identity;
    }
    if (session.identityRefresh) {
      if (session.identityRefreshFingerprint && sameFingerprint(session.identityRefreshFingerprint, credential)) {
        return await session.identityRefresh;
      }
      // A different bearer must perform its own validation after this refresh.
      // Failure belongs to that request and does not poison another credential.
      await session.identityRefresh.catch(() => {});
      continue;
    }
    const refresh = (async () => {
      const current = await identityCache.resolve(credential, options, admitLookup);
      const compatible = session.identity.auth_type === "oauth"
        ? sameOAuthBinding(session.identity, current)
        : current.auth_type !== "oauth" && sameFingerprint(session.apiKeyFingerprint, credential) &&
          current.account_id === session.identity.account_id && current.environment === session.identity.environment;
      if (!compatible) throw new IntrospectionError(404, "invalid_session_binding");
      session.identity = current;
      session.identityFingerprint = fingerprint(credential);
      session.identityValidatedAt = Date.now();
      refreshServerIdentity(session.server, current);
      return current;
    })();
    session.identityRefresh = refresh;
    session.identityRefreshFingerprint = fingerprint(credential);
    try { return await refresh; }
    finally {
      if (session.identityRefresh === refresh) {
        session.identityRefresh = undefined;
        session.identityRefreshFingerprint = undefined;
      }
    }
  }
}

/**
 * Valida a credencial do pedido (cache, teto de falhas do cliente e API) e só
 * então conta o pedido no limite global: quem não tem credencial válida não
 * gasta a cota de todos.
 */
async function authenticateCurrentCredential(
  credential: string, options: StreamableHttpServerOptions,
  response: ServerResponse, identityCache: ProcessIdentityCache, access: RequestAccess,
  oauth?: ProtectedResourceConfig, session?: Session,
): Promise<ApiIdentity | undefined> {
  const admitLookup = () => access.limiter.beginCredentialLookup(access.client);
  let identity: ApiIdentity;
  try {
    identity = session ? await resolveSessionIdentity(session, credential, options, identityCache, admitLookup)
      : await identityCache.resolve(credential, options, admitLookup);
    if (identity.auth_type === "oauth" && !oauth) throw new IntrospectionError(401, "oauth_disabled");
  } catch (error) {
    const failure = error instanceof IntrospectionError ? error : new IntrospectionError(503, "introspection_unavailable");
    if (failure.httpStatus === 401) bearerChallenge(response, oauth, true);
    if (failure.httpStatus === 429) response.setHeader("Retry-After", "60");
    const message = failure.httpStatus === 401 ? "Credencial BotoZap inválida ou expirada."
      : failure.httpStatus === 403 ? "A conta ou credencial não tem acesso à API BotoZap."
      : failure.httpStatus === 429 ? "Limite de introspecção atingido."
      : failure.httpStatus === 502 ? "A API retornou uma identidade inválida."
      : "A API BotoZap está indisponível para validar a credencial.";
    jsonRpcError(response, failure.httpStatus, -32001, message);
    return undefined;
  }
  if (!access.limiter.allowAuthenticated()) {
    refuseRequestLimit(response);
    return undefined;
  }
  return identity;
}

/**
 * POST com sessão desconhecida (recolhida, reinício do processo ou id velho em
 * cache do host). A especificação manda o cliente reabrir após o 404, mas
 * hosts como o Grok seguem chamando tools com o id antigo e ficam presos.
 * Com credencial válida, atendemos só esta requisição num servidor sem sessão
 * (sem notifications/assinaturas) e o descartamos ao fim da resposta. O
 * initialize com id desconhecido continua 404, como antes, e também o inválido e
 * o que vem num lote: ele chegaria inválido ao protocolo do SDK.
 */
async function handleOrphanSessionRequest(
  request: IncomingMessage,
  response: ServerResponse,
  sessionId: string,
  apiKey: string,
  lifecycle: ServerLifecycle,
  options: StreamableHttpServerOptions,
  oauth: ProtectedResourceConfig | undefined,
  identityCache: ProcessIdentityCache,
  access: RequestAccess,
): Promise<void> {
  const body = await readJsonBody(request);
  if (asksInitialize(body)) {
    logUnknownSession(sessionId, "rejected");
    jsonRpcError(response, 404, -32001, "Sessão MCP inválida.");
    return;
  }
  const identity = await authenticateCurrentCredential(apiKey, options, response, identityCache, access, oauth);
  if (!identity) return;
  if (lifecycle.closing) {
    jsonRpcError(response, 503, -32000, "Servidor MCP em encerramento.");
    return;
  }
  // O atendimento avulso monta o catálogo inteiro, como uma sessão nova.
  const server = await buildServerWithinHeap(options, {
    apiKey,
    uiEnabled: options.uiEnabled,
    baseUrl: options.baseUrl,
    fetch: options.fetch,
    eventPollIntervalMs: options.eventPollIntervalMs ?? 15_000,
    eventSignal: options.eventSignal,
    maxEventSubscriptions: options.maxEventSubscriptions,
    resolveRequestAuth: async (): Promise<RequestAuthContext> =>
      requestAuthContext.getStore() ?? { credential: apiKey, identity },
  }, identity);
  if (!server) {
    refuseForMemory(response);
    return;
  }
  const transport = withShortErrors(new StreamableHTTPServerTransport({ sessionIdGenerator: undefined }));
  try {
    // Conecta antes de qualquer fechamento: as assinaturas do servidor só se
    // soltam quando o transporte fecha.
    await server.connect(transport);
    // O cliente pode ter desistido durante a autenticação ou a espera na fila:
    // o "close" já passou e ninguém mais fecharia o servidor montado.
    if (response.destroyed) {
      await server.close();
      return;
    }
    response.on("close", () => {
      void server.close().catch(() => {});
    });
    logUnknownSession(sessionId, "served_stateless");
    await requestAuthContext.run({ credential: apiKey, identity }, () =>
      handleWithErrorBudget(transport, request, response, body));
  } catch (error) {
    await server.close().catch(() => {});
    throw error;
  }
}

/**
 * A falha da validação numa leitura de fundo, como `BotoZapError` com o status:
 * o SDK trataria o erro lançado pelo `fetch` como falha de rede, e o tail de
 * Eventos decide pelo status se para ou recua. A credencial que não serve mais a
 * esta sessão conta como recusada.
 */
function throwWithStatus(error: unknown): never {
  if (!(error instanceof IntrospectionError)) throw error;
  const status = error.code === "invalid_session_binding" ? 401 : error.httpStatus;
  throw new BotoZapError(error.code, error.message, status);
}

/**
 * A API recusou a credencial da leitura de Eventos. A sessão de chave fecha: ela
 * está presa à chave, e a chave recusada não volta. A sessão OAuth espera o
 * próximo pedido do host com o token renovado.
 */
function rejectEventCredential(sessions: Map<string, Session>, sessionId: string, session: Session): void {
  if (session.identity.auth_type === "oauth") session.eventCredentialRejected = true;
  else void closeSession(sessions, sessionId, session, "credential_rejected");
}

/** Só o `POST` e o `DELETE` contam como uso da sessão; o GET/SSE, não. */
function countsAsUse(request: IncomingMessage): boolean {
  return request.method === "POST" || request.method === "DELETE";
}

/**
 * Conta o `POST` ou `DELETE` em andamento enquanto `run` roda, desde antes da
 * validação da credencial: assim a sessão não cede nem é recolhida no meio dele.
 */
async function whileInUse(session: Session, request: IncomingMessage, run: () => Promise<void>): Promise<void> {
  if (!countsAsUse(request)) return run();
  session.activeForegroundRequests += 1;
  try {
    await run();
  } finally {
    session.activeForegroundRequests -= 1;
  }
}

async function handleSessionRequest(
  session: Session,
  request: IncomingMessage,
  response: ServerResponse,
  body: unknown,
): Promise<void> {
  session.activeRequests += 1;
  session.lastActivityAt = Date.now();
  if (request.method === "GET") repeatHintsWhenStreamOpens(session, response);
  try {
    await handleWithErrorBudget(session.transport, request, response, body);
  } finally {
    session.activeRequests -= 1;
    session.lastActivityAt = Date.now();
    // Só o pedido atendido renova o prazo: a credencial recusada não.
    if (countsAsUse(request)) session.lastForegroundAt = session.lastActivityAt;
  }
}

/**
 * O aviso de Evento sai pelo GET/SSE da sessão, e o transporte descarta sem
 * erro o aviso enviado enquanto esse stream não está aberto. O cliente oficial
 * abre o GET depois do `connect`, sem esperar por ele, e refaz sozinho o GET
 * que cai. Nesses intervalos o probe do subscribe ou o heartbeat avisam no
 * vazio e avançam o cursor da assinatura. Quando o GET recebe 200, o aviso de
 * cada assinatura se repete.
 *
 * Isso supõe que o transporte registra o stream antes do `writeHead(200)`,
 * como faz o `@modelcontextprotocol/sdk` 1.32.2 (o `handleGetRequest` registra
 * e só então devolve o `Response` que o adaptador escreve). Se uma versão
 * nova inverter essa ordem, a repetição vai para um stream fechado, sem erro:
 * a trava são os casos do GET atrasado, da rede que cai e do limite de 8 em
 * `tests/http-reconexao-cursor.test.ts`.
 */
function repeatHintsWhenStreamOpens(session: Session, response: ServerResponse): void {
  const writeHead = response.writeHead;
  response.writeHead = function (this: ServerResponse, ...args: unknown[]) {
    response.writeHead = writeHead;
    const result = (writeHead as (...headArgs: unknown[]) => ServerResponse).apply(this, args);
    if (response.statusCode === 200) queueMicrotask(() => repeatEventHints(session.server));
    return result;
  } as ServerResponse["writeHead"];
}

async function closeAllSessions(sessions: Map<string, Session>): Promise<void> {
  await Promise.allSettled(
    [...sessions].map(([sessionId, session]) =>
      closeSession(sessions, sessionId, session, "shutdown"),
    ),
  );
}

type SessionCloseReason = "idle" | "reclaimed" | "deleted" | "init_failed" | "shutdown" | "credential_rejected";

/**
 * Motivo dos fechamentos recentes, só para o log do 404: distingue sessão
 * recolhida (ociosa/teto) de sessão nunca vista (reinício, outra instância).
 * Limitado; guarda apenas um hash curto do id.
 */
const recentlyClosed = new Map<string, { reason: SessionCloseReason; at: number }>();
const RECENTLY_CLOSED_MAX = 2_000;

function sessionLogId(sessionId: string): string {
  return createHash("sha256").update(sessionId).digest("hex").slice(0, 12);
}

function logUnknownSession(sessionId: string, outcome: "rejected" | "served_stateless"): void {
  const id = sessionLogId(sessionId);
  const closed = recentlyClosed.get(id);
  console.error(JSON.stringify({
    event: "mcp_session_unknown",
    outcome,
    session: id,
    closed_reason: closed?.reason ?? "never_seen",
    closed_ago_s: closed ? Math.round((Date.now() - closed.at) / 1000) : null,
  }));
}

function closeSession(
  sessions: Map<string, Session>,
  sessionId: string,
  session: Session,
  reason: SessionCloseReason,
): Promise<void> {
  if (session.closing) return session.closing;
  if (sessions.get(sessionId) === session) sessions.delete(sessionId);
  if (reason !== "shutdown") {
    const id = sessionLogId(sessionId);
    recentlyClosed.delete(id);
    recentlyClosed.set(id, { reason, at: Date.now() });
    if (recentlyClosed.size > RECENTLY_CLOSED_MAX) {
      recentlyClosed.delete(recentlyClosed.keys().next().value!);
    }
    if (reason === "reclaimed") {
      console.error(JSON.stringify({ event: "mcp_session_reclaimed", session: id }));
    }
  }
  session.closing = session.server.close().catch(() => {});
  return session.closing;
}

function sessionLimits(options: StreamableHttpServerOptions): SessionLimits {
  return {
    maxSessions: options.maxSessions ?? DEFAULT_MAX_SESSIONS,
    perAccount: options.maxSessionsPerAccount ?? DEFAULT_MAX_SESSIONS_PER_ACCOUNT,
    perApiKey: options.maxSessionsPerApiKey ?? DEFAULT_MAX_SESSIONS_PER_API_KEY,
  };
}

/**
 * Cada servidor guarda o catálogo inteiro (alguns MB). Acima do percentual do
 * limite do heap, a sessão nova (e o atendimento avulso) é recusada como no
 * teto de sessões; as abertas seguem, menos as ociosas (a da credencial que
 * pede sessão nova e as que a varredura recolhe), e a vaga volta quando sessões
 * fecham ou expiram. O heap usado conta também o lixo ainda não coletado.
 */
function heapIsFull(options: StreamableHttpServerOptions): boolean {
  const percent = options.maxHeapPercent ?? DEFAULT_MAX_HEAP_PERCENT;
  const { used_heap_size: used, heap_size_limit: limit } = v8.getHeapStatistics();
  return used * 100 > limit * percent;
}

function refuseForMemory(response: ServerResponse): void {
  logSessionRefused("memory");
  jsonRpcError(response, 429, -32000, "Limite de sessões MCP atingido.");
}

/**
 * Os servidores se montam um de cada vez, e a checagem do heap roda logo antes
 * de cada montagem: assim ela vê a memória das montagens anteriores. Sem a
 * fila, uma rajada de inicializações passava inteira pela checagem antes de
 * qualquer uma alocar. O heap é do processo, e a fila também.
 */
let buildQueueTail: Promise<unknown> = Promise.resolve();

/** Roda `task` na vez dela na fila do processo. */
function withinBuildQueue<T>(task: () => Promise<T>): Promise<T> {
  const run = buildQueueTail.then(task);
  // Sem guardar o resultado: a fila não segura o último servidor montado.
  buildQueueTail = run.then(() => undefined, () => undefined);
  return run;
}

/** Monta na fila do processo; `undefined` quando o heap passou do percentual. */
function buildServerWithinHeap(
  options: StreamableHttpServerOptions,
  ...args: Parameters<typeof buildServer>
): Promise<McpServer | undefined> {
  return withinBuildQueue(async () => (heapIsFull(options) ? undefined : buildServer(...args)));
}

function refuseRequestLimit(response: ServerResponse): void {
  response.setHeader("Retry-After", "60");
  jsonRpcError(response, 429, -32000, "Limite de requisições MCP atingido.");
}

/** Só o limite que recusou: sem IP, impressão nem identificador do cliente. */
function logRequestRefused(reason: "auth_failures" | "client" | "global"): void {
  console.error(JSON.stringify({ event: "mcp_request_refused", reason }));
}

function logSessionRefused(reason: "memory" | "sessions"): void {
  console.error(JSON.stringify({ event: "mcp_session_refused", reason }));
}

/**
 * Reserva a vaga de uma sessão nova antes do `buildServer`. Alguns hosts criam
 * uma sessão por tool e não enviam DELETE /mcp; eles podem ainda deixar o
 * GET/SSE de cada sessão aberto, e então `activeRequests` nunca volta a zero e
 * o sweep não as recolhe. Por isso, no teto, a sessão há mais tempo sem POST
 * nem DELETE (o GET não conta como uso), sem nenhum em andamento, cede a vaga.
 * Um listener GET pode ser encerrado: Eventos são duráveis e recuperáveis por
 * cursor.
 *
 * Quem cede: no teto do processo e no da chave, só uma sessão da mesma
 * credencial; no da Conta, primeiro uma da mesma credencial e, sem ela, uma de
 * outra credencial da mesma Conta. Sessão de outra Conta nunca cede vaga.
 * Quando nada pode ceder, devolve `"full"`.
 */
async function reserveSessionSlot(
  sessions: Map<string, Session>,
  reservations: SessionReservations,
  limits: SessionLimits,
  owner: SlotOwner,
  lifecycle: ServerLifecycle,
): Promise<"closing" | "full" | (() => void)> {
  for (
    let cap = reachedSessionCap(sessions, reservations, limits, owner);
    cap;
    cap = reachedSessionCap(sessions, reservations, limits, owner)
  ) {
    const reclaimed =
      await reclaimOldestReplaceableSession(sessions, (s) => s.reservationKey === owner.binding) ||
      (cap === "account" &&
        await reclaimOldestReplaceableSession(sessions, (s) => s.accountKey === owner.account));
    if (!reclaimed) return "full";
    if (lifecycle.closing) return "closing";
  }
  return reserveSlot(reservations, owner);
}

function reachedSessionCap(
  sessions: Map<string, Session>,
  reservations: SessionReservations,
  limits: SessionLimits,
  owner: SlotOwner,
): "account" | "apiKey" | "process" | undefined {
  if (sessions.size + reservations.total >= limits.maxSessions) return "process";
  const forApiKey = countSessions(sessions, (s) => s.reservationKey === owner.binding) +
    (reservations.byApiKey.get(owner.binding) ?? 0);
  if (forApiKey >= limits.perApiKey) return "apiKey";
  const forAccount = countSessions(sessions, (s) => s.accountKey === owner.account) +
    (reservations.byAccount.get(owner.account) ?? 0);
  return forAccount >= limits.perAccount ? "account" : undefined;
}

/** Conta a vaga em voo até o `onsessioninitialized`; devolve a liberação, que é idempotente. */
function reserveSlot(reservations: SessionReservations, owner: SlotOwner): () => void {
  reservations.total += 1;
  addCount(reservations.byApiKey, owner.binding, 1);
  addCount(reservations.byAccount, owner.account, 1);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    reservations.total -= 1;
    addCount(reservations.byApiKey, owner.binding, -1);
    addCount(reservations.byAccount, owner.account, -1);
  };
}

function addCount(counts: Map<string, number>, key: string, delta: number): void {
  const next = (counts.get(key) ?? 0) + delta;
  if (next > 0) counts.set(key, next);
  else counts.delete(key);
}

function countSessions(
  sessions: Map<string, Session>,
  belongs: (session: Session) => boolean,
): number {
  let count = 0;
  for (const session of sessions.values()) if (belongs(session)) count += 1;
  return count;
}

async function reclaimOldestReplaceableSession(
  sessions: Map<string, Session>,
  belongs: (session: Session) => boolean,
): Promise<boolean> {
  let oldest: [string, Session] | undefined;
  for (const candidate of sessions) {
    const [, session] = candidate;
    if (session.activeForegroundRequests !== 0 || !belongs(session)) continue;
    if (!oldest || session.lastForegroundAt < oldest[1].lastForegroundAt) {
      oldest = candidate;
    }
  }
  if (!oldest) return false;
  await closeSession(sessions, oldest[0], oldest[1], "reclaimed");
  return true;
}

function writeHealthz(response: ServerResponse, headOnly = false): void {
  response.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
  response.end(headOnly ? undefined : JSON.stringify({ ok: true }));
}

function acceptMcpHttpHeaders(
  request: IncomingMessage,
  response: ServerResponse,
  headerGate: HeaderGate,
): boolean {
  const hostHeader = singleHeader(request, "host");
  if (!hostHeader || !hostHeaderAllowed(hostHeader, headerGate.allowedHosts)) {
    jsonRpcError(response, 403, -32000, "Host não permitido.");
    return false;
  }
  const originHeader = singleHeader(request, "origin");
  if (originHeader && !headerGate.allowedOrigins.includes(originHeader)) {
    jsonRpcError(response, 403, -32000, "Origin não permitida.");
    return false;
  }
  return true;
}

function rateLimitClientKey(request: IncomingMessage, trustProxy: boolean): string {
  if (trustProxy) {
    const cloudflareClient = singleHeader(request, "cf-connecting-ip");
    if (cloudflareClient && isIP(cloudflareClient) !== 0) return clientNetwork(cloudflareClient);
  }
  return clientNetwork(singleHeader(request, "fly-client-ip") ?? request.socket.remoteAddress ?? "unknown");
}

/**
 * Um cliente IPv6 costuma ter um /64 inteiro, então os endereços dele contam
 * juntos. O IPv4 escrito como IPv6 (`::ffff:a.b.c.d`) conta como o IPv4.
 */
function clientNetwork(address: string): string {
  if (isIP(address) !== 6) return address;
  const groups = ipv6Groups(address);
  if (groups.slice(0, 5).every((group) => group === 0) && groups[5] === 0xffff) {
    return [groups[6]! >> 8, groups[6]! & 255, groups[7]! >> 8, groups[7]! & 255].join(".");
  }
  return `${groups.slice(0, 4).map((group) => group.toString(16)).join(":")}::/64`;
}

/** Os oito grupos de 16 bits de um IPv6 válido, com `::`, IPv4 no fim e zona. */
function ipv6Groups(address: string): number[] {
  const [head, tail] = address.split("%")[0]!.split("::");
  const parse = (text: string | undefined): number[] =>
    !text ? [] : text.split(":").flatMap((group) => {
      if (!group.includes(".")) return [Number.parseInt(group, 16)];
      const [a, b, c, d] = group.split(".").map(Number);
      return [(a! << 8) | b!, (c! << 8) | d!];
    });
  const start = parse(head);
  const end = parse(tail);
  const zeros = tail === undefined ? [] : new Array<number>(8 - start.length - end.length).fill(0);
  return [...start, ...zeros, ...end];
}

function acceptTrustedProxy(
  request: IncomingMessage,
  response: ServerResponse,
  trustedProxyList: BlockList | undefined,
): boolean {
  if (!trustedProxyList) return true;
  const proxyIp = singleHeader(request, "fly-client-ip");
  const family = proxyIp ? isIP(proxyIp) : 0;
  const accepted =
    family === 4
      ? trustedProxyList.check(proxyIp!, "ipv4")
      : family === 6
        ? trustedProxyList.check(proxyIp!, "ipv6")
        : false;
  if (!accepted) {
    jsonRpcError(response, 403, -32000, "Proxy de origem não permitido.");
  }
  return accepted;
}

function currentBucket(bucket: RateBucket | undefined, now: number): RateBucket {
  if (!bucket || now - bucket.startedAt >= RATE_LIMIT_WINDOW_MS) {
    return { count: 0, startedAt: now };
  }
  return bucket;
}

function hostHeaderAllowed(
  hostHeader: string,
  allowedHosts: readonly string[],
): boolean {
  if (allowedHosts.includes(hostHeader)) return true;
  try {
    const hostname = new URL(`http://${hostHeader}`).hostname;
    return (
      allowedHosts.includes(hostname) || allowedHosts.includes(`[${hostname}]`)
    );
  } catch {
    return false;
  }
}

function sanitizeAllowlist(values: readonly string[]): string[] {
  const result: string[] = [];
  const seen = new Set<string>();
  for (const raw of values) {
    const value = raw.trim();
    if (!value || seen.has(value)) continue;
    seen.add(value);
    result.push(value);
  }
  return result;
}

function bearerToken(request: IncomingMessage): string | null {
  const header = singleHeader(request, "authorization");
  const match = header?.match(/^Bearer ([^\s,]+)$/i);
  return match?.[1] ?? null;
}

function singleHeader(request: IncomingMessage, name: string): string | null {
  const value = request.headers[name];
  return typeof value === "string" ? value : null;
}

function fingerprint(apiKey: string): Buffer {
  return createHash("sha256").update(apiKey).digest();
}

function sameFingerprint(expected: Buffer, apiKey: string): boolean {
  return timingSafeEqual(expected, fingerprint(apiKey));
}

/** Corpo acima de `MAX_BODY_BYTES` ou de `MAX_BODY_ELEMENTS`: a requisição recebe `413`. */
class BodyTooLargeError extends Error {}

/**
 * O corpo JSON do `POST`. A contagem dos elementos vem antes de qualquer
 * validação do corpo (o `isInitializeRequest`, o transporte e o protocolo do
 * SDK): o zod nunca recebe um corpo acima do teto.
 */
async function readJsonBody(request: IncomingMessage): Promise<unknown> {
  const bytes = await readBodyBytes(request);
  if (!bytes) throw new BodyTooLargeError();
  const body: unknown = JSON.parse(bytes.toString("utf8"));
  if (exceedsElements(body, MAX_BODY_ELEMENTS)) throw new BodyTooLargeError();
  return body;
}

/**
 * Os bytes do corpo, ou `undefined` quando passam de `MAX_BODY_BYTES`: o
 * `Content-Length` declarado acima do teto recusa antes da leitura, e o corpo sem
 * ele (chunked) recusa assim que a leitura passa do teto. O resto do corpo segue
 * lido e descartado, sem fechar a conexão: assim o cliente recebe o `413`, e não a
 * conexão fechada no meio do envio. O `finished` também vê o pedido que o cliente
 * abandonou antes da leitura, como durante a validação da credencial: a leitura
 * falha em vez de esperar para sempre.
 */
function readBodyBytes(request: IncomingMessage): Promise<Buffer | undefined> {
  return new Promise((resolve, reject) => {
    // Sem ninguém lendo, o Node descarta o corpo depois da resposta.
    if (Number(request.headers["content-length"]) > MAX_BODY_BYTES) return resolve(undefined);
    const chunks: Buffer[] = [];
    let size = 0;
    request.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        // O que já foi lido não serve mais: a memória volta antes do fim do corpo.
        chunks.length = 0;
        resolve(undefined);
      } else {
        chunks.push(chunk);
      }
    });
    finished(request, (error) => (error ? reject(error) : resolve(Buffer.concat(chunks))));
  });
}

/**
 * Alguma mensagem do corpo, sozinha ou num lote, pede `initialize`, válido ou não.
 * Fora da sessão nova, ele é recusado antes do transporte: o SDK já recusa o
 * válido, e o inválido chegaria ao protocolo, que devolve o erro do zod inteiro,
 * uma entrada por elemento.
 */
function asksInitialize(body: unknown): boolean {
  return (Array.isArray(body) ? body : [body]).some(
    (message) => (message as { method?: unknown } | null | undefined)?.method === "initialize",
  );
}

/** O pedido atendido pelo transporte, com `MAX_ERROR_TEXT` para o texto de erro da resposta inteira. */
function handleWithErrorBudget(
  transport: StreamableHTTPServerTransport,
  request: IncomingMessage,
  response: ServerResponse,
  body: unknown,
): Promise<void> {
  return errorTextBudget.run({ remaining: MAX_ERROR_TEXT }, () => transport.handleRequest(request, response, body));
}

/**
 * O transporte, com o texto de erro de cada resposta cortado no que resta do
 * teto do pedido em atendimento. Fora dele, como no aviso de Evento, cada
 * mensagem tem o teto inteiro.
 */
function withShortErrors(transport: StreamableHTTPServerTransport): StreamableHTTPServerTransport {
  const send = transport.send.bind(transport);
  transport.send = (message, options) =>
    send(shortenError(message, errorTextBudget.getStore() ?? { remaining: MAX_ERROR_TEXT }), options);
  return transport;
}

/**
 * A mensagem com o texto de erro cortado no que resta do teto. A que não tem a
 * forma esperada segue como veio, para que uma mudança no SDK nunca troque o
 * corte por uma resposta perdida.
 */
export function shortenError(message: JSONRPCMessage, budget: { remaining: number }): JSONRPCMessage {
  if ("error" in message) {
    if (typeof message.error?.message !== "string") return message;
    return { ...message, error: { ...message.error, message: shorten(message.error.message, budget) } };
  }
  if (!("result" in message) || message.result?.isError !== true || !Array.isArray(message.result.content)) return message;
  const content = message.result.content.map((item: { text?: unknown } | null) =>
    typeof item?.text === "string" ? { ...item, text: shorten(item.text, budget) } : item);
  return { ...message, result: { ...message.result, content } };
}

/**
 * O texto até o que resta do teto, que ele consome. O corte termina num
 * marcador que conta no teto; o erro que chega com o teto gasto sai só com ele.
 */
function shorten(text: string, budget: { remaining: number }): string {
  if (text.length <= budget.remaining) {
    budget.remaining -= text.length;
    return text;
  }
  // O marcador com o texto inteiro omitido é o mais longo que o corte pode pedir.
  const kept = text.slice(0, Math.max(0, budget.remaining - cutMarker(text.length).length));
  budget.remaining = 0;
  return `${kept}${cutMarker(text.length - kept.length)}`;
}

/** O fim do texto de erro cortado, numa forma que vale para qualquer número. */
function cutMarker(omitted: number): string {
  return `… [texto de erro cortado; caracteres omitidos: ${omitted}]`;
}

/** Conta como o `maxToolInputElements` do SDK: cada item de array e cada membro de objeto. */
function exceedsElements(value: unknown, max: number): boolean {
  let count = 0;
  const pending: unknown[] = [value];
  while (pending.length > 0) {
    const node = pending.pop();
    if (node === null || typeof node !== "object") continue;
    for (const child of Array.isArray(node) ? node : Object.values(node)) {
      count += 1;
      if (count > max) return true;
      pending.push(child);
    }
  }
  return false;
}

function jsonRpcError(
  response: ServerResponse,
  status: number,
  code: number,
  message: string,
): void {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify({ jsonrpc: "2.0", error: { code, message }, id: null }));
}

function listen(server: Server, port: number, host: string): Promise<void> {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      server.off("error", reject);
      resolve();
    });
  });
}

function closeHttp(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}

function displayHost(host: string): string {
  return host === "0.0.0.0" || host === "::" ? "127.0.0.1" : host;
}
