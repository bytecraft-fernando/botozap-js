import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { startStreamableHttpServer, type RunningStreamableHttpServer } from "../src/http.js";
import type { ApiIdentity } from "../src/server.js";

/**
 * #629: em produção, o ChatGPT abriu sessões MCP novas com frequência — 14
 * chamadas a `/v1/me` para 8 chamadas de tools — porque cada `initialize` sem
 * sessão prévia introspectava do zero, mesmo quando outra sessão já tinha
 * validado a MESMA credencial há poucos segundos. Este arquivo cobre o cache
 * de identidade COMPARTILHADO entre sessões do mesmo processo (`http.ts`),
 * distinto do cache por sessão (`resolveSessionIdentity`, já coberto em
 * `oauth-http.test.ts`).
 *
 * Cada teste usa credenciais únicas (`randomUUID`) para nunca reaproveitar uma
 * entrada de cache de um teste anterior no mesmo processo Vitest.
 */

const servers: RunningStreamableHttpServer[] = [];
afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(servers.splice(0).map((s) => s.close()));
});

type Principal = Pick<ApiIdentity, "account_id" | "environment" | "scopes">;

function principalFor(token: string): Principal {
  return { account_id: `account-${token}`, environment: "live", scopes: ["contacts:read"] };
}

/** Servidor MCP remoto com um fetch fake: cada credencial em `accounts` tem
 * sua própria Conta; `failFor` simula a introspecção falhando com o status dado
 * (uma vez por token, consumido do mapa). */
async function remote(accounts: ReadonlySet<string>, failFor: Map<string, number> = new Map()) {
  const calls: { token: string; path: string }[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const token = new Headers(init?.headers).get("Authorization")?.replace(/^Bearer /, "") ?? "";
    const path = new URL(String(input)).pathname;
    calls.push({ token, path });
    if (path === "/v1/me") {
      const failStatus = failFor.get(token);
      if (failStatus !== undefined) {
        failFor.delete(token);
        return Response.json({ error: { code: "unauthorized", message: "boom" } }, { status: failStatus });
      }
      if (!accounts.has(token)) {
        return Response.json({ error: { code: "unauthorized", message: "Revoked." } }, { status: 401 });
      }
      return Response.json({ data: principalFor(token) });
    }
    return Response.json({ data: {} });
  });
  const server = await startStreamableHttpServer({
    baseUrl: "https://api.test/v1",
    fetch,
    eventSignal: { subscribe: () => () => {} },
  });
  servers.push(server);
  return { server, calls, fetch };
}

async function initialize(server: RunningStreamableHttpServer, token: string): Promise<Response> {
  return fetch(server.url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "Mcp-Protocol-Version": "2025-03-26",
    },
    body: JSON.stringify({
      jsonrpc: "2.0", id: 1, method: "initialize",
      params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "process-cache-test", version: "1" } },
    }),
  });
}

function meReads(calls: { token: string; path: string }[], token?: string): number {
  return calls.filter((c) => c.path === "/v1/me" && (token === undefined || c.token === token)).length;
}

describe("cache de identidade compartilhado entre sessões (processo)", () => {
  it("N sessões novas com a mesma credencial dentro de 60s fazem 1 chamada a /v1/me", async () => {
    const token = `bz_live_${randomUUID()}`;
    const { server, calls } = await remote(new Set([token]));

    for (let i = 0; i < 5; i++) {
      const response = await initialize(server, token);
      expect(response.status).toBe(200);
    }

    expect(meReads(calls)).toBe(1);
  });

  it("credencial diferente sempre faz sua própria chamada", async () => {
    const tokenA = `bz_live_${randomUUID()}`;
    const tokenB = `bz_live_${randomUUID()}`;
    const { server, calls } = await remote(new Set([tokenA, tokenB]));

    await initialize(server, tokenA);
    await initialize(server, tokenA);
    await initialize(server, tokenB);
    await initialize(server, tokenB);

    expect(meReads(calls)).toBe(2);
    const meCallTokens = calls.filter((c) => c.path === "/v1/me").map((c) => c.token).sort();
    expect(meCallTokens).toEqual([tokenA, tokenB].sort());
  });

  it("expira depois do TTL de 60s e faz nova chamada", async () => {
    const token = `bz_live_${randomUUID()}`;
    const { server, calls } = await remote(new Set([token]));

    await initialize(server, token);
    await initialize(server, token);
    expect(meReads(calls)).toBe(1);

    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 60_001);
    await initialize(server, token);
    expect(meReads(calls)).toBe(2);
  });

  it("requisições concorrentes da mesma credencial deduplicam numa única introspecção", async () => {
    const token = `bz_live_${randomUUID()}`;
    const { server, calls } = await remote(new Set([token]));

    const responses = await Promise.all(
      Array.from({ length: 4 }, () => initialize(server, token)),
    );
    for (const response of responses) expect(response.status).toBe(200);

    expect(meReads(calls)).toBe(1);
  });

  it("guarda o 401 por alguns segundos e não guarda as outras falhas", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: Date.UTC(2026, 11, 11, 12) });
    try {
      const rejected = `bz_live_${randomUUID()}`;
      const forbidden = `bz_live_${randomUUID()}`;
      const failing = new Map([[rejected, 401], [forbidden, 403]]);
      const { server, calls } = await remote(new Set([rejected, forbidden]), failing);

      // O 401 fica guardado: repetir a credencial no prazo não vai de novo à API.
      expect((await initialize(server, rejected)).status).toBe(401);
      vi.setSystemTime(Date.now() + 9_999);
      expect((await initialize(server, rejected)).status).toBe(401);
      expect(meReads(calls, rejected)).toBe(1);
      // Vencido o prazo, a credencial volta à API (aqui, já aceita), e o sucesso fica guardado.
      vi.setSystemTime(Date.now() + 1);
      expect((await initialize(server, rejected)).status).toBe(200);
      expect((await initialize(server, rejected)).status).toBe(200);
      expect(meReads(calls, rejected)).toBe(2);

      // A falha que não é 401 não fica guardada.
      expect((await initialize(server, forbidden)).status).toBe(403);
      expect((await initialize(server, forbidden)).status).toBe(200);
      expect(meReads(calls, forbidden)).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
