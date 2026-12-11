/**
 * Assinatura de Eventos quando a leitura falha: a credencial recusada e o `403`
 * param o tail, as outras falhas recuam até um teto. O recuo e a parada se
 * medem no tail com o relógio falso.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { Client as McpClient } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { BotoZapError, type Client } from "../src/client.js";
import { eventCredentialAccepted, registerEventResources, type EventSignalSource } from "../src/resources/events.js";

const cleanups: Array<() => Promise<unknown> | unknown> = [];
afterEach(async () => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

const EVENTS_URI = "botozap://events?after=0&limit=100";
const EMPTY_PAGE = { data: [], paging: { cursor: "0", next: null, has_more: false } };

/** Sinal de Eventos que o teste dispara. */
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
