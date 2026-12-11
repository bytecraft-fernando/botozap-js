/**
 * Toda falha de uma chamada sai como `BotoZapError` (item 4 da #423 e
 * COMPATIBILITY.md): rede no meio da leitura do corpo, cancelamento antes e
 * depois dos headers, provider de `accessToken`, validação local e corpo que
 * não vira JSON. Opção inválida no construtor (como `baseUrl`) lança `Error`
 * comum, na criação do cliente.
 *
 * As duas falhas de leitura do corpo usam um servidor HTTP de verdade e o
 * `fetch` do Node: é o caminho em que o erro escapava cru (`TypeError:
 * terminated` e `AbortError`).
 */
import { createServer, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AI_OPERATIONS, BotoZap, BotoZapError } from "../src/index.js";

const API_KEY = "bz_sandbox_falhas";

let server: Server | undefined;

afterEach(async () => {
  await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));
  server = undefined;
});

/** Servidor que manda os headers e metade do corpo, e depois faz `then`. */
async function halfBodyServer(then: (res: ServerResponse) => void): Promise<string> {
  server = createServer((_req, res) => {
    res.writeHead(200, { "content-type": "application/json", "content-length": "1000" });
    res.flushHeaders();
    res.write('{"data":{"id":"');
    then(res);
  });
  await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
  return `http://127.0.0.1:${(server!.address() as AddressInfo).port}/v1`;
}

async function failure(promise: Promise<unknown>): Promise<BotoZapError> {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(BotoZapError);
  return error as BotoZapError;
}

function okFetch() {
  return vi.fn(async () => Response.json({ data: { id: "c1" } }));
}

describe("leitura do corpo", () => {
  it("queda de conexão no meio do corpo sai como network_error, status 0", async () => {
    // Só derruba depois que os headers chegaram: antes disso o fetch rejeita, outro caminho.
    const baseUrl = await halfBodyServer((res) => setTimeout(() => res.socket?.destroy(), 50));
    const boto = new BotoZap({ apiKey: API_KEY, baseUrl });

    const error = await failure(boto.contacts.get("c1"));

    expect(error).toMatchObject({ code: "network_error", status: 0 });
  });

  it("cancelamento depois dos headers sai como aborted, status 0", async () => {
    const controller = new AbortController();
    // Os headers e o começo do corpo já chegaram; o resto nunca chega.
    const baseUrl = await halfBodyServer(() => setTimeout(() => controller.abort(), 50));
    const boto = new BotoZap({ apiKey: API_KEY, baseUrl });

    const error = await failure(boto.events.list({ signal: controller.signal }));

    expect(error).toMatchObject({ code: "aborted", status: 0 });
  });
});

describe("prazo do signal", () => {
  /** Servidor que recebe a requisição e nunca responde. */
  async function silentServer(): Promise<string> {
    server = createServer(() => {});
    await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
    return `http://127.0.0.1:${(server!.address() as AddressInfo).port}/v1`;
  }

  afterEach(() => server?.closeAllConnections());

  it("AbortSignal.timeout vencido antes dos headers sai como timeout, não aborted", async () => {
    const boto = new BotoZap({ apiKey: API_KEY, baseUrl: await silentServer() });

    const error = await failure(boto.events.list({ signal: AbortSignal.timeout(50) }));

    expect(error).toMatchObject({ code: "timeout", status: 0 });
    expect(error.message).toContain("TimeoutError");
  });

  it("prazo vencido no meio do corpo também é timeout", async () => {
    const baseUrl = await halfBodyServer(() => {});
    const boto = new BotoZap({ apiKey: API_KEY, baseUrl });

    const error = await failure(boto.events.list({ signal: AbortSignal.timeout(100) }));

    expect(error).toMatchObject({ code: "timeout", status: 0 });
  });

  it("AbortSignal.any: quem cancelou primeiro decide o código", async () => {
    const baseUrl = await silentServer();
    const boto = new BotoZap({ apiKey: API_KEY, baseUrl });
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 20);

    const error = await failure(
      boto.events.list({ signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5_000)]) }),
    );

    expect(error).toMatchObject({ code: "aborted", status: 0 });
  });

  it("motivo próprio do abort vai na mensagem do aborted", async () => {
    const controller = new AbortController();
    const fetch = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      controller.abort(new Error("assinatura encerrada"));
      init?.signal?.throwIfAborted();
      return Response.json({});
    });
    const boto = new BotoZap({ apiKey: API_KEY, fetch });

    const error = await failure(boto.events.list({ signal: controller.signal }));

    expect(error).toMatchObject({ code: "aborted", status: 0 });
    expect(error.message).toContain("assinatura encerrada");
  });
});

describe("cancelamento antes da resposta", () => {
  it("signal abortado antes dos headers é aborted, não network_error", async () => {
    const controller = new AbortController();
    const fetch = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      controller.abort();
      init?.signal?.throwIfAborted();
      return Response.json({ data: [], paging: { cursor: "0", next: null, has_more: false } });
    });
    const boto = new BotoZap({ apiKey: API_KEY, fetch });

    const error = await failure(boto.events.list({ signal: controller.signal }));

    expect(error).toMatchObject({ code: "aborted", status: 0 });
  });

  it("falha de rede com signal que não abortou continua network_error", async () => {
    const controller = new AbortController();
    const fetch = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    const boto = new BotoZap({ apiKey: API_KEY, fetch });

    const error = await failure(boto.events.list({ signal: controller.signal }));

    expect(error).toMatchObject({ code: "network_error", status: 0 });
    expect(error.message).toContain("fetch failed");
  });
});

