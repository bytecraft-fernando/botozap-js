// API local para abrir o MCP stdio num app sem nenhuma Conta do BotoZap. Ela
// escuta só em 127.0.0.1, não abre conexão para fora e responde o que o MCP pede
// para abrir e assinar Eventos:
//
//   GET  /v1/me         a identidade da chave, que o MCP lê ao abrir para montar o catálogo
//   GET  /v1/events     o stream de Eventos do ambiente da chave, pelo cursor `after`
//   POST /local/eventos acrescenta um Evento ao stream do ambiente da chave: o MCP
//                       com assinatura avisa o app com `notifications/resources/updated`
//
//   node packages/mcp/scripts/api-local.mjs                     # porta 4319
//   node packages/mcp/scripts/api-local.mjs --porta 0           # porta livre qualquer
//   node packages/mcp/scripts/api-local.mjs --pasta <pasta>     # e os comandos dos apps
//
// Rode depois do `pnpm build`: os escopos da identidade saem das políticas do
// `dist`. Tudo é fictício: a Conta, as duas chaves e os Eventos, que não têm
// telefone nem nome. A chave `bz_live_api_local` abre o catálogo de produção e a
// `bz_sandbox_api_local`, o do sandbox; cada uma lê só os Eventos do seu ambiente.
// Com `--pasta`, a API grava ali a configuração do MCP do Claude Code e do Cursor,
// apontando para o `registro-stdio.mjs`, e imprime o comando de cada app (o do
// Codex leva a configuração em `-c`). A pasta fica fora de repositório git: o
// Cursor lê o `.cursor/mcp.json` da raiz do repositório, e não da pasta.

import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ehPrincipal } from "../../../scripts/principal.mjs";
import { escoposERotas } from "./catalogo-por-perfil.mjs";

const PORTA_PADRAO = 4319;
const USO = "Uso: api-local.mjs [--porta <0..65535>] [--pasta <pasta fora de repositório git>]";
/** As chaves que a API aceita e o ambiente de cada uma. */
const CHAVES = new Map([["bz_live_api_local", "live"], ["bz_sandbox_api_local", "sandbox"]]);
const CONTA = { account_id: "00000000-0000-4000-8000-000000000001", account_name: "Conta fictícia da API local" };
/** O padrão e o teto do `limit` da rota `/v1/events`. */
const LIMITE = { padrao: 20, teto: 100 };
/** O 401 da API, para chave ausente ou desconhecida. */
const NAO_AUTORIZADO = { status: 401, code: "unauthorized", message: "Chave de API ausente ou inválida." };
const MCP = fileURLToPath(new URL("..", import.meta.url));
const REGISTRO = join(MCP, "scripts/registro-stdio.mjs");
const POLITICAS = join(MCP, "dist/permissions.js");

/** A identidade de `/v1/me` com os campos da rota para uma chave de API (o OAuth tem outros). */
function identidade(ambiente, escopos) {
  return { ...CONTA, environment: ambiente, scopes: escopos };
}

