// Smoke do candidato no sandbox (botozap#423, fase 5). Instala o SDK, a CLI e o MCP
// do candidato numa pasta temporária e confere, contra a API de verdade e com uma
// chave sandbox, sem mensagem real:
//
//   - SDK: o texto para o +5500000000001 e a consulta da mensagem; o template para o
//     002, com o `whatsapp.message.failed` e o erro 131026 pelos Eventos; o template
//     para o 003, com o `delivered` e a resposta do contato pelos Eventos. O 002 e o
//     003 vão por template porque só o 001 tem a janela de 24h sempre aberta.
//   - Erros: o envio sem `to` volta como BotoZapError com o `code` e o `retry` do
//     contrato.
//   - CLI em script: o mesmo envio com `-o json` e código 0, a recusa com código 1 e o
//     erro em JSON no stderr, e a consulta com `messages get -o json`. A CLI não tem
//     comando de Eventos: eles ficam com o SDK e o MCP.
//   - MCP stdio, pelo bin do pacote instalado: o `tools/list`, o `send_message` e a
//     assinatura do recurso de Eventos, com o `resources/updated` do status. Depois o
//     processo cai (SIGKILL), um envio acontece sem nenhum processo ouvindo, e um
//     processo novo assina do cursor guardado. Os Eventos que os dois processos leram
//     são, um a um e na ordem, os que o SDK lista no mesmo intervalo.
//   - Isolamento de ambiente: todo Evento que a chave lê é do ambiente sandbox, e todo
//     identificador de mensagem que ela lista é do sandbox (`wamid.sandbox.` no
//     WhatsApp, `bz.ig.sandbox.` no Instagram).
//
// O candidato:
//   node scripts/smoke-sandbox-candidato.mjs                       roda o `release:preparar`
//                                                                  do commit e usa os tarballs dele
//   node scripts/smoke-sandbox-candidato.mjs --tarballs <pasta>    a pasta de um preparar já feito
//   node scripts/smoke-sandbox-candidato.mjs --versao <versão>     os três do npm, nessa versão
//   node scripts/smoke-sandbox-candidato.mjs --consumidor <pasta>  um consumidor já instalado (o teste)
//
// Garantias:
//   - Só roda com chave sandbox (`bz_sandbox_`, em BOTOZAP_API_KEY) e com a URL da API
//     em BOTOZAP_API_URL, sem valor padrão. Antes de instalar, confere pelo `GET /v1/me`
//     que a chave é do ambiente sandbox e tem os escopos do smoke (ESCOPOS).
//   - A chave sai mascarada de toda linha que o script imprime, inclusive nos erros. O
//     preparar e o pnpm rodam sem ela no ambiente.
//   - O cliente MCP é o `@modelcontextprotocol/sdk` que o `@botozap/mcp` instalado traz:
//     nenhuma dependência nova no lockfile.
//   - O log não traz dado da Conta: nem o id, nem o nome, nem identificador de mensagem
//     fora do sandbox (um wamid real carrega o telefone).
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { problemasDoJson } from "./cliente-cli.mjs";
import { ehPrincipal } from "./principal.mjs";
import { conferirArquivo, lerRegistro } from "./publicar.mjs";
import { VERSAO } from "./verify-package.mjs";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));

/** O prefixo da chave sandbox: o smoke recusa qualquer outra chave. */
export const PREFIXO = "bz_sandbox_";

/** Os escopos que o smoke usa: enviar, consultar a mensagem e ler os Eventos. */
export const ESCOPOS = ["messages:send", "messages:read", "events:read"];

/** Os números fictícios do sandbox. Nenhum outro destinatário sai daqui. */
export const NUMEROS = { lida: "+5500000000001", falha: "+5500000000002", resposta: "+5500000000003" };

const TEXTO = "Smoke do candidato no sandbox";
/** O sandbox aceita qualquer nome de template, sem consultar a Meta. */
const TEMPLATE = { name: "smoke_candidato", language: { code: "pt_BR" } };
const NOMES = ["sdk", "cli", "mcp"];

const PRAZO_EVENTOS_MS = 60_000;
const PRAZO_PROCESSO_MS = 60_000;
const PRAZO_CONFERENCIAS_MS = 5 * 60_000;
const MAX_PAGINAS = 1_000;
const MAX_PAGINAS_MENSAGENS = 50;

const USO =
  "uso: node scripts/smoke-sandbox-candidato.mjs [--versao <versão> | --tarballs <pasta> | --consumidor <pasta>]\n" +
  "     com BOTOZAP_API_KEY (bz_sandbox_...) e BOTOZAP_API_URL no ambiente";

