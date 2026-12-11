import { createServer, type Server, type ServerResponse } from "node:http";
import {
  connect as connectTcp,
  createServer as createTcpServer,
  type Server as TcpServer,
  type Socket,
} from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { ResourceUpdatedNotificationSchema } from "@modelcontextprotocol/sdk/types.js";
import type { BotoZapEvent, EventPaging } from "@botozap/sdk";
import {
  startStreamableHttpServer,
  type EventSignalSource,
  type RunningStreamableHttpServer,
} from "../src/http.js";
import { waitUntil } from "./helpers/async.js";
import { fullAccessIdentity } from "./helpers/identity.js";
import { validadorSobDemanda } from "./helpers/validador-sob-demanda.js";

/**
 * Reconexão do Streamable HTTP com a recuperação pelo cursor que o README do
 * pacote e o COMPATIBILITY.md prometem: depois de uma queda, o cliente relê a
 * partir do último cursor salvo, drena `paging.next`, assina a URI nova com o
 * cursor final (o probe da assinatura fecha a corrida) e deduplica por
 * `event.id`, porque o aviso pode se repetir. Tudo na máquina: API falsa,
 * servidor MCP real e um proxy TCP que corta a rede entre os dois.
 */

const API_KEY = "bz_live_http_reconexao_cursor";
/** Credencial de outra Conta, com stream de Eventos próprio. */
const OTHER_API_KEY = "bz_live_http_reconexao_outra_conta";
const OTHER_IDENTITY = {
  ...fullAccessIdentity,
  account_id: "00000000-0000-4000-8000-000000000002",
};
const PAGE_LIMIT = 2;

const cleanups: Array<() => Promise<unknown>> = [];

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup().catch(() => {});
});

class TestEventSignal implements EventSignalSource {
  private readonly listeners = new Set<() => void>();

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  publish(): void {
    for (const listener of this.listeners) listener();
  }
}

function event(cursor: number): BotoZapEvent {
  return {
    id: `event-${cursor}`,
    cursor: String(cursor),
    type: "whatsapp.message.received",
    message_id: `wamid.reconexao.${cursor}`,
    external_id: `wamid.reconexao.${cursor}`,
    message_resource_id: `message-${cursor}`,
    occurred_at: "2026-12-11T12:00:00.000Z",
    created_at: "2026-12-11T12:00:00.100Z",
    data: {
      event: "whatsapp.message.received",
      message: { type: "text", content: { body: `mensagem ${cursor}` } },
    },
  };
}

type EventRead = { after: string; answered: boolean };

type HeldRead = { started: Promise<void>; release(): void };

type FakeApi = {
  url: string;
  events: BotoZapEvent[];
  /** Stream da outra Conta, lido só com `OTHER_API_KEY`. */
  otherEvents: BotoZapEvent[];
  reads: EventRead[];
  /** Segura a próxima leitura de `/events` até `release()`. */
  holdNextRead(): HeldRead;
};

/** Stream durável da API falsa: `after` exclusivo, páginas de até `limit`. */
async function startApi(): Promise<FakeApi> {
  const events: BotoZapEvent[] = [];
  const otherEvents: BotoZapEvent[] = [];
  const reads: EventRead[] = [];
  let held: { markStarted: () => void; released: Promise<void> } | undefined;
  const api = createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    const authorization = request.headers.authorization;
    const own = authorization === `Bearer ${API_KEY}`;
    if (!own && authorization !== `Bearer ${OTHER_API_KEY}`) {
      jsonResponse(response, 401, { error: { code: "unauthorized", message: "Chave inválida." } });
      return;
    }
    if (url.pathname === "/me") {
      jsonResponse(response, 200, { data: own ? fullAccessIdentity : OTHER_IDENTITY });
      return;
    }
    if (url.pathname === "/events") {
      const hold = held;
      held = undefined;
      if (hold) {
        hold.markStarted();
        await hold.released;
      }
      const after = url.searchParams.get("after") ?? "0";
      const limit = Number(url.searchParams.get("limit") ?? "100");
      const read: EventRead = { after, answered: false };
      reads.push(read);
      const stream = own ? events : otherEvents;
      const remaining = stream.filter((item) => Number(item.cursor) > Number(after));
      const data = remaining.slice(0, limit);
      const cursor = data.at(-1)?.cursor ?? after;
      const hasMore = remaining.length > data.length;
      jsonResponse(response, 200, {
        data,
        paging: { cursor, next: hasMore ? cursor : null, has_more: hasMore },
      });
      read.answered = true;
      return;
    }
    jsonResponse(response, 200, { data: null });
  });
  await new Promise<void>((resolve) => api.listen(0, "127.0.0.1", resolve));
  cleanups.push(() => closeServer(api));
  return {
    url: `http://127.0.0.1:${port(api)}`,
    events,
    otherEvents,
    reads,
    holdNextRead() {
      let markStarted = () => {};
      let release = () => {};
      const started = new Promise<void>((resolve) => {
        markStarted = resolve;
      });
      const released = new Promise<void>((resolve) => {
        release = resolve;
      });
      held = { markStarted, released };
      cleanups.push(async () => release());
      return { started, release };
    },
  };
}