/** Um Evento fictício de mensagem recebida, sem telefone nem nome, no formato da rota `/v1/events`. */
function eventoFicticio(ambiente, cursor) {
  const sufixo = `${ambiente === "live" ? 1 : 2}${String(cursor).padStart(11, "0")}`;
  return {
    id: `00000000-0000-4000-9000-${sufixo}`,
    cursor: String(cursor),
    type: "whatsapp.message.received",
    environment: ambiente,
    message_id: `wamid.api-local.${ambiente}.${cursor}`,
    external_id: `wamid.api-local.${ambiente}.${cursor}`,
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
 * A página do stream depois de `after`, com as regras da rota `/v1/events`:
 * `after` é exclusivo e, sem ele, é 0; o `limit` sem número positivo vira 20, e
 * acima de 100 vira 100; a página vazia devolve o próprio `after` como cursor.
 * `null` quando o `after` não é um inteiro não negativo seguro, que a rota
 * recusa com 422 `invalid_cursor`.
 */
export function paginaDeEventos(eventos, after, limit) {
  const inicio = after === null ? 0 : Number(after);
  if ((after !== null && !/^\d+$/.test(after)) || !Number.isSafeInteger(inicio)) return null;
  const pedido = Number(limit);
  const tamanho = Number.isFinite(pedido) && pedido > 0 ? Math.min(Math.floor(pedido), LIMITE.teto) : LIMITE.padrao;
  const seguintes = eventos.filter((evento) => Number(evento.cursor) > inicio);
  const data = seguintes.slice(0, tamanho);
  const cursor = data.at(-1)?.cursor ?? String(inicio);
  const has_more = seguintes.length > tamanho;
  return { data, paging: { cursor, next: has_more ? cursor : null, has_more } };
}

function erro(status, code, message) {
  return { status, corpo: { error: { code, message } } };
}

/** O ambiente da chave em `Authorization: Bearer <chave>`, ou `undefined`. */
function ambienteDaChave(autorizacao) {
  const chave = /^Bearer (\S+)$/.exec(autorizacao ?? "")?.[1];
  return chave === undefined ? undefined : CHAVES.get(chave);
}

/**
 * O `POST /local/eventos`: só com a chave fictícia e o `Host` da própria
 * máquina, para que uma página aberta no navegador não acrescente Eventos.
 */
function acrescentarEvento({ metodo, autorizacao, host }, eventos) {
  if (metodo !== "POST") return erro(404, "not_found", "Use POST /local/eventos.");
  if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host ?? "")) return erro(403, "forbidden_host", "Host fora da máquina.");
  const ambiente = ambienteDaChave(autorizacao);
  if (!ambiente) return erro(NAO_AUTORIZADO.status, NAO_AUTORIZADO.code, NAO_AUTORIZADO.message);
  return { status: 201, corpo: { data: eventoFicticio(ambiente, eventos[ambiente].length + 1) }, novo: true };
}

/**
 * A resposta de um pedido, sem I/O: o status e o corpo JSON. `eventos` tem um
 * stream por ambiente; no Evento novo, quem chama o guarda no stream dele.
 */
function responder(pedido, { eventos, escopos }) {
  const { metodo, url, autorizacao } = pedido;
  if (url.pathname === "/local/eventos") return acrescentarEvento(pedido, eventos);
  if (!url.pathname.startsWith("/v1/")) return erro(404, "not_found", "Rota fora da API local.");
  const ambiente = ambienteDaChave(autorizacao);
  if (!ambiente) return erro(NAO_AUTORIZADO.status, NAO_AUTORIZADO.code, NAO_AUTORIZADO.message);
  const rota = `${metodo} ${url.pathname}`;
  if (rota === "GET /v1/me") return { status: 200, corpo: { data: identidade(ambiente, escopos) } };
  if (rota !== "GET /v1/events") return erro(404, "not_found", "A API local responde só /v1/me e /v1/events.");
  const pagina = paginaDeEventos(eventos[ambiente], url.searchParams.get("after"), url.searchParams.get("limit"));
  if (pagina) return { status: 200, corpo: pagina };
  return erro(422, "invalid_cursor", "Cursor inválido. Use um inteiro não negativo retornado por esta rota.");
}