/** A origem do candidato pelos argumentos, ou `null` quando eles não fecham com o uso. Pura. */
export function lerArgumentos(argv) {
  if (argv.length === 0) return { tipo: "preparar" };
  if (argv.length !== 2) return null;
  const [opcao, valor] = argv;
  if (opcao === "--versao") return VERSAO.test(valor) ? { tipo: "npm", versao: valor } : null;
  if (opcao === "--tarballs") return { tipo: "tarballs", pasta: path.resolve(valor) };
  if (opcao === "--consumidor") return { tipo: "consumidor", pasta: path.resolve(valor) };
  return null;
}

/** A chave e a URL do ambiente, ou a recusa, que nunca repete a chave. Pura. */
export function credencial(env) {
  const chave = env.BOTOZAP_API_KEY?.trim() ?? "";
  const url = env.BOTOZAP_API_URL?.trim() ?? "";
  if (!chave) {
    return { recusa: "BOTOZAP_API_KEY não definida: exporte uma chave sandbox (bz_sandbox_...). O smoke não tem chave padrão." };
  }
  if (!chave.startsWith(PREFIXO)) {
    return { recusa: "Chave recusada: o smoke só roda com chave sandbox (bz_sandbox_). Nada foi chamado." };
  }
  if (!/^https?:\/\/[^/]/.test(url)) {
    return { recusa: "BOTOZAP_API_URL ausente ou inválida: informe a URL da API, como https://botozap.com.br/api/v1." };
  }
  return { chave, url: url.replace(/\/+$/, "") };
}

/** O texto com a chave mascarada, inteira ou só a parte depois do prefixo. Pura. */
export function mascarar(texto, chave) {
  const segredo = chave.slice(PREFIXO.length);
  const semChave = String(texto).replaceAll(chave, `${PREFIXO}***`);
  return segredo.length >= 8 ? semChave.replaceAll(segredo, "***") : semChave;
}

/** O ambiente de quem roda, sem as variáveis do BotoZap: o dos processos que não usam a chave. Pura. */
export function semCredencial(env) {
  const copia = { ...env };
  for (const nome of ["BOTOZAP_API_KEY", "BOTOZAP_API_URL", "BOTOZAP_CONFIG_DIR"]) delete copia[nome];
  return copia;
}

/** O `pnpm-workspace.yaml` e o que o `pnpm add` instala no consumidor, por origem. Pura. */
export function instalacao(origem) {
  if (origem.tipo === "npm") {
    // A versão pode ter acabado de sair: o @botozap/* fica fora do minimumReleaseAge, como no verificar.
    return {
      workspace: 'minimumReleaseAgeExclude:\n  - "@botozap/*"\n',
      pacotes: NOMES.map((nome) => `@botozap/${nome}@${origem.versao}`),
    };
  }
  // A CLI e o MCP pedem a faixa ^ do SDK da pasta, que pode não estar no npm: o override liga ao tarball.
  return {
    workspace: `overrides:\n  "@botozap/sdk": "file:${origem.pasta}/sdk.tgz"\n`,
    pacotes: NOMES.map((nome) => path.join(origem.pasta, `${nome}.tgz`)),
  };
}

/** Um identificador de mensagem do sandbox: `wamid.sandbox.` no WhatsApp, `bz.ig.sandbox.` no Instagram. Pura. */
export function idDoSandbox(id) {
  return typeof id === "string" && (id.startsWith("wamid.sandbox.") || id.startsWith("bz.ig.sandbox."));
}

const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
const WAMID_REAL = /\bwamid\.(?!sandbox\.)[\w+/=-]+/g;

/**
 * O texto sem os ids internos da Conta (número, conversa, contato) e sem wamid fora do
 * sandbox, para citar a saída de um processo no log público do CI. Pura.
 */
export function semIdentificadores(texto) {
  return String(texto).replace(UUID, "<uuid>").replace(WAMID_REAL, "wamid.<fora do sandbox>");
}

/** O recibo de um envio pelo sandbox: `sandbox: true` e o wamid sintético. Pura. */
export function problemasDoRecibo(recibo, rotulo) {
  return [
    ...(recibo?.sandbox === true ? [] : [`${rotulo}: o recibo não traz sandbox: true`]),
    ...(idDoSandbox(recibo?.wamid) ? [] : [`${rotulo}: o recibo não traz um wamid do sandbox`]),
  ];
}

const digitos = (valor) => String(valor ?? "").replace(/\D/g, "");