function jsonResponse(response: ServerResponse, status: number, payload: unknown): void {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(payload));
}

async function startMcp(
  apiUrl: string,
  eventSignal: EventSignalSource,
): Promise<RunningStreamableHttpServer> {
  const remote = await startStreamableHttpServer({
    baseUrl: apiUrl,
    eventSignal,
    // O heartbeat fica fora do teste: todo aviso vem do probe, do sinal ou da
    // repetição quando o GET/SSE abre.
    eventPollIntervalMs: 60_000,
    host: "127.0.0.1",
    port: 0,
  });
  cleanups.push(() => remote.close());
  return remote;
}

type TcpProxy = {
  url: URL;
  /** Derruba todas as conexões abertas, no meio do que estiverem fazendo. */
  cut(): void;
  /** Corta e passa a recusar conexão nova, até `up()`. */
  down(): void;
  up(): void;
  retarget(port: number): void;
};

/** Proxy TCP entre o cliente e o servidor MCP: é por ele que a rede cai. */
async function startProxy(targetPort: number): Promise<TcpProxy> {
  let target = targetPort;
  let accepting = true;
  const sockets = new Set<Socket>();
  const track = (socket: Socket) => {
    sockets.add(socket);
    socket.on("error", () => {});
    socket.on("close", () => sockets.delete(socket));
  };
  const cut = () => {
    for (const socket of sockets) socket.destroy();
  };
  const proxy: TcpServer = createTcpServer((downstream) => {
    track(downstream);
    if (!accepting) {
      downstream.destroy();
      return;
    }
    const upstream = connectTcp(target, "127.0.0.1");
    track(upstream);
    downstream.on("close", () => upstream.destroy());
    upstream.on("close", () => downstream.destroy());
    downstream.pipe(upstream);
    upstream.pipe(downstream);
  });
  await new Promise<void>((resolve) => proxy.listen(0, "127.0.0.1", resolve));
  cleanups.push(async () => {
    cut();
    await closeServer(proxy);
  });
  return {
    url: new URL(`http://127.0.0.1:${port(proxy)}/mcp`),
    cut,
    down() {
      accepting = false;
      cut();
    },
    up() {
      accepting = true;
    },
    retarget(port: number) {
      target = port;
    },
  };
}

type Connection = {
  client: Client;
  transport: StreamableHTTPClientTransport;
  /** URIs de cada `notifications/resources/updated` recebido, na ordem. */
  hints: string[];
  /** Quantas vezes o GET/SSE de avisos da sessão abriu (200). */
  streamsOpened(): number;
};

/**
 * Cliente oficial do SDK. `beforeGet` segura o GET/SSE de avisos antes de ele
 * sair, para pôr o probe da assinatura na frente.
 */
async function connect(
  url: URL,
  options: { apiKey?: string; beforeGet?: () => Promise<void> } = {},
): Promise<Connection> {
  const { apiKey = API_KEY, beforeGet } = options;
  let streamsOpened = 0;
  const transport = new StreamableHTTPClientTransport(url, {
    requestInit: { headers: { Authorization: `Bearer ${apiKey}` } },
    // O GET/SSE que cai volta logo, como no padrão do SDK, só que mais rápido.
    reconnectionOptions: {
      initialReconnectionDelay: 20,
      maxReconnectionDelay: 100,
      reconnectionDelayGrowFactor: 1.5,
      maxRetries: 100,
    },
    fetch: async (input, init) => {
      if (init?.method === "GET" && beforeGet) await beforeGet();
      const response = await fetchWithoutPool(input, init);
      if (init?.method === "GET" && response.ok) streamsOpened += 1;
      return response;
    },
  });
  const client = new Client({ name: "http-reconexao-cursor-test", version: "0.0.0" }, { jsonSchemaValidator: validadorSobDemanda() });
  const hints: string[] = [];
  client.setNotificationHandler(ResourceUpdatedNotificationSchema, ({ params }) => {
    hints.push(params.uri);
  });
  await client.connect(transport);
  cleanups.push(() => client.close());
  return { client, transport, hints, streamsOpened: () => streamsOpened };
}

