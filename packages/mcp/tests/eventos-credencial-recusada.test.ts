/**
 * Assinatura de Eventos quando a leitura falha: a credencial recusada e o `403`
 * param o tail, as outras falhas recuam até um teto. No HTTP, a sessão de chave
 * fecha, a OAuth espera o token renovado do host e sai na varredura se ele não
 * vier. O recuo e a parada se medem no tail com o relógio falso; a sessão, pelo
 * HTTP, com a data falsa e o sinal de Eventos disparado pelo teste.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { Client as McpClient } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { BotoZapError, type Client } from "../src/client.js";
import { startStreamableHttpServer } from "../src/http.js";
import { eventCredentialAccepted, registerEventResources, type EventSignalSource } from "../src/resources/events.js";
import type { ApiIdentity } from "../src/server.js";
import { waitUntil } from "./helpers/async.js";

const cleanups: Array<() => Promise<unknown> | unknown> = [];
afterEach(async () => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

const EVENTS_URI = "botozap://events?after=0&limit=100";
const EMPTY_PAGE = { data: [], paging: { cursor: "0", next: null, has_more: false } };

/** Sinal de Eventos que o teste dispara: para todas as sessões ou só a mais antiga viva. */
class ManualSignal implements EventSignalSource {
  private readonly listeners = new Set<() => void>();

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  fire(): void {
    for (const listener of [...this.listeners]) listener();
  }

  fireOldest(): void {
    this.listeners.values().next().value?.();
  }

  /** Cada servidor assina o sinal enquanto está aberto. */
  get count(): number {
    return this.listeners.size;
  }
}

/** Desfecho de uma leitura de `/v1/events`: página vazia, status de erro da API ou falha de rede. */
type ReadOutcome = "ok" | "network" | number;

function readFailure(outcome: Exclude<ReadOutcome, "ok">): BotoZapError {
  return outcome === "network"
    ? new BotoZapError("network_error", "falha de rede ao chamar a API", 0)
    : new BotoZapError("http_error", `HTTP ${outcome}`, outcome);
}

/**
 * Só o tail de Eventos, num servidor MCP ligado por memória, com o intervalo do
 * remoto (15 s). Cada leitura consome o próximo desfecho; sem desfecho, a
 * leitura dá certo.
 */
async function startTail(outcomes: ReadOutcome[]) {
  const list = vi.fn(async (_params: { signal: AbortSignal }): Promise<typeof EMPTY_PAGE> => {
    const outcome = outcomes.shift() ?? "ok";
    if (outcome !== "ok") throw readFailure(outcome);
    return EMPTY_PAGE;
  });
  const signal = new ManualSignal();
  const onCredentialRejected = vi.fn();
  const server = new McpServer({ name: "tail", version: "1" }, { capabilities: { resources: { subscribe: true } } });
  const client = { events: { list } } as unknown as Client;
  registerEventResources(server, client, { pollIntervalMs: 15_000, eventSignal: signal, onCredentialRejected });
  const mcp = new McpClient({ name: "tail", version: "1" });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverSide), mcp.connect(clientSide)]);
  cleanups.push(() => mcp.close());
  await mcp.subscribeResource({ uri: EVENTS_URI });
  return {
    list,
    mcp,
    server,
    signal,
    onCredentialRejected,
    get reads() {
      return list.mock.calls.length;
    },
  };
}

/** Avança o relógio falso e deixa a leitura que o timer disparou terminar. */
async function advance(ms: number): Promise<void> {
  await vi.advanceTimersByTimeAsync(ms);
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
}