/** Os Eventos que os três envios do SDK geram no sandbox, cada um com o rótulo que falta se não vier. Pura. */
export function eventosEsperados({ lida, falha, resposta }) {
  const status = (recibo, sufixo) => (evento) =>
    evento.type === `whatsapp.message.${sufixo}` && evento.message_id === recibo.wamid;
  const com131026 = (evento) => (evento.data?.errors ?? []).some((erro) => erro?.code === 131026);
  const doContato = (evento) => digitos(evento.data?.contact?.wa_id ?? evento.data?.message?.from) === digitos(NUMEROS.resposta);
  return [
    { rotulo: "o delivered do 001", achou: status(lida, "delivered") },
    { rotulo: "o read do 001", achou: status(lida, "read") },
    { rotulo: "o failed do 002 com o erro 131026", achou: (evento) => status(falha, "failed")(evento) && com131026(evento) },
    { rotulo: "o delivered do 003", achou: status(resposta, "delivered") },
    { rotulo: "a resposta do contato 003", achou: (evento) => evento.type === "whatsapp.message.received" && doContato(evento) },
  ];
}

/** O envio sem `to` recusado pela API: BotoZapError com o code, o status e o retry do contrato. Pura. */
export function problemasDaRecusa(erro, ClasseDoErro) {
  if (!(erro instanceof ClasseDoErro)) return [`a recusa não veio como BotoZapError: ${erro?.message ?? erro}`];
  const visto = { code: erro.code, status: erro.status, retry: erro.retry };
  const esperado = { code: "missing_to", status: 422, retry: "after_correction" };
  return isDeepStrictEqual(visto, esperado) ? [] : [`esperava ${JSON.stringify(esperado)}, veio ${JSON.stringify(visto)}`];
}

/** A recusa sem `to` pela CLI: código 1, stdout vazio e o erro da API em JSON no stderr. Pura. */
export function problemasDaRecusaNaCli(execucao) {
  if (execucao.status === 0) return ["a recusa saiu com 0"];
  const problemas = problemasDoJson(execucao);
  const erro = jsonDe(execucao.stderr)?.error;
  if (erro && (erro.code !== "missing_to" || erro.status !== 422)) {
    problemas.push(`esperava missing_to e 422, veio ${erro.code} e ${erro.status}`);
  }
  return problemas;
}

/**
 * Os Eventos lidos pelo MCP, nos dois processos, contra os que o SDK lista no mesmo
 * intervalo: nenhum repetido, nenhum perdido, nenhum de fora e a mesma ordem. Cita os
 * cursores, e não o conteúdo. Pura.
 */
export function problemasDaReconexao(peloMcp, doSdk) {
  const ids = peloMcp.map((evento) => evento.id);
  const lidos = new Set(ids);
  const doIntervalo = new Set(doSdk.map((evento) => evento.id));
  const cursores = (eventos) => eventos.map((evento) => evento.cursor).join(", ");
  const repetidos = peloMcp.filter((evento, indice) => ids.indexOf(evento.id) !== indice);
  const perdidos = doSdk.filter((evento) => !lidos.has(evento.id));
  const deFora = peloMcp.filter((evento) => !doIntervalo.has(evento.id));
  const problemas = [
    ...(repetidos.length > 0 ? [`o MCP repetiu Evento (cursores ${cursores(repetidos)})`] : []),
    ...(perdidos.length > 0 ? [`o MCP perdeu Evento (cursores ${cursores(perdidos)})`] : []),
    ...(deFora.length > 0 ? [`o MCP leu Evento que o SDK não lista no intervalo (cursores ${cursores(deFora)})`] : []),
  ];
  if (problemas.length === 0 && ids.join() !== doSdk.map((evento) => evento.id).join()) {
    problemas.push("o MCP leu os Eventos fora da ordem do stream");
  }
  return problemas;
}

/**
 * O que a chave lê fora do sandbox. Cita o cursor do Evento e conta as mensagens, sem
 * o identificador: um wamid real carrega o telefone, e o log do CI é público. Pura.
 */
export function problemasDeIsolamento(eventos, mensagens) {
  const real = (id) => id !== null && id !== undefined && !idDoSandbox(id);
  const deOutroAmbiente = eventos.filter((evento) => evento.environment !== "sandbox");
  const comIdReal = eventos.filter((evento) => real(evento.message_id) || real(evento.external_id));
  const mensagensReais = mensagens.filter((mensagem) => real(mensagem.wamid) || real(mensagem.external_id));
  const cursores = (lista) => lista.map((evento) => evento.cursor).join(", ");
  return [
    ...(deOutroAmbiente.length > 0 ? [`Evento de outro ambiente no stream da chave (cursores ${cursores(deOutroAmbiente)})`] : []),
    ...(comIdReal.length > 0 ? [`Evento com mensagem fora do sandbox (cursores ${cursores(comIdReal)})`] : []),
    ...(mensagensReais.length > 0 ? [`${mensagensReais.length} mensagem(ns) com identificador fora do sandbox na lista da chave`] : []),
  ];
}

function jsonDe(texto) {
  try {
    return JSON.parse(texto);
  } catch {
    return undefined;
  }
}

