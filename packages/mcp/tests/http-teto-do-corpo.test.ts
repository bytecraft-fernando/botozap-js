/**
 * Teto do corpo do MCP por HTTP, com `413` JSON-RPC. Vale para a sessão nova e a
 * sessão desconhecida, antes da autenticação, e para o `POST` de uma sessão aberta.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { startStreamableHttpServer } from "../src/http.js";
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

function initialize(): string {
  return JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: { protocolVersion: PROTOCOL_VERSION, capabilities: {}, clientInfo: { name: "teto-do-corpo", version: "1" } },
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