describe("tail de Eventos: recuo e parada", () => {
  it("a leitura que falha dobra o intervalo até 5 minutos, nem o sinal a adianta, e a que dá certo volta aos 15 s", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const tail = await startTail(["network", 503, 429, 500, "network", 502]);
    await advance(0);
    expect(tail.reads).toBe(1);

    // 30 s, 60 s, 120 s, 240 s e então o teto de 5 minutos, que se repete.
    for (const wait of [30_000, 60_000, 120_000, 240_000, 300_000, 300_000]) {
      const before = tail.reads;
      tail.signal.fire();
      await advance(wait - 1);
      expect(tail.reads).toBe(before);
      await advance(1);
      expect(tail.reads).toBe(before + 1);
    }

    // A sétima leitura deu certo: a próxima sai no intervalo normal.
    await advance(15_000);
    expect(tail.reads).toBe(8);
    expect(tail.onCredentialRejected).not.toHaveBeenCalled();
  });

  it("a credencial recusada (401) para as assinaturas sem reagendar, nem pelo sinal nem por assinatura nova", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const tail = await startTail([401]);
    await advance(0);
    expect(tail.reads).toBe(1);
    expect(tail.onCredentialRejected).toHaveBeenCalledTimes(1);

    tail.signal.fire();
    await tail.mcp.subscribeResource({ uri: "botozap://events?after=5&limit=100" });
    await advance(60 * 60_000);
    expect(tail.reads).toBe(1);
  });

  it("o 403 para as assinaturas sem fechar nada e elas voltam quando a identidade lê Eventos", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const tail = await startTail([403]);
    await advance(0);
    tail.signal.fire();
    await advance(60 * 60_000);
    expect(tail.reads).toBe(1);
    expect(tail.onCredentialRejected).not.toHaveBeenCalled();

    // A credencial aceita sem `events:read` não muda nada.
    eventCredentialAccepted(tail.server, false);
    await advance(60 * 60_000);
    expect(tail.reads).toBe(1);

    eventCredentialAccepted(tail.server, true);
    await advance(0);
    expect(tail.reads).toBe(2);
    await advance(15_000);
    expect(tail.reads).toBe(3);
  });

  it("a leitura cancelada pelo unsubscribe não conta como falha: a assinatura que sobra é lida logo", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const tail = await startTail([]);
    tail.list.mockImplementationOnce(({ signal }) => new Promise((_, reject) => {
      signal.addEventListener("abort", () => reject(new BotoZapError("aborted", "requisição cancelada", 0)));
    }));
    await advance(0);
    expect(tail.reads).toBe(1);

    await tail.mcp.subscribeResource({ uri: "botozap://events?after=5&limit=100" });
    await tail.mcp.unsubscribeResource({ uri: EVENTS_URI });
    await advance(0);
    expect(tail.reads).toBe(2);
  });

  it("a credencial aceita durante a leitura recusada faz a leitura de novo, sem parar", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const tail = await startTail([]);
    await advance(0);
    let refuse!: () => void;
    tail.list.mockImplementationOnce(() => new Promise((_, reject) => {
      refuse = () => reject(readFailure(401));
    }));
    await advance(15_000);
    expect(tail.reads).toBe(2);

    // O host mandou o token renovado enquanto a leitura com o anterior estava no ar.
    eventCredentialAccepted(tail.server, true);
    refuse();
    await advance(0);
    expect(tail.reads).toBe(3);
    expect(tail.onCredentialRejected).not.toHaveBeenCalled();
  });
});

const KEY = "bz_live_eventos_credencial";
const keyIdentity = (scopes = ["contacts:read", "events:read"]): ApiIdentity => ({
  account_id: "conta-a", environment: "live", scopes, auth_type: "api_key",
});
const oauthIdentity = (grant: string): ApiIdentity => ({
  auth_type: "oauth", account_id: "conta-a", environment: "live", scopes: ["contacts:read", "events:read"],
  user_id: "usuario-a", client_id: "cliente-a", grant_id: grant,
  allowed_routes: ["GET /v1/me", "GET /v1/contacts", "GET /v1/events"],
});

type ApiCall = { token: string; path: string; status: number };

/** API dublê: `/v1/me` devolve a identidade do token; `/v1/events` pede `events:read`. */
function fakeApi(principals: Map<string, ApiIdentity>) {
  const calls: ApiCall[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const token = new Headers(init?.headers).get("Authorization")?.replace(/^Bearer /, "") ?? "";
    const path = new URL(String(input)).pathname;
    const reply = (status: number, body: unknown) => {
      calls.push({ token, path, status });
      return Response.json(body, { status });
    };
    const principal = principals.get(token);
    if (!principal) return reply(401, { error: { code: "unauthorized", message: "Credencial inválida." } });
    if (path === "/v1/me") return reply(200, { data: principal });
    if (path === "/v1/events") {
      return principal.scopes.includes("events:read")
        ? reply(200, EMPTY_PAGE)
        : reply(403, { error: { code: "forbidden", message: "Sem acesso aos Eventos." } });
    }
    return reply(200, { data: {} });
  });
  return {
    fetch,
    calls: (path: string, status?: number, token?: string) => calls.filter((call) =>
      call.path === path && (status === undefined || call.status === status) && (token === undefined || call.token === token)).length,
  };
}