const dormir = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** O erro em uma linha: o code e o status do BotoZapError, quando é um. */
function descrever(erro) {
  if (erro && typeof erro.code === "string" && typeof erro.status === "number") {
    return `${erro.code} (${erro.status}): ${erro.message}`;
  }
  return erro instanceof Error ? erro.message : String(erro);
}

/**
 * Antes de instalar: a chave é do ambiente sandbox e tem os escopos do smoke. Lança com
 * o motivo; a chave recusada pela API (vencida, revogada) para aqui.
 */
export async function conferirIdentidade({ chave, url }) {
  const resposta = await fetch(`${url}/me`, { headers: { authorization: `Bearer ${chave}`, accept: "application/json" } });
  const corpo = await resposta.json().catch(() => undefined);
  if (!resposta.ok) {
    const { code = "sem código", message = "" } = corpo?.error ?? {};
    throw new Error(`a API recusou a chave no GET /v1/me (${resposta.status} ${code}${message ? `: ${message}` : ""})`);
  }
  const { environment, scopes } = corpo?.data ?? {};
  if (environment !== "sandbox") throw new Error(`a chave é do ambiente ${environment}, e o smoke só roda no sandbox`);
  const faltam = ESCOPOS.filter((escopo) => !(Array.isArray(scopes) && scopes.includes(escopo)));
  if (faltam.length > 0) {
    throw new Error(`a chave não tem o(s) escopo(s) ${faltam.join(", ")}: o smoke precisa de ${ESCOPOS.join(", ")}`);
  }
}

/** Roda um passo de instalação sem a chave no ambiente; lança se ele falha. */
function rodar(comando, args, cwd) {
  const rodada = spawnSync(comando, args, { cwd, env: semCredencial(process.env), stdio: "inherit" });
  if (rodada.status !== 0) throw new Error(`${path.basename(comando)} ${args.join(" ")} saiu com ${rodada.status ?? rodada.signal}`);
}

/** Confere os tarballs contra o publicacao.json do preparar e diz de que commit eles são. */
function conferirTarballs(pasta, log) {
  const registro = lerRegistro(pasta);
  for (const pacote of registro.pacotes) conferirArquivo(pasta, pacote);
  log(`Candidato: os tarballs do release:preparar no commit ${registro.commit}`);
  for (const pacote of registro.pacotes) log(`  ${pacote.nome}@${pacote.versao} ${pacote.integrity}`);
}

/** O consumidor com os três pacotes do candidato instalados. Sem `--consumidor`, ele nasce em `pasta`. */
function montarConsumidor(origem, pasta, log) {
  if (origem.tipo === "consumidor") return origem.pasta;
  let fonte = origem;
  if (origem.tipo === "preparar") {
    fonte = { tipo: "tarballs", pasta: path.join(pasta, "preparar") };
    rodar(process.execPath, [path.join(RAIZ, "scripts/publicar.mjs"), "preparar", "--saida", fonte.pasta], RAIZ);
  }
  if (fonte.tipo === "tarballs") conferirTarballs(fonte.pasta, log);
  else log(`Candidato: @botozap/sdk, @botozap/cli e @botozap/mcp ${fonte.versao}, do registro do npm`);
  const consumidor = path.join(pasta, "consumidor");
  mkdirSync(consumidor);
  const { workspace, pacotes } = instalacao(fonte);
  writeFileSync(path.join(consumidor, "package.json"), '{ "name": "botozap-smoke-candidato", "private": true }\n');
  writeFileSync(path.join(consumidor, "pnpm-workspace.yaml"), workspace);
  rodar("pnpm", ["add", ...pacotes], consumidor);
  return consumidor;
}

/** A versão instalada de cada pacote; do npm, tem de ser a pedida. */
function versoesInstaladas(consumidor, origem) {
  const versoes = NOMES.map((nome) => {
    const manifesto = path.join(consumidor, "node_modules/@botozap", nome, "package.json");
    return `@botozap/${nome}@${JSON.parse(readFileSync(manifesto, "utf8")).version}`;
  });
  if (origem.tipo === "npm" && versoes.some((versao) => !versao.endsWith(`@${origem.versao}`))) {
    throw new Error(`o npm instalou ${versoes.join(", ")}, e não a ${origem.versao}`);
  }
  return versoes;
}

/** A versão do pacote que contém `arquivo`, subindo até o package.json com o `nome`. */
function versaoDoPacote(arquivo, nome) {
  for (let pasta = path.dirname(arquivo); pasta !== path.dirname(pasta); pasta = path.dirname(pasta)) {
    const manifesto = path.join(pasta, "package.json");
    if (!existsSync(manifesto)) continue;
    const lido = JSON.parse(readFileSync(manifesto, "utf8"));
    if (lido.name === nome) return lido.version;
  }
  return "?";
}