describe("provider de accessToken", () => {
  it("o erro do provider sai como access_token_error, sem chamar a API", async () => {
    const fetch = okFetch();
    const boto = new BotoZap({
      accessToken: async () => {
        throw new Error("refresh recusado");
      },
      fetch,
    });

    const error = await failure(boto.contacts.get("c1"));

    expect(error).toMatchObject({ code: "access_token_error", status: 0 });
    expect(error.message).toContain("refresh recusado");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("provider síncrono que lança também vira BotoZapError", async () => {
    const boto = new BotoZap({
      accessToken: () => {
        throw new Error("sem sessão");
      },
      fetch: okFetch(),
    });

    await expect(boto.contacts.get("c1")).rejects.toMatchObject({ code: "access_token_error" });
  });

  it("token vazio devolvido pelo provider continua invalid_credential", async () => {
    const boto = new BotoZap({ accessToken: async () => "", fetch: okFetch() });

    await expect(boto.contacts.get("c1")).rejects.toMatchObject({ code: "invalid_credential", status: 401 });
  });
});

describe("validação local", () => {
  it("sendMedia sem link nem file_id é invalid_request, status 0, sem chamar a API", async () => {
    const fetch = okFetch();
    const boto = new BotoZap({ apiKey: API_KEY, fetch });

    const error = await failure(boto.messages.sendMedia({ to: "+5500000000001", type: "image" }));

    expect(error).toMatchObject({ code: "invalid_request", status: 0 });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("IA sem campo obrigatório do caminho rejeita a promessa, sem lançar na hora", async () => {
    const fetch = okFetch();
    const boto = new BotoZap({ apiKey: API_KEY, fetch });

    const pending = boto.ai.agents.get({ customer_id: "c1", id: "" });

    await expect(pending).rejects.toMatchObject({ code: "invalid_request", status: 0 });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("ai.invoke de operação desconhecida rejeita com invalid_request", async () => {
    const boto = new BotoZap({ apiKey: API_KEY, fetch: okFetch() });

    await expect(boto.ai.invoke("agents", "nao_existe", {})).rejects.toMatchObject({
      code: "invalid_request",
      status: 0,
      message: expect.stringContaining("agents.nao_existe"),
    });
  });

  it("corpo que não vira JSON é invalid_request, status 0", async () => {
    const fetch = okFetch();
    const boto = new BotoZap({ apiKey: API_KEY, fetch });

    const error = await failure(boto.request("POST", "/contacts", { body: { total: 1n } }));

    expect(error).toMatchObject({ code: "invalid_request", status: 0 });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("arquivo que não se deixa ler no upload da IA é invalid_request, sem chamar a API", async () => {
    class UnreadableBlob extends Blob {
      override arrayBuffer(): Promise<ArrayBuffer> {
        return Promise.reject(new DOMException("o arquivo mudou no disco", "NotReadableError"));
      }
    }
    const fetch = okFetch();
    const boto = new BotoZap({ apiKey: API_KEY, fetch });

    const error = await failure(
      boto.ai.files.upload({
        customer_id: "c1",
        file: new UnreadableBlob(["conteúdo"]),
        file_name: "foto.png",
        name: "Foto",
        description: "Foto do produto",
      }),
    );

    expect(error).toMatchObject({ code: "invalid_request", status: 0 });
    expect(error.message).toContain("o arquivo mudou no disco");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("putArtifact com URL que não é URL é invalid_upload_url", async () => {
    const boto = new BotoZap({ apiKey: API_KEY, fetch: okFetch() });

    await expect(boto.putArtifact("não é url", "image/png", new Blob(["x"]))).rejects.toMatchObject({
      code: "invalid_upload_url",
      status: 0,
    });
  });

  it("toda operação nomeada de client.ai existe na tabela, então nenhuma lança na chamada", () => {
    const source = readFileSync(new URL("../src/resources/ai/index.ts", import.meta.url), "utf8");
    const named = [...source.matchAll(/named\(\s*"(\w+)",\s*"(\w+)"\s*\)/g)].map((m) => `${m[1]}.${m[2]}`);
    const declared = new Set(AI_OPERATIONS.map((op) => `${op.group}.${op.name}`));

    expect(named.length).toBeGreaterThan(0);
    expect(named.filter((op) => !declared.has(op))).toEqual([]);
  });
});

describe("baseUrl", () => {
  it.each(["botozap.com.br/api/v1", "ftp://botozap.com.br/api/v1", "", "https://"])(
    "baseUrl inválida (%j) lança Error na criação do cliente",
    (baseUrl) => {
      expect(() => new BotoZap({ apiKey: API_KEY, baseUrl, fetch: okFetch() })).toThrow(/baseUrl inválida/);
    },
  );

  it("baseUrl válida, com ou sem barra no fim, chama a mesma rota", async () => {
    for (const baseUrl of ["http://127.0.0.1:3000/v1", "http://127.0.0.1:3000/v1/"]) {
      const fetch = okFetch();
      await new BotoZap({ apiKey: API_KEY, baseUrl, fetch }).contacts.get("c1");
      expect(fetch.mock.calls[0]?.[0]).toBe("http://127.0.0.1:3000/v1/contacts/c1");
    }
  });
});
