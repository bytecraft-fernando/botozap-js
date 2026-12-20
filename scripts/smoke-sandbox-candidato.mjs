// Smoke do candidato no sandbox (botozap#423, fase 5). Instala o SDK, a CLI e o MCP
// do candidato numa pasta temporária e confere, contra a API de verdade e com uma
// chave sandbox, sem mensagem real:
//
//   - SDK: o texto para o +5500000000001 e a consulta da mensagem; o template para o
//     002, com o `whatsapp.message.failed` e o erro 131026 pelos Eventos; o template
//     para o 003, com o `delivered` e, depois dele, a resposta do contato pelos Eventos.
//     O 002 e o 003 vão por template porque só o 001 tem a janela de 24h sempre aberta.
//     O 003 responde no máximo uma vez a cada 5 minutos: se a rodada anterior ganhou a
//     resposta dele há menos que isso, o SDK espera o intervalo fechar antes de enviar.
//   - Erros: o envio sem `to` volta como BotoZapError com o `code` e o `retry` do
//     contrato.
//   - CLI em script: o mesmo envio com `-o json` e código 0, a recusa com código 1 e o
//     erro em JSON no stderr, e a consulta com `messages get -o json`. A CLI não tem
//     comando de Eventos: eles ficam com o SDK e o MCP.
//   - MCP stdio, pelo bin do pacote instalado: o `tools/list`, o `send_message` com o
//     recibo do sandbox e a assinatura do recurso de Eventos, com o `resources/updated`
//     do status. Depois o processo cai (SIGKILL) e um envio acontece sem nenhum processo
//     ouvindo. O script espera pelo SDK que os Eventos desse envio já estejam no stream,
//     e só então um processo novo assina do cursor guardado: ele os recupera pelo cursor,
//     e não como aviso ao vivo. Os Eventos que os dois processos leram são, um a um e na
//     ordem, os que o SDK lista no mesmo intervalo.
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
// Sem argumento, o candidato é o commit da versão. Num commit com changeset pendente não
// há o que preparar: o smoke avisa e pula, com código 0, sem chamar a API. No GitHub
// Actions, o aviso sai também como aviso da rodada.
//
// No GitHub Actions, o resumo do job registra o desfecho, qualquer que seja: pulado,
// aprovado ou reprovado (com o candidato e as versões instaladas) ou não concluído.
//
// Garantias:
//   - Só roda com chave sandbox (`bz_sandbox_`, em BOTOZAP_API_KEY) e com a URL da API
//     em BOTOZAP_API_URL, sem valor padrão. Antes de instalar, confere pelo `GET /v1/me`
//     que a chave é do ambiente sandbox e tem os escopos do smoke (ESCOPOS).
//   - A chave sai do ambiente do processo assim que é lida: o preparar, o pnpm e todo
//     processo filho nascem sem ela. Só a CLI e o MCP a recebem, pelo ambiente que o
//     script monta para eles.
//   - Toda linha que o script imprime sai sem a chave, sem UUID (os ids da Conta, do
//     número, da conversa e do contato) e sem wamid de fora do sandbox (um wamid real
//     carrega o telefone), inclusive nos erros do SDK, da API, da CLI e do MCP. A saída
//     do preparar e do pnpm vai direto ao terminal: eles não falam com a API.
//   - O cliente MCP é o `@modelcontextprotocol/sdk` que o `@botozap/mcp` instalado traz:
//     nenhuma dependência nova no lockfile.
//   - O `GET /v1/me` tem prazo de 30 s, e as conferências, de 10 min. A pasta temporária
//     é apagada no fim, inclusive quando esse prazo estoura.
//
// SMOKE_PRAZO_EVENTOS_MS muda o prazo de cada espera por Eventos (60 s por padrão), e
// SMOKE_PRAZO_CONFERENCIAS_MS, o das conferências (10 min); o teste usa prazos curtos para
// reprovar sem esperar minutos.
import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { problemasDoJson } from "./cliente-cli.mjs";
import { ehPrincipal } from "./principal.mjs";
import { changesetsPendentes, conferirArquivo, lerRegistro, preparar } from "./publicar.mjs";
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
const PRAZO_ME_MS = 30_000;
const PRAZO_PROCESSO_MS = 60_000;
/** 10 min: cabe a espera de até 5 min pelo intervalo da resposta do 003, antes do envio a ele. */
const PRAZO_CONFERENCIAS_MS = 10 * 60_000;
/** O contato 003 responde no máximo uma vez a cada 5 minutos (`SANDBOX_REPLY_INTERVAL_MS` da API). */
const INTERVALO_DA_RESPOSTA_MS = 5 * 60_000;
/** Folga sobre o intervalo, para o relógio desta máquina e o da API não precisarem bater. */
const FOLGA_DA_RESPOSTA_MS = 15_000;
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