/**
 * A rodada: o SDK e o cliente MCP carregados do consumidor (o MCP pelo que o
 * `@botozap/mcp` instalado traz), a credencial e cada Evento lido, para o isolamento.
 */
function novaRodada(consumidor, { chave, url }, pasta) {
  const sdk = createRequire(path.join(consumidor, "package.json"))("@botozap/sdk");
  const doMcp = createRequire(path.join(realpathSync(path.join(consumidor, "node_modules/@botozap/mcp")), "package.json"));
  const { Client } = doMcp("@modelcontextprotocol/sdk/client/index.js");
  const { StdioClientTransport, getDefaultEnvironment } = doMcp("@modelcontextprotocol/sdk/client/stdio.js");
  const { ResourceUpdatedNotificationSchema } = doMcp("@modelcontextprotocol/sdk/types.js");
  return {
    chave,
    url,
    consumidor,
    pasta,
    sdk,
    cliente: new sdk.BotoZap({ apiKey: chave, baseUrl: url }),
    mcp: { Client, StdioClientTransport, getDefaultEnvironment, ResourceUpdatedNotificationSchema },
    versaoDoClienteMcp: versaoDoPacote(doMcp.resolve("@modelcontextprotocol/sdk/client/index.js"), "@modelcontextprotocol/sdk"),
    eventos: new Map(),
    cursor: "0",
  };
}

/** Lê o stream da chave de `after` até o fim e guarda cada Evento para o isolamento. */
async function lerEventos(r, after) {
  const eventos = [];
  let cursor = after;
  for (let pagina = 0; pagina < MAX_PAGINAS; pagina += 1) {
    const { data, paging } = await r.cliente.events.list({ after: cursor, limit: 100 });
    for (const evento of data) r.eventos.set(evento.id, evento);
    eventos.push(...data);
    cursor = paging.cursor;
    if (!paging.has_more) return { eventos, cursor };
  }
  throw new Error(`o stream de Eventos passou de ${MAX_PAGINAS} páginas`);
}

/** Relê o stream de `after` até haver um Evento para cada esperado. Devolve os rótulos que não vieram. */
async function esperarEventos(r, after, esperados) {
  const vistos = [];
  let cursor = after;
  const prazo = Date.now() + PRAZO_EVENTOS_MS;
  for (;;) {
    const lidos = await lerEventos(r, cursor);
    vistos.push(...lidos.eventos);
    cursor = lidos.cursor;
    const faltam = esperados.filter(({ achou }) => !vistos.some(achou)).map(({ rotulo }) => rotulo);
    if (faltam.length === 0 || Date.now() > prazo) return faltam;
    await dormir(1_000);
  }
}

async function conferirSdk(r) {
  const inicio = r.cursor;
  const lida = await r.cliente.messages.send({ to: NUMEROS.lida, text: TEXTO });
  const falha = await r.cliente.messages.sendTemplate({ to: NUMEROS.falha, template: TEMPLATE });
  const resposta = await r.cliente.messages.sendTemplate({ to: NUMEROS.resposta, template: TEMPLATE });
  const problemas = [
    ...problemasDoRecibo(lida, "o texto ao 001"),
    ...problemasDoRecibo(falha, "o template ao 002"),
    ...problemasDoRecibo(resposta, "o template ao 003"),
  ];
  if (typeof lida.id !== "string") problemas.push("o envio ao 001 voltou sem o id da mensagem");
  else if ((await r.cliente.messages.get(lida.id)).wamid !== lida.wamid) {
    problemas.push("a consulta da mensagem enviada ao 001 não trouxe o wamid do envio");
  }
  const faltam = await esperarEventos(r, inicio, eventosEsperados({ lida, falha, resposta }));
  problemas.push(...faltam.map((rotulo) => `não chegou pelos Eventos em ${PRAZO_EVENTOS_MS / 1000} s: ${rotulo}`));
  return {
    problemas,
    resumo:
      "texto ao 001 e a consulta da mensagem; template ao 002 com o failed 131026 e ao 003 com o delivered e a " +
      "resposta do contato, pelos Eventos",
  };
}

async function conferirErros(r) {
  try {
    await r.cliente.messages.send({ text: TEXTO });
  } catch (erro) {
    return {
      problemas: problemasDaRecusa(erro, r.sdk.BotoZapError),
      resumo: "o envio sem to volta como BotoZapError 422 missing_to, com retry after_correction",
    };
  }
  return { problemas: ["a API aceitou o envio sem to"] };
}