/** A rede da sessão cai e volta; espera o GET/SSE dela abrir de novo. */
async function reopenStream(proxy: TcpProxy, connection: Connection): Promise<void> {
  const opened = connection.streamsOpened();
  proxy.down();
  await new Promise((resolve) => setTimeout(resolve, 50));
  proxy.up();
  await waitUntil(() => connection.streamsOpened() > opened, 3_000);
}

/**
 * Cada pedido numa conexão própria. Depois do corte, o pool do `fetch` do
 * Node 22.12 ainda entrega um socket que o proxy já fechou ("other side
 * closed"): a falha seria do pool do teste, não do MCP.
 */
function fetchWithoutPool(input: string | URL, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers);
  headers.set("connection", "close");
  return fetch(input, { ...init, headers });
}

function eventsUri(after: string): string {
  return `botozap://events?after=${after}&limit=${PAGE_LIMIT}`;
}

/**
 * Consumidor que segue o README: processa a página, guarda `paging.cursor`
 * depois, drena `paging.next` e deduplica por `event.id`. Toda página tem de
 * vir depois do `after` pedido: um Evento já lido não volta por um cursor
 * posterior a ele.
 */
class Consumer {
  cursor = "0";
  readonly processed: string[] = [];
  /** Eventos que voltaram numa releitura e a deduplicação descartou. */
  readonly repeated: string[] = [];
  private readonly firstSeen = new Map<string, BotoZapEvent>();

  async drain(client: Client, from = this.cursor): Promise<void> {
    let after = from;
    for (let page = 0; page < 20; page += 1) {
      const result = await readEvents(client, after);
      for (const item of result.data) {
        expect(
          Number(item.cursor),
          `${item.id} voltou na leitura com after=${after}`,
        ).toBeGreaterThan(Number(after));
        const seen = this.firstSeen.get(item.id);
        if (seen) {
          // O mesmo Evento conserva id, cursor e identidade de mensagem.
          expect(item).toEqual(seen);
          this.repeated.push(item.id);
          continue;
        }
        this.firstSeen.set(item.id, item);
        this.processed.push(item.id);
      }
      after = result.paging.cursor;
      if (Number(after) > Number(this.cursor)) this.cursor = after;
      if (!result.paging.next) return;
    }
    throw new Error(`a releitura a partir de ${from} não terminou: o cursor não avança`);
  }
}

async function readEvents(
  client: Client,
  after: string,
): Promise<{ data: BotoZapEvent[]; paging: EventPaging }> {
  const result = await client.readResource({ uri: eventsUri(after) });
  const content = result.contents[0];
  if (!content || !("text" in content)) throw new Error("resource sem texto");
  return JSON.parse(content.text) as { data: BotoZapEvent[]; paging: EventPaging };
}

function ids(...cursors: number[]): string[] {
  return cursors.map((cursor) => `event-${cursor}`);
}

