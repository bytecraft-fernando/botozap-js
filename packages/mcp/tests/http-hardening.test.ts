import {
  request as httpRequest,
  type IncomingHttpHeaders,
  type RequestOptions,
} from "node:http";
import v8 from "node:v8";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  assertSecureHttpBind,
  buildTrustedProxyList,
  parseCsvAllowlist,
  parsePercent,
  parsePositiveInteger,
  startStreamableHttpServer,
  type EventSignalSource,
  type StreamableHttpServerOptions,
} from "../src/http.js";
import type { ApiIdentity } from "../src/server.js";
import { waitUntil } from "./helpers/async.js";
import { fullAccessIdentity } from "./helpers/identity.js";
import { holdStream } from "./helpers/stream.js";

const SECRET = "bz_live_nao_logar_hardening";
const GARBAGE_BODY = "isto-nao-e-json";

const openServers: Array<{ close(): Promise<void> }> = [];

afterEach(async () => {
  vi.unstubAllEnvs();
  await Promise.allSettled(openServers.splice(0).map((server) => server.close()));
});

class TestEventSignal implements EventSignalSource {
  subscribe(): () => void {
    return () => {};
  }
}

async function startRemote(options?: {
  allowedHosts?: readonly string[];
  allowedOrigins?: readonly string[];
  host?: string;
  rateLimitGlobalPerMinute?: number;
  rateLimitPerClientPerMinute?: number;
  trustedProxyCidrs?: readonly string[];
}) {
  const remote = await startStreamableHttpServer({
    allowedHosts: options?.allowedHosts,
    allowedOrigins: options?.allowedOrigins,
    baseUrl: "http://127.0.0.1:1",
    eventSignal: new TestEventSignal(),
    host: options?.host ?? "127.0.0.1",
    port: 0,
    rateLimitGlobalPerMinute: options?.rateLimitGlobalPerMinute,
    rateLimitPerClientPerMinute: options?.rateLimitPerClientPerMinute,
    trustedProxyCidrs: options?.trustedProxyCidrs,
  });
  openServers.push(remote);
  return remote;
}

describe("parseCsvAllowlist", () => {
  it("saneia CSV: trim, vazio e duplicata", () => {
    expect(parseCsvAllowlist(undefined)).toEqual([]);
    expect(parseCsvAllowlist("")).toEqual([]);
    expect(parseCsvAllowlist("  , , ")).toEqual([]);
    expect(
      parseCsvAllowlist(" mcp.botozap.com.br , ,localhost, mcp.botozap.com.br "),
    ).toEqual(["mcp.botozap.com.br", "localhost"]);
  });
});

describe("parsePositiveInteger", () => {
  it("aplica default e recusa limites inválidos", () => {
    expect(parsePositiveInteger(undefined, 120, "RATE")).toBe(120);
    expect(parsePositiveInteger("", 120, "RATE")).toBe(120);
    expect(parsePositiveInteger(" 42 ", 120, "RATE")).toBe(42);
    expect(() => parsePositiveInteger("0", 120, "RATE")).toThrow(/RATE/);
    expect(() => parsePositiveInteger("1.5", 120, "RATE")).toThrow(/RATE/);
    expect(() => parsePositiveInteger("NaN", 120, "RATE")).toThrow(/RATE/);
  });
});

describe("parsePercent", () => {
  it("aceita de 1 a 100 e usa o default quando vazio", () => {
    expect(parsePercent(undefined, 70, "HEAP")).toBe(70);
    expect(parsePercent(" ", 70, "HEAP")).toBe(70);
    expect(parsePercent("1", 70, "HEAP")).toBe(1);
    expect(parsePercent(" 100 ", 70, "HEAP")).toBe(100);
    for (const raw of ["0", "101", "70.5", "-5", "NaN"]) {
      expect(() => parsePercent(raw, 70, "HEAP")).toThrow("HEAP deve ser um inteiro de 1 a 100.");
    }
  });
});

describe("allowlist de proxy", () => {
  it("compila CIDRs IPv4/IPv6 e recusa entrada inválida", () => {
    const list = buildTrustedProxyList(["173.245.48.0/20", "2606:4700::/32"]);
    expect(list?.check("173.245.48.10", "ipv4")).toBe(true);
    expect(list?.check("203.0.113.10", "ipv4")).toBe(false);
    expect(list?.check("2606:4700::1", "ipv6")).toBe(true);
    expect(() => buildTrustedProxyList(["203.0.113.0/99"])).toThrow(/CIDR/);
    expect(() => buildTrustedProxyList(["não-é-cidr"])).toThrow(/CIDR/);
  });

  it("recusa prefixo vazio, com espaço ou fora de decimal, em vez de virar /0", async () => {
    for (const cidr of ["10.0.0.0/", "2606:4700::/", "10.0.0.0/ 24", "10.0.0.0/24 /", "10.0.0.0/0x10", "10.0.0.0/+8", "10.0.0.0/1e1"]) {
      expect(() => buildTrustedProxyList([cidr]), cidr).toThrow(`CIDR de proxy inválido: ${cidr}`);
    }
    // Na partida do servidor remoto, antes de aceitar conexão.
    await expect(
      startStreamableHttpServer({
        baseUrl: "http://127.0.0.1:9",
        eventSignal: new TestEventSignal(),
        host: "127.0.0.1",
        port: 0,
        trustedProxyCidrs: ["173.245.48.0/20", "10.0.0.0/"],
      }),
    ).rejects.toThrow("CIDR de proxy inválido: 10.0.0.0/");
    // Prefixos decimais válidos seguem aceitos, inclusive /0 escrito por extenso.
    const list = buildTrustedProxyList(["10.0.0.0/8", "0.0.0.0/0", "::/0"]);
    expect(list?.check("8.8.8.8", "ipv4")).toBe(true);
  });

  it("bloqueia bypass direto e aceita somente Fly-Client-IP do proxy", async () => {
    const remote = await startRemote({ trustedProxyCidrs: ["173.245.48.0/20"] });
    const request = (flyClientIp?: string) =>
      rawHttp(remote.url, {
        method: "POST",
        headers: {
          host: remote.url.host,
          ...(flyClientIp ? { "fly-client-ip": flyClientIp } : {}),
          "cf-connecting-ip": "198.51.100.25",
        },
        body: GARBAGE_BODY,
      });

    expect((await request()).status).toBe(403);
    expect((await request("203.0.113.10")).status).toBe(403);
    const accepted = await request("173.245.48.10");
    expect(accepted.status).toBe(401);
    expect(accepted.body).not.toContain("173.245.48.10");
  });
});

describe("bind público inseguro", () => {
  it("recusa 0.0.0.0 e :: sem allowed hosts, preserva localhost", () => {
    expect(() => assertSecureHttpBind("127.0.0.1", [])).not.toThrow();
    expect(() => assertSecureHttpBind("localhost", [])).not.toThrow();
    expect(() => assertSecureHttpBind("::1", [])).not.toThrow();
    expect(() => assertSecureHttpBind("0.0.0.0", [])).toThrow(
      /BOTOZAP_MCP_ALLOWED_HOSTS/,
    );
    expect(() => assertSecureHttpBind("::", [])).toThrow(/BOTOZAP_MCP_ALLOWED_HOSTS/);
    expect(() =>
      assertSecureHttpBind("0.0.0.0", ["mcp.botozap.com.br"]),
    ).not.toThrow();
  });

  it("não inicia o servidor HTTP em bind público sem allowlist", async () => {
    await expect(
      startStreamableHttpServer({
        baseUrl: "http://127.0.0.1:1",
        eventSignal: new TestEventSignal(),
        host: "0.0.0.0",
        port: 0,
      }),
    ).rejects.toThrow(/BOTOZAP_MCP_ALLOWED_HOSTS/);
    await expect(
      startStreamableHttpServer({
        baseUrl: "http://127.0.0.1:1",
        eventSignal: new TestEventSignal(),
        host: "::",
        port: 0,
      }),
    ).rejects.toThrow(/BOTOZAP_MCP_ALLOWED_HOSTS/);
  });

  it("não inclui segredo na recusa de boot público", () => {
    try {
      assertSecureHttpBind("0.0.0.0", []);
      throw new Error("deveria ter recusado o bind público");
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      expect(message).not.toContain(SECRET);
      expect(message).not.toContain("postgresql://");
      expect(message).not.toMatch(/bz_/);
    }
  });
});

describe("GET /healthz", () => {
  it("responde 200 JSON sem Bearer, Host ou Origin", async () => {
    const remote = await startRemote();
    const healthUrl = new URL("/healthz", remote.url);
    const response = await rawHttp(healthUrl, {
      method: "GET",
      headers: {
        authorization: `Bearer ${SECRET}`,
        host: "interno.invalido",
        origin: "https://evil.example",
      },
    });

    expect(response.status).toBe(200);
    expect(response.json).toEqual({ ok: true });
    expect(response.body).not.toContain(SECRET);
    expect(response.headers["www-authenticate"]).toBeUndefined();
  });

  it("responde 200 a HEAD, sem corpo (monitor externo)", async () => {
    const remote = await startRemote();
    const response = await rawHttp(new URL("/healthz", remote.url), { method: "HEAD", headers: {} });
    expect(response.status).toBe(200);
    expect(response.body).toBe("");
  });
});

