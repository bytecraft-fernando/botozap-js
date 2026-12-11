// Contratos de runtime do @botozap/sdk, conferidos no pacote instalado do tarball.
// O `scripts/consumidores-sdk.sh` copia este arquivo para os consumidores
// esm-nodenext e cjs-node16, compila com cada TypeScript do gate e executa o JS
// gerado. No ESM o Node carrega `dist/index.js`, e no CJS, `dist/index.cjs`: o
// gate diz qual em BOTOZAP_SDK_DIST, e o primeiro contrato confere que foi esse.
//
// Todo cliente recebe um `fetch` falso, e o global é trocado por um que recusa:
// nada vai à rede. Os contratos são os do COMPATIBILITY.md para o SDK em runtime:
// o `BotoZapError` e os campos `code`, `status`, `headers`, `outcome`, `retry` e
// `metaCode`, o item desembrulhado de `{ data }`, as listas por cursor e por
// página, o recibo direto do envio, `client.request` e as falhas sem resposta
// HTTP (rede, cancelamento, prazo, resposta fora do formato, credencial inválida
// e provider de `accessToken`).
//
// Algumas asserções conferem também detalhes do SDK que a política não promete.
// Uma minor pode mudá-los, e o contrato aqui muda junto, sem que seja quebra:
//   - o arquivo que o Node carrega (`dist/index.js` ou `dist/index.cjs`): a
//     política promete a entrada pelo `import` e pelo `require`, não o caminho;
//   - a URL base exata e o pedido HTTP (caminho, método e corpo): é o protocolo
//     entre o SDK e a API, que a matriz do core confere contra os handlers;
//   - `erro.name`, o `status: 0` do `malformed_response` e a recusa local como
//     promessa rejeitada, que o JSDoc do SDK descreve e a política não.
import { deepStrictEqual, ok, strictEqual } from "node:assert";
import { BotoZap, BotoZapError } from "@botozap/sdk";

// O primeiro contrato lê o arquivo do SDK na pilha de um erro. Com
// `--enable-source-maps` no `NODE_OPTIONS`, o Node trocaria o `dist` pelo `src`
// dos `.map` que vão no tarball, e o contrato cairia sem quebra nenhuma.
process.setSourceMapsEnabled(false);

const DIST = process.env.BOTOZAP_SDK_DIST ?? "";
const CHAVE = "bz_sandbox_consumidor";
const API = "https://botozap.com.br/api/v1";

let usouOFetchGlobal = false;
Object.defineProperty(globalThis, "fetch", {
  configurable: true,
  writable: true,
  value: async () => {
    usouOFetchGlobal = true;
    throw new TypeError("o gate de runtime não usa a rede");
  },
});

type Chamada = { url: string; init: RequestInit };
type Passo = Response | ((init: RequestInit) => Promise<Response>);

/** Cliente com um `fetch` falso, que responde os passos em ordem e guarda cada chamada. */
function comApi(...passos: Passo[]): { boto: BotoZap; chamadas: Chamada[] } {
  const chamadas: Chamada[] = [];
  const fetch: typeof globalThis.fetch = async (input, init = {}) => {
    chamadas.push({ url: String(input), init });
    const passo = passos.shift();
    if (passo === undefined) throw new Error("chamada à API que o contrato não previa");
    return typeof passo === "function" ? passo(init) : passo;
  };
  return { boto: new BotoZap({ apiKey: CHAVE, fetch }), chamadas };
}

const caiDaRede = async (): Promise<Response> => {
  throw new TypeError("fetch failed");
};

/** A falha da chamada, que tem de ser um `BotoZapError`. */
async function falha(chamada: Promise<unknown>): Promise<BotoZapError> {
  const erro = await chamada.then(
    () => undefined,
    (e: unknown) => e,
  );
  if (!(erro instanceof BotoZapError)) {
    throw new Error(`esperava BotoZapError, veio ${erro === undefined ? "sucesso" : String(erro)}`);
  }
  return erro;
}

function codigoEStatus(erro: BotoZapError, code: string, status: number): void {
  deepStrictEqual({ code: erro.code, status: erro.status }, { code, status });
}

