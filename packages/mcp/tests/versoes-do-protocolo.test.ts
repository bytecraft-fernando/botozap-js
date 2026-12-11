/**
 * As versões do protocolo MCP que o SDK oficial aceita fazem parte do contrato
 * (COMPATIBILITY.md, seção MCP). Um `initialize` em cada uma, no stdio (o
 * binário construído) e no Streamable HTTP, volta com a versão pedida, e a
 * sessão segue: o `tools/list` responde na mesma versão.
 */
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDefaultEnvironment, StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { SUPPORTED_PROTOCOL_VERSIONS, type JSONRPCMessage } from "@modelcontextprotocol/sdk/types.js";
import { startStreamableHttpServer, type EventSignalSource } from "../src/http.js";
import { withTimeout } from "./helpers/async.js";
import { fullAccessIdentity } from "./helpers/identity.js";

/** As cinco versões que o COMPATIBILITY.md promete, da mais nova para a mais velha. */
const VERSOES = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05", "2024-10-07"];
const SERVER_ENTRY = fileURLToPath(new URL("../dist/index.js", import.meta.url));
const COMPATIBILITY = fileURLToPath(new URL("../../../COMPATIBILITY.md", import.meta.url));
const API_KEY = "bz_live_versoes_do_protocolo";
const PRAZO_MS = 15_000;

type Resposta = { id?: number; result?: Record<string, any>; error?: unknown };

const sinal: EventSignalSource = { subscribe: () => () => {} };
let api: Server;
let baseUrl: string;

beforeAll(async () => {
  api = createServer((request, response) => {
    const path = new URL(request.url ?? "/", "http://api.test").pathname;
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify(path === "/me" ? { data: fullAccessIdentity } : { data: [] }));
  });
  await new Promise<void>((resolve) => api.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise((resolve) => api.close(resolve));
});

/** As versões listadas no item do protocolo, na seção MCP do COMPATIBILITY.md. */
function versoesDoCompatibility(): string[] {
  const texto = readFileSync(COMPATIBILITY, "utf8");
  const item = texto.match(/^- As versões do protocolo MCP[\s\S]*?(?=^- )/m)?.[0] ?? "";
  return [...item.matchAll(/`(\d{4}-\d{2}-\d{2})`/g)].map((achado) => achado[1]!);
}

it("o SDK oficial instalado aceita as mesmas cinco versões que o COMPATIBILITY.md promete", () => {
  expect([...SUPPORTED_PROTOCOL_VERSIONS].sort()).toEqual([...VERSOES].sort());
  expect(versoesDoCompatibility()).toEqual(VERSOES);
});

const initialize = (versao: string) => ({
  protocolVersion: versao,
  capabilities: {},
  clientInfo: { name: "versoes-do-protocolo", version: "1" },
});

/** Pedidos JSON-RPC crus por um transporte stdio, para escolher a versão do `initialize`. */
function pedidosPeloStdio(transport: StdioClientTransport) {
  const pendentes = new Map<number, (resposta: Resposta) => void>();
  transport.onmessage = (mensagem: JSONRPCMessage) => {
    const resposta = mensagem as Resposta;
    if (typeof resposta.id === "number") pendentes.get(resposta.id)?.(resposta);
  };
  return {
    pedir: (id: number, method: string, params: Record<string, unknown>) =>
      withTimeout(
        new Promise<Resposta>((resolve) => {
          pendentes.set(id, resolve);
          void transport.send({ jsonrpc: "2.0", id, method, params });
        }),
        PRAZO_MS,
        `${method} sem resposta no stdio`,
      ),
    avisar: (method: string) => transport.send({ jsonrpc: "2.0", method }),
  };
}

/** A mensagem JSON-RPC de uma resposta HTTP, em JSON ou em SSE. */
async function lerResposta(resposta: Response): Promise<Resposta> {
  const texto = await resposta.text();
  if (!(resposta.headers.get("content-type") ?? "").includes("text/event-stream")) return JSON.parse(texto);
  const dados = texto.split("\n").find((linha) => linha.startsWith("data:"));
  if (!dados) throw new Error(`SSE sem mensagem: ${texto}`);
  return JSON.parse(dados.slice("data:".length));
}

describe.each(VERSOES)("protocolo %s", (versao) => {
  it("stdio: o initialize volta com a versão pedida e o tools/list responde", async () => {
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [SERVER_ENTRY],
      env: {
        ...getDefaultEnvironment(),
        BOTOZAP_API_KEY: API_KEY,
        BOTOZAP_API_URL: baseUrl,
        BOTOZAP_MCP_UI_ENABLED: "false",
        OAUTH_ENABLED: "false",
      },
      stderr: "pipe",
    });
    const { pedir, avisar } = pedidosPeloStdio(transport);
    await transport.start();
    try {
      const resposta = await pedir(1, "initialize", initialize(versao));
      expect(resposta.error).toBeUndefined();
      expect(resposta.result?.protocolVersion).toBe(versao);
      await avisar("notifications/initialized");
      const lista = await pedir(2, "tools/list", {});
      expect(lista.result?.tools.length).toBeGreaterThan(0);
    } finally {
      await transport.close();
    }
  }, 30_000);

  it("Streamable HTTP: o initialize volta com a versão pedida e o tools/list responde", async () => {
    const remoto = await startStreamableHttpServer({ baseUrl, eventSignal: sinal, host: "127.0.0.1", port: 0 });
    const postar = (corpo: Record<string, unknown>, sessao?: string) =>
      fetch(remoto.url, {
        method: "POST",
        headers: {
          authorization: `Bearer ${API_KEY}`,
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          ...(sessao ? { "mcp-session-id": sessao, "mcp-protocol-version": versao } : {}),
        },
        body: JSON.stringify(corpo),
      });
    try {
      const inicio = await postar({ jsonrpc: "2.0", id: 1, method: "initialize", params: initialize(versao) });
      expect(inicio.status).toBe(200);
      const sessao = inicio.headers.get("mcp-session-id");
      expect(sessao).toEqual(expect.any(String));
      const resposta = await lerResposta(inicio);
      expect(resposta.error).toBeUndefined();
      expect(resposta.result?.protocolVersion).toBe(versao);
      expect((await postar({ jsonrpc: "2.0", method: "notifications/initialized" }, sessao!)).status).toBe(202);
      const lista = await postar({ jsonrpc: "2.0", id: 2, method: "tools/list" }, sessao!);
      expect(lista.status).toBe(200);
      expect((await lerResposta(lista)).result?.tools.length).toBeGreaterThan(0);
    } finally {
      await remoto.close();
    }
  }, 30_000);
});