describe("Host e Origin em /mcp", () => {
  it("rejeita Host ausente ou inválido antes de autenticar ou parsear", async () => {
    const remote = await startRemote();
    const missing = await rawHttp(remote.url, {
      method: "POST",
      setHost: false,
      headers: {
        host: "",
        authorization: `Bearer ${SECRET}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: GARBAGE_BODY,
    });
    const invalid = await rawHttp(remote.url, {
      method: "POST",
      headers: {
        authorization: `Bearer ${SECRET}`,
        host: "evil.example",
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: GARBAGE_BODY,
    });

    expect(missing.status).toBe(403);
    expect(invalid.status).toBe(403);
    expect(jsonRpcCode(missing.json)).toBe(-32000);
    expect(jsonRpcCode(invalid.json)).toBe(-32000);
    expect(String(jsonRpcMessage(invalid.json))).toBe("Host não permitido.");
    expect(missing.body).not.toContain(SECRET);
    expect(invalid.body).not.toContain(SECRET);
    expect(missing.headers["www-authenticate"]).toBeUndefined();
    expect(invalid.headers["www-authenticate"]).toBeUndefined();
  });

  it("aceita Host localhost padrão e ainda exige Bearer", async () => {
    const remote = await startRemote();
    const response = await rawHttp(remote.url, {
      method: "POST",
      headers: {
        host: remote.url.host,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: GARBAGE_BODY,
    });

    expect(response.status).toBe(401);
    expect(response.headers["www-authenticate"]).toBe("Bearer");
    expect(response.body).not.toContain(SECRET);
  });

  it("aceita Origin ausente e Origin na allowlist; rejeita Origin fora da lista", async () => {
    const origin = "https://app.botozap.com.br";
    const remote = await startRemote({ allowedOrigins: [origin] });
    const headers = {
      host: remote.url.host,
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
    };

    const missing = await rawHttp(remote.url, {
      method: "POST",
      headers,
      body: GARBAGE_BODY,
    });
    const valid = await rawHttp(remote.url, {
      method: "POST",
      headers: { ...headers, origin },
      body: GARBAGE_BODY,
    });
    const invalid = await rawHttp(remote.url, {
      method: "POST",
      headers: {
        ...headers,
        authorization: `Bearer ${SECRET}`,
        origin: "https://evil.example",
      },
      body: GARBAGE_BODY,
    });

    expect(missing.status).toBe(401);
    expect(valid.status).toBe(401);
    expect(invalid.status).toBe(403);
    expect(String(jsonRpcMessage(invalid.json))).toBe("Origin não permitida.");
    expect(invalid.body).not.toContain(SECRET);
    expect(invalid.headers["www-authenticate"]).toBeUndefined();
  });

  it("com allowlist de Origin vazia, Origin presente é recusada (fail-closed)", async () => {
    const remote = await startRemote();
    const response = await rawHttp(remote.url, {
      method: "POST",
      headers: {
        host: remote.url.host,
        origin: "https://qualquer.example",
        authorization: `Bearer ${SECRET}`,
        "content-type": "application/json",
      },
      body: GARBAGE_BODY,
    });

    expect(response.status).toBe(403);
    expect(response.body).not.toContain(SECRET);
  });

  it("em bind público só aceita Host da allowlist explícita", async () => {
    const remote = await startRemote({
      host: "0.0.0.0",
      allowedHosts: ["mcp.botozap.com.br"],
    });
    const allowed = await rawHttp(remote.url, {
      method: "POST",
      headers: {
        host: "mcp.botozap.com.br",
        "content-type": "application/json",
      },
      body: GARBAGE_BODY,
    });
    const loopback = await rawHttp(remote.url, {
      method: "POST",
      headers: {
        host: remote.url.host,
        "content-type": "application/json",
      },
      body: GARBAGE_BODY,
    });

    expect(allowed.status).toBe(401);
    expect(loopback.status).toBe(403);
  });
});

describe("rate limit HTTP antes da autenticação", () => {
  it("limita por cliente e devolve Retry-After sem consultar Bearer", async () => {
    const remote = await startRemote({
      rateLimitPerClientPerMinute: 2,
      rateLimitGlobalPerMinute: 100,
    });
    const request = () =>
      rawHttp(remote.url, {
        method: "POST",
        headers: { host: remote.url.host, "fly-client-ip": "203.0.113.10" },
        body: GARBAGE_BODY,
      });

    expect((await request()).status).toBe(401);
    expect((await request()).status).toBe(401);
    const limited = await request();
    expect(limited.status).toBe(429);
    expect(limited.headers["retry-after"]).toBe("60");
    expect(jsonRpcMessage(limited.json)).toBe("Limite de requisições MCP atingido.");
  });

});

describe("limite global e teto de validações que falham", () => {
  const ACCOUNT = "00000000-0000-4000-8000-0000000000c1";
  const valid = (count: number) => Array.from({ length: count }, (_, i) => `bz_live_valida_${i}`);
  const principals = (keys: readonly string[]) =>
    new Map(keys.map((key): [string, ApiIdentity] => [key, { ...fullAccessIdentity, account_id: ACCOUNT }]));

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("o limite global conta só o pedido com credencial válida, de clientes distintos", async () => {
    const keys = valid(3);
    const api = capApi(principals(keys));
    const { remote } = await startCapped(api, { rateLimitGlobalPerMinute: 2, rateLimitPerClientPerMinute: 100 });

    for (let i = 1; i <= 5; i += 1) {
      expect(await statusFrom(remote.url, `203.0.113.${i}`)).toBe(401);
      expect(await statusFrom(remote.url, `203.0.113.${i}`, `bz_live_recusada_${i}`)).toBe(401);
    }
    expect(await statusFrom(remote.url, "203.0.113.10", keys[0])).toBe(200);
    expect(await statusFrom(remote.url, "203.0.113.11", keys[1])).toBe(200);
    await expectRequestLimit(await postFrom(remote.url, "203.0.113.12", keys[2]));
  });

  it("o teto de falhas recusa acima do número por cliente, sem ir à API, e a credencial já validada segue", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: Date.UTC(2026, 11, 11, 12) });
    const [known, fresh] = valid(2);
    const api = capApi(principals([known!, fresh!]));
    const { remote } = await startCapped(api, { authFailureLimitPerClientPerMinute: 3 });

    expect(await statusFrom(remote.url, "203.0.113.20", known)).toBe(200);
    for (let i = 1; i <= 3; i += 1) {
      expect(await statusFrom(remote.url, "203.0.113.20", `bz_live_recusada_${i}`)).toBe(401);
    }
    expect(meCalls(api)).toBe(4);

    await expectIntrospectionLimit(await postFrom(remote.url, "203.0.113.20", "bz_live_recusada_4"));
    // A credencial que o processo ainda não validou espera a janela; a validada segue.
    await expectIntrospectionLimit(await postFrom(remote.url, "203.0.113.20", fresh));
    expect(await statusFrom(remote.url, "203.0.113.20", known)).toBe(200);
    expect(meCalls(api)).toBe(4);

    // Outro cliente tem o próprio teto.
    expect(await statusFrom(remote.url, "203.0.113.21", "bz_live_recusada_5")).toBe(401);
    expect(await statusFrom(remote.url, "203.0.113.21", fresh)).toBe(200);

    // Na janela seguinte, o primeiro cliente volta a validar.
    vi.setSystemTime(Date.now() + 60_000);
    expect(await statusFrom(remote.url, "203.0.113.20", "bz_live_recusada_6")).toBe(401);
  });

  it("no IPv6, os endereços do mesmo /64 contam juntos, no teto de falhas e no limite por cliente", async () => {
    const api = capApi(principals([]));
    const { remote } = await startCapped(api, { authFailureLimitPerClientPerMinute: 2, rateLimitPerClientPerMinute: 4 });

    expect(await statusFrom(remote.url, "2001:db8:1:2::a", "bz_live_recusada_1")).toBe(401);
    expect(await statusFrom(remote.url, "2001:db8:1:2:ffff::1", "bz_live_recusada_2")).toBe(401);
    await expectIntrospectionLimit(await postFrom(remote.url, "2001:0db8:0001:0002:0000:0000:0000:000b", "bz_live_recusada_3"));
    expect(await statusFrom(remote.url, "2001:db8:1:3::a", "bz_live_recusada_4")).toBe(401);

    // O /64 do primeiro cliente já fez 3 pedidos; o 4º passa e o 5º, não.
    expect(await statusFrom(remote.url, "2001:db8:1:2::c")).toBe(401);
    await expectRequestLimit(await postFrom(remote.url, "2001:db8:1:2:1:2:3:4"));
    // O IPv4 escrito como IPv6 conta como o IPv4.
    for (let i = 0; i < 2; i += 1) expect(await statusFrom(remote.url, "203.0.113.30")).toBe(401);
    for (let i = 0; i < 2; i += 1) expect(await statusFrom(remote.url, "::ffff:203.0.113.30")).toBe(401);
    await expectRequestLimit(await postFrom(remote.url, "203.0.113.30"));
  });

  it("com proxy confiável, o mesmo /64 conta junto pelo CF-Connecting-IP", async () => {
    const api = capApi(principals([]));
    const { remote } = await startCapped(api, {
      trustedProxyCidrs: ["173.245.48.0/20"],
      authFailureLimitPerClientPerMinute: 2,
      rateLimitPerClientPerMinute: 4,
    });

    expect(await statusFrom(remote.url, "2001:db8:9:9::a", "bz_live_recusada_1", true)).toBe(401);
    expect(await statusFrom(remote.url, "2001:db8:9:9:ffff::1", "bz_live_recusada_2", true)).toBe(401);
    await expectIntrospectionLimit(await postFrom(remote.url, "2001:db8:9:9::b", "bz_live_recusada_3", true));
    expect(await statusFrom(remote.url, "2001:db8:9:a::1", "bz_live_recusada_4", true)).toBe(401);

    // O /64 do primeiro cliente já fez 3 pedidos; o 4º passa e o 5º, não.
    expect(await statusFrom(remote.url, "2001:db8:9:9::c", undefined, true)).toBe(401);
    await expectRequestLimit(await postFrom(remote.url, "2001:db8:9:9:1::1", undefined, true));
    // O IPv4 escrito como IPv6 conta como o IPv4.
    for (let i = 0; i < 2; i += 1) expect(await statusFrom(remote.url, "203.0.113.70", undefined, true)).toBe(401);
    for (let i = 0; i < 2; i += 1) expect(await statusFrom(remote.url, "::ffff:203.0.113.70", undefined, true)).toBe(401);
    await expectRequestLimit(await postFrom(remote.url, "203.0.113.70", undefined, true));
  });

  it("na sessão OAuth aberta, a credencial recusada conta no teto do cliente", async () => {
    const oauthIdentity: ApiIdentity = {
      auth_type: "oauth", account_id: ACCOUNT, environment: "live",
      scopes: ["contacts:read"],
      user_id: "user-a", client_id: "client-a", grant_id: "grant-a",
      allowed_routes: ["GET /v1/me", "GET /v1/contacts"],
    };
    const api = capApi(new Map([["oauth-sessao", oauthIdentity]]));
    const { remote } = await startCapped(api, {
      authFailureLimitPerClientPerMinute: 2,
      oauthResourceUrl: "https://mcp.example.test/mcp",
      oauthIssuerUrl: "https://app.example.test",
    });
    const [open] = await openSessions(remote.url, 1, () => "oauth-sessao");

    for (const token of ["bz_live_recusada_1", "bz_live_recusada_2"]) {
      const response = await mcpPost(remote.url, token, LIST_TOOLS, open!.session);
      await response.text();
      expect(response.status).toBe(401);
    }
    await expectIntrospectionLimit(await mcpPost(remote.url, "bz_live_recusada_3", LIST_TOOLS, open!.session));
    expect(meCalls(api)).toBe(3);
    // A credencial da sessão segue atendida.
    expect(await isLive(remote.url, open!)).toBe(true);
  });

  it("a validação que falha por outro motivo que não o 401 devolve a vaga", async () => {
    const outcomes = new Map<string, ApiOutcome>([
      ["bz_live_indisponivel", 503],
      ["bz_live_limitada", 429],
      ["bz_live_proibida", 403],
      ["bz_live_sem_rede", "network"],
    ]);
    const api = capApi(principals([]), undefined, outcomes);
    const { remote } = await startCapped(api, { authFailureLimitPerClientPerMinute: 2 });

    // Nenhuma dessas falhas fica guardada nem ocupa vaga: cada repetição vai de novo à API.
    for (let i = 0; i < 3; i += 1) {
      expect(await statusFrom(remote.url, "203.0.113.80", "bz_live_indisponivel")).toBe(503);
      expect(await statusFrom(remote.url, "203.0.113.80", "bz_live_limitada")).toBe(429);
      expect(await statusFrom(remote.url, "203.0.113.80", "bz_live_proibida")).toBe(403);
      expect(await statusFrom(remote.url, "203.0.113.80", "bz_live_sem_rede")).toBe(503);
    }
    expect(meCalls(api)).toBe(12);
    // O teto segue inteiro para os 401.
    expect(await statusFrom(remote.url, "203.0.113.80", "bz_live_recusada_1")).toBe(401);
    expect(await statusFrom(remote.url, "203.0.113.80", "bz_live_recusada_2")).toBe(401);
    await expectIntrospectionLimit(await postFrom(remote.url, "203.0.113.80", "bz_live_recusada_3"));
  });

  it("o pedido parado no teto de falhas não gasta a cota global", async () => {
    const keys = valid(2);
    const api = capApi(principals(keys));
    const { remote } = await startCapped(api, { authFailureLimitPerClientPerMinute: 1, rateLimitGlobalPerMinute: 1 });

    expect(await statusFrom(remote.url, "203.0.113.90", "bz_live_recusada_1")).toBe(401);
    for (let i = 2; i <= 5; i += 1) {
      await expectIntrospectionLimit(await postFrom(remote.url, "203.0.113.90", `bz_live_recusada_${i}`));
    }
    expect(await statusFrom(remote.url, "203.0.113.91", keys[0])).toBe(200);
    await expectRequestLimit(await postFrom(remote.url, "203.0.113.92", keys[1]));
  });

  it("o cache do 401 guarda no máximo 2.000 credenciais, e a mais antiga volta à API", async () => {
    const api = capApi(principals([]));
    const { remote } = await startCapped(api, {
      authFailureLimitPerClientPerMinute: 10_000,
      rateLimitPerClientPerMinute: 10_000,
    });
    const rejected = (i: number) => `bz_live_recusada_${i}`;

    // A primeira sozinha, para ser a mais antiga; as outras 2.000 em lotes.
    expect(await statusFrom(remote.url, "203.0.113.100", rejected(0))).toBe(401);
    for (let start = 1; start <= 2_000; start += 100) {
      const batch = Array.from({ length: 100 }, (_, i) => statusFrom(remote.url, "203.0.113.100", rejected(start + i)));
      expect((await Promise.all(batch)).every((status) => status === 401)).toBe(true);
    }
    expect(meCalls(api)).toBe(2_001);

    // A mais recente segue guardada; a mais antiga saiu e vai de novo à API.
    expect(await statusFrom(remote.url, "203.0.113.100", rejected(2_000))).toBe(401);
    expect(meCalls(api)).toBe(2_001);
    expect(await statusFrom(remote.url, "203.0.113.100", rejected(0))).toBe(401);
    expect(meCalls(api)).toBe(2_002);
  }, 60_000);

  it("cada limite que recusa deixa um registro só com o motivo, uma vez por janela", async () => {
    const logs = vi.spyOn(console, "error").mockImplementation(() => {});
    const keys = valid(2);
    const api = capApi(principals(keys));
    const { remote } = await startCapped(api, {
      authFailureLimitPerClientPerMinute: 1,
      rateLimitGlobalPerMinute: 1,
      rateLimitPerClientPerMinute: 3,
    });

    // Teto de falhas, duas recusas.
    expect(await statusFrom(remote.url, "203.0.113.110", "bz_live_recusada_1")).toBe(401);
    await expectIntrospectionLimit(await postFrom(remote.url, "203.0.113.110", "bz_live_recusada_2"));
    await expectIntrospectionLimit(await postFrom(remote.url, "203.0.113.110", "bz_live_recusada_3"));
    // Limite por cliente (o cliente já fez 3 pedidos), duas recusas.
    await expectRequestLimit(await postFrom(remote.url, "203.0.113.110"));
    await expectRequestLimit(await postFrom(remote.url, "203.0.113.110"));
    // Limite global, duas recusas.
    expect(await statusFrom(remote.url, "203.0.113.111", keys[0])).toBe(200);
    await expectRequestLimit(await postFrom(remote.url, "203.0.113.112", keys[1]));
    await expectRequestLimit(await postFrom(remote.url, "203.0.113.113", keys[1]));

    const lines = logs.mock.calls.map(([line]) => String(line));
    expect(lines.filter((line) => line.includes("mcp_request_refused")).map((line) => JSON.parse(line))).toEqual([
      { event: "mcp_request_refused", reason: "auth_failures" },
      { event: "mcp_request_refused", reason: "client" },
      { event: "mcp_request_refused", reason: "global" },
    ]);
    expect(lines.join("\n")).not.toContain("203.0.113");
    expect(lines.join("\n")).not.toContain("bz_live_");
  });

  it("o 401 em cache não chama a API de novo nem conta de novo no teto", async () => {
    const api = capApi(principals([]));
    const { remote } = await startCapped(api, { authFailureLimitPerClientPerMinute: 2 });

    for (let i = 0; i < 5; i += 1) {
      expect(await statusFrom(remote.url, "203.0.113.40", "bz_live_repetida")).toBe(401);
    }
    expect(meCalls(api)).toBe(1);
    expect(await statusFrom(remote.url, "203.0.113.40", "bz_live_outra")).toBe(401);
    await expectIntrospectionLimit(await postFrom(remote.url, "203.0.113.40", "bz_live_terceira"));
    expect(meCalls(api)).toBe(2);
  });

  it("o token válido de outro usuário no mesmo IP continua atendido enquanto o teto de falhas não estoura", async () => {
    const keys = valid(4);
    const api = capApi(principals(keys));
    const { remote } = await startCapped(api, { authFailureLimitPerClientPerMinute: 3 });

    expect(await statusFrom(remote.url, "203.0.113.50", "bz_live_recusada_1")).toBe(401);
    expect(await statusFrom(remote.url, "203.0.113.50", "bz_live_recusada_2")).toBe(401);
    // A validação que dá certo não fica contada no teto.
    for (const key of keys.slice(0, 3)) expect(await statusFrom(remote.url, "203.0.113.50", key)).toBe(200);
    expect(await statusFrom(remote.url, "203.0.113.50", "bz_live_recusada_3")).toBe(401);
    await expectIntrospectionLimit(await postFrom(remote.url, "203.0.113.50", keys[3]));
  });

  it("validações simultâneas do mesmo cliente não passam do teto", async () => {
    let arrived = 0;
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const api = capApi(principals([]), async () => {
      arrived += 1;
      await held;
    });
    const { remote } = await startCapped(api, { authFailureLimitPerClientPerMinute: 3 });

    let refused = 0;
    const statuses = Array.from({ length: 6 }, (_, i) =>
      postFrom(remote.url, "203.0.113.60", `bz_live_simultanea_${i}`).then(async (response) => {
        await response.text();
        if (response.status === 429) refused += 1;
        return response.status;
      }));
    try {
      // As que passam do teto voltam logo; as outras esperam a API.
      await waitUntil(() => refused === 3 && arrived === 3, 2_000);
    } finally {
      release();
    }
    expect((await Promise.all(statuses)).sort()).toEqual([401, 401, 401, 429, 429, 429]);
    expect(meCalls(api)).toBe(3);
  });
});

describe("teto de sessões por Conta e pela memória do processo", () => {
  const ACCOUNT_A = "00000000-0000-4000-8000-00000000000a";
  const ACCOUNT_B = "00000000-0000-4000-8000-00000000000b";
  const KEYS_A = ["bz_live_conta_a_1", "bz_live_conta_a_2", "bz_live_conta_a_3"];
  const KEY_B = "bz_live_conta_b";
  const keyIdentity = (accountId: string): ApiIdentity => ({ ...fullAccessIdentity, account_id: accountId });
  const keyPrincipals = new Map<string, ApiIdentity>([
    ...KEYS_A.map((key): [string, ApiIdentity] => [key, keyIdentity(ACCOUNT_A)]),
    [KEY_B, keyIdentity(ACCOUNT_B)],
  ]);

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("a 9ª sessão da mesma Conta é recusada quando nenhuma das 8 pode ceder a vaga; outra Conta abre", async () => {
    const api = capApi(keyPrincipals);
    const { remote, eventSignal } = await startCapped(api);
    expect((await openSession(remote.url, KEY_B)).status).toBe(200);
    const opened = await openSessions(remote.url, 8, (i) => KEYS_A[i % KEYS_A.length]!);
    const busy = await holdBusy(api, remote.url, opened);
    try {
      // Nenhuma das 8 sessões da Conta está livre, e a sessão ociosa da outra Conta não cede.
      for (const key of KEYS_A) expectSessionLimit(await openSession(remote.url, key));
      expect(eventSignal.count).toBe(9);
      expect((await openSession(remote.url, KEY_B)).status).toBe(200);
      expect(eventSignal.count).toBe(10);
    } finally {
      api.releaseAll();
      await busy.settled;
    }
  });

  it("na Conta cheia, cede a vaga a sessão ociosa mais antiga, primeiro a da mesma credencial, e a Conta não passa de 8", async () => {
    const api = capApi(keyPrincipals);
    const { remote, eventSignal } = await startCapped(api);
    // A sessão mais antiga é da segunda chave; as outras 7, da primeira.
    const [other, ...own] = await openSessions(remote.url, 8, (i) => KEYS_A[i === 0 ? 1 : 0]!);

    // A primeira chave cede a sua sessão mais antiga, não a da outra credencial.
    expect((await openSession(remote.url, KEYS_A[0]!)).status).toBe(200);
    expect(eventSignal.count).toBe(8);
    expect(await isLive(remote.url, own[0]!)).toBe(false);
    expect(await isLive(remote.url, other!)).toBe(true);

    // A terceira chave não tem sessão: cede a mais antiga da Conta, de outra credencial.
    expect((await openSession(remote.url, KEYS_A[2]!)).status).toBe(200);
    expect(eventSignal.count).toBe(8);
    expect(await isLive(remote.url, own[1]!)).toBe(false);

    expect((await openSession(remote.url, KEY_B)).status).toBe(200);
    expect(eventSignal.count).toBe(9);
  });

  it("fechar uma sessão libera a vaga da Conta", async () => {
    const api = capApi(keyPrincipals);
    const { remote, eventSignal } = await startCapped(api);
    const opened = await openSessions(remote.url, 8, (i) => KEYS_A[i % KEYS_A.length]!);
    const busy = await holdBusy(api, remote.url, opened);
    try {
      expectSessionLimit(await openSession(remote.url, KEYS_A[0]!));
      const closed = opened[0]!;
      const deleted = await fetch(remote.url, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${closed.token}`, "Mcp-Session-Id": closed.session },
      });
      expect(deleted.status).toBe(200);
      await waitUntil(() => eventSignal.count === 7, 2_000);
      expect((await openSession(remote.url, KEYS_A[0]!)).status).toBe(200);
      expect(eventSignal.count).toBe(8);
    } finally {
      api.releaseAll();
      await busy.settled;
    }
  });

  it("a sessão que expira libera a vaga da Conta sem reciclar outra", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    const logs = vi.spyOn(console, "error").mockImplementation(() => {});
    const api = capApi(keyPrincipals);
    const { remote, eventSignal } = await startCapped(api, {
      maxSessionsPerAccount: 2,
      sessionIdleTimeoutMs: 40,
      sessionSweepIntervalMs: 10,
    });
    const [working, idle] = await openSessions(remote.url, 2, (i) => KEYS_A[i]!);
    const busy = await holdBusy(api, remote.url, [working!, idle!]);
    try {
      expectSessionLimit(await openSession(remote.url, KEYS_A[2]!));
      api.release(idle!.token);
      await waitUntil(() => api.contactsInFlight === 1, 2_000);
      await sweepUntil(() => eventSignal.count === 1, 10, 5_000);
      expect((await openSession(remote.url, KEYS_A[2]!)).status).toBe(200);
      expect(eventSignal.count).toBe(2);
      expect(logs.mock.calls.flat().join("\n")).not.toContain("mcp_session_reclaimed");
    } finally {
      api.releaseAll();
      await busy.settled;
      // O sweep foi criado com o relógio falso: fecha antes de o afterEach voltar ao real.
      await remote.close();
    }
  }, 15_000);

  it("a vaga da Conta continua contada na renovação da identidade e volta quando a sessão fecha", async () => {
    const oauthIdentity: ApiIdentity = {
      auth_type: "oauth", account_id: ACCOUNT_A, environment: "live",
      scopes: ["contacts:read", "contacts:write"],
      user_id: "user-a", client_id: "client-a", grant_id: "grant-a",
      allowed_routes: ["GET /v1/me", "GET /v1/contacts"],
    };
    const api = capApi(new Map([
      ...keyPrincipals,
      ["oauth-antes", oauthIdentity],
      // O token renovado traz outra identidade do mesmo vínculo (grant, usuário, cliente e Conta).
      ["oauth-depois", { ...oauthIdentity, scopes: ["contacts:read"] }],
    ]));
    const { remote } = await startCapped(api, {
      maxSessionsPerAccount: 1,
      oauthResourceUrl: "https://mcp.example.test/mcp",
      oauthIssuerUrl: "https://app.example.test",
    });
    const [oauth] = await openSessions(remote.url, 1, () => "oauth-antes");
    const renewed = { token: "oauth-depois", session: oauth!.session };
    const busy = await holdBusy(api, remote.url, [renewed]);
    try {
      expectSessionLimit(await openSession(remote.url, KEYS_A[0]!));
      const deleted = await fetch(remote.url, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${renewed.token}`, "Mcp-Session-Id": renewed.session },
      });
      expect(deleted.status).toBe(200);
      expect((await openSession(remote.url, KEYS_A[0]!)).status).toBe(200);
    } finally {
      api.releaseAll();
      await busy.settled;
    }
  });

  it("uma rajada da mesma Conta não passa de 8", async () => {
    // Uma chave por pedido, para o teto por chave não entrar; as vinte autenticam juntas.
    const keys = Array.from({ length: 20 }, (_, i) => `bz_live_rajada_conta_${i}`);
    const api = capApi(new Map(keys.map((key) => [key, keyIdentity(ACCOUNT_A)])), arriveTogether(keys.length));
    const { remote, eventSignal } = await startCapped(api);

    // Só o initialize: sem o aviso seguinte, nenhum pedido cai no atendimento avulso.
    const results = await Promise.all(keys.map((key) => postInitialize(remote.url, key)));

    expect(results.filter((result) => result.status === 200).length).toBeGreaterThanOrEqual(8);
    for (const refused of results.filter((result) => result.status !== 200)) expectSessionLimit(refused);
    expect(eventSignal.peak).toBeLessThanOrEqual(8);
    expect(eventSignal.count).toBe(8);
  });

  it("initialize recusado pelo transporte não deixa servidor montado", async () => {
    const api = capApi(keyPrincipals);
    const { remote, eventSignal } = await startCapped(api, { maxSessionsPerAccount: 1 });
    const initialize = JSON.stringify(INITIALIZE);
    const post = (headers: Record<string, string>) => fetch(remote.url, {
      method: "POST",
      headers: { Authorization: `Bearer ${KEYS_A[0]}`, ...headers },
      body: initialize,
    });

    const withoutStream = await post({ "Content-Type": "application/json", Accept: "application/json" });
    expect(withoutStream.status).toBe(406);
    await withoutStream.text();
    await waitUntil(() => eventSignal.count === 0, 2_000);
    const wrongType = await post({ "Content-Type": "text/plain", Accept: "application/json, text/event-stream" });
    expect(wrongType.status).toBe(415);
    await wrongType.text();
    await waitUntil(() => eventSignal.count === 0, 2_000);
    // Cada pedido montou um servidor, e nenhum ficou vivo nem ocupou a vaga da Conta.
    expect(eventSignal.peak).toBe(1);
    expect((await openSession(remote.url, KEYS_A[0]!)).status).toBe(200);
    expect(eventSignal.count).toBe(1);
  });

  it("sem memória, a credencial que pede sessão nova cede a dela há mais tempo sem uso, e só esse pedido é recusado", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const start = Date.now();
    const api = capApi(keyPrincipals);
    const { remote, eventSignal } = await startCapped(api);
    // A sessão de outra Conta é a mais antiga; na Conta cheia, a primeira chave tem as sessões 0, 3 e 6.
    const [other] = await openSessions(remote.url, 1, () => KEY_B);
    const opened: OpenedSession[] = [];
    for (let index = 0; index < 8; index += 1) {
      vi.setSystemTime(start + (index + 1) * 1_000);
      opened.push(...await openSessions(remote.url, 1, () => KEYS_A[index % KEYS_A.length]!));
    }
    // Todas sem POST nem DELETE há mais de um minuto.
    vi.setSystemTime(start + 70_000);
    const heap = v8.getHeapStatistics();
    const spy = vi.spyOn(v8, "getHeapStatistics")
      .mockReturnValue({ ...heap, heap_size_limit: 1_000, used_heap_size: 701 });

    expectSessionLimit(await openSession(remote.url, KEYS_A[0]!));
    expect(eventSignal.count).toBe(8);
    // A sessão com POST em andamento não cede: a seguinte da mesma credencial cede no lugar dela.
    const busy = await holdBusy(api, remote.url, [opened[3]!]);
    try {
      expectSessionLimit(await openSession(remote.url, KEYS_A[0]!));
      expect(eventSignal.count).toBe(7);
      expectSessionLimit(await openSession(remote.url, KEYS_A[0]!));
      expect(eventSignal.count).toBe(7);
    } finally {
      api.releaseAll();
      await busy.settled;
    }

    // Com o heap abaixo do percentual, a nova tentativa abre.
    spy.mockRestore();
    expect((await openSession(remote.url, KEYS_A[0]!)).status).toBe(200);
    expect(eventSignal.count).toBe(8);
    for (const index of [0, 6]) expect(await isLive(remote.url, opened[index]!)).toBe(false);
    for (const session of [other!, ...opened.filter((_, index) => index !== 0 && index !== 6)]) {
      expect(await isLive(remote.url, session)).toBe(true);
    }
  });

  it("sem memória, a varredura recolhe a sessão sem POST nem DELETE no prazo, mesmo com o GET aberto", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    const api = capApi(keyPrincipals);
    const { remote, eventSignal } = await startCapped(api, { sessionIdleTimeoutMs: 60_000, sessionSweepIntervalMs: 1_000 });
    const [quiet, recent, working] = await openSessions(remote.url, 3, (i) => KEYS_A[i]!);
    const busy = await holdBusy(api, remote.url, [working!]);
    const streams: SessionStream[] = [];
    try {
      vi.advanceTimersByTime(50_000);
      // O GET aberto ou reaberto agora não conta como uso: só o POST e o DELETE contam.
      for (const session of [quiet!, recent!, working!]) streams.push(await openStream(remote.url, session));
      streams[0] = await reopenStream(remote.url, quiet!, streams[0]!);
      expect(streams.map((stream) => stream.open)).toEqual([true, true, true]);
      // Abaixo do percentual, nada muda: passado o prazo desde a abertura do GET, só o GET aberto segura as três.
      vi.advanceTimersByTime(61_000);
      expect(eventSignal.count).toBe(3);

      expect(await isLive(remote.url, recent!)).toBe(true);
      // Outro método que não o POST e o DELETE também não conta como uso.
      const put = await fetch(remote.url, {
        method: "PUT",
        headers: { Authorization: `Bearer ${quiet!.token}`, "Mcp-Session-Id": quiet!.session },
      });
      await put.text();
      expect(put.status).toBe(405);
      const heap = v8.getHeapStatistics();
      vi.spyOn(v8, "getHeapStatistics").mockReturnValue({ ...heap, heap_size_limit: 1_000, used_heap_size: 701 });
      vi.advanceTimersByTime(1_000);

      // Recolhe só a sessão sem POST no prazo; a do POST recente e a do POST em andamento seguem.
      await waitUntil(() => eventSignal.count === 2, 2_000);
      expect(await isLive(remote.url, recent!)).toBe(true);
      expect(await isLive(remote.url, working!)).toBe(true);
    } finally {
      for (const stream of streams) stream.abort();
      api.releaseAll();
      await busy.settled;
      // A varredura foi criada com o relógio falso: fecha antes de o afterEach voltar ao real.
      await remote.close();
    }
  });

  it("initialize repetido sem memória não fecha a sessão usada há pouco", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const api = capApi(keyPrincipals);
    const { remote, eventSignal } = await startCapped(api);
    const own = await openSessions(remote.url, 3, () => KEYS_A[0]!);
    await openSessions(remote.url, 1, () => KEYS_A[1]!);
    await openSessions(remote.url, 1, () => KEY_B);
    // Cada sessão da credencial recebe um POST agora.
    for (const session of own) expect(await isLive(remote.url, session)).toBe(true);
    const usedAt = Date.now();
    const heap = v8.getHeapStatistics();
    vi.spyOn(v8, "getHeapStatistics").mockReturnValue({ ...heap, heap_size_limit: 1_000, used_heap_size: 701 });

    // Fechar uma sessão não baixa o heap medido: as cinco tentativas veem o heap cheio, e nenhuma sessão cede.
    for (let attempt = 0; attempt < 5; attempt += 1) expectSessionLimit(await openSession(remote.url, KEYS_A[0]!));
    vi.setSystemTime(usedAt + 59_999);
    expectSessionLimit(await openSession(remote.url, KEYS_A[0]!));
    expect(eventSignal.count).toBe(5);

    // Um minuto sem POST nem DELETE depois, uma sessão da credencial cede a cada tentativa.
    vi.setSystemTime(usedAt + 60_000);
    expectSessionLimit(await openSession(remote.url, KEYS_A[0]!));
    expect(eventSignal.count).toBe(4);
  });

  it("cede a sessão há mais tempo sem POST nem DELETE, mesmo que o GET dela tenha aberto depois", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const start = Date.now();
    const api = capApi(keyPrincipals);
    const { remote, eventSignal } = await startCapped(api, { maxSessionsPerAccount: 2 });
    const [abandoned, used] = await openSessions(remote.url, 2, () => KEYS_A[0]!);
    const streams: SessionStream[] = [];
    try {
      // No teto da Conta: a sessão usada recebe um POST, e só depois o GET da abandonada abre.
      vi.setSystemTime(start + 10_000);
      expect(await isLive(remote.url, used!)).toBe(true);
      vi.setSystemTime(start + 20_000);
      streams.push(await openStream(remote.url, abandoned!));
      const [replacement] = await openSessions(remote.url, 1, () => KEYS_A[0]!);
      expect(eventSignal.count).toBe(2);
      expect(await isLive(remote.url, abandoned!)).toBe(false);

      // Sem memória, a mesma regra: a sessão nova recebe um POST, e depois o GET da usada no começo abre.
      vi.setSystemTime(start + 90_000);
      expect(await isLive(remote.url, replacement!)).toBe(true);
      vi.setSystemTime(start + 195_000);
      streams.push(await openStream(remote.url, used!));
      vi.setSystemTime(start + 200_000);
      const heap = v8.getHeapStatistics();
      const spy = vi.spyOn(v8, "getHeapStatistics")
        .mockReturnValue({ ...heap, heap_size_limit: 1_000, used_heap_size: 701 });
      expectSessionLimit(await openSession(remote.url, KEYS_A[0]!));
      expect(eventSignal.count).toBe(1);
      expect(await isLive(remote.url, replacement!)).toBe(true);
      spy.mockRestore();
      expect(await isLive(remote.url, used!)).toBe(false);
    } finally {
      for (const stream of streams) stream.abort();
    }
  });

  it("a sessão não é recolhida enquanto o POST dela espera a validação da credencial", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    let validation: Promise<void> | undefined;
    const api = capApi(keyPrincipals, () => validation ?? Promise.resolve());
    const { remote, eventSignal } = await startCapped(api, { sessionIdleTimeoutMs: 60_000, sessionSweepIntervalMs: 1_000 });
    // Uma sessão com o GET aberto e outra sem; chaves diferentes, para cada uma validar na API.
    const [listening, plain] = await openSessions(remote.url, 2, (i) => KEYS_A[i]!);
    const streams = [await openStream(remote.url, listening!)];
    let release = () => {};
    try {
      // Passado o prazo, o POST seguinte de cada uma valida a credencial de novo na API.
      vi.setSystemTime(Date.now() + 61_000);
      validation = new Promise<void>((resolve) => {
        release = resolve;
      });
      const calls = meCalls(api);
      const pending = [listening!, plain!].map((session) => mcpPost(remote.url, session.token, LIST_TOOLS, session.session));
      await waitUntil(() => meCalls(api) === calls + 2, 2_000);

      // A varredura passa, sem memória, enquanto as validações esperam.
      const heap = v8.getHeapStatistics();
      vi.spyOn(v8, "getHeapStatistics").mockReturnValue({ ...heap, heap_size_limit: 1_000, used_heap_size: 701 });
      vi.advanceTimersByTime(2_000);
      expect(eventSignal.count).toBe(2);

      release();
      for (const [index, session] of [listening!, plain!].entries()) {
        const response = await pending[index]!;
        await response.text();
        expect(response.status).toBe(200);
        expect(response.headers.get("mcp-session-id")).toBe(session.session);
      }
    } finally {
      validation = undefined;
      release();
      for (const stream of streams) stream.abort();
      // A varredura foi criada com o relógio falso: fecha antes de o afterEach voltar ao real.
      await remote.close();
    }
  });

  it("o POST com corpo inválido não deixa a sessão contada como em andamento", async () => {
    const api = capApi(keyPrincipals);
    const { remote, eventSignal } = await startCapped(api, { maxSessionsPerAccount: 1 });
    const [open] = await openSessions(remote.url, 1, () => KEYS_A[0]!);
    const invalid = await fetch(remote.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${open!.token}`,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "Mcp-Session-Id": open!.session,
      },
      body: "isto-nao-e-json",
    });
    expect(invalid.status).toBe(500);
    // O erro interno sai sem stack nem o texto da exceção.
    expect(await invalid.json()).toEqual({
      jsonrpc: "2.0",
      error: { code: -32603, message: "Erro interno do servidor MCP." },
      id: null,
    });

    // O pedido terminou com erro: a sessão volta a poder ceder a vaga da Conta.
    expect((await openSession(remote.url, KEYS_A[1]!)).status).toBe(200);
    expect(eventSignal.count).toBe(1);
    expect(await isLive(remote.url, open!)).toBe(false);
  });

  it("o POST abandonado antes do fim do corpo não chega à API nem deixa a sessão contada como em andamento", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    let validation: Promise<void> | undefined;
    const api = capApi(keyPrincipals, () => validation ?? Promise.resolve());
    const { remote, eventSignal } = await startCapped(api, { maxSessionsPerAccount: 1 });
    const [open] = await openSessions(remote.url, 1, () => KEYS_A[0]!);
    let release = () => {};
    try {
      // Passado o prazo, o POST seguinte valida a credencial de novo na API, e o
      // cliente desiste nessa espera, antes de o servidor começar a ler o corpo.
      vi.setSystemTime(Date.now() + 61_000);
      validation = new Promise<void>((resolve) => {
        release = resolve;
      });
      const calls = meCalls(api);
      const abandoned = partialPost(remote.url, open!, JSON.stringify(CALL_LIST_CONTACTS));
      await waitUntil(() => meCalls(api) === calls + 1, 2_000);
      await new Promise((resolve) => abandoned.once("close", resolve).destroy());
      // Outra conexão atendida depois: o servidor já viu a primeira fechar.
      expect((await fetch(new URL("/healthz", remote.url))).status).toBe(200);
      validation = undefined;
      release();

      // O pedido terminou com erro: a sessão volta a poder ceder a vaga da Conta.
      expect((await openSession(remote.url, KEYS_A[1]!)).status).toBe(200);
      expect(eventSignal.count).toBe(1);
      expect(await isLive(remote.url, open!)).toBe(false);
      expect(api.fetch.mock.calls.some(([input]) => new URL(String(input)).pathname === "/v1/contacts")).toBe(false);
    } finally {
      validation = undefined;
      release();
      await remote.close();
    }
  });

  it("o POST abandonado depois de mandar um JSON completo, antes do tamanho declarado, não é atendido", async () => {
    const api = capApi(keyPrincipals);
    const { remote } = await startCapped(api);
    const [open] = await openSessions(remote.url, 1, () => KEYS_A[0]!);
    const abandoned = partialPost(remote.url, open!, JSON.stringify(CALL_LIST_CONTACTS));
    // Outra conexão atendida depois: o servidor já leu o que a primeira mandou.
    expect((await fetch(new URL("/healthz", remote.url))).status).toBe(200);
    await new Promise((resolve) => abandoned.once("close", resolve).destroy());
    expect((await fetch(new URL("/healthz", remote.url))).status).toBe(200);

    expect(api.fetch.mock.calls.some(([input]) => new URL(String(input)).pathname === "/v1/contacts")).toBe(false);
    expect(await isLive(remote.url, open!)).toBe(true);
  });

  it("a credencial recusada na sessão OAuth não renova o prazo dela", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const start = Date.now();
    const oauthIdentity: ApiIdentity = {
      auth_type: "oauth", account_id: ACCOUNT_A, environment: "live",
      scopes: ["contacts:read"],
      user_id: "user-a", client_id: "client-a", grant_id: "grant-a",
      allowed_routes: ["GET /v1/me", "GET /v1/contacts"],
    };
    const api = capApi(new Map([["oauth-sessao", oauthIdentity]]));
    const { remote } = await startCapped(api, {
      oauthResourceUrl: "https://mcp.example.test/mcp",
      oauthIssuerUrl: "https://app.example.test",
    });
    const [open] = await openSessions(remote.url, 1, () => "oauth-sessao");
    const heap = v8.getHeapStatistics();
    const spy = vi.spyOn(v8, "getHeapStatistics")
      .mockReturnValue({ ...heap, heap_size_limit: 1_000, used_heap_size: 701 });

    // O POST aceito 1 s antes mantém a sessão: ela não cede.
    vi.setSystemTime(start + 60_000);
    expect(await isLive(remote.url, open!)).toBe(true);
    vi.setSystemTime(start + 61_000);
    expectSessionLimit(await openSession(remote.url, "oauth-sessao"));
    // Este POST aceito também renova o prazo, agora.
    expect(await isLive(remote.url, open!)).toBe(true);

    // 61 s depois do último uso, um POST com uma credencial que a API recusa não renova o prazo.
    vi.setSystemTime(start + 122_000);
    const refused = await mcpPost(remote.url, "bz_live_recusada", LIST_TOOLS, open!.session);
    await refused.text();
    expect(refused.status).toBe(401);
    expectSessionLimit(await openSession(remote.url, "oauth-sessao"));
    spy.mockRestore();
    expect(await isLive(remote.url, open!)).toBe(false);
  });

  it("sem memória para montar a sessão nova, nenhuma sessão fecha para dar vaga a ela", async () => {
    const keys = ["bz_live_vaga_1", "bz_live_vaga_2", "bz_live_vaga_3", "bz_live_vaga_4"];
    let together: (() => Promise<void>) | undefined;
    const api = capApi(
      new Map(keys.map((key) => [key, keyIdentity(ACCOUNT_A)])),
      () => together?.() ?? Promise.resolve(),
    );
    const { remote, eventSignal } = await startCapped(api, { maxSessionsPerAccount: 2 });
    const [, second] = await openSessions(remote.url, 2, (i) => keys[i]!);
    // Cada servidor montado daqui em diante soma 10% ao heap, e a sessão fechada não devolve
    // nada: o lixo dela ainda não foi coletado.
    const built = eventSignal.subscriptions;
    const heap = v8.getHeapStatistics();
    vi.spyOn(v8, "getHeapStatistics").mockImplementation(() => ({
      ...heap, heap_size_limit: 1_000, used_heap_size: 650 + 100 * (eventSignal.subscriptions - built),
    }));
    // As duas chaves sem sessão pedem juntas, na Conta cheia.
    together = arriveTogether(2);

    const results = await Promise.all([openSession(remote.url, keys[2]!), openSession(remote.url, keys[3]!)]);

    // Uma monta no lugar da sessão mais antiga; a outra é recusada pela memória sem fechar a segunda.
    expect(results.filter((result) => result.status === 200)).toHaveLength(1);
    for (const refused of results.filter((result) => result.status !== 200)) expectSessionLimit(refused);
    expect(eventSignal.count).toBe(2);
    expect(await isLive(remote.url, second!)).toBe(true);
  });

  it("o atendimento avulso de quem desistiu durante a autenticação não deixa servidor montado", async () => {
    const abort = new AbortController();
    const api = capApi(keyPrincipals, async () => {
      abort.abort();
      // Dá tempo de o servidor ver a conexão fechada antes de a autenticação terminar.
      await new Promise((resolve) => setTimeout(resolve, 100));
    });
    const { remote, eventSignal } = await startCapped(api);

    await expect(fetch(remote.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${KEYS_A[0]}`,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "Mcp-Session-Id": "00000000-0000-4000-8000-000000000000",
      },
      body: JSON.stringify(LIST_TOOLS),
      signal: abort.signal,
    })).rejects.toThrow();

    // O servidor avulso chega a ser montado e é fechado logo depois.
    await waitUntil(() => eventSignal.peak === 1 && eventSignal.count === 0, 2_000);
  });

  it("com o heap acima de 70% do limite, a sessão nova é recusada e as abertas seguem", async () => {
    const api = capApi(keyPrincipals);
    const { remote } = await startCapped(api);
    const [open] = await openSessions(remote.url, 1, () => KEYS_A[0]!);
    const heap = v8.getHeapStatistics();
    const spy = vi.spyOn(v8, "getHeapStatistics")
      .mockReturnValue({ ...heap, heap_size_limit: 1_000, used_heap_size: 701 });

    expectSessionLimit(await openSession(remote.url, KEYS_A[1]!));
    expectSessionLimit(await openSession(remote.url, KEY_B));
    // O atendimento avulso de sessão desconhecida também monta o catálogo inteiro.
    const orphan = await mcpPost(remote.url, KEYS_A[1]!, LIST_TOOLS, "00000000-0000-4000-8000-000000000000");
    expectSessionLimit({ status: orphan.status, payload: await orphan.json(), retryAfter: orphan.headers.get("retry-after") });

    const call = await callTool(remote.url, open!.token, open!.session);
    expect(call.status).toBe(200);
    expect(await call.text()).toContain('"result"');

    spy.mockReturnValue({ ...heap, heap_size_limit: 1_000, used_heap_size: 700 });
    expect((await openSession(remote.url, KEYS_A[1]!)).status).toBe(200);
  });

  it("numa rajada, cada montagem vê no heap a memória das montagens anteriores", async () => {
    const keys = Array.from({ length: 10 }, (_, i) => `bz_live_rajada_${i}`);
    // Contas diferentes, para o teto da Conta não entrar; as dez autenticam juntas.
    const api = capApi(new Map(keys.map((key, i) => [key, keyIdentity(`conta-rajada-${i}`)])), arriveTogether(keys.length));
    // Com as telas, como no remoto, o `buildServer` espera os recursos delas antes de registrar as tools.
    const { remote, eventSignal } = await startCapped(api, { uiEnabled: true });
    // Cada servidor montado assina o sinal; o heap simulado sobe 5% a cada um.
    const heap = v8.getHeapStatistics();
    vi.spyOn(v8, "getHeapStatistics").mockImplementation(() => ({
      ...heap, heap_size_limit: 1_000, used_heap_size: 600 + 50 * eventSignal.count,
    }));

    const results = await Promise.all(keys.map((key) => openSession(remote.url, key)));

    // 60%, 65% e 70% montam; a partir de 75%, recusa.
    expect(results.filter((result) => result.status === 200)).toHaveLength(3);
    for (const refused of results.filter((result) => result.status !== 200)) expectSessionLimit(refused);
    expect(eventSignal.count).toBe(3);
  });

  it("o percentual do heap é configurável", async () => {
    const api = capApi(keyPrincipals);
    const { remote } = await startCapped(api, { maxHeapPercent: 50 });
    const heap = v8.getHeapStatistics();
    vi.spyOn(v8, "getHeapStatistics").mockReturnValue({ ...heap, heap_size_limit: 1_000, used_heap_size: 501 });
    expectSessionLimit(await openSession(remote.url, KEYS_A[0]!));
  });
});

const LIST_TOOLS = { jsonrpc: "2.0", id: 3, method: "tools/list" };
const INITIALIZE = {
  jsonrpc: "2.0", id: 1, method: "initialize",
  params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "teto", version: "1" } },
};

class CountingEventSignal implements EventSignalSource {
  private readonly listeners = new Set<() => void>();
  private maxListeners = 0;
  private totalSubscriptions = 0;

  subscribe(listener: () => void): () => void {
    this.totalSubscriptions += 1;
    this.listeners.add(listener);
    this.maxListeners = Math.max(this.maxListeners, this.listeners.size);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Cada sessão (ou atendimento avulso) assina o sinal enquanto está viva. */
  get count(): number {
    return this.listeners.size;
  }

  /** O maior número de servidores vivos ao mesmo tempo. */
  get peak(): number {
    return this.maxListeners;
  }

  /** Quantos servidores assinaram o sinal até agora, contando os que já fecharam. */
  get subscriptions(): number {
    return this.totalSubscriptions;
  }
}

type CapApi = ReturnType<typeof capApi>;
type OpenedSession = { token: string; session: string };

/** Desfecho forçado do `/v1/me` para um token: status de erro da API ou falha de rede. */
type ApiOutcome = number | "network";

/**
 * API dublê: `/me` devolve a identidade do token (ou o desfecho forçado em
 * `outcomes`); `/contacts` espera enquanto o token está segurado.
 */
function capApi(
  principals: ReadonlyMap<string, ApiIdentity>,
  beforeMe?: () => Promise<void>,
  outcomes?: ReadonlyMap<string, ApiOutcome>,
) {
  const held = new Map<string, { promise: Promise<void>; release: () => void }>();
  let contactsInFlight = 0;
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const token = new Headers(init?.headers).get("Authorization")?.replace(/^Bearer /, "") ?? "";
    const path = new URL(String(input)).pathname;
    if (path === "/v1/me") {
      await beforeMe?.();
      const outcome = outcomes?.get(token);
      if (outcome === "network") throw new TypeError("fetch failed");
      if (outcome !== undefined) {
        return Response.json({ error: { code: "falha", message: "Falha da API." } }, { status: outcome });
      }
    }
    const principal = principals.get(token);
    if (!principal) {
      return Response.json({ error: { code: "unauthorized", message: "Chave inválida." } }, { status: 401 });
    }
    if (path === "/v1/me") return Response.json({ data: principal });
    if (path === "/v1/contacts") {
      contactsInFlight += 1;
      try {
        await held.get(token)?.promise;
      } finally {
        contactsInFlight -= 1;
      }
      return Response.json({ data: [], paging: { cursors: { before: null, after: null }, next: null, previous: null } });
    }
    return Response.json({ data: [], paging: { cursor: "0", next: null, has_more: false } });
  });
  return {
    fetch,
    get contactsInFlight() {
      return contactsInFlight;
    },
    hold(token: string) {
      if (held.has(token)) return;
      let release!: () => void;
      const promise = new Promise<void>((resolve) => {
        release = resolve;
      });
      held.set(token, { promise, release });
    },
    release(token: string) {
      held.get(token)?.release();
      held.delete(token);
    },
    releaseAll() {
      for (const token of [...held.keys()]) this.release(token);
    },
  };
}

async function startCapped(api: CapApi, options: Partial<StreamableHttpServerOptions> = {}) {
  const eventSignal = new CountingEventSignal();
  const remote = await startStreamableHttpServer({
    baseUrl: "https://api.test/v1",
    eventSignal,
    fetch: api.fetch,
    host: "127.0.0.1",
    port: 0,
    ...options,
  });
  openServers.push(remote);
  return { remote, eventSignal };
}

function mcpPost(url: URL, token: string, body: unknown, session?: string): Promise<Response> {
  return fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      ...(session ? { "Mcp-Session-Id": session } : {}),
    },
    body: JSON.stringify(body),
  });
}

/** Segura cada `/me` até `count` pedidos chegarem: assim todos autenticam juntos. */
function arriveTogether(count: number): () => Promise<void> {
  let arrived = 0;
  let releaseAll!: () => void;
  const barrier = new Promise<void>((resolve) => {
    releaseAll = resolve;
  });
  return async () => {
    arrived += 1;
    if (arrived === count) releaseAll();
    await barrier;
  };
}

const CLOUDFLARE_PROXY = "173.245.48.10";

/**
 * `initialize` vindo do cliente `ip`. Sem proxy confiável, o `Fly-Client-IP`
 * identifica o cliente; `viaProxy` manda o pedido pelo proxy confiável, com o
 * cliente no `CF-Connecting-IP`.
 */
function postFrom(url: URL, ip: string, token?: string, viaProxy = false): Promise<Response> {
  return fetch(url, {
    method: "POST",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      ...(viaProxy ? { "fly-client-ip": CLOUDFLARE_PROXY, "cf-connecting-ip": ip } : { "fly-client-ip": ip }),
    },
    body: JSON.stringify(INITIALIZE),
  });
}

async function statusFrom(url: URL, ip: string, token?: string, viaProxy = false): Promise<number> {
  const response = await postFrom(url, ip, token, viaProxy);
  await response.text();
  return response.status;
}

function meCalls(api: CapApi): number {
  return api.fetch.mock.calls.filter(([input]) => new URL(String(input)).pathname === "/v1/me").length;
}

async function expectRequestLimit(response: Response): Promise<void> {
  const payload = await response.json();
  expect(response.status).toBe(429);
  expect(response.headers.get("retry-after")).toBe("60");
  expect(jsonRpcMessage(payload)).toBe("Limite de requisições MCP atingido.");
}

async function expectIntrospectionLimit(response: Response): Promise<void> {
  const payload = await response.json();
  expect(response.status).toBe(429);
  expect(response.headers.get("retry-after")).toBe("60");
  expect(jsonRpcMessage(payload)).toBe("Limite de introspecção atingido.");
}

async function postInitialize(url: URL, token: string) {
  const response = await mcpPost(url, token, INITIALIZE);
  const text = await response.text();
  return {
    status: response.status,
    session: response.headers.get("mcp-session-id"),
    payload: response.status === 200 ? undefined : (JSON.parse(text) as unknown),
    retryAfter: response.headers.get("retry-after"),
  };
}

async function openSession(url: URL, token: string) {
  const result = await postInitialize(url, token);
  if (result.status === 200 && result.session) {
    await (await mcpPost(url, token, { jsonrpc: "2.0", method: "notifications/initialized" }, result.session)).text();
  }
  return result;
}

async function openSessions(url: URL, count: number, tokenFor: (index: number) => string): Promise<OpenedSession[]> {
  const opened: OpenedSession[] = [];
  for (let index = 0; index < count; index += 1) {
    const token = tokenFor(index);
    const result = await openSession(url, token);
    expect(result.status).toBe(200);
    opened.push({ token, session: result.session! });
  }
  return opened;
}

/** Sessão viva responde com o próprio id; a que cedeu a vaga é atendida avulsa, sem id. */
async function isLive(url: URL, { token, session }: OpenedSession): Promise<boolean> {
  const response = await mcpPost(url, token, LIST_TOOLS, session);
  await response.text();
  expect(response.status).toBe(200);
  return response.headers.get("mcp-session-id") === session;
}

const CALL_LIST_CONTACTS = {
  jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "list_contacts", arguments: {} },
};

/** `POST` que declara mais bytes do que manda: o corpo fica incompleto até o `destroy`. */
function partialPost(url: URL, { token, session }: OpenedSession, body: string) {
  const request = httpRequest(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "Content-Length": String(Buffer.byteLength(body) + 100),
      "Mcp-Session-Id": session,
    },
  });
  request.on("error", () => {});
  request.write(body);
  return request;
}

function callTool(url: URL, token: string, session: string): Promise<Response> {
  return mcpPost(url, token, {
    jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "list_contacts", arguments: {} },
  }, session);
}

/** O GET/SSE aberto pelo teste: `abort` o fecha, e `open` diz se o servidor ainda o mantém. */
interface SessionStream {
  abort(): void;
  readonly open: boolean;
}

/** Abre o GET/SSE da sessão e o segura aberto até o `abort`. */
async function openStream(url: URL, { token, session }: OpenedSession): Promise<SessionStream> {
  const abort = new AbortController();
  const response = await fetch(url, {
    method: "GET",
    headers: { Authorization: `Bearer ${token}`, Accept: "text/event-stream", "Mcp-Session-Id": session },
    signal: abort.signal,
  });
  expect(response.status).toBe(200);
  return held(abort, response);
}

/**
 * Fecha o GET/SSE da sessão e abre outro, como o host que reconecta o stream.
 * Enquanto o servidor não vê o anterior fechado, o novo recebe 409.
 */
async function reopenStream(url: URL, opened: OpenedSession, previous: SessionStream): Promise<SessionStream> {
  previous.abort();
  const deadline = performance.now() + 2_000;
  for (;;) {
    const abort = new AbortController();
    const response = await fetch(url, {
      method: "GET",
      headers: { Authorization: `Bearer ${opened.token}`, Accept: "text/event-stream", "Mcp-Session-Id": opened.session },
      signal: abort.signal,
    });
    if (response.status === 200) return held(abort, response);
    await response.body?.cancel();
    expect(response.status).toBe(409);
    if (performance.now() >= deadline) throw new Error("o GET anterior não fechou");
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

/** Sem quem leia o corpo, o coletor de lixo fecha o GET no meio do teste (`holdStream`). */
function held(abort: AbortController, response: Response): SessionStream {
  const stream = holdStream(response);
  return {
    abort: () => abort.abort(),
    get open() {
      return stream.open;
    },
  };
}

/** Deixa cada sessão com um POST em andamento: assim nenhuma pode ceder a vaga. */
async function holdBusy(
  api: CapApi,
  url: URL,
  sessions: readonly OpenedSession[],
): Promise<{ settled: Promise<unknown> }> {
  for (const { token } of sessions) api.hold(token);
  const inFlight = api.contactsInFlight;
  const settled = Promise.allSettled(sessions.map(({ token, session }) =>
    callTool(url, token, session).then((response) => response.text())));
  await waitUntil(() => api.contactsInFlight === inFlight + sessions.length, 2_000);
  // Num objeto: uma função async que devolve a promise esperaria as chamadas seguradas.
  return { settled };
}

function expectSessionLimit(result: { status: number; payload: unknown; retryAfter: string | null }): void {
  expect(result.status).toBe(429);
  expect(jsonRpcCode(result.payload)).toBe(-32000);
  expect(jsonRpcMessage(result.payload)).toBe("Limite de sessões MCP atingido.");
  expect(result.retryAfter).toBeNull();
}

async function sweepUntil(predicate: () => boolean, sweepIntervalMs: number, timeoutMs: number): Promise<void> {
  const deadline = performance.now() + timeoutMs;
  while (!predicate()) {
    if (performance.now() >= deadline) throw new Error("condição não atingida");
    await new Promise((resolve) => setTimeout(resolve, sweepIntervalMs));
    vi.advanceTimersByTime(sweepIntervalMs);
  }
}

function jsonRpcCode(payload: unknown): number | undefined {
  if (!payload || typeof payload !== "object" || !("error" in payload)) return undefined;
  const error = (payload as { error?: { code?: unknown } }).error;
  return typeof error?.code === "number" ? error.code : undefined;
}

function jsonRpcMessage(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object" || !("error" in payload)) return undefined;
  const error = (payload as { error?: { message?: unknown } }).error;
  return typeof error?.message === "string" ? error.message : undefined;
}

async function rawHttp(
  url: URL,
  init: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    setHost?: boolean;
  } = {},
): Promise<{
  status: number;
  body: string;
  json: unknown;
  headers: IncomingHttpHeaders;
}> {
  return new Promise((resolve, reject) => {
    const options: RequestOptions = {
      method: init.method ?? "GET",
      headers: init.headers,
    };
    if (init.setHost === false) options.setHost = false;
    const req = httpRequest(url, options, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk) => {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      });
      res.on("end", () => {
        const body = Buffer.concat(chunks).toString("utf8");
        let json: unknown = null;
        try {
          json = JSON.parse(body);
        } catch {
          json = null;
        }
        resolve({
          status: res.statusCode ?? 0,
          body,
          json,
          headers: res.headers,
        });
      });
    });
    req.on("error", reject);
    if (init.body !== undefined) req.write(init.body);
    req.end();
  });
}

describe('OpenAI domain challenge',()=>{
  const challenge=(url:URL)=>new URL('/.well-known/openai-apps-challenge',url);
  it('serves the exact token without auth, with no-store and empty HEAD',async()=>{
    vi.stubEnv('OPENAI_APPS_CHALLENGE','literal-token\nwith-utf8-é');const server=await startRemote();
    const get=await rawHttp(challenge(server.url));expect(get.status).toBe(200);expect(get.body).toBe('literal-token\nwith-utf8-é');expect(get.headers['content-type']).toBe('text/plain; charset=utf-8');expect(get.headers['cache-control']).toBe('no-store');
    const head=await rawHttp(challenge(server.url),{method:'HEAD'});expect(head.status).toBe(200);expect(head.body).toBe('');expect(head.headers['content-length']).toBe(String(Buffer.byteLength(get.body)));
    expect((await rawHttp(challenge(server.url),{method:'POST'})).status).toBe(404);
  });
  it.each([undefined,''])('returns 404 when token is absent or empty',async token=>{
    vi.stubEnv('OPENAI_APPS_CHALLENGE',token);const server=await startRemote();const result=await rawHttp(challenge(server.url));expect(result.status).toBe(404);expect(result.body).toBe('');expect(result.headers['cache-control']).toBe('no-store');expect((await rawHttp(challenge(server.url),{method:'HEAD'})).status).toBe(404);
  });
  it('preserves allowed host, origin, proxy and rate-limit guards',async()=>{
    vi.stubEnv('OPENAI_APPS_CHALLENGE','never-log-me');const server=await startRemote({rateLimitPerClientPerMinute:1});
    expect((await rawHttp(challenge(server.url),{headers:{host:'attacker.example'}})).status).toBe(403);
    const originServer=await startRemote();expect((await rawHttp(challenge(originServer.url),{headers:{origin:'https://attacker.example'}})).status).toBe(403);
    const proxy=await startRemote({trustedProxyCidrs:['203.0.113.0/24']});expect((await rawHttp(challenge(proxy.url))).status).toBe(403);
    const limited=await startRemote({rateLimitPerClientPerMinute:1});expect((await rawHttp(challenge(limited.url))).status).toBe(200);expect((await rawHttp(challenge(limited.url))).status).toBe(429);
  });
});
