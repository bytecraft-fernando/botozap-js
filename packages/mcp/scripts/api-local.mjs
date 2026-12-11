// API local para abrir o MCP stdio num app sem nenhuma Conta do BotoZap. Ela
// escuta só em 127.0.0.1, não abre conexão para fora e responde o que o MCP pede
// para abrir e assinar Eventos:
//
//   GET  /v1/me         a identidade da chave, que o MCP lê ao abrir para montar o catálogo
//   GET  /v1/events     o stream de Eventos, pelo cursor `after`
//   POST /local/eventos acrescenta um Evento: o MCP com assinatura avisa o app
//                       com `notifications/resources/updated`
//
//   node packages/mcp/scripts/api-local.mjs                     # porta 4319
//   node packages/mcp/scripts/api-local.mjs --porta 0           # porta livre qualquer
//   node packages/mcp/scripts/api-local.mjs --pasta <pasta>     # e grava a configuração de cada app
//
// Rode depois do `pnpm build`: os escopos da identidade saem das políticas do
// `dist`. Tudo é fictício: a Conta, as duas chaves e os Eventos, que não têm
// telefone nem nome. A chave `bz_live_api_local` abre o catálogo de produção e a
// `bz_sandbox_api_local`, o do sandbox. Com `--pasta`, a API grava ali o arquivo de
// configuração de cada app, apontando para o `registro-stdio.mjs`, e imprime o
// comando de cada um. Nada é gravado na configuração de quem roda.

import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ehPrincipal } from "../../../scripts/principal.mjs";
import { escoposERotas } from "./catalogo-por-perfil.mjs";

export const PORTA_PADRAO = 4319;
/** As chaves que a API aceita e o ambiente de cada uma. */
export const CHAVES = new Map([["bz_live_api_local", "live"], ["bz_sandbox_api_local", "sandbox"]]);
const CONTA = "00000000-0000-4000-8000-000000000001";
const MCP = fileURLToPath(new URL("..", import.meta.url));
const REGISTRO = join(MCP, "scripts/registro-stdio.mjs");
const POLITICAS = join(MCP, "dist/permissions.js");

/** A identidade de `/v1/me` para o ambiente da chave, com todos os escopos que o pacote pede. */
export function identidade(ambiente, escopos) {
  return { account_id: CONTA, environment: ambiente, scopes: escopos, auth_type: "api_key" };
}

/** Um Evento fictício de mensagem recebida, sem telefone nem nome. */
export function eventoFicticio(cursor) {
  return {
    id: `00000000-0000-4000-8000-${String(cursor).padStart(12, "0")}`,
    cursor: String(cursor),
    type: "whatsapp.message.received",
    message_id: `wamid.api-local.${cursor}`,
    external_id: `wamid.api-local.${cursor}`,
    message_resource_id: null,
    occurred_at: new Date(0).toISOString(),
    created_at: new Date(0).toISOString(),
    data: {
      event: "whatsapp.message.received",
      message: { type: "text", content: { body: `Evento fictício ${cursor} da API local` } },
    },
  };
}

/**
 * A página do stream depois de `after`, como a API responde: os Eventos em ordem
 * crescente e o cursor do último, que é o `after` da leitura seguinte. `null`
 * quando `after` ou `limit` não são números que a API aceita.
 */
export function paginaDeEventos(eventos, after, limit) {
  if (!/^\d+$/.test(after) || !/^\d+$/.test(limit) || Number(limit) < 1 || Number(limit) > 100) return null;
  const data = eventos.filter((evento) => Number(evento.cursor) > Number(after)).slice(0, Number(limit));
  const cursor = data.at(-1)?.cursor ?? after;
  const has_more = eventos.some((evento) => Number(evento.cursor) > Number(cursor));
  return { data, paging: { cursor, next: has_more ? cursor : null, has_more } };
}

function erro(status, code, message) {
  return { status, corpo: { error: { code, message } } };
}

/**
 * A resposta de um pedido, sem I/O: o status e o corpo JSON. `eventos` é a lista
 * que o `POST /local/eventos` aumenta; quem chama guarda o Evento novo.
 */
export function responder({ metodo, url, autorizacao }, { eventos, escopos }) {
  const rota = `${metodo} ${url.pathname}`;
  if (rota === "POST /local/eventos") return { status: 201, corpo: { data: eventoFicticio(eventos.length + 1) }, novo: true };
  if (!url.pathname.startsWith("/v1/")) return erro(404, "not_found", "Rota fora da API local.");
  const ambiente = CHAVES.get(autorizacao?.replace(/^Bearer /, ""));
  if (!ambiente) return erro(401, "invalid_api_key", "Use a chave bz_live_api_local ou bz_sandbox_api_local.");
  if (rota === "GET /v1/me") return { status: 200, corpo: { data: identidade(ambiente, escopos) } };
  if (rota !== "GET /v1/events") return erro(404, "not_found", "A API local responde só /v1/me e /v1/events.");
  const pagina = paginaDeEventos(eventos, url.searchParams.get("after") ?? "0", url.searchParams.get("limit") ?? "100");
  return pagina ? { status: 200, corpo: pagina } : erro(422, "validation_error", "after e limit (1..100) são inteiros.");
}

