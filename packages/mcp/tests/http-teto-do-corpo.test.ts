/**
 * Teto do corpo do MCP por HTTP: bytes e elementos (itens de array mais membros
 * de objeto), contados antes de qualquer validação, com `413` JSON-RPC. Vale
 * para a sessão nova e a sessão desconhecida, antes da autenticação, e para o
 * `POST` de uma sessão aberta. O teto dos argumentos de um `tools/call` segue
 * como antes. Um corpo dentro do teto recebe um erro pequeno: o `initialize` fora
 * da sessão nova é recusado antes do transporte.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { MAX_BODY_ELEMENTS, startStreamableHttpServer } from "../src/http.js";
import { MAX_TOOL_INPUT_ELEMENTS } from "../src/server.js";
import { fullAccessIdentity } from "./helpers/identity.js";

const TOKEN = "bz_live_teto_do_corpo";
const MAX_BODY_BYTES = 1_048_576;
const PROTOCOL_VERSION = "2025-11-25";
const REFUSAL = {
  jsonrpc: "2.0",
  error: { code: -32000, message: "Corpo da requisição MCP grande demais." },
  id: null,
};

const openServers: Array<{ close(): Promise<void> }> = [];

afterEach(async () => {
  await Promise.allSettled(openServers.splice(0).map((server) => server.close()));
});

/** API dublê: `/me` devolve a identidade do token; as outras rotas respondem 201. */
async function startRemote() {
  const api = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    if (new Headers(init?.headers).get("Authorization") !== `Bearer ${TOKEN}`) {
      return Response.json({ error: { code: "unauthorized", message: "Chave inválida." } }, { status: 401 });
    }
    if (new URL(String(input)).pathname === "/v1/me") return Response.json({ data: fullAccessIdentity });
    return Response.json({ data: {} }, { status: 201 });
  });
  const remote = await startStreamableHttpServer({
    baseUrl: "https://api.test/v1",
    eventSignal: { subscribe: () => () => {} },
    fetch: api,
    host: "127.0.0.1",
    port: 0,
  });
  openServers.push(remote);
  return { remote, api };
}

function post(url: URL, body: string, session?: string): Promise<Response> {
  return fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      ...(session ? { "Mcp-Session-Id": session, "Mcp-Protocol-Version": PROTOCOL_VERSION } : {}),
    },
    body,
  });
}

/** `initialize` com `icons` números no lugar dos ícones: 10 elementos de envelope mais eles. */
function initialize(icons = 0): string {
  return JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: { name: "teto-do-corpo", version: "1", ...(icons > 0 ? { icons: Array(icons).fill(0) } : {}) },
    },
  });
}

/** `create_webhook` com `events` categorias e um `_meta` como os que os hosts mandam. */
function createWebhook(events: number): string {
  return JSON.stringify({
    jsonrpc: "2.0",
    id: 2,
    method: "tools/call",
    params: {
      name: "create_webhook",
      arguments: { url: "https://hooks.example.test", events: Array(events).fill("messages") },
      _meta: { progressToken: 2, locale: "pt-BR", userAgent: "teto-do-corpo/1" },
    },
  });
}

async function expectRefused(response: Response): Promise<void> {
  expect(response.status).toBe(413);
  expect(await response.json()).toEqual(REFUSAL);
}

/** O processo segue atendendo: o `/healthz` responde e uma sessão nova abre. */
async function expectServing(url: URL): Promise<void> {
  expect((await fetch(new URL("/healthz", url))).status).toBe(200);
  const opened = await post(url, initialize());
  await opened.text();
  expect(opened.status).toBe(200);
}

async function openSession(url: URL): Promise<string> {
  const response = await post(url, initialize());
  await response.text();
  expect(response.status).toBe(200);
  return response.headers.get("mcp-session-id")!;
}

/** O resultado JSON-RPC de uma resposta em SSE ou em JSON. */
async function rpcResult(response: Response): Promise<string> {
  const text = await response.text();
  const data = text.split("\n").find((line) => line.startsWith("data: "));
  return data ? data.slice("data: ".length) : text;
}