describe("reconexão do Streamable HTTP pelo cursor de Eventos", () => {
  it("derruba a sessão com um Evento no meio e relê pelo cursor sem perda nem duplicata", async () => {
    const api = await startApi();
    const signal = new TestEventSignal();
    const first = await startMcp(api.url, signal);
    const proxy = await startProxy(Number(first.url.port));
    const consumer = new Consumer();

    const before = await connect(proxy.url);
    await before.client.subscribeResource({ uri: eventsUri("0") });
    await waitUntil(() => api.reads.length > 0, 1_000);
    api.events.push(event(1));
    signal.publish();
    await waitUntil(() => before.hints.length === 1, 2_000);
    await consumer.drain(before.client);
    expect(consumer.processed).toEqual(ids(1));
    expect(consumer.cursor).toBe("1");

    // O Evento 2 é gravado e avisado, mas a sessão cai antes da leitura: a
    // rede corta no meio e o processo MCP morre com as sessões.
    api.events.push(event(2));
    signal.publish();
    await waitUntil(() => before.hints.length === 2, 2_000);
    const lostSession = before.transport.sessionId;
    proxy.down();
    await first.close();
    api.events.push(event(3), event(4), event(5));

    await before.client.close();
    const second = await startMcp(api.url, signal);
    proxy.retarget(Number(second.url.port));
    proxy.up();
    const stale = await fetchWithoutPool(proxy.url, {
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        Accept: "text/event-stream",
        "Mcp-Session-Id": lostSession ?? "",
      },
    });
    await stale.body?.cancel();
    expect(stale.status).toBe(404);

    // Sessão nova: relê do cursor salvo e drena as duas páginas de catch-up.
    const after = await connect(proxy.url);
    expect(after.transport.sessionId).toBeDefined();
    expect(after.transport.sessionId).not.toBe(lostSession);
    const readsBeforeCatchUp = api.reads.length;
    await consumer.drain(after.client);
    expect(api.reads.slice(readsBeforeCatchUp).map((read) => read.after)).toEqual(["1", "3"]);
    expect(consumer.processed).toEqual(ids(1, 2, 3, 4, 5));
    expect(consumer.cursor).toBe("5");

    // Evento gravado entre a drenagem e a assinatura: o probe avisa.
    api.events.push(event(6));
    const subscribed = eventsUri(consumer.cursor);
    await after.client.subscribeResource({ uri: subscribed });
    await waitUntil(() => after.hints.length > 0, 2_000);
    await consumer.drain(after.client, "5");

    // Cada aviso relê o mesmo resource: o Evento 6 volta e a deduplicação
    // por event.id descarta. O Evento 1, lido antes da queda, nunca volta.
    const hintsBefore7 = after.hints.length;
    api.events.push(event(7));
    signal.publish();
    await waitUntil(() => after.hints.length > hintsBefore7, 2_000);
    await consumer.drain(after.client, "5");
    expect(after.hints.every((hint) => hint === subscribed)).toBe(true);
    expect(consumer.processed).toEqual(ids(1, 2, 3, 4, 5, 6, 7));
    expect(consumer.repeated).toEqual(ids(6));
    expect(consumer.cursor).toBe("7");
  });

  it("com o GET/SSE aberto depois do probe, a assinatura avisa em todas as rodadas", async () => {
    const api = await startApi();
    const remote = await startMcp(api.url, new TestEventSignal());
    const consumer = new Consumer();
    const rounds = 5;
    let warned = 0;

    for (let round = 1; round <= rounds; round += 1) {
      // Reconexão: um Evento entrou depois da última leitura, e o GET/SSE da
      // sessão nova só sai depois que a API respondeu ao probe do subscribe.
      api.events.push(event(round));
      const readsBefore = api.reads.length;
      const after = consumer.cursor;
      const probeAnswered = () =>
        api.reads.slice(readsBefore).some((read) => read.after === after && read.answered);
      const connection = await connect(remote.url, {
        beforeGet: async () => {
          await waitUntil(probeAnswered, 2_000);
          await new Promise((resolve) => setTimeout(resolve, 100));
        },
      });
      const uri = eventsUri(after);
      await connection.client.subscribeResource({ uri });
      // Sem aviso, a rodada segue: a leitura abaixo mostra que o dado está lá.
      const hinted = await waitUntil(() => connection.hints.length > 0, 1_500).then(
        () => true,
        () => false,
      );
      if (hinted) warned += 1;
      expect(connection.hints.every((hint) => hint === uri)).toBe(true);
      await consumer.drain(connection.client, after);
      await connection.transport.terminateSession();
      await connection.client.close();
    }

    expect(consumer.processed).toEqual(ids(1, 2, 3, 4, 5));
    expect(consumer.repeated).toEqual([]);
    expect(warned, "rodadas com aviso").toBe(rounds);
  }, 20_000);

  it("a rede cai sem derrubar a sessão: o GET/SSE volta e repete o aviso perdido", async () => {
    const api = await startApi();
    const signal = new TestEventSignal();
    const remote = await startMcp(api.url, signal);
    const proxy = await startProxy(Number(remote.url.port));
    const consumer = new Consumer();

    const connection = await connect(proxy.url);
    const session = connection.transport.sessionId;
    const uri = eventsUri("0");
    await connection.client.subscribeResource({ uri });
    await waitUntil(() => api.reads.length > 0, 1_000);
    api.events.push(event(1));
    signal.publish();
    await waitUntil(() => connection.hints.length === 1, 2_000);
    await consumer.drain(connection.client, "0");
    expect(consumer.processed).toEqual(ids(1));

    // Com a rede fora, o aviso do Evento 2 sai para um GET/SSE que caiu.
    proxy.down();
    const readsBefore = api.reads.length;
    api.events.push(event(2));
    signal.publish();
    await waitUntil(
      () => api.reads.slice(readsBefore).some((read) => read.after === "1" && read.answered),
      2_000,
    );
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(connection.hints).toHaveLength(1);

    proxy.up();
    await waitUntil(() => connection.hints.length === 2, 3_000);
    expect(connection.hints).toEqual([uri, uri]);
    expect(connection.transport.sessionId).toBe(session);

    // O aviso repetido relê o mesmo resource: o Evento 1 volta e é descartado.
    await consumer.drain(connection.client, "0");
    expect(consumer.processed).toEqual(ids(1, 2));
    expect(consumer.repeated).toEqual(ids(1));
  });

  it("a assinatura feita durante a leitura de outra tem o probe logo depois", async () => {
    const api = await startApi();
    api.events.push(event(1), event(2));
    const remote = await startMcp(api.url, new TestEventSignal());
    const connection = await connect(remote.url);

    // Reconexão com duas assinaturas: a segunda chega com o probe da
    // primeira ainda no ar. O heartbeat de 60 s fica fora do prazo.
    const firstProbe = api.holdNextRead();
    await connection.client.subscribeResource({ uri: eventsUri("0") });
    await firstProbe.started;
    await connection.client.subscribeResource({ uri: eventsUri("1") });
    firstProbe.release();

    await waitUntil(() => connection.hints.length >= 2, 1_000);
    expect([...connection.hints].sort()).toEqual([eventsUri("0"), eventsUri("1")]);
  });

  it("a repetição do aviso respeita o limite de 8 assinaturas por sessão", async () => {
    const api = await startApi();
    api.events.push(...Array.from({ length: 9 }, (_, index) => event(index + 1)));
    const remote = await startMcp(api.url, new TestEventSignal());
    const proxy = await startProxy(Number(remote.url.port));

    const connection = await connect(proxy.url);
    const uris = Array.from({ length: 8 }, (_, index) => eventsUri(String(index)));
    for (const uri of uris) await connection.client.subscribeResource({ uri });
    await expect(
      connection.client.subscribeResource({ uri: eventsUri("8") }),
    ).rejects.toThrow("Limite de assinaturas de Eventos atingido (8)");
    await waitUntil(() => connection.hints.length === 8, 2_000);
    expect([...connection.hints].sort()).toEqual([...uris].sort());

    proxy.down();
    await new Promise((resolve) => setTimeout(resolve, 50));
    proxy.up();
    await waitUntil(() => connection.hints.length >= 16, 3_000);
    await new Promise((resolve) => setTimeout(resolve, 200));
    const repeated = connection.hints.slice(8);
    expect(repeated).toHaveLength(8);
    expect([...repeated].sort()).toEqual([...uris].sort());
  });

  it("a repetição fica na assinatura que teve aviso, na própria sessão, e não volta sem Evento novo", async () => {
    const api = await startApi();
    api.events.push(event(1));
    api.otherEvents.push({ ...event(1), id: "outra-conta-event-1" });
    const remote = await startMcp(api.url, new TestEventSignal());
    const proxy = await startProxy(Number(remote.url.port));

    // A sessão A passa pelo proxy. A B, de outra credencial e outra Conta,
    // vai direto ao servidor e não cai junto. As duas assinam com o GET/SSE
    // já aberto, então nenhuma repetição sai antes da queda.
    const a = await connect(proxy.url);
    const b = await connect(remote.url, { apiKey: OTHER_API_KEY });
    await waitUntil(() => a.streamsOpened() === 1 && b.streamsOpened() === 1, 2_000);
    const withHint = eventsUri("0");
    // Nenhum Evento depois do 1: esta assinatura nunca tem aviso.
    const withoutHint = eventsUri("1");
    await a.client.subscribeResource({ uri: withoutHint });
    await a.client.subscribeResource({ uri: withHint });
    await b.client.subscribeResource({ uri: withHint });
    await waitUntil(() => a.hints.length === 1 && b.hints.length === 1, 2_000);
    expect(a.hints).toEqual([withHint]);

    // O GET da A cai e volta: só a assinatura dela que teve aviso repete, e
    // a B, que também teve aviso, não recebe nada.
    await reopenStream(proxy, a);
    await waitUntil(() => a.hints.length >= 2, 2_000);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(a.hints).toEqual([withHint, withHint]);
    expect(b.hints).toEqual([withHint]);

    // Volta de novo sem Evento novo no meio: nada se repete.
    await reopenStream(proxy, a);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(a.hints).toEqual([withHint, withHint]);
    expect(b.hints).toEqual([withHint]);
  });
});

function port(server: Server | TcpServer): number {
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("servidor sem porta");
  return address.port;
}

function closeServer(server: Server | TcpServer): Promise<void> {
  return new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
}