const contratos: [string, () => Promise<void>][] = [
  [`o consumidor executa o dist/${DIST || "?"}`, async () => {
    ok(DIST === "index.js" || DIST === "index.cjs", "BOTOZAP_SDK_DIST precisa ser index.js ou index.cjs");
    const erro = await falha(comApi(caiDaRede).boto.contacts.get("c1"));
    // O topo da pilha do erro é o arquivo do SDK que o Node carregou.
    ok(erro.stack?.includes(`/@botozap/sdk/dist/${DIST}:`), `a pilha não passa por dist/${DIST}:\n${erro.stack}`);
  }],

  ["item desembrulhado de { data }, na URL base padrão e com a chave", async () => {
    const contato = { id: "c 1", wa_id: "5500000000001", profile_name: "Contato" };
    const { boto, chamadas } = comApi(Response.json({ data: contato }));
    deepStrictEqual(await boto.contacts.get("c 1"), contato);
    strictEqual(chamadas[0].url, `${API}/contacts/c%201`);
    strictEqual(chamadas[0].init.method, "GET");
    strictEqual(new Headers(chamadas[0].init.headers).get("authorization"), `Bearer ${CHAVE}`);
  }],

  ["recibo direto do envio, com a chave de idempotência no header", async () => {
    const recibo = { id: "m1", wamid: "wamid.1", to: "+5500000000001", status: "sent" };
    const { boto, chamadas } = comApi(Response.json(recibo));
    deepStrictEqual(await boto.messages.send({ to: recibo.to, text: "Olá" }, { idempotencyKey: "pedido-1" }), recibo);
    const { url, init } = chamadas[0];
    deepStrictEqual([url, init.method], [`${API}/messages`, "POST"]);
    strictEqual(new Headers(init.headers).get("idempotency-key"), "pedido-1");
    const corpo = JSON.parse(String(init.body)) as { to: string; text: unknown };
    deepStrictEqual([corpo.to, corpo.text], [recibo.to, { body: "Olá" }]);
  }],

  ["lista por cursor { data, paging }, avançando por paging.next", async () => {
    const primeira = { data: [{ id: "c1" }], paging: { cursors: { before: "c1", after: "c1" }, next: "c1", previous: null } };
    const segunda = { data: [{ id: "c2" }], paging: { cursors: { before: "c2", after: "c2" }, next: null, previous: "c2" } };
    const { boto, chamadas } = comApi(Response.json(primeira), Response.json(segunda));
    const pagina = await boto.contacts.list({ limit: 1 });
    deepStrictEqual(pagina, primeira);
    deepStrictEqual(await boto.contacts.list({ limit: 1, after: pagina.paging.next ?? undefined }), segunda);
    const query = new URL(chamadas[1].url).searchParams;
    deepStrictEqual([query.get("limit"), query.get("after")], ["1", "c1"]);
  }],

  ["lista por página { data, meta }", async () => {
    const pagina = { data: [{ id: "t1" }], meta: { page: 2, per_page: 20, total_pages: 2, total_count: 21 } };
    const { boto, chamadas } = comApi(Response.json(pagina));
    deepStrictEqual(await boto.templates.list({ page: 2, per_page: 20 }), pagina);
    const url = new URL(chamadas[0].url);
    deepStrictEqual([url.pathname, url.searchParams.get("page"), url.searchParams.get("per_page")], ["/api/v1/templates", "2", "20"]);
  }],

  ["Eventos pelo cursor after, com paging.cursor e has_more", async () => {
    const pagina = { data: [{ id: "e1", type: "whatsapp.message.received" }], paging: { cursor: "42", next: null, has_more: false } };
    const { boto, chamadas } = comApi(Response.json(pagina));
    deepStrictEqual(await boto.events.list({ after: "41", limit: 100 }), pagina);
    strictEqual(new URL(chamadas[0].url).searchParams.get("after"), "41");
  }],

  ["client.request devolve o corpo como a API mandou", async () => {
    const corpo = { data: { id: "conversa" } };
    const { boto } = comApi(Response.json(corpo));
    deepStrictEqual(await boto.request("GET", "/conversations/conversa"), corpo);
  }],

  ["erro da API: code, status, headers, outcome, retry e metaCode", async () => {
    const recusa = { code: "meta_error", message: "A Meta recusou.", outcome: "rejected", retry: "after_correction", meta_code: 131026 };
    const { boto } = comApi(Response.json({ error: recusa }, { status: 422, headers: { "x-request-id": "req-1" } }));
    const erro = await falha(boto.messages.send({ to: "+5500000000001", text: "Olá" }, { idempotencyKey: "pedido-2" }));
    ok(erro instanceof Error, "BotoZapError estende Error");
    strictEqual(erro.name, "BotoZapError");
    codigoEStatus(erro, "meta_error", 422);
    deepStrictEqual([erro.outcome, erro.retry, erro.metaCode], ["rejected", "after_correction", 131026]);
    strictEqual(erro.headers?.["x-request-id"], "req-1");
  }],

  ["429: os headers da resposta, nenhum do pedido", async () => {
    const corpo = { error: { code: "rate_limited", message: "Muitas requisições." } };
    const { boto } = comApi(Response.json(corpo, { status: 429, headers: { "retry-after": "30" } }));
    const erro = await falha(boto.contacts.list());
    codigoEStatus(erro, "rate_limited", 429);
    strictEqual(erro.headers?.["retry-after"], "30");
    strictEqual(erro.headers?.authorization, undefined);
  }],

  ["outcome e retry que o SDK não conhece chegam como undefined", async () => {
    const corpo = { error: { code: "idempotency_pending", message: "Em andamento.", outcome: "talvez", retry: "depois" } };
    const { boto } = comApi(Response.json(corpo, { status: 409 }));
    const erro = await falha(boto.messages.send({ to: "+5500000000001", text: "Olá" }, { idempotencyKey: "pedido-3" }));
    codigoEStatus(erro, "idempotency_pending", 409);
    deepStrictEqual([erro.outcome, erro.retry], [undefined, undefined]);
  }],

  ["erro sem o envelope { error }: http_error com o status", async () => {
    const { boto } = comApi(new Response("Bad Gateway", { status: 502 }));
    codigoEStatus(await falha(boto.contacts.get("c1")), "http_error", 502);
  }],

  ["rede: network_error, status 0, sem headers", async () => {
    const erro = await falha(comApi(caiDaRede).boto.contacts.get("c1"));
    codigoEStatus(erro, "network_error", 0);
    strictEqual(erro.headers, undefined);
  }],

  ["rede que cai no meio do corpo: network_error", async () => {
    const corpo = new ReadableStream<Uint8Array>({
      start(controle) {
        controle.enqueue(new TextEncoder().encode('{"data":{"id":"'));
        controle.error(new TypeError("terminated"));
      },
    });
    const { boto } = comApi(new Response(corpo, { headers: { "content-type": "application/json" } }));
    codigoEStatus(await falha(boto.contacts.get("c1")), "network_error", 0);
  }],

  ["signal cancelado: aborted, status 0", async () => {
    const controle = new AbortController();
    controle.abort();
    const { boto } = comApi(async (init) => {
      init.signal?.throwIfAborted();
      return Response.json({});
    });
    codigoEStatus(await falha(boto.events.list({ signal: controle.signal })), "aborted", 0);
  }],

  ["prazo do signal vencido: timeout, status 0", async () => {
    // O timer do AbortSignal.timeout não segura o processo; o do fetch falso segura.
    const { boto } = comApi(
      (init) =>
        new Promise((_, rejeita) => {
          const limite = setTimeout(() => rejeita(new Error("o prazo do signal não venceu")), 5_000);
          init.signal?.addEventListener("abort", () => {
            clearTimeout(limite);
            rejeita(init.signal?.reason);
          });
        }),
    );
    codigoEStatus(await falha(boto.events.list({ signal: AbortSignal.timeout(10) })), "timeout", 0);
  }],

  ["resposta fora do formato: malformed_response, status 0", async () => {
    const { boto } = comApi(
      Response.json({ id: "c1" }),
      Response.json({ data: [] }),
      Response.json({ id: "m1", to: "+5500000000001", status: "sent" }),
    );
    codigoEStatus(await falha(boto.contacts.get("c1")), "malformed_response", 0);
    codigoEStatus(await falha(boto.contacts.list()), "malformed_response", 0);
    codigoEStatus(await falha(boto.messages.send({ to: "+5500000000001", text: "Olá" })), "malformed_response", 0);
  }],

  ["credencial com espaço ou token vazio: invalid_credential, status 401, sem chamar a API", async () => {
    let chamou = false;
    const fetch = async (): Promise<Response> => {
      chamou = true;
      return Response.json({ data: {} });
    };
    const comEspaco = new BotoZap({ apiKey: "bz_sandbox consumidor", fetch });
    codigoEStatus(await falha(comEspaco.contacts.get("c1")), "invalid_credential", 401);
    const tokenVazio = new BotoZap({ accessToken: async () => "", fetch });
    codigoEStatus(await falha(tokenVazio.me.get()), "invalid_credential", 401);
    strictEqual(chamou, false);
  }],

  ["provider de accessToken que falha: access_token_error, status 0", async () => {
    const boto = new BotoZap({
      accessToken: async () => {
        throw new Error("refresh recusado");
      },
      fetch: async () => Response.json({ data: {} }),
    });
    codigoEStatus(await falha(boto.me.get()), "access_token_error", 0);
  }],

  ["recusa local da IA rejeita a promessa: invalid_request, status 0, sem chamar a API", async () => {
    const { boto, chamadas } = comApi();
    let pendente: Promise<unknown>;
    try {
      pendente = boto.ai.agents.get({ customer_id: "c1", id: "" });
    } catch (e) {
      throw new Error(`lançou na chamada em vez de rejeitar a promessa: ${String(e)}`);
    }
    codigoEStatus(await falha(pendente), "invalid_request", 0);
    codigoEStatus(await falha(boto.messages.sendMedia({ to: "+5500000000001", type: "image" })), "invalid_request", 0);
    strictEqual(chamadas.length, 0);
  }],

  ["opção inválida no construtor lança Error comum, na criação", async () => {
    for (const opcoes of [{ apiKey: CHAVE, accessToken: "token" }, { apiKey: CHAVE, baseUrl: "ftp://exemplo.com" }]) {
      let erro: unknown;
      try {
        new BotoZap(opcoes);
      } catch (e) {
        erro = e;
      }
      ok(erro instanceof Error && !(erro instanceof BotoZapError), `${JSON.stringify(opcoes)}: ${String(erro)}`);
    }
  }],
];