describe("teto de elementos do corpo, antes de qualquer validação", () => {
  it("o initialize de sessão nova acima do teto recebe 413 sem ir à API, e o processo segue atendendo", async () => {
    const { remote, api } = await startRemote();
    await expectRefused(await post(remote.url, initialize(MAX_BODY_ELEMENTS)));
    expect(api).not.toHaveBeenCalled();
    await expectServing(remote.url);
  });

  it("conta itens de array e membros de objeto no corpo inteiro, e no teto exato o corpo segue para a validação de hoje", async () => {
    const { remote, api } = await startRemote();
    // `null` também conta como elemento, e não é descido como objeto.
    const array = (count: number) => JSON.stringify(Array(count).fill(null));
    const object = (count: number) => JSON.stringify(Object.fromEntries(Array.from({ length: count }, (_, i) => [`k${i}`, 0])));
    for (const body of [array(MAX_BODY_ELEMENTS + 1), object(MAX_BODY_ELEMENTS + 1)]) {
      await expectRefused(await post(remote.url, body));
    }
    for (const body of [array(MAX_BODY_ELEMENTS), object(MAX_BODY_ELEMENTS)]) {
      const response = await post(remote.url, body);
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ error: { message: "Requisição initialize obrigatória." } });
    }
    expect(api).not.toHaveBeenCalled();
  });

  it("a sessão desconhecida recebe 413 antes da autenticação, no initialize e em outro método", async () => {
    const { remote, api } = await startRemote();
    await expectRefused(await post(remote.url, initialize(MAX_BODY_ELEMENTS), "sessao-desconhecida"));
    await expectRefused(await post(remote.url, createWebhook(MAX_BODY_ELEMENTS), "sessao-desconhecida"));
    expect(api).not.toHaveBeenCalled();
    await expectServing(remote.url);
  });

  it("o POST de uma sessão aberta acima do teto recebe 413, e a sessão segue", async () => {
    const { remote } = await startRemote();
    const session = await openSession(remote.url);
    await expectRefused(await post(remote.url, initialize(MAX_BODY_ELEMENTS), session));
    await expectRefused(await post(remote.url, createWebhook(MAX_BODY_ELEMENTS), session));
    const listed = await post(remote.url, JSON.stringify({ jsonrpc: "2.0", id: 3, method: "tools/list" }), session);
    expect(listed.status).toBe(200);
    expect(await rpcResult(listed)).toContain('"create_webhook"');
    await expectServing(remote.url);
  });

  it("o tools/call no teto dos argumentos segue até a API, e acima dele o SDK recusa como hoje", async () => {
    const { remote, api } = await startRemote();
    const session = await openSession(remote.url);
    // `url` e `events` mais os itens: exatamente o teto do `maxToolInputElements`.
    const atLimit = await post(remote.url, createWebhook(MAX_TOOL_INPUT_ELEMENTS - 2), session);
    expect(atLimit.status).toBe(200);
    expect(await rpcResult(atLimit)).not.toContain("maximum of");
    const created = api.mock.calls.find(([input]) => new URL(String(input)).pathname === "/v1/webhooks");
    expect(JSON.parse(String(created?.[1]?.body)).events).toHaveLength(MAX_TOOL_INPUT_ELEMENTS - 2);

    api.mockClear();
    const overLimit = await post(remote.url, createWebhook(MAX_TOOL_INPUT_ELEMENTS - 1), session);
    expect(overLimit.status).toBe(200);
    expect(await rpcResult(overLimit)).toContain(`more than the maximum of ${MAX_TOOL_INPUT_ELEMENTS} elements`);
    expect(api).not.toHaveBeenCalled();
  });
});

describe("teto de bytes do corpo", () => {
  /** O `initialize` válido completado com espaços até `size` bytes. */
  const padded = (size: number) => {
    const body = initialize();
    return body + " ".repeat(size - Buffer.byteLength(body));
  };

  it("acima de 1 MiB responde 413, e não erro interno, na sessão nova e na aberta", async () => {
    const { remote, api } = await startRemote();
    await expectRefused(await post(remote.url, padded(MAX_BODY_BYTES + 1)));
    expect(api).not.toHaveBeenCalled();
    // Bem acima do teto, o cliente ainda recebe o 413 e a conexão segue.
    await expectRefused(await post(remote.url, padded(4 * MAX_BODY_BYTES)));

    const session = await openSession(remote.url);
    await expectRefused(await post(remote.url, padded(MAX_BODY_BYTES + 1), session));
    await expectServing(remote.url);
  });

  it("com exatamente 1 MiB, o corpo segue aceito", async () => {
    const { remote } = await startRemote();
    const response = await post(remote.url, padded(MAX_BODY_BYTES));
    await response.text();
    expect(response.status).toBe(200);
    expect(response.headers.get("mcp-session-id")).toBeTruthy();
  });
});

describe("um corpo dentro do teto recebe um erro pequeno", () => {
  const SESSION_ALREADY_OPEN = { jsonrpc: "2.0", error: { code: -32600, message: "Sessão MCP já inicializada." }, id: null };
  const TOOLS_LIST = { jsonrpc: "2.0", id: 3, method: "tools/list" };
  /** O `initialize` no teto de elementos, com os ícones inválidos. */
  const invalidInitialize = () => initialize(MAX_BODY_ELEMENTS - 10);

  it("na sessão aberta, o initialize, válido ou não, sozinho ou num lote, recebe 400 antes do transporte, e a sessão segue", async () => {
    const { remote } = await startRemote();
    const session = await openSession(remote.url);
    for (const body of [initialize(), invalidInitialize(), JSON.stringify([TOOLS_LIST, JSON.parse(initialize(100))])]) {
      const response = await post(remote.url, body, session);
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual(SESSION_ALREADY_OPEN);
    }
    const listed = await post(remote.url, JSON.stringify(TOOLS_LIST), session);
    expect(listed.status).toBe(200);
    expect(await rpcResult(listed)).toContain('"create_webhook"');
  });

  it("na sessão desconhecida, o initialize inválido, sozinho ou num lote, recebe 404 antes da autenticação", async () => {
    const { remote, api } = await startRemote();
    for (const body of [invalidInitialize(), JSON.stringify([TOOLS_LIST, JSON.parse(initialize(100))])]) {
      const response = await post(remote.url, body, "sessao-desconhecida");
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ jsonrpc: "2.0", error: { code: -32001, message: "Sessão MCP inválida." }, id: null });
    }
    expect(api).not.toHaveBeenCalled();
  });
});