/**
 * MCP remoto sem heartbeat no tempo do teste: só a assinatura, o sinal e a
 * retomada leem Eventos. A varredura roda a cada 10 ms com o prazo dado.
 */
async function startRemote(api: ReturnType<typeof fakeApi>, sessionIdleTimeoutMs = 60 * 60_000) {
  const signal = new ManualSignal();
  const remote = await startStreamableHttpServer({
    baseUrl: "https://api.test/v1",
    fetch: api.fetch,
    eventSignal: signal,
    eventPollIntervalMs: 60 * 60_000,
    oauthResourceUrl: "https://mcp.example.test/mcp",
    oauthIssuerUrl: "https://app.example.test",
    sessionIdleTimeoutMs,
    sessionSweepIntervalMs: 10,
  });
  cleanups.push(() => remote.close());
  return { url: remote.url, signal };
}

function post(url: URL, token: string, method: string, params: unknown, session?: string): Promise<Response> {
  return fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json, text/event-stream",
      "Mcp-Protocol-Version": "2025-03-26", ...(session ? { "Mcp-Session-Id": session } : {}),
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
}

async function openSession(url: URL, token: string): Promise<string> {
  const response = await post(url, token, "initialize", {
    protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "eventos", version: "1" },
  });
  await response.text();
  expect(response.status).toBe(200);
  return response.headers.get("mcp-session-id")!;
}

async function subscribe(url: URL, token: string, session: string): Promise<void> {
  const response = await post(url, token, "resources/subscribe", { uri: EVENTS_URI }, session);
  await response.text();
  expect(response.status).toBe(200);
}

async function listTools(url: URL, token: string, session: string): Promise<number> {
  const response = await post(url, token, "tools/list", {}, session);
  await response.text();
  return response.status;
}

/** Abre o GET/SSE da sessão e o deixa aberto até o fim do teste. */
async function openStream(url: URL, token: string, session: string): Promise<void> {
  const abort = new AbortController();
  const response = await fetch(url, {
    method: "GET",
    headers: { Authorization: `Bearer ${token}`, Accept: "text/event-stream", "Mcp-Protocol-Version": "2025-03-26", "Mcp-Session-Id": session },
    signal: abort.signal,
  });
  expect(response.status).toBe(200);
  cleanups.push(() => abort.abort());
}