/** Sobe a API em 127.0.0.1. `fechar` encerra o servidor e as conexões abertas. */
async function iniciarApiLocal({ porta, escopos }) {
  const eventos = { live: [], sandbox: [] };
  const servidor = createServer((pedido, resposta) => {
    const url = new URL(pedido.url ?? "/", "http://127.0.0.1");
    const { authorization: autorizacao, host } = pedido.headers;
    const resultado = responder({ metodo: pedido.method, url, autorizacao, host }, { eventos, escopos });
    if (resultado.novo) eventos[resultado.corpo.data.environment].push(resultado.corpo.data);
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
 * Codex vão em TOML, e a string JSON é uma string TOML válida. O Cursor guarda a
 * confiança no workspace e a aprovação dos MCP em `$CURSOR_DATA_DIR/projects`
 * (sem a variável, em `~/.cursor/projects`): a variável leva as duas para a pasta.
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
      "Claude Code": [
        `cd ${aspas(pasta)} &&`,
        "claude -p --no-session-persistence --strict-mcp-config",
        `--mcp-config ${aspas(join(pasta, "claude-code.json"))}`,
        pedido,
      ].join(" "),
      "Codex CLI": [
        "codex exec --ephemeral --ignore-user-config --skip-git-repo-check --sandbox read-only",
        `-c ${aspas(`mcp_servers.botozap.command=${JSON.stringify(codex.command)}`)}`,
        `-c ${aspas(`mcp_servers.botozap.args=${JSON.stringify(codex.args)}`)}`,
        `-c ${aspas(`mcp_servers.botozap.env={${env.join(",")}}`)}`,
        pedido,
      ].join(" "),
      Cursor: [
        `cd ${aspas(join(pasta, "cursor"))} &&`,
        `CURSOR_DATA_DIR=${aspas(join(pasta, "cursor-dados"))}`,
        "cursor-agent -p --trust --approve-mcps",
        pedido,
      ].join(" "),
    },
  };
}

/** `--porta` e `--pasta`, cada uma com valor; qualquer outra coisa é erro. */
function lerArgumentos(argv) {
  const opcoes = { "--porta": String(PORTA_PADRAO), "--pasta": undefined };
  for (let indice = 0; indice < argv.length; indice += 2) {
    const [nome, valor] = [argv[indice], argv[indice + 1]];
    if (!Object.hasOwn(opcoes, nome)) throw new Error(`Opção desconhecida: ${nome}. ${USO}`);
    if (valor === undefined || valor.startsWith("--")) throw new Error(`${nome} pede um valor. ${USO}`);
    opcoes[nome] = valor;
  }
  const porta = Number(opcoes["--porta"]);
  if (!Number.isInteger(porta) || porta < 0 || porta > 65_535) throw new Error(`--porta precisa ser um inteiro de 0 a 65535. ${USO}`);
  return { porta, pasta: opcoes["--pasta"] === undefined ? undefined : resolve(opcoes["--pasta"]) };
}

/** A pasta, ou a primeira acima dela, que tem `.git`; `undefined` fora de repositório. */
function repositorioAcima(pasta) {
  for (let atual = pasta; ; atual = dirname(atual)) {
    if (existsSync(join(atual, ".git"))) return atual;
    if (dirname(atual) === atual) return undefined;
  }
}

async function principal() {
  const { porta, pasta } = lerArgumentos(process.argv.slice(2));
  const repositorio = pasta && repositorioAcima(pasta);
  if (repositorio) throw new Error(`A --pasta está no repositório git ${repositorio}. Use uma fora dele, como a do mktemp -d.`);
  if (!existsSync(POLITICAS)) throw new Error("Falta o dist do @botozap/mcp: rode pnpm build antes.");
  const { escopos } = escoposERotas(await import(pathToFileURL(POLITICAS).href));
  const local = await iniciarApiLocal({ porta, escopos });
  const configuracoes = pasta ? configuracoesDosApps({ pasta, api: local.api }) : undefined;
  for (const [arquivo, conteudo] of Object.entries(configuracoes?.arquivos ?? {})) {
    mkdirSync(dirname(arquivo), { recursive: true });
    writeFileSync(arquivo, `${JSON.stringify(conteudo, null, 2)}\n`);
  }
  // Uma linha JSON no stdout, para quem sobe a API por script; o resto, para quem lê, no stderr.
  console.log(JSON.stringify({ api: local.api, evento: local.evento, chaves: [...CHAVES.keys()], pasta, comandos: configuracoes?.comandos }));
  console.error(`[api-local] API em ${local.api}. Acrescente um Evento com:`);
  console.error(`  curl -X POST -H 'Authorization: Bearer bz_live_api_local' ${local.evento}`);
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
