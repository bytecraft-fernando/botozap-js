/**
 * Teto do corpo do MCP por HTTP: bytes e elementos (itens de array mais membros
 * de objeto), contados antes de qualquer validação, com `413` JSON-RPC. Vale
 * para a sessão nova e a sessão desconhecida, antes da autenticação, e para o
 * `POST` de uma sessão aberta. O teto dos argumentos de um `tools/call` segue
 * como antes. Um corpo dentro do teto recebe um erro pequeno: o `initialize` fora
 * da sessão nova é recusado antes do transporte, e o texto de erro da resposta a
 * um `POST` tem teto.
 */
import { Agent, request as httpRequest } from "node:http";
import type { JSONRPCMessage } from "@modelcontextprotocol/sdk/types.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MAX_BODY_ELEMENTS, shortenError, startStreamableHttpServer } from "../src/http.js";
import { MAX_TOOL_INPUT_ELEMENTS } from "../src/server.js";
import { fullAccessIdentity } from "./helpers/identity.js";

const TOKEN = "bz_live_teto_do_corpo";
const MAX_BODY_BYTES = 1_048_576;
const MAX_ERROR_TEXT = 8_192;
const PROTOCOL_VERSION = "2025-11-25";
/** O fim de um texto de erro cortado, com os caracteres que ficaram de fora. */
const CUT = /… \[texto de erro cortado; caracteres omitidos: (\d+)\]$/;
const REFUSAL = {
  jsonrpc: "2.0",
  error: { code: -32000, message: "Corpo da requisição MCP grande demais." },
  id: null,
};

const openServers: Array<{ close(): Promise<void> }> = [];

afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.allSettled(openServers.splice(0).map((server) => server.close()));
});