const DO_BOTOZAP = ["BOTOZAP_API_KEY", "BOTOZAP_API_URL", "BOTOZAP_CONFIG_DIR"];

/** O ambiente de quem roda, sem as variáveis do BotoZap: o dos processos que não usam a chave. Pura. */
export function semCredencial(env) {
  const copia = { ...env };
  for (const nome of DO_BOTOZAP) delete copia[nome];
  return copia;
}

/** O prazo em ms da variável `nome`, se for um inteiro positivo; senão, `padrao`. Pura. */
function prazoDoAmbiente(env, nome, padrao) {
  const ms = Number(env[nome]);
  return Number.isInteger(ms) && ms > 0 ? ms : padrao;
}

/** O prazo de cada espera por Eventos: SMOKE_PRAZO_EVENTOS_MS, ou 60 s. Pura. */
export function prazoDosEventos(env) {
  return prazoDoAmbiente(env, "SMOKE_PRAZO_EVENTOS_MS", PRAZO_EVENTOS_MS);
}

/** O prazo das conferências, do vigia: SMOKE_PRAZO_CONFERENCIAS_MS, ou 10 min. Pura. */
export function prazoDasConferencias(env) {
  return prazoDoAmbiente(env, "SMOKE_PRAZO_CONFERENCIAS_MS", PRAZO_CONFERENCIAS_MS);
}

/**
 * Por que o smoke pula, ou `null` quando ele roda. Sem `--versao`, o candidato é o commit
 * da versão: num commit com changeset pendente, o preparar não tem o que validar. Pura.
 */