async function deleteStatus(url: URL, token: string, session: string): Promise<number> {
  const response = await fetch(url, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}`, "Mcp-Protocol-Version": "2025-03-26", "Mcp-Session-Id": session },
  });
  await response.text();
  return response.status;
}

/** Uma volta do laço de eventos: a leitura que um sinal agendou já teria chamado a API. */
const nextTurn = () => new Promise((resolve) => setImmediate(resolve));

describe("sessão remota com a credencial dos Eventos recusada", () => {
  it("a sessão de chave fecha no primeiro 401 da leitura de Eventos", async () => {
    const principals = new Map([[KEY, keyIdentity()]]);
    const api = fakeApi(principals);
    const { url, signal } = await startRemote(api);
    const session = await openSession(url, KEY);
    await subscribe(url, KEY, session);
    await waitUntil(() => api.calls("/v1/events", 200) === 1, 2_000);

    principals.delete(KEY);
    signal.fire();
    await waitUntil(() => signal.count === 0, 2_000);
    expect(api.calls("/v1/events", 401)).toBe(1);
    expect(await deleteStatus(url, KEY, session)).toBe(404);
  });

  it("a validação recusada na leitura fecha a sessão de chave, e a outra sessão da chave não volta à API no prazo", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const start = Date.now();
    const principals = new Map([[KEY, keyIdentity()]]);
    const api = fakeApi(principals);
    const { url, signal } = await startRemote(api);
    for (const session of [await openSession(url, KEY), await openSession(url, KEY)]) await subscribe(url, KEY, session);
    await waitUntil(() => api.calls("/v1/events", 200) === 2, 2_000);

    // A identidade guardada vence, e a validação de novo dá 401.
    principals.delete(KEY);
    vi.setSystemTime(start + 61_000);
    signal.fireOldest();
    await waitUntil(() => signal.count === 1, 2_000);
    signal.fireOldest();
    await waitUntil(() => signal.count === 0, 2_000);
    expect(api.calls("/v1/me", 401)).toBe(1);
    expect(api.calls("/v1/events", 401)).toBe(0);
  });

  it("a chave que passa a valer para outra Conta fecha a sessão na leitura de Eventos", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const start = Date.now();
    const principals = new Map([[KEY, keyIdentity()]]);
    const api = fakeApi(principals);
    const { url, signal } = await startRemote(api);
    await subscribe(url, KEY, await openSession(url, KEY));
    await waitUntil(() => api.calls("/v1/events", 200) === 1, 2_000);

    principals.set(KEY, { ...keyIdentity(), account_id: "conta-b" });
    vi.setSystemTime(start + 61_000);
    signal.fire();
    await waitUntil(() => signal.count === 0, 2_000);
    expect(api.calls("/v1/events")).toBe(1);
  });

  it("a sessão OAuth para os Eventos no 401, volta com o token renovado e, se ele não vier, sai na varredura com o GET aberto", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const start = Date.now();
    const principals = new Map([["oauth-1", oauthIdentity("grant-1")], ["oauth-2", oauthIdentity("grant-2")]]);
    const api = fakeApi(principals);
    const { url, signal } = await startRemote(api, 60_000);
    const first = await openSession(url, "oauth-1");
    const second = await openSession(url, "oauth-2");
    for (const [token, session] of [["oauth-1", first], ["oauth-2", second]] as const) {
      await openStream(url, token, session);
      await subscribe(url, token, session);
    }
    await waitUntil(() => api.calls("/v1/events", 200) === 2, 2_000);

    // Os dois tokens vencem: cada sessão lê uma vez, recebe 401 e para, sem fechar.
    principals.delete("oauth-1");
    principals.delete("oauth-2");
    signal.fire();
    await waitUntil(() => api.calls("/v1/events", 401) === 2, 2_000);
    await nextTurn();
    signal.fire();
    await nextTurn();
    expect(signal.count).toBe(2);

    // O host da segunda sessão manda o token renovado: os Eventos voltam com ele.
    principals.set("oauth-2b", oauthIdentity("grant-2"));
    expect(await listTools(url, "oauth-2b", second)).toBe(200);
    await waitUntil(() => api.calls("/v1/events", 200, "oauth-2b") === 1, 2_000);
    expect(api.calls("/v1/events", 401)).toBe(2);

    // Sem POST no prazo, a sessão parada sai mesmo com o GET aberto; a que voltou fica.
    vi.setSystemTime(start + 61_000);
    await waitUntil(() => signal.count === 1, 2_000);
    expect(await deleteStatus(url, "oauth-2b", first)).toBe(404);
    expect(await deleteStatus(url, "oauth-2b", second)).toBe(200);
  });

  it("o 403 para os Eventos sem fechar a sessão, e eles voltam quando a identidade tem events:read de novo", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const start = Date.now();
    const principals = new Map([[KEY, keyIdentity()]]);
    const api = fakeApi(principals);
    const { url, signal } = await startRemote(api);
    const session = await openSession(url, KEY);
    await subscribe(url, KEY, session);
    await waitUntil(() => api.calls("/v1/events", 200) === 1, 2_000);

    principals.set(KEY, keyIdentity(["contacts:read"]));
    vi.setSystemTime(start + 61_000);
    signal.fire();
    await waitUntil(() => api.calls("/v1/events", 403) === 1, 2_000);

    // A sessão segue; a credencial aceita sem events:read não traz os Eventos de volta.
    expect(await listTools(url, KEY, session)).toBe(200);
    signal.fire();
    await nextTurn();
    expect(api.calls("/v1/events")).toBe(2);
    expect(signal.count).toBe(1);

    principals.set(KEY, keyIdentity());
    vi.setSystemTime(start + 122_000);
    expect(await listTools(url, KEY, session)).toBe(200);
    await waitUntil(() => api.calls("/v1/events", 200) === 2, 2_000);
    expect(api.calls("/v1/events", 403)).toBe(1);
  });
});