// Começa falhando: se o processo terminar antes de conferir tudo, a saída não é 0.
process.exitCode = 1;

/**
 * Cada contrato tem prazo. O timer segura o processo: um contrato que fica
 * pendente cai com o próprio nome, em vez de o processo sair calado ou prender o
 * passo até o limite do job.
 */
const PRAZO_MS = 10_000;
function noPrazo(conferir: () => Promise<void>): Promise<void> {
  let prazo: ReturnType<typeof setTimeout> | undefined;
  const vence = new Promise<never>((_, rejeita) => {
    prazo = setTimeout(() => rejeita(new Error(`não terminou em ${PRAZO_MS / 1000} s`)), PRAZO_MS);
  });
  return Promise.race([conferir(), vence]).finally(() => clearTimeout(prazo));
}

async function conferirTudo(): Promise<void> {
  const falhas: string[] = [];
  for (const [nome, conferir] of contratos) {
    try {
      await noPrazo(conferir);
    } catch (e) {
      falhas.push(`${nome}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  if (usouOFetchGlobal) falhas.push("o SDK chamou o fetch global em vez do injetado");
  if (falhas.length > 0) {
    console.error(`Contratos de runtime que falharam no dist/${DIST}:`);
    for (const falhou of falhas) console.error(`  - ${falhou.replace(/\n/g, "\n    ")}`);
    // O contrato que venceu o prazo pode ter deixado um timer ou um socket
    // segurando o processo. Sem nada pendente, ele sai sozinho; se não, sai em
    // 1 s, com o stderr já escrito e o `exitCode` 1.
    setTimeout(() => process.exit(), 1_000).unref();
    return;
  }
  console.log(`Runtime: ${contratos.length} contratos passaram no dist/${DIST}.`);
  process.exitCode = 0;
}

conferirTudo().catch((e: unknown) => console.error(e));