/** Roda um bin instalado e devolve código, sinal, stdout e stderr. */
function executar(bin, argv, { env, entrada = "" }) {
  return new Promise((resolve, reject) => {
    const filho = spawn(bin, argv, { env, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    filho.stdout.on("data", (parte) => (stdout += parte));
    filho.stderr.on("data", (parte) => (stderr += parte));
    const prazo = setTimeout(() => filho.kill("SIGKILL"), PRAZO_PROCESSO_MS);
    filho.on("error", reject);
    filho.on("close", (status, sinal) => {
      clearTimeout(prazo);
      resolve({ argv, status, sinal, stdout, stderr });
    });
    filho.stdin.end(entrada);
  });
}

/** Os problemas de uma execução da CLI, com o começo do stdout e do stderr dela, sem identificadores. */
function comSaida(rotulo, execucao, problemas) {
  const trecho = (texto) => semIdentificadores(texto).slice(0, 300).trim() || "(vazio)";
  return problemas.map(
    (problema) => `${rotulo} (botozap ${execucao.argv.join(" ")}): ${problema}; stdout: ${trecho(execucao.stdout)}; stderr: ${trecho(execucao.stderr)}`,
  );
}

async function conferirCli(r) {
  const bin = path.join(r.consumidor, "node_modules/.bin/botozap");
  const env = { ...semCredencial(process.env), NO_COLOR: "1", BOTOZAP_CONFIG_DIR: path.join(r.pasta, "config-cli"), BOTOZAP_API_KEY: r.chave, BOTOZAP_API_URL: r.url };
  // Com o FORCE_COLOR e o NO_COLOR juntos, o Node avisa no stderr, que tem de sair vazio.
  delete env.FORCE_COLOR;
  const envio = await executar(bin, ["messages", "send", "--to", NUMEROS.lida, "--text", TEXTO, "-o", "json"], { env });
  const recibo = envio.status === 0 ? jsonDe(envio.stdout) : undefined;
  const problemas = comSaida("o envio", envio, [...problemasDoJson(envio), ...(recibo ? problemasDoRecibo(recibo, "o recibo") : [])]);
  const semTo = JSON.stringify({ type: "text", text: { body: TEXTO } });
  const recusa = await executar(bin, ["messages", "send", "--stdin", "-o", "json"], { env, entrada: semTo });
  problemas.push(...comSaida("a recusa", recusa, problemasDaRecusaNaCli(recusa)));
  if (typeof recibo?.id === "string") {
    const consulta = await executar(bin, ["messages", "get", recibo.id, "-o", "json"], { env });
    const lida = consulta.status === 0 ? jsonDe(consulta.stdout) : undefined;
    const doEnvio = lida && lida.wamid !== recibo.wamid ? ["a mensagem consultada não tem o wamid do envio"] : [];
    problemas.push(...comSaida("a consulta", consulta, [...problemasDoJson(consulta), ...doEnvio]));
  } else if (envio.status === 0) {
    problemas.push("o envio pela CLI voltou sem o id da mensagem, e a consulta não rodou");
  }
  return {
    problemas,
    resumo: "messages send -o json com código 0, a recusa sem to com código 1 e o erro em JSON, e messages get -o json",
  };
}

/** Abre o bin `botozap-mcp` instalado como um app abriria, pelo stdio, e conta os `resources/updated`. */
async function abrirMcp(r) {
  const transporte = new r.mcp.StdioClientTransport({
    command: path.join(r.consumidor, "node_modules/.bin/botozap-mcp"),
    args: [],
    env: {
      ...r.mcp.getDefaultEnvironment(),
      ...(process.env.NODE_OPTIONS ? { NODE_OPTIONS: process.env.NODE_OPTIONS } : {}),
      BOTOZAP_MCP_UI_ENABLED: "false",
      BOTOZAP_API_KEY: r.chave,
      BOTOZAP_API_URL: r.url,
    },
    stderr: "pipe",
  });
  const sessao = { transporte, cliente: new r.mcp.Client({ name: "smoke-sandbox-candidato", version: "1.0.0" }), avisos: 0, vistos: 0, acordar: null };
  let stderr = "";
  transporte.stderr?.on("data", (parte) => (stderr = `${stderr}${parte}`.slice(-2_000)));
  sessao.cliente.setNotificationHandler(r.mcp.ResourceUpdatedNotificationSchema, (aviso) => {
    if (!aviso.params.uri.startsWith("botozap://events")) return;
    sessao.avisos += 1;
    sessao.acordar?.();
  });
  try {
    await sessao.cliente.connect(transporte);
  } catch (erro) {
    throw new Error(`o botozap-mcp não abriu pelo stdio: ${descrever(erro)}; stderr: ${stderr.trim() || "(vazio)"}`);
  }
  return sessao;
}

/** Derruba o processo do MCP sem aviso, como uma queda: SIGKILL, e só depois o cliente fecha. */
async function derrubar(sessao) {
  try {
    if (sessao.transporte.pid) process.kill(sessao.transporte.pid, "SIGKILL");
  } catch {
    // O processo já tinha saído: a queda que se queria já aconteceu.
  }
  await sessao.cliente.close().catch(() => {});
}

/** Espera o próximo `resources/updated` que ainda não foi visto; `false` se o prazo acaba antes. */
function proximoAviso(sessao, prazoMs) {
  if (sessao.avisos > sessao.vistos) {
    sessao.vistos = sessao.avisos;
    return Promise.resolve(true);
  }
  return new Promise((resolve) => {
    const prazo = setTimeout(() => {
      sessao.acordar = null;
      resolve(false);
    }, prazoMs);
    sessao.acordar = () => {
      clearTimeout(prazo);
      sessao.acordar = null;
      sessao.vistos = sessao.avisos;
      resolve(true);
    };
  });
}

/** Lê o recurso de Eventos do cursor guardado até o fim da página, como um app faz depois do aviso. */
async function lerPeloRecurso(sessao, estado) {
  for (let pagina = 0; pagina < MAX_PAGINAS; pagina += 1) {
    const { contents } = await sessao.cliente.readResource({ uri: `botozap://events?after=${estado.cursor}&limit=100` });
    const { data, paging } = JSON.parse(contents[0].text);
    estado.eventos.push(...data);
    estado.cursor = paging.cursor;
    if (!paging.has_more) return;
  }
  throw new Error(`o recurso de Eventos passou de ${MAX_PAGINAS} páginas`);
}

/** A cada `resources/updated`, relê o recurso, até `condicao` valer; `false` se o prazo acaba antes. */
async function esperarPeloRecurso(sessao, estado, condicao) {
  const prazo = Date.now() + PRAZO_EVENTOS_MS;
  while (!condicao(estado.eventos)) {
    const restante = prazo - Date.now();
    if (restante <= 0 || !(await proximoAviso(sessao, restante))) return false;
    await lerPeloRecurso(sessao, estado);
  }
  return true;
}

/** O recibo do `send_message`: o conteúdo estruturado ou o JSON do texto. */
function reciboDoMcp(resultado) {
  if (resultado.isError) return undefined;
  return resultado.structuredContent ?? jsonDe(resultado.content?.[0]?.text ?? "");
}

/** O primeiro processo: tools/list, send_message e o aviso do status pela assinatura. Cai com SIGKILL no fim. */
async function primeiroProcesso(r, estado) {
  const sessao = await abrirMcp(r);
  try {
    const { tools } = await sessao.cliente.listTools();
    const problemas = tools.some((tool) => tool.name === "send_message") ? [] : ["o tools/list não tem o send_message"];
    await sessao.cliente.subscribeResource({ uri: `botozap://events?after=${estado.cursor}` });
    const argumentos = { to: NUMEROS.lida, type: "text", text: { body: TEXTO } };
    const recibo = reciboDoMcp(await sessao.cliente.callTool({ name: "send_message", arguments: argumentos }));
    if (!idDoSandbox(recibo?.wamid)) return { ferramentas: tools.length, problemas: [...problemas, "o send_message não devolveu um wamid do sandbox"] };
    const doEnvio = (eventos) => eventos.some((evento) => evento.message_id === recibo.wamid);
    if (!(await esperarPeloRecurso(sessao, estado, doEnvio))) problemas.push("o resources/updated do status do send_message não chegou");
    return { ferramentas: tools.length, problemas };
  } finally {
    await derrubar(sessao);
  }
}

/** O segundo processo assina do cursor guardado e recebe os Eventos do envio feito sem nenhum processo ouvindo. */
async function segundoProcesso(r, estado, semNinguem) {
  const sessao = await abrirMcp(r);
  try {
    await sessao.cliente.subscribeResource({ uri: `botozap://events?after=${estado.cursor}` });
    const doEnvio = (eventos) =>
      ["delivered", "read"].every((sufixo) =>
        eventos.some((evento) => evento.type === `whatsapp.message.${sufixo}` && evento.message_id === semNinguem.wamid),
      );
    return (await esperarPeloRecurso(sessao, estado, doEnvio))
      ? []
      : ["o processo aberto de novo com o cursor não recebeu os Eventos do envio feito com o MCP fora do ar"];
  } finally {
    await sessao.cliente.close().catch(() => {});
  }
}

async function conferirMcp(r) {
  r.cursor = (await lerEventos(r, r.cursor)).cursor;
  const inicio = r.cursor;
  const estado = { cursor: inicio, eventos: [] };
  const primeiro = await primeiroProcesso(r, estado);
  const semNinguem = await r.cliente.messages.send({ to: NUMEROS.lida, text: TEXTO });
  const problemas = [...primeiro.problemas, ...(await segundoProcesso(r, estado, semNinguem))];
  const fim = BigInt(estado.cursor);
  const doSdk = (await lerEventos(r, inicio)).eventos.filter((evento) => BigInt(evento.cursor) <= fim);
  problemas.push(...problemasDaReconexao(estado.eventos, doSdk));
  for (const evento of estado.eventos) r.eventos.set(evento.id, evento);
  return {
    problemas,
    resumo:
      `${primeiro.ferramentas} ferramentas no tools/list, o send_message e o resources/updated do status; o processo ` +
      `caiu (SIGKILL), e o aberto de novo com o cursor leu o envio feito no intervalo: ${estado.eventos.length} Eventos ` +
      `pelos dois, nenhum perdido nem repetido (cliente MCP: @modelcontextprotocol/sdk@${r.versaoDoClienteMcp} do @botozap/mcp instalado)`,
  };
}

/** As mensagens que a chave lista, das mais novas, até MAX_PAGINAS_MENSAGENS páginas. */
async function listarMensagens(r) {
  const mensagens = [];
  let after;
  for (let pagina = 0; pagina < MAX_PAGINAS_MENSAGENS; pagina += 1) {
    const { data, paging } = await r.cliente.messages.list({ limit: 100, after });
    mensagens.push(...data);
    if (!paging.next) return { mensagens, todas: true };
    after = paging.next;
  }
  return { mensagens, todas: false };
}

async function conferirIsolamento(r) {
  r.cursor = (await lerEventos(r, r.cursor)).cursor;
  const { mensagens, todas } = await listarMensagens(r);
  const eventos = [...r.eventos.values()];
  const semId = mensagens.filter((mensagem) => mensagem.wamid == null && mensagem.external_id == null).length;
  return {
    problemas: problemasDeIsolamento(eventos, mensagens),
    resumo:
      `${eventos.length} Eventos do stream, todos do ambiente sandbox, e ${mensagens.length} mensagens` +
      `${todas ? "" : ` (as ${mensagens.length} mais novas)`} com identificador do sandbox` +
      `${semId > 0 ? `, ${semId} sem identificador nenhum` : ""}`,
  };
}

const CONFERENCIAS = [
  ["SDK", conferirSdk],
  ["erros", conferirErros],
  ["CLI em script", conferirCli],
  ["MCP stdio", conferirMcp],
  ["isolamento", conferirIsolamento],
];

/** Roda cada conferência, imprime o resultado e devolve as que falharam. */
async function conferir(r, log) {
  r.cursor = (await lerEventos(r, "0")).cursor;
  const falharam = [];
  for (const [nome, conferencia] of CONFERENCIAS) {
    const { problemas, resumo } = await conferencia(r).catch((erro) => ({ problemas: [descrever(erro)] }));
    if (problemas.length === 0) {
      log(`ok      ${nome}: ${resumo}`);
      continue;
    }
    falharam.push(nome);
    log(`FALHOU  ${nome}:`);
    for (const problema of problemas) log(`  - ${problema}`);
  }
  return falharam;
}

async function main(argv, env) {
  const origem = lerArgumentos(argv);
  if (!origem) {
    console.error(USO);
    return 2;
  }
  const lida = credencial(env);
  if (lida.recusa) {
    console.error(lida.recusa);
    return 1;
  }
  const log = (texto) => process.stdout.write(`${mascarar(texto, lida.chave)}\n`);
  const pasta = mkdtempSync(path.join(tmpdir(), "botozap-smoke-candidato-"));
  try {
    log(`Smoke do candidato no sandbox: chave ${PREFIXO}*** em ${lida.url}`);
    await conferirIdentidade(lida);
    const consumidor = montarConsumidor(origem, pasta, log);
    log(`Instalados: ${versoesInstaladas(consumidor, origem).join(", ")}\n`);
    const vigia = setTimeout(() => {
      process.stderr.write(`Smoke do candidato no sandbox: as conferências passaram de ${PRAZO_CONFERENCIAS_MS / 60_000} min\n`);
      process.exit(1);
    }, PRAZO_CONFERENCIAS_MS);
    const falharam = await conferir(novaRodada(consumidor, lida, pasta), log).finally(() => clearTimeout(vigia));
    if (falharam.length > 0) {
      log(`\nSmoke do candidato no sandbox: reprovado em ${falharam.join(", ")}.`);
      return 1;
    }
    log("\nSmoke do candidato no sandbox: aprovado.");
    return 0;
  } catch (erro) {
    process.stderr.write(`${mascarar(`Smoke do candidato no sandbox: ${descrever(erro)}`, lida.chave)}\n`);
    return 1;
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
}

if (ehPrincipal(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2), process.env);
}