/** API dublê: `/me` devolve a identidade do token; as outras rotas respondem 201. */
async function startRemote(identity: object = fullAccessIdentity) {
  const api = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    if (new Headers(init?.headers).get("Authorization") !== `Bearer ${TOKEN}`) {
      return Response.json({ error: { code: "unauthorized", message: "Chave inválida." } }, { status: 401 });
    }
    if (new URL(String(input)).pathname === "/v1/me") return Response.json({ data: identity });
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

function headers(session?: string): Record<string, string> {
  return {
    Authorization: `Bearer ${TOKEN}`,
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
    ...(session ? { "Mcp-Session-Id": session, "Mcp-Protocol-Version": PROTOCOL_VERSION } : {}),
  };
}

function post(url: URL, body: string, session?: string): Promise<Response> {
  return fetch(url, { method: "POST", headers: headers(session), body });
}

type BodyMode = "Content-Length" | "chunked";

/**
 * `POST` pelo `http.request`, no agente dado: com o `Content-Length` do corpo ou
 * chunked. `sent` manda só o começo do corpo, sem terminar o envio.
 */
function rawPost(
  agent: Agent,
  url: URL,
  body: string,
  mode: BodyMode,
  { session, sent }: { session?: string; sent?: string } = {},
): Promise<{ status: number; reused: boolean; text: string }> {
  return new Promise((resolve, reject) => {
    const framing = mode === "chunked" ? { "Transfer-Encoding": "chunked" } : { "Content-Length": String(Buffer.byteLength(body)) };
    const request = httpRequest(url, { method: "POST", agent, headers: { ...headers(session), ...framing } }, (response) => {
      let text = "";
      const read = () => {
        response.setEncoding("utf8");
        response.on("data", (chunk: string) => (text += chunk));
        response.on("end", () => resolve({ status: response.statusCode!, reused: request.reusedSocket, text }));
      };
      // O agente do Node só devolve o socket ao pool se o envio terminou antes
      // do fim da resposta: a leitura espera o envio, e o reuso depende só do servidor.
      if (sent !== undefined || request.writableFinished) read();
      else request.once("finish", read);
    });
    request.on("error", reject);
    if (sent !== undefined) request.write(sent);
    else request.end(body);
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
function createWebhook(events: number, category: unknown = "messages", id = 2): string {
  return JSON.stringify({
    jsonrpc: "2.0",
    id,
    method: "tools/call",
    params: {
      name: "create_webhook",
      arguments: { url: "https://hooks.example.test", events: Array(events).fill(category) },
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

/** Cada mensagem JSON-RPC de uma resposta em SSE. */
/** O que sobrou de um texto de erro cortado e quantos caracteres ficaram de fora. */
function cutParts(text: string): { kept: string; omitted: number } {
  const match = CUT.exec(text);
  expect(match).not.toBeNull();
  return { kept: text.slice(0, match!.index), omitted: Number(match![1]) };
}

async function rpcMessages(response: Response): Promise<Array<{ result?: { isError?: boolean; content: Array<{ text: string }> }; error?: { message: string } }>> {
  const text = await response.text();
  return text.split("\n").filter((line) => line.startsWith("data: {")).map((line) => JSON.parse(line.slice("data: ".length)));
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
  const keepAlive = () => new Agent({ keepAlive: true, maxSockets: 1 });

  it.each<BodyMode>(["Content-Length", "chunked"])("acima de 1 MiB responde 413, e não erro interno, na sessão nova e na aberta (%s)", async (mode) => {
    const { remote, api } = await startRemote();
    const agent = keepAlive();
    for (const size of [MAX_BODY_BYTES + 1, 4 * MAX_BODY_BYTES]) {
      const refused = await rawPost(agent, remote.url, padded(size), mode);
      expect(refused.status).toBe(413);
      expect(JSON.parse(refused.text)).toEqual(REFUSAL);
    }
    expect(api).not.toHaveBeenCalled();

    const session = await openSession(remote.url);
    const refused = await rawPost(agent, remote.url, padded(MAX_BODY_BYTES + 1), mode, { session });
    expect(refused.status).toBe(413);
    agent.destroy();
    await expectServing(remote.url);
  });

  it.each<BodyMode>(["Content-Length", "chunked"])("com exatamente 1 MiB, o corpo segue aceito (%s)", async (mode) => {
    const { remote } = await startRemote();
    const agent = keepAlive();
    const accepted = await rawPost(agent, remote.url, padded(MAX_BODY_BYTES), mode);
    agent.destroy();
    expect(accepted.status).toBe(200);
    expect(accepted.text).toContain('"protocolVersion"');
  });

  it.each<BodyMode>(["Content-Length", "chunked"])("o 413 não fecha a conexão: o pedido seguinte vai pelo mesmo socket e é atendido (%s)", async (mode) => {
    const { remote } = await startRemote();
    const agent = keepAlive();
    const refused = await rawPost(agent, remote.url, padded(4 * MAX_BODY_BYTES), mode);
    expect(refused.status).toBe(413);
    const next = await rawPost(agent, remote.url, initialize(), mode);
    agent.destroy();
    expect(next).toMatchObject({ status: 200, reused: true });
  });

  it("o Content-Length acima de 1 MiB recebe 413 antes de o corpo chegar", async () => {
    const { remote } = await startRemote();
    const agent = keepAlive();
    const refused = await rawPost(agent, remote.url, padded(4 * MAX_BODY_BYTES), "Content-Length", { sent: initialize() });
    agent.destroy();
    expect(refused.status).toBe(413);
    expect(JSON.parse(refused.text)).toEqual(REFUSAL);
  });

  it("no estouro do corpo chunked, o que já foi lido é solto: o fim do envio não junta os pedaços", async () => {
    const { remote } = await startRemote();
    const concat = vi.spyOn(Buffer, "concat");
    const agent = keepAlive();
    expect((await rawPost(agent, remote.url, padded(4 * MAX_BODY_BYTES), "chunked")).status).toBe(413);
    // O pedido seguinte no mesmo socket só é lido depois do fim do anterior.
    expect((await rawPost(agent, remote.url, initialize(), "chunked")).reused).toBe(true);
    agent.destroy();
    const joined = concat.mock.calls.map(([list]) => list.reduce((total, part) => total + part.length, 0));
    expect(Math.max(...joined)).toBeLessThan(MAX_BODY_BYTES / 2);
  });
});

describe("um corpo dentro do teto recebe um erro pequeno", () => {
  const SESSION_ALREADY_OPEN = { jsonrpc: "2.0", error: { code: -32600, message: "Sessão MCP já inicializada." }, id: null };
  const TOOLS_LIST = { jsonrpc: "2.0", id: 3, method: "tools/list" };
  /** O `initialize` no teto de elementos, com os ícones inválidos. */
  const invalidInitialize = () => initialize(MAX_BODY_ELEMENTS - 10);
  const readResource = (uri: string) => JSON.stringify({ jsonrpc: "2.0", id: 4, method: "resources/read", params: { uri } });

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

  it(`o erro de validação dos argumentos sai cortado em ${MAX_ERROR_TEXT} caracteres, na sessão aberta e na desconhecida`, async () => {
    const { remote, api } = await startRemote();
    const session = await openSession(remote.url);
    for (const id of [session, "sessao-desconhecida"]) {
      const [message] = await rpcMessages(await post(remote.url, createWebhook(MAX_TOOL_INPUT_ELEMENTS - 2, 0), id));
      expect(message?.result?.isError).toBe(true);
      const text = message!.result!.content[0]!.text;
      expect(text).toHaveLength(MAX_ERROR_TEXT);
      const { kept, omitted } = cutParts(text);
      expect(kept).toMatch(/^MCP error -32602: Input validation error/);
      expect(omitted).toBeGreaterThan(MAX_TOOL_INPUT_ELEMENTS);
    }
    expect(api.mock.calls.some(([input]) => new URL(String(input)).pathname === "/v1/webhooks")).toBe(false);
  });

  it("num lote, na sessão aberta e na desconhecida, o teto vale para o texto de erro da resposta inteira, e o erro que cabe sai inteiro", async () => {
    const { remote } = await startRemote();
    const session = await openSession(remote.url);
    const batch = JSON.stringify(Array.from({ length: 100 }, (_, i) => JSON.parse(createWebhook(150, 0, i + 1))));
    for (const id of [session, "sessao-desconhecida"]) {
      const messages = await rpcMessages(await post(remote.url, batch, id));
      expect(messages).toHaveLength(100);
      // Os 100 erros têm o mesmo texto: o primeiro cabe inteiro, o segundo leva o resto do teto.
      const [whole, cut, ...spent] = messages.map((message) => message.result!.content[0]!.text).sort((a, b) => b.length - a.length);
      expect(whole).not.toMatch(CUT);
      expect(whole!.length + cut!.length).toBe(MAX_ERROR_TEXT);
      const { kept, omitted } = cutParts(cut!);
      expect(whole!.startsWith(kept)).toBe(true);
      expect(kept.length + omitted).toBe(whole!.length);
      expect(spent).toEqual(Array(98).fill(`… [texto de erro cortado; caracteres omitidos: ${whole!.length}]`));
    }
  });

  it("a mensagem longa de um erro JSON-RPC também sai cortada, e a curta sai inteira", async () => {
    const { remote } = await startRemote();
    const session = await openSession(remote.url);
    const [short] = await rpcMessages(await post(remote.url, readResource("botozap://x/curta"), session));
    expect(short?.error?.message).toMatch(/botozap:\/\/x\/curta not found$/);
    const uri = `botozap://x/${"a".repeat(20 * MAX_ERROR_TEXT)}`;
    const [long] = await rpcMessages(await post(remote.url, readResource(uri), session));
    expect(long?.error?.message).toHaveLength(MAX_ERROR_TEXT);
    const { kept, omitted } = cutParts(long!.error!.message);
    const full = short!.error!.message.replace("botozap://x/curta", uri);
    expect(full.startsWith(kept)).toBe(true);
    expect(kept.length + omitted).toBe(full.length);
  });

  it("o resultado longo de uma ferramenta que deu certo segue inteiro", async () => {
    const accountName = "a".repeat(2 * MAX_ERROR_TEXT);
    const { remote } = await startRemote({ ...fullAccessIdentity, account_name: accountName });
    const session = await openSession(remote.url);
    const [message] = await rpcMessages(await post(remote.url, JSON.stringify({ jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "get_profile", arguments: {} } }), session));
    expect(message?.result?.isError).toBeUndefined();
    expect(message!.result!.content[0]!.text).toContain(`${accountName} — produção`);
  });
});

describe("o corte do texto de erro", () => {
  const rpcError = (message: unknown) => ({ jsonrpc: "2.0", id: 1, error: { code: -32603, message } }) as JSONRPCMessage;

  it("o texto que cabe no que resta sai inteiro, e o seguinte, com o teto gasto, sai só com o marcador", () => {
    const budget = { remaining: 5 };
    expect(shortenError(rpcError("abcde"), budget)).toEqual(rpcError("abcde"));
    expect(shortenError(rpcError("f"), budget)).toEqual(rpcError("… [texto de erro cortado; caracteres omitidos: 1]"));
  });

  it.each([
    ["o erro com a message que não é texto", rpcError(42)],
    ["o erro nulo", { jsonrpc: "2.0", id: 1, error: null }],
    ["o resultado nulo", { jsonrpc: "2.0", id: 1, result: null }],
  ])("%s segue como veio, sem lançar", (_, message) => {
    expect(shortenError(message as JSONRPCMessage, { remaining: 0 })).toBe(message);
  });

  it("no erro de uma ferramenta, o item nulo do conteúdo segue como veio, e o texto ao lado é cortado", () => {
    const toolError = (text: string) => ({ jsonrpc: "2.0", id: 1, result: { isError: true, content: [null, { type: "text", text }] } }) as unknown as JSONRPCMessage;
    expect(shortenError(toolError("abc"), { remaining: 0 })).toEqual(toolError("… [texto de erro cortado; caracteres omitidos: 3]"));
  });
});