export function motivoDoPulo(origem, pendentes) {
  if (origem.tipo !== "preparar" || pendentes.length === 0) return null;
  return (
    `Sem versao, o smoke do candidato só roda no commit da versão, e este commit tem ${pendentes.length} ` +
    "changeset(s) pendente(s). Para conferir um candidato, dispare com a entrada versao (a versão publicada, " +
    "como 1.0.0-rc.0) ou no commit do PR de versão."
  );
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
 * sandbox: toda linha do log público do CI passa por aqui. Pura.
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

/** O Evento de status `sufixo` da mensagem do recibo. Pura. */
const eventoDe = (recibo, sufixo) => (evento) => evento.type === `whatsapp.message.${sufixo}` && evento.message_id === recibo.wamid;
/** A mensagem recebida do contato 003: a resposta simulada do sandbox. */
const respostaDo003 = (evento) =>
  evento.type === "whatsapp.message.received" && digitos(evento.data?.contact?.wa_id ?? evento.data?.message?.from) === digitos(NUMEROS.resposta);

/**
 * Quanto esperar antes do envio ao 003. O contato de teste responde no máximo uma vez a cada 5
 * minutos, e a rodada anterior (o `--tarballs` antes do `--versao`, ou o job repetido) pode ter
 * acabado de ganhar a resposta dele. Conta do `created_at` da última resposta no stream, com
 * folga para o relógio. Pura.
 */
export function esperaPelaRespostaDo003(eventos, agora) {
  const ultima = eventos.reduce((maior, evento) => {
    const quando = respostaDo003(evento) ? Date.parse(evento.created_at) : Number.NaN;
    return Number.isFinite(quando) && quando > maior ? quando : maior;
  }, Number.NEGATIVE_INFINITY);
  return Math.max(0, ultima + INTERVALO_DA_RESPOSTA_MS + FOLGA_DA_RESPOSTA_MS - agora);
}

/**
 * Os Eventos que os três envios do SDK geram no sandbox, cada um com o rótulo que falta
 * se não vier. `achou` recebe o Evento e tudo o que já se viu do stream. A resposta
 * simulada do 003 não cita o envio: ela fica amarrada a ele por vir depois do delivered
 * dele, no mesmo stream. Pura.
 */
export function eventosEsperados({ lida, falha, resposta }) {
  const com131026 = (evento) => (evento.data?.errors ?? []).some((erro) => erro?.code === 131026);
  const depoisDoEntregue = (evento, vistos) =>
    vistos.some((outro) => eventoDe(resposta, "delivered")(outro) && BigInt(outro.cursor) < BigInt(evento.cursor));
  return [
    { rotulo: "o delivered do 001", achou: eventoDe(lida, "delivered") },
    { rotulo: "o read do 001", achou: eventoDe(lida, "read") },
    { rotulo: "o failed do 002 com o erro 131026", achou: (evento) => eventoDe(falha, "failed")(evento) && com131026(evento) },
    { rotulo: "o delivered do 003", achou: eventoDe(resposta, "delivered") },
    {
      rotulo: "a resposta do contato 003, depois do delivered do envio",
      achou: (evento, vistos) => respostaDo003(evento) && depoisDoEntregue(evento, vistos),
    },
  ];
}

/**
 * Os Eventos que têm de estar no stream antes de o MCP voltar: o read do envio do
 * primeiro processo, se ele saiu, e o delivered e o read do envio feito com o MCP fora
 * do ar. O processo novo só os pode ter pelo cursor. Pura.
 */
export function eventosComOMcpForaDoAr(doPrimeiro, semNinguem) {
  return [
    ...(idDoSandbox(doPrimeiro?.wamid) ? [{ rotulo: "o read do envio do primeiro processo", achou: eventoDe(doPrimeiro, "read") }] : []),
    { rotulo: "o delivered do envio com o MCP fora do ar", achou: eventoDe(semNinguem, "delivered") },
    { rotulo: "o read do envio com o MCP fora do ar", achou: eventoDe(semNinguem, "read") },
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

/** O `GET /v1/me` com prazo, do pedido ao fim do corpo: uma API pendurada não segura o job. */
async function lerIdentidade({ chave, url }, prazoMs) {
  try {
    const resposta = await fetch(`${url}/me`, {
      headers: { authorization: `Bearer ${chave}`, accept: "application/json" },
      signal: AbortSignal.timeout(prazoMs),
    });
    return { status: resposta.status, ok: resposta.ok, corpo: jsonDe(await resposta.text()) };
  } catch (erro) {
    if (erro?.name === "TimeoutError") throw new Error(`a API não respondeu ao GET /v1/me em ${prazoMs / 1000} s`);
    // O `fetch` diz só "fetch failed", e a causa fica no `cause`: ECONNREFUSED, EADDRNOTAVAIL.
    const causa = erro?.cause?.code;
    if (causa) throw new Error(`o GET /v1/me falhou: ${erro.message} (${causa})`, { cause: erro });
    throw erro;
  }
}

/**
 * Antes de instalar: a chave é do ambiente sandbox e tem os escopos do smoke. Lança com
 * o motivo; a chave recusada pela API (vencida, revogada) para aqui.
 */
export async function conferirIdentidade(credencial, prazoMs = PRAZO_ME_MS) {
  const resposta = await lerIdentidade(credencial, prazoMs);
  if (!resposta.ok) {
    const { code = "sem código", message = "" } = resposta.corpo?.error ?? {};
    throw new Error(`a API recusou a chave no GET /v1/me (${resposta.status} ${code}${message ? `: ${message}` : ""})`);
  }
  const { environment, scopes } = resposta.corpo?.data ?? {};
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

/** Confere os tarballs contra o publicacao.json do preparar e devolve de que commit eles são. */
function conferirTarballs(pasta, log) {
  const registro = lerRegistro(pasta);
  for (const pacote of registro.pacotes) conferirArquivo(pasta, pacote);
  const candidato = `os tarballs do release:preparar no commit ${registro.commit}`;
  log(`Candidato: ${candidato}`);
  for (const pacote of registro.pacotes) log(`  ${pacote.nome}@${pacote.versao} ${pacote.integrity}`);
  return candidato;
}

/**
 * O consumidor com os três pacotes do candidato instalados e de onde eles vêm. Sem
 * `--consumidor`, ele nasce em `pasta`.
 */
function montarConsumidor(origem, pasta, log) {
  if (origem.tipo === "consumidor") return { consumidor: origem.pasta, candidato: "o consumidor já instalado (--consumidor)" };
  // O preparar roda aqui dentro, e não pelo `release:preparar`: o smoke não publica, e o
  // "próximo passo" do comando apontaria para uma pasta que some no fim.
  const fonte = origem.tipo === "preparar" ? { tipo: "tarballs", pasta: preparar(path.join(pasta, "preparar")).pasta } : origem;
  const candidato =
    fonte.tipo === "tarballs" ? conferirTarballs(fonte.pasta, log) : `@botozap/sdk, @botozap/cli e @botozap/mcp ${fonte.versao}, do registro do npm`;
  if (fonte.tipo !== "tarballs") log(`Candidato: ${candidato}`);
  const consumidor = path.join(pasta, "consumidor");
  mkdirSync(consumidor);
  const { workspace, pacotes } = instalacao(fonte);
  writeFileSync(path.join(consumidor, "package.json"), '{ "name": "botozap-smoke-candidato", "private": true }\n');
  writeFileSync(path.join(consumidor, "pnpm-workspace.yaml"), workspace);
  rodar("pnpm", ["add", ...pacotes], consumidor);
  return { consumidor, candidato };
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
 * `@botozap/mcp` instalado traz), a credencial, o prazo das esperas por Eventos e cada
 * Evento lido, para o isolamento.
 */
function novaRodada(consumidor, { chave, url }, { pasta, prazoEventosMs }) {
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
    prazoEventosMs,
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

/**
 * Relê o stream de `after` até haver um Evento para cada esperado, ou até o prazo.
 * Devolve os rótulos que não vieram e o cursor até onde leu.
 */
async function esperarEventos(r, after, esperados) {
  const vistos = [];
  let cursor = after;
  const prazo = Date.now() + r.prazoEventosMs;
  for (;;) {
    const lidos = await lerEventos(r, cursor);
    vistos.push(...lidos.eventos);
    cursor = lidos.cursor;
    const faltam = esperados.filter(({ achou }) => !vistos.some((evento) => achou(evento, vistos))).map(({ rotulo }) => rotulo);
    if (faltam.length === 0 || Date.now() > prazo) return { faltam, cursor };
    await dormir(1_000);
  }
}

/** Os rótulos que não vieram, como problemas da conferência. */
const naoChegaram = (r, faltam, contexto = "") =>
  faltam.map((rotulo) => `não chegou pelos Eventos em ${r.prazoEventosMs / 1000} s${contexto}: ${rotulo}`);

async function conferirSdk(r) {
  const espera = esperaPelaRespostaDo003([...r.eventos.values()], Date.now());
  if (espera > 0) await dormir(espera);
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
  const { faltam } = await esperarEventos(r, inicio, eventosEsperados({ lida, falha, resposta }));
  problemas.push(...naoChegaram(r, faltam));
  return {
    problemas,
    resumo:
      "texto ao 001 e a consulta da mensagem; template ao 002 com o failed 131026 e ao 003 com o delivered e, " +
      "depois dele, a resposta do contato, pelos Eventos" +
      (espera > 0 ? ` (antes, ${Math.ceil(espera / 1000)} s de espera pelo intervalo da resposta do 003)` : ""),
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
  const sessao = {
    transporte,
    cliente: new r.mcp.Client({ name: "smoke-sandbox-candidato", version: "1.0.0" }),
    prazoEventosMs: r.prazoEventosMs,
    avisos: 0,
    vistos: 0,
    acordar: null,
  };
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

/** A cada `resources/updated`, relê o recurso, até `condicao(estado)` valer; `false` se o prazo acaba antes. */
async function esperarPeloRecurso(sessao, estado, condicao) {
  const prazo = Date.now() + sessao.prazoEventosMs;
  while (!condicao(estado)) {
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

/**
 * O primeiro processo: tools/list, send_message com o recibo do sandbox e o aviso do
 * status pela assinatura. Cai com SIGKILL no fim.
 */
async function primeiroProcesso(r, estado) {
  const sessao = await abrirMcp(r);
  try {
    const { tools } = await sessao.cliente.listTools();
    const problemas = tools.some((tool) => tool.name === "send_message") ? [] : ["o tools/list não tem o send_message"];
    await sessao.cliente.subscribeResource({ uri: `botozap://events?after=${estado.cursor}` });
    const argumentos = { to: NUMEROS.lida, type: "text", text: { body: TEXTO } };
    const recibo = reciboDoMcp(await sessao.cliente.callTool({ name: "send_message", arguments: argumentos }));
    problemas.push(...problemasDoRecibo(recibo, "o recibo do send_message"));
    if (!idDoSandbox(recibo?.wamid)) return { ferramentas: tools.length, problemas, recibo };
    const doEnvio = ({ eventos }) => eventos.some((evento) => evento.message_id === recibo.wamid);
    if (!(await esperarPeloRecurso(sessao, estado, doEnvio))) problemas.push("o resources/updated do status do send_message não chegou");
    return { ferramentas: tools.length, problemas, recibo };
  } finally {
    await derrubar(sessao);
  }
}

/**
 * O segundo processo assina do cursor guardado e tem de ler, pelo cursor, o stream até
 * `alvo`: os Eventos que entraram enquanto nenhum processo ouvia.
 */
async function segundoProcesso(r, estado, alvo) {
  const sessao = await abrirMcp(r);
  try {
    await sessao.cliente.subscribeResource({ uri: `botozap://events?after=${estado.cursor}` });
    const recuperou = (lido) => BigInt(lido.cursor) >= BigInt(alvo);
    if (await esperarPeloRecurso(sessao, estado, recuperou)) return [];
    return [
      "o processo aberto de novo não recuperou pelo cursor os Eventos que entraram com o MCP fora do ar " +
        `(leu até o cursor ${estado.cursor}, e o stream já ia até o ${alvo})`,
    ];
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
  // Com o MCP fora do ar, espera pelo SDK que os Eventos já estejam no stream: o processo
  // novo não os vê nascer e só os tem pelo cursor guardado. A espera lê desde o início da
  // conferência, porque o read do primeiro envio pode ter chegado antes da queda.
  const foraDoAr = await esperarEventos(r, inicio, eventosComOMcpForaDoAr(primeiro.recibo, semNinguem));
  const problemas = [...primeiro.problemas, ...naoChegaram(r, foraDoAr.faltam, ", com o MCP fora do ar")];
  problemas.push(...(await segundoProcesso(r, estado, foraDoAr.cursor)));
  const fim = BigInt(estado.cursor);
  const doSdk = (await lerEventos(r, inicio)).eventos.filter((evento) => BigInt(evento.cursor) <= fim);
  problemas.push(...problemasDaReconexao(estado.eventos, doSdk));
  for (const evento of estado.eventos) r.eventos.set(evento.id, evento);
  return {
    problemas,
    resumo:
      `${primeiro.ferramentas} ferramentas no tools/list, o send_message e o resources/updated do status; o processo ` +
      "caiu (SIGKILL), os Eventos do envio feito com ele fora do ar entraram no stream, e o aberto de novo os " +
      `recuperou pelo cursor: ${estado.eventos.length} Eventos pelos dois, nenhum perdido nem repetido ` +
      `(cliente MCP: @modelcontextprotocol/sdk@${r.versaoDoClienteMcp} do @botozap/mcp instalado)`,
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

/** No GitHub Actions, acrescenta ao resumo do job o desfecho e um parágrafo por linha. */
function resumirNoJob(env, desfecho, linhas) {
  if (env.GITHUB_ACTIONS !== "true" || !env.GITHUB_STEP_SUMMARY) return;
  appendFileSync(env.GITHUB_STEP_SUMMARY, `### Smoke do candidato no sandbox: ${desfecho}\n\n${linhas.join("\n\n")}\n`);
}

/** Avisa o pulo no log e, no GitHub Actions, como aviso da rodada e no resumo do job. */
function avisarPulo(motivo, env) {
  console.log(`Smoke do candidato no sandbox: pulado. ${motivo}`);
  if (env.GITHUB_ACTIONS === "true") console.log(`::warning title=Smoke do candidato pulado::${motivo}`);
  resumirNoJob(env, "pulado", [motivo]);
}

/**
 * Confere a chave, instala o candidato e roda as conferências. Toda linha, no log e no
 * resumo do job, sai sem a chave e sem identificadores, e a pasta temporária some no
 * fim, até no estouro do prazo.
 */
async function verificarCandidato(origem, lida, env) {
  const limpo = (texto) => semIdentificadores(mascarar(texto, lida.chave));
  const log = (texto) => process.stdout.write(`${limpo(texto)}\n`);
  const resumir = (desfecho, linhas) => resumirNoJob(env, desfecho, linhas.map(limpo));
  const naoConcluiu = (motivo) => {
    process.stderr.write(`${limpo(`Smoke do candidato no sandbox: ${motivo}`)}\n`);
    resumir("não concluído", [motivo]);
  };
  const pasta = mkdtempSync(path.join(tmpdir(), "botozap-smoke-candidato-"));
  const apagar = () => rmSync(pasta, { recursive: true, force: true });
  try {
    log(`Smoke do candidato no sandbox: chave ${PREFIXO}*** em ${lida.url}`);
    await conferirIdentidade(lida);
    const { consumidor, candidato } = montarConsumidor(origem, pasta, log);
    const instalados = `Instalados: ${versoesInstaladas(consumidor, origem).join(", ")}`;
    log(`${instalados}\n`);
    const prazo = prazoDasConferencias(env);
    const vigia = setTimeout(() => {
      naoConcluiu(`as conferências passaram de ${prazo / 1000} s`);
      apagar();
      process.exit(1);
    }, prazo);
    const rodada = novaRodada(consumidor, lida, { pasta, prazoEventosMs: prazoDosEventos(env) });
    const falharam = await conferir(rodada, log).finally(() => clearTimeout(vigia));
    const desfecho = falharam.length > 0 ? `reprovado em ${falharam.join(", ")}` : "aprovado";
    log(`\nSmoke do candidato no sandbox: ${desfecho}.`);
    resumir(desfecho, [`Candidato: ${candidato}`, instalados]);
    return falharam.length > 0 ? 1 : 0;
  } catch (erro) {
    naoConcluiu(descrever(erro));
    return 1;
  } finally {
    apagar();
  }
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
  // Daqui em diante a chave só existe em `lida`: o preparar, o pnpm e todo processo filho nascem sem ela.
  for (const nome of DO_BOTOZAP) delete env[nome];
  const pulo = motivoDoPulo(origem, origem.tipo === "preparar" ? changesetsPendentes(RAIZ) : []);
  if (pulo) {
    avisarPulo(pulo, env);
    return 0;
  }
  return verificarCandidato(origem, lida, env);
}

if (ehPrincipal(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2), process.env);
}