/** Sobe a API em 127.0.0.1. `fechar` encerra o servidor e as conexões abertas. */
export async function iniciarApiLocal({ porta = PORTA_PADRAO, escopos }) {
  const eventos = [];
  const servidor = createServer((pedido, resposta) => {
    const url = new URL(pedido.url ?? "/", "http://127.0.0.1");
    const resultado = responder({ metodo: pedido.method, url, autorizacao: pedido.headers.authorization }, { eventos, escopos });
    if (resultado.novo) eventos.push(resultado.corpo.data);
    resposta.writeHead(resultado.status, { "content-type": "application/json" });
    resposta.end(JSON.stringify(resultado.corpo));
  });
  await new Promise((pronto, falhou) => {
    servidor.once("error", falhou);
    servidor.listen(porta, "127.0.0.1", pronto);
  });
  const base = `http://127.0.0.1:${servidor.address().port}`;
  return {
    api: `${base}/v1`,
    evento: `${base}/local/eventos`,
    fechar: () => new Promise((pronto) => {
      servidor.close(() => pronto());
      servidor.closeAllConnections();
    }),
  };
}

/** O servidor `botozap` de um app: o registro na frente do bin, com a chave e a URL da API local. */
function servidorDoApp({ node, api, registro }) {
  return {
    command: node,
    args: [REGISTRO, "--pasta", registro],
    env: { BOTOZAP_API_KEY: "bz_live_api_local", BOTOZAP_API_URL: api },
  };
}

/** O texto entre aspas simples para o shell. */
function aspas(texto) {
  return `'${texto.replaceAll("'", `'\\''`)}'`;
}

/**
 * Os arquivos de configuração (caminho e conteúdo) e o comando de cada app, todos
 * dentro de `pasta`. Cada app grava o registro numa pasta própria. Os valores do
 * Codex vão em TOML, e a string JSON é uma string TOML válida.
 */
export function configuracoesDosApps({ pasta, api, node = process.execPath }) {
  const servidor = (app) => servidorDoApp({ node, api, registro: join(pasta, "registro", app) });
  const codex = servidor("codex");
  const env = Object.entries(codex.env).map(([nome, valor]) => `${nome}=${JSON.stringify(valor)}`);
  const pedido = aspas("Leia o recurso botozap://events?after=0&limit=100 do servidor botozap e diga quantos Eventos ele tem.");
  return {
    arquivos: {
      [join(pasta, "claude-code.json")]: { mcpServers: { botozap: servidor("claude-code") } },
      [join(pasta, "cursor/.cursor/mcp.json")]: { mcpServers: { botozap: servidor("cursor") } },
    },
    comandos: {
      "Claude Code": `claude -p --no-session-persistence --strict-mcp-config --mcp-config ${aspas(join(pasta, "claude-code.json"))} ${pedido}`,
      "Codex CLI": [
        "codex exec --ephemeral --ignore-user-config --skip-git-repo-check --sandbox read-only",
        `-c ${aspas(`mcp_servers.botozap.command=${JSON.stringify(codex.command)}`)}`,
        `-c ${aspas(`mcp_servers.botozap.args=${JSON.stringify(codex.args)}`)}`,
        `-c ${aspas(`mcp_servers.botozap.env={${env.join(",")}}`)}`,
        pedido,
      ].join(" "),
      Cursor: `cd ${aspas(join(pasta, "cursor"))} && cursor-agent -p --approve-mcps ${pedido}`,
    },
  };
}

function lerArgumentos(argv) {
  const valor = (nome) => {
    const indice = argv.indexOf(nome);
    return indice === -1 ? undefined : argv[indice + 1];
  };
  const porta = Number(valor("--porta") ?? PORTA_PADRAO);
  if (!Number.isInteger(porta) || porta < 0 || porta > 65_535) throw new Error("--porta precisa ser um inteiro de 0 a 65535.");
  const pasta = valor("--pasta");
  return { porta, pasta: pasta === undefined ? undefined : resolve(pasta) };
}

async function principal() {
  const { porta, pasta } = lerArgumentos(process.argv.slice(2));
  if (!existsSync(POLITICAS)) throw new Error("Falta o dist do @botozap/mcp: rode pnpm build antes.");
  const { escopos } = escoposERotas(await import(pathToFileURL(POLITICAS).href));
  const local = await iniciarApiLocal({ porta, escopos });
  const configuracoes = pasta ? configuracoesDosApps({ pasta, api: local.api }) : undefined;
  for (const [arquivo, conteudo] of Object.entries(configuracoes?.arquivos ?? {})) {
    mkdirSync(join(arquivo, ".."), { recursive: true });
    writeFileSync(arquivo, `${JSON.stringify(conteudo, null, 2)}\n`);
  }
  // Uma linha JSON no stdout, para quem sobe a API por script; o resto, para quem lê, no stderr.
  console.log(JSON.stringify({ api: local.api, evento: local.evento, chaves: [...CHAVES.keys()], pasta, comandos: configuracoes?.comandos }));
  console.error(`[api-local] API em ${local.api}. Acrescente um Evento com: curl -X POST ${local.evento}`);
  for (const [app, comando] of Object.entries(configuracoes?.comandos ?? {})) console.error(`\n${app}:\n  ${comando}`);
  const encerrar = () => void local.fechar().then(() => process.exit(0));
  process.once("SIGINT", encerrar);
  process.once("SIGTERM", encerrar);
}

if (ehPrincipal(import.meta.url)) {
  principal().catch((causa) => {
    console.error(`[api-local] ${causa instanceof Error ? causa.message : String(causa)}`);
    process.exit(1);
  });
}
