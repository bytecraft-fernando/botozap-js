// O smoke do candidato contra uma API local que imita o sandbox, sem rede: o
// consumidor usa os pacotes construídos do workspace (rode `pnpm build` antes), e
// todo processo da rodada carrega a guarda de rede do cliente de referência da CLI e
// um preload que diz à API local de qual programa vem cada pedido (o script, a CLI
// ou o MCP), para ela poder responder diferente ao MCP.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { changesetsPendentes } from "./publicar.mjs";
import {
  conferirIdentidade,
  credencial,
  ESCOPOS,
  esperaPelaRespostaDo003,
  eventosComOMcpForaDoAr,
  eventosEsperados,
  idDoSandbox,
  instalacao,
  lerArgumentos,
  mascarar,
  motivoDoPulo,
  prazoDasConferencias,
  prazoDosEventos,
  PREFIXO,
  problemasDaReconexao,
  problemasDaRecusa,
  problemasDaRecusaNaCli,
  problemasDeIsolamento,
  semCredencial,
  semIdentificadores,
} from "./smoke-sandbox-candidato.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = path.join(ROOT, "scripts/smoke-sandbox-candidato.mjs");
const GUARDA = path.join(ROOT, "scripts/cliente-cli-rede.cjs");
/** Os escopos da credencial sandbox da base do MCP publicado: o catálogo que um app veria. */
const ESCOPOS_DA_CHAVE = JSON.parse(readFileSync(path.join(ROOT, "packages/mcp/tests/fixtures/mcp-publicado.json"), "utf8"))
  .perfis.sandbox.identidade.scopes;
const WAMID_REAL = "wamid.HBgNNTUxMTk4ODg4Nzc3NxUCABEYEjAwRkZCQzA3QzM0";
const CONTA = "00000000-0000-4000-8000-000000000001";

/** Preload de todo processo da rodada: cada pedido leva o programa que o fez. */
const IDENTIFICA = `"use strict";
const original = globalThis.fetch;
const programa = process.argv[1] ?? "";
globalThis.fetch = (entrada, opcoes = {}) => {
  const headers = new Headers(opcoes.headers ?? (entrada instanceof Request ? entrada.headers : undefined));
  headers.set("x-smoke-programa", programa);
  return original(entrada, { ...opcoes, headers });
};
`;

const pastas = [];
let consumidor;
let identifica;

/** Uma pasta temporária, apagada no fim do arquivo. */
function pastaTemporaria(prefixo) {
  const pasta = mkdtempSync(path.join(tmpdir(), prefixo));
  pastas.push(pasta);
  return pasta;
}

/**
 * Um consumidor com o SDK, a CLI e o MCP do workspace no lugar dos tarballs: os
 * pacotes por link e os bins como o pnpm os escreve (`exec`, para o pid ser o do Node).
 */
function consumidorDoWorkspace() {
  for (const nome of ["sdk", "cli", "mcp"]) {
    assert.ok(existsSync(path.join(ROOT, "packages", nome, "dist")), `packages/${nome}/dist não existe: rode \`pnpm build\` antes`);
  }
  const pasta = pastaTemporaria("botozap-smoke-candidato-consumidor-");
  mkdirSync(path.join(pasta, "node_modules/@botozap"), { recursive: true });
  mkdirSync(path.join(pasta, "node_modules/.bin"));
  writeFileSync(path.join(pasta, "package.json"), '{ "name": "consumidor-do-teste", "private": true }\n');
  for (const nome of ["sdk", "cli", "mcp"]) symlinkSync(path.join(ROOT, "packages", nome), path.join(pasta, "node_modules/@botozap", nome), "dir");
  for (const [bin, pacote] of [["botozap", "cli"], ["botozap-mcp", "mcp"]]) {
    const arquivo = path.join(pasta, "node_modules/.bin", bin);
    const programa = path.join(ROOT, "packages", pacote, "dist/index.js");
    writeFileSync(arquivo, `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(programa)} "$@"\n`);
    chmodSync(arquivo, 0o755);
  }
  return pasta;
}

before(() => {
  consumidor = consumidorDoWorkspace();
  identifica = path.join(pastaTemporaria("botozap-smoke-candidato-preload-"), "identifica.cjs");
  writeFileSync(identifica, IDENTIFICA);
});
after(() => pastas.forEach((pasta) => rmSync(pasta, { recursive: true, force: true })));

const novaChave = (prefixo = PREFIXO) => `${prefixo}${randomBytes(16).toString("hex")}`;
const wamidDoSandbox = () => `wamid.sandbox.${randomBytes(16).toString("hex")}`;

function jsonDe(texto) {
  try {
    return JSON.parse(texto);
  } catch {
    return undefined;
  }
}

/** De qual programa veio o pedido, pelo cabeçalho do preload. */
function programaDo(req) {
  const programa = String(req.headers["x-smoke-programa"] ?? "");
  if (programa.includes(`${path.sep}mcp${path.sep}dist${path.sep}`)) return "mcp";
  if (programa.includes(`${path.sep}cli${path.sep}dist${path.sep}`)) return "cli";
  return programa === SCRIPT ? "script" : "outro";
}

/**
 * Uma página do stream como o MCP a veria se lesse errado: repete o primeiro Evento e
 * perde os `read`. O `paging` segue o da página certa.
 */
function embaralhadaParaOMcp(pagina) {
  const semRead = pagina.filter((evento) => evento.type !== "whatsapp.message.read");
  return semRead.length > 0 ? [semRead[0], ...semRead] : semRead;
}

/**
 * O stream e o ciclo do sandbox: cada Evento ganha o cursor seguinte, e cada envio gera
 * os Eventos do número fictício, um passo a cada `passoMs`. O 001 é entregue e lido, o
 * 002 falha com `codigoDaFalha`, o 003 é entregue e o contato responde.
 */
function cicloDoSandbox({ eventos, mensagens, passoMs, codigoDaFalha }) {
  const acrescentar = (evento) => eventos.push({ ...evento, cursor: String(eventos.length + 1) });
  const doStatus = (tipo, mensagem, data) =>
    acrescentar({
      id: randomUUID(),
      type: tipo,
      environment: "sandbox",
      message_id: mensagem.wamid,
      external_id: mensagem.wamid,
      message_resource_id: mensagem.id,
      occurred_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
      data,
    });
  const passo = (mensagem, numero, nome) => {
    if (nome !== "resposta") {
      mensagem.status = nome;
      const erros = nome === "failed" ? { errors: [{ code: codigoDaFalha, title: "Message undeliverable" }] } : {};
      return doStatus(`whatsapp.message.${nome}`, mensagem, { status: nome, message_id: mensagem.wamid, recipient_id: numero, ...erros });
    }
    const recebida = { id: randomUUID(), wamid: wamidDoSandbox(), external_id: null, direction: "inbound", status: "received" };
    recebida.external_id = recebida.wamid;
    mensagens.push(recebida);
    doStatus("whatsapp.message.received", recebida, { message: { id: recebida.wamid, direction: "inbound", type: "text" }, contact: { wa_id: numero, profile_name: "Contato Sandbox" } });
  };
  const ciclo = (mensagem, numero) => {
    const passos = { "5500000000001": ["delivered", "read"], "5500000000002": ["failed"], "5500000000003": ["delivered", "resposta"] }[numero];
    passos.forEach((nome, indice) => setTimeout(() => passo(mensagem, numero, nome), passoMs * (indice + 1)));
  };
  return { acrescentar, ciclo };
}

/**
 * O servidor da API local, em `/api/v1`. Só aceita a chave da rodada, e cada pedido
 * guarda o programa que o fez e quantos Eventos o stream tinha naquele momento.
 */
async function servirApi(chave, rotear, eventos) {
  const pedidos = [];
  const servidor = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    let texto = "";
    for await (const parte of req) texto += parte;
    const pedido = {
      metodo: req.method,
      caminho: url.pathname.replace(/^\/api\/v1/, ""),
      autorizacao: req.headers.authorization,
      corpo: jsonDe(texto),
      programa: programaDo(req),
      eventosNoStream: eventos.length,
    };
    pedidos.push(pedido);
    const [status, resposta] =
      pedido.autorizacao === `Bearer ${chave}`
        ? rotear({ ...pedido, params: url.searchParams })
        : [401, { error: { code: "unauthorized", message: "Chave de API inválida." } }];
    pedido.wamid = resposta.wamid;
    res.writeHead(status, { "content-type": "application/json", connection: "close" });
    res.end(JSON.stringify(resposta));
  });
  await new Promise((resolve) => servidor.listen(0, "127.0.0.1", resolve));
  return {
    url: `http://127.0.0.1:${servidor.address().port}/api/v1`,
    pedidos,
    eventos,
    fechar: () => new Promise((resolve) => servidor.close(resolve)),
  };
}

/**
 * API local do sandbox. O envio segue os números fictícios como o sandbox de verdade
 * (ver `cicloDoSandbox`); texto livre fora do 001 cai na janela de 24h. As opções mudam
 * o comportamento:
 *   - `eventosIniciais`: já estão no stream; `me`: troca a resposta do GET /v1/me;
 *   - `passoMs`: o intervalo entre os passos do ciclo (40 ms por padrão);
 *   - `codigoDaFalha`: o erro do failed do 002 (131026 por padrão);
 *   - `recusaDoTemplate`: o template ao 002 volta 400 com essa mensagem;
 *   - `mcpErrado`: o MCP lê o stream repetindo e perdendo Evento, e o recibo do
 *     send_message volta sem `sandbox`;
 *   - `mcpSemVolta`: o MCP aberto de novo (o do segundo GET /v1/me) não recupera nada pelo
 *     cursor: toda página de Eventos que ele pede volta vazia, com o cursor que ele mandou.
 */
async function apiDoSandbox(chave, opcoes = {}) {
  const { eventosIniciais = [], me, passoMs = 40, codigoDaFalha = 131026, recusaDoTemplate, mcpErrado = false, mcpSemVolta = false } = opcoes;
  const mensagens = [];
  const eventos = [];
  const { acrescentar, ciclo } = cicloDoSandbox({ eventos, mensagens, passoMs, codigoDaFalha });
  for (const evento of eventosIniciais) acrescentar(evento);
  const enviar = (corpo, programa) => {
    const to = typeof corpo?.to === "string" ? corpo.to : "";
    if (!/^\+?\d{8,15}$/.test(to)) {
      return [422, { error: { code: "missing_to", message: "Campo 'to' obrigatório.", outcome: "rejected", retry: "after_correction" } }];
    }
    const numero = to.replace(/\D/g, "");
    if (!["5500000000001", "5500000000002", "5500000000003"].includes(numero)) return [422, { error: { code: "invalid_request", message: "Só os números do sandbox." } }];
    if (corpo.type !== "template" && numero !== "5500000000001") {
      return [422, { error: { code: "outside_window", message: "Fora da janela de 24h.", outcome: "rejected", retry: "after_correction" } }];
    }
    if (recusaDoTemplate && numero === "5500000000002") return [400, { error: { code: "invalid_template", message: recusaDoTemplate } }];
    const mensagem = { id: randomUUID(), wamid: wamidDoSandbox(), external_id: null, direction: "outbound", status: "sent" };
    mensagem.external_id = mensagem.wamid;
    mensagens.push(mensagem);
    ciclo(mensagem, numero);
    const recibo = { id: mensagem.id, wamid: mensagem.wamid, to, sent_to: numero, status: "sent", sandbox: true };
    if (mcpErrado && programa === "mcp") delete recibo.sandbox;
    return [201, recibo];
  };
  let aberturasDoMcp = 0;
  const eventosDepois = (params, programa) => {
    const after = Number(params.get("after") ?? "0");
    if (mcpSemVolta && programa === "mcp" && aberturasDoMcp > 1) return [200, { data: [], paging: { cursor: String(after), next: null, has_more: false } }];
    const limit = Number(params.get("limit") ?? "100");
    const depois = eventos.filter((evento) => Number(evento.cursor) > after);
    const pagina = depois.slice(0, limit);
    const cursor = pagina.length > 0 ? pagina[pagina.length - 1].cursor : String(after);
    const mais = depois.length > limit;
    const data = mcpErrado && programa === "mcp" ? embaralhadaParaOMcp(pagina) : pagina;
    return [200, { data, paging: { cursor, next: mais ? cursor : null, has_more: mais } }];
  };
  const rotear = ({ metodo, caminho, params, corpo, programa }) => {
    if (metodo === "GET" && caminho === "/me") {
      if (programa === "mcp") aberturasDoMcp += 1;
      return me ?? [200, { data: { account_id: CONTA, account_name: "Conta do teste", environment: "sandbox", scopes: ESCOPOS_DA_CHAVE, auth_type: "api_key" } }];
    }
    if (metodo === "POST" && caminho === "/messages") return enviar(corpo, programa);
    if (metodo === "GET" && caminho === "/events") return eventosDepois(params, programa);
    if (metodo === "GET" && caminho === "/messages") {
      return [200, { data: [...mensagens].reverse(), paging: { cursors: { before: null, after: null }, next: null, previous: null } }];
    }
    const lida = metodo === "GET" && mensagens.find((mensagem) => caminho === `/messages/${mensagem.id}`);
    return lida ? [200, { data: lida }] : [404, { error: { code: "not_found", message: "Rota fora da API local." } }];
  };
  return servirApi(chave, rotear, eventos);
}

/**
 * Roda o script (ou uma cópia dele) como o CI roda, com a guarda de rede em todo processo;
 * nunca com o ambiente do BotoZap de quem testa.
 */
function rodarSmoke(argv, extra, script = SCRIPT) {
  const pasta = pastaTemporaria("botozap-smoke-candidato-rede-");
  const rede = path.join(pasta, "rede.log");
  const env = {
    ...semCredencial(process.env),
    NODE_OPTIONS: `--require ${JSON.stringify(GUARDA)} --require ${JSON.stringify(identifica)}`,
    CLIENTE_CLI_REDE: rede,
    ...extra,
  };
  for (const nome of ["FORCE_COLOR", "GITHUB_ACTIONS", "GITHUB_STEP_SUMMARY", "SMOKE_PRAZO_EVENTOS_MS", "SMOKE_PRAZO_CONFERENCIAS_MS"]) {
    if (!(nome in (extra ?? {}))) delete env[nome];
  }
  return new Promise((resolve, reject) => {
    const filho = spawn(process.execPath, [script, ...argv], { env, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    filho.stdout.on("data", (parte) => (stdout += parte));
    filho.stderr.on("data", (parte) => (stderr += parte));
    const prazo = setTimeout(() => filho.kill("SIGKILL"), 120_000);
    filho.on("error", reject);
    filho.on("close", (status, sinal) => {
      clearTimeout(prazo);
      const barradas = existsSync(rede) ? readFileSync(rede, "utf8").trim() : "";
      resolve({ status: status ?? sinal, stdout, stderr, barradas });
    });
  });
}

/** A chave, inteira ou só a parte secreta (até sem os últimos 4 caracteres), não aparece. */
function semVazamento({ stdout, stderr }, chave) {
  const trecho = chave.slice(PREFIXO.length, -4);
  assert.ok(!`${stdout}${stderr}`.includes(trecho), `a chave apareceu na saída:\n${stdout}\n${stderr}`);
}

test("a origem do candidato sai dos argumentos: o preparar sem nada, uma versão exata, a pasta ou o consumidor", () => {
  assert.deepEqual(lerArgumentos([]), { tipo: "preparar" });
  assert.deepEqual(lerArgumentos(["--versao", "1.0.0-rc.0"]), { tipo: "npm", versao: "1.0.0-rc.0" });
  assert.deepEqual(lerArgumentos(["--versao", "0.33.0"]), { tipo: "npm", versao: "0.33.0" });
  assert.deepEqual(lerArgumentos(["--tarballs", "pasta"]), { tipo: "tarballs", pasta: path.resolve("pasta") });
  assert.deepEqual(lerArgumentos(["--consumidor", "/tmp/c"]), { tipo: "consumidor", pasta: "/tmp/c" });
  for (const argv of [["--versao", "latest"], ["--versao", "1.0"], ["--versao"], ["--outra", "x"], ["--versao", "1.0.0", "--tarballs", "p"]]) {
    assert.equal(lerArgumentos(argv), null, argv.join(" "));
  }
});

test("só a chave sandbox passa, com a URL da API; a recusa não repete a chave", () => {
  const live = novaChave("bz_live_");
  assert.match(credencial({}).recusa, /BOTOZAP_API_KEY não definida/);
  assert.match(credencial({ BOTOZAP_API_KEY: "  " }).recusa, /BOTOZAP_API_KEY não definida/);
  const recusada = credencial({ BOTOZAP_API_KEY: live, BOTOZAP_API_URL: "https://botozap.com.br/api/v1" }).recusa;
  assert.match(recusada, /só roda com chave sandbox/);
  assert.ok(!recusada.includes(live));
  const sandbox = novaChave();
  assert.match(credencial({ BOTOZAP_API_KEY: sandbox }).recusa, /BOTOZAP_API_URL ausente/);
  assert.match(credencial({ BOTOZAP_API_KEY: sandbox, BOTOZAP_API_URL: "botozap.com.br" }).recusa, /BOTOZAP_API_URL ausente/);
  assert.deepEqual(credencial({ BOTOZAP_API_KEY: ` ${sandbox}\n`, BOTOZAP_API_URL: "https://botozap.com.br/api/v1/" }), {
    chave: sandbox,
    url: "https://botozap.com.br/api/v1",
  });
});

test("a máscara cobre a chave inteira e a parte secreta sozinha", () => {
  const chave = novaChave();
  const segredo = chave.slice(PREFIXO.length);
  assert.equal(mascarar(`Bearer ${chave}`, chave), "Bearer bz_sandbox_***");
  assert.equal(mascarar(`token=${segredo}&x=1`, chave), "token=***&x=1");
  assert.equal(mascarar("nada a esconder", chave), "nada a esconder");
});

test("o preparar e o pnpm rodam sem a chave, e cada origem instala os três pacotes", () => {
  const ambiente = semCredencial({ PATH: "/bin", BOTOZAP_API_KEY: "x", BOTOZAP_API_URL: "y", BOTOZAP_CONFIG_DIR: "z" });
  assert.deepEqual(ambiente, { PATH: "/bin" });
  assert.deepEqual(instalacao({ tipo: "npm", versao: "1.0.0-rc.0" }), {
    workspace: 'minimumReleaseAgeExclude:\n  - "@botozap/*"\n',
    pacotes: ["@botozap/sdk@1.0.0-rc.0", "@botozap/cli@1.0.0-rc.0", "@botozap/mcp@1.0.0-rc.0"],
  });
  assert.deepEqual(instalacao({ tipo: "tarballs", pasta: "/p" }), {
    workspace: 'overrides:\n  "@botozap/sdk": "file:/p/sdk.tgz"\n',
    pacotes: ["/p/sdk.tgz", "/p/cli.tgz", "/p/mcp.tgz"],
  });
});

test("cada envio do SDK espera os Eventos que o número fictício gera", () => {
  const lida = { wamid: wamidDoSandbox() };
  const falha = { wamid: wamidDoSandbox() };
  const resposta = { wamid: wamidDoSandbox() };
  const [entregue, lido, falhou, entregue3, respondeu] = eventosEsperados({ lida, falha, resposta });
  assert.equal(entregue.achou({ type: "whatsapp.message.delivered", message_id: lida.wamid }), true);
  assert.equal(entregue.achou({ type: "whatsapp.message.delivered", message_id: falha.wamid }), false);
  assert.equal(lido.achou({ type: "whatsapp.message.read", message_id: lida.wamid }), true);
  assert.equal(falhou.achou({ type: "whatsapp.message.failed", message_id: falha.wamid, data: { errors: [{ code: 131026 }] } }), true);
  assert.equal(falhou.achou({ type: "whatsapp.message.failed", message_id: falha.wamid, data: { errors: [{ code: 131047 }] } }), false);
  assert.equal(falhou.achou({ type: "whatsapp.message.failed", message_id: falha.wamid }), false);
  assert.equal(entregue3.achou({ type: "whatsapp.message.delivered", message_id: resposta.wamid }), true);
  // A resposta do 003 só conta depois do delivered do envio, no stream.
  const entregueAo3 = { type: "whatsapp.message.delivered", message_id: resposta.wamid, cursor: "5" };
  const doContato = (wa_id, cursor) => ({ type: "whatsapp.message.received", cursor, data: { contact: { wa_id } } });
  assert.equal(respondeu.achou(doContato("5500000000003", "6"), [entregueAo3]), true);
  assert.equal(respondeu.achou(doContato("5500000000003", "4"), [entregueAo3]), false, "resposta antes do delivered");
  assert.equal(respondeu.achou(doContato("5500000000003", "6"), []), false, "resposta sem o delivered do envio");
  assert.equal(respondeu.achou(doContato("5500000000001", "6"), [entregueAo3]), false);
  assert.equal(respondeu.achou({ ...entregueAo3, cursor: "6", data: { contact: { wa_id: "5500000000003" } } }, [entregueAo3]), false);
});

test("antes do envio ao 003, o SDK espera fechar os 5 minutos da última resposta dele, com folga de 15 s", () => {
  const agora = Date.parse("2026-12-20T10:04:00Z");
  const recebida = (wa_id, created_at) => ({ type: "whatsapp.message.received", created_at, data: { contact: { wa_id } } });
  assert.equal(esperaPelaRespostaDo003([], agora), 0, "sem resposta do 003 no stream, envia na hora");
  // A resposta da rodada anterior, há 4 minutos: espera o minuto que falta e a folga.
  assert.equal(esperaPelaRespostaDo003([recebida("5500000000003", "2026-12-20T10:00:00Z")], agora), 75_000);
  assert.equal(
    esperaPelaRespostaDo003([recebida("5500000000003", "2026-12-20T09:50:00Z"), recebida("5500000000003", "2026-12-20T10:00:00Z")], agora),
    75_000,
    "conta a mais nova",
  );
  assert.equal(esperaPelaRespostaDo003([recebida("5500000000003", "2026-12-20T09:58:45Z")], agora), 0, "intervalo e folga fechados");
  // A resposta pode vir só em `data.message.from`.
  const soFrom = { type: "whatsapp.message.received", created_at: "2026-12-20T10:00:00Z", data: { message: { from: "5500000000003" } } };
  assert.equal(esperaPelaRespostaDo003([soFrom], agora), 75_000);
  // Outro contato, outro tipo de Evento ou Evento sem data não contam.
  assert.equal(esperaPelaRespostaDo003([recebida("5500000000001", "2026-12-20T10:03:00Z")], agora), 0);
  const entregue = { type: "whatsapp.message.delivered", created_at: "2026-12-20T10:03:00Z", data: { contact: { wa_id: "5500000000003" } } };
  assert.equal(esperaPelaRespostaDo003([entregue], agora), 0);
  assert.equal(esperaPelaRespostaDo003([recebida("5500000000003", undefined)], agora), 0);
});

test("antes de o MCP voltar, o stream já tem o read do primeiro envio e o delivered e o read do envio sem ninguém ouvindo", () => {
  const doPrimeiro = { wamid: wamidDoSandbox() };
  const semNinguem = { wamid: wamidDoSandbox() };
  const esperados = eventosComOMcpForaDoAr(doPrimeiro, semNinguem);
  assert.deepEqual(
    esperados.map(({ rotulo }) => rotulo),
    ["o read do envio do primeiro processo", "o delivered do envio com o MCP fora do ar", "o read do envio com o MCP fora do ar"],
  );
  const [lidoPrimeiro, entregue, lido] = esperados;
  assert.equal(lidoPrimeiro.achou({ type: "whatsapp.message.read", message_id: doPrimeiro.wamid }), true);
  assert.equal(entregue.achou({ type: "whatsapp.message.delivered", message_id: semNinguem.wamid }), true);
  assert.equal(lido.achou({ type: "whatsapp.message.read", message_id: semNinguem.wamid }), true);
  assert.equal(lido.achou({ type: "whatsapp.message.read", message_id: doPrimeiro.wamid }), false);
  // Sem o recibo do primeiro processo, só o envio feito com o MCP fora do ar.
  assert.equal(eventosComOMcpForaDoAr(undefined, semNinguem).length, 2);
});

test("o prazo das esperas por Eventos, o das conferências e o pulo sem versão num commit com changeset pendente", () => {
  assert.equal(prazoDosEventos({}), 60_000);
  assert.equal(prazoDosEventos({ SMOKE_PRAZO_EVENTOS_MS: "5000" }), 5_000);
  for (const invalido of ["0", "-1", "1.5", "x"]) assert.equal(prazoDosEventos({ SMOKE_PRAZO_EVENTOS_MS: invalido }), 60_000, invalido);
  assert.equal(prazoDasConferencias({}), 600_000);
  assert.equal(prazoDasConferencias({ SMOKE_PRAZO_CONFERENCIAS_MS: "1500" }), 1_500);
  assert.equal(prazoDasConferencias({ SMOKE_PRAZO_EVENTOS_MS: "1500" }), 600_000, "cada prazo tem a sua variável");
  assert.equal(motivoDoPulo({ tipo: "preparar" }, []), null);
  assert.equal(motivoDoPulo({ tipo: "npm", versao: "1.0.0-rc.0" }, ["a.md"]), null);
  assert.equal(motivoDoPulo({ tipo: "tarballs", pasta: "/p" }, ["a.md"]), null);
  assert.match(
    motivoDoPulo({ tipo: "preparar" }, ["a.md", "b.md"]),
    /^Sem versao, o smoke do candidato só roda no commit da versão, e este commit tem 2 changeset\(s\) pendente\(s\)\. .*entrada versao/,
  );
});

test("o GET /v1/me tem prazo: uma API que demora não segura o smoke", { timeout: 10_000 }, async () => {
  // A resposta vem depois do prazo: sem o prazo, o pedido terminaria e o erro seria outro.
  const atrasos = [];
  const servidor = createServer((req, res) => atrasos.push(setTimeout(() => res.end("{}"), 2_000)));
  await new Promise((resolve) => servidor.listen(0, "127.0.0.1", resolve));
  try {
    const url = `http://127.0.0.1:${servidor.address().port}/api/v1`;
    await assert.rejects(conferirIdentidade({ chave: novaChave(), url }, 200), /^Error: a API não respondeu ao GET \/v1\/me em 0\.2 s$/);
  } finally {
    atrasos.forEach(clearTimeout);
    servidor.closeAllConnections();
    await new Promise((resolve) => servidor.close(resolve));
  }
});

test("o GET /v1/me que falha na rede diz a causa, e não só o fetch failed", async () => {
  // A conexão cai antes da resposta: o `fetch` lança "fetch failed", com a causa no `cause`.
  const servidor = createServer((req) => req.socket.destroy());
  await new Promise((resolve) => servidor.listen(0, "127.0.0.1", resolve));
  try {
    const url = `http://127.0.0.1:${servidor.address().port}/api/v1`;
    await assert.rejects(conferirIdentidade({ chave: novaChave(), url }, 5_000), /^Error: o GET \/v1\/me falhou: fetch failed \(UND_ERR_SOCKET\)$/);
  } finally {
    await new Promise((resolve) => servidor.close(resolve));
  }
});

test("a recusa sem to tem o code, o status e o retry do contrato, no SDK e na CLI", () => {
  class BotoZapError extends Error {
    constructor(code, status, retry) {
      super("recusa");
      Object.assign(this, { code, status, retry });
    }
  }
  assert.deepEqual(problemasDaRecusa(new BotoZapError("missing_to", 422, "after_correction"), BotoZapError), []);
  assert.match(problemasDaRecusa(new BotoZapError("missing_to", 422, undefined), BotoZapError)[0], /"retry":"after_correction"/);
  assert.match(problemasDaRecusa(new Error("rede"), BotoZapError)[0], /não veio como BotoZapError: rede/);
  const erro = (code, status) => JSON.stringify({ error: { code, message: "Campo 'to' obrigatório.", status } });
  assert.deepEqual(problemasDaRecusaNaCli({ status: 1, stdout: "", stderr: erro("missing_to", 422) }), []);
  assert.deepEqual(problemasDaRecusaNaCli({ status: 0, stdout: "{}", stderr: "" }), ["a recusa saiu com 0"]);
  assert.deepEqual(problemasDaRecusaNaCli({ status: 1, stdout: "", stderr: erro("invalid_request", 0) }), [
    "esperava missing_to e 422, veio invalid_request e 0",
  ]);
  assert.deepEqual(problemasDaRecusaNaCli({ status: 1, stdout: "", stderr: "Erro: falta --to\n" }), [
    'o stderr não é { "error": { "code", "message", "status" } }',
  ]);
});

test("a reconexão não perde, não repete, não lê de fora e mantém a ordem do stream", () => {
  const evento = (cursor) => ({ id: `e${cursor}`, cursor: String(cursor) });
  const [e1, e2, e3, e4] = [1, 2, 3, 4].map(evento);
  assert.deepEqual(problemasDaReconexao([e1, e2, e3], [e1, e2, e3]), []);
  assert.deepEqual(problemasDaReconexao([e1, e2, e2, e3], [e1, e2, e3]), ["o MCP repetiu Evento (cursores 2)"]);
  assert.deepEqual(problemasDaReconexao([e1, e3], [e1, e2, e3]), ["o MCP perdeu Evento (cursores 2)"]);
  assert.deepEqual(problemasDaReconexao([e1, e2, e4], [e1, e2]), ["o MCP leu Evento que o SDK não lista no intervalo (cursores 4)"]);
  assert.deepEqual(problemasDaReconexao([e2, e1], [e1, e2]), ["o MCP leu os Eventos fora da ordem do stream"]);
});

test("o isolamento reprova o que não é do sandbox sem imprimir o identificador real", () => {
  const sandbox = { cursor: "1", environment: "sandbox", message_id: wamidDoSandbox(), external_id: null };
  const instagram = { cursor: "2", environment: "sandbox", message_id: null, external_id: "bz.ig.sandbox.abc" };
  const semMensagem = { cursor: "3", environment: "sandbox", message_id: null, external_id: null };
  assert.deepEqual(problemasDeIsolamento([sandbox, instagram, semMensagem], [{ wamid: sandbox.message_id }, { wamid: null, external_id: null }]), []);
  const live = { cursor: "7", environment: "live", message_id: null, external_id: null };
  const real = { cursor: "8", environment: "sandbox", message_id: WAMID_REAL, external_id: WAMID_REAL };
  const problemas = problemasDeIsolamento([sandbox, live, real], [{ wamid: WAMID_REAL }, { wamid: null, external_id: "m_123" }]);
  assert.deepEqual(problemas, [
    "Evento de outro ambiente no stream da chave (cursores 7)",
    "Evento com mensagem fora do sandbox (cursores 8)",
    "2 mensagem(ns) com identificador fora do sandbox na lista da chave",
  ]);
  assert.ok(!problemas.join("\n").includes("HBgN"));
  assert.equal(idDoSandbox("wamid.sandbox.1"), true);
  assert.equal(idDoSandbox("bz.ig.sandbox.1"), true);
  assert.equal(idDoSandbox(WAMID_REAL), false);
  assert.equal(idDoSandbox(undefined), false);
});

test("a saída citada no log sai sem os ids internos da Conta e sem wamid fora do sandbox", () => {
  const wamid = wamidDoSandbox();
  const saida = JSON.stringify({ id: randomUUID(), wamid, phone_number_id: randomUUID().toUpperCase(), reply_to: WAMID_REAL });
  const limpa = semIdentificadores(saida);
  assert.equal(
    limpa,
    `{"id":"<uuid>","wamid":"${wamid}","phone_number_id":"<uuid>","reply_to":"wamid.<fora do sandbox>"}`,
  );
  assert.equal(semIdentificadores("missing_to (422): informe o to"), "missing_to (422): informe o to");
});

/**
 * O que o stream tinha quando o segundo processo do MCP abriu: o MCP lê o GET /v1/me ao
 * abrir, e a API guarda quantos Eventos havia em cada pedido.
 */
function streamNaVoltaDoMcp(api) {
  const aberturas = api.pedidos.filter((pedido) => pedido.caminho === "/me" && pedido.programa === "mcp");
  assert.equal(aberturas.length, 2, "dois processos do MCP");
  const volta = aberturas[1];
  const envios = api.pedidos.filter((pedido) => pedido.metodo === "POST" && pedido.programa === "script" && pedido.corpo?.to === "+5500000000001");
  const semNinguem = envios.filter((pedido) => api.pedidos.indexOf(pedido) < api.pedidos.indexOf(volta)).at(-1);
  return { semNinguem, eventos: api.eventos.slice(0, volta.eventosNoStream) };
}

test("aprova o candidato contra a API local, sem rede e sem mostrar a chave", async () => {
  const chave = novaChave();
  // Passos de 500 ms, como o sandbox de verdade (1,2 s): os Eventos nascem depois do envio.
  const api = await apiDoSandbox(chave, { passoMs: 500 });
  const resumo = path.join(pastaTemporaria("botozap-smoke-candidato-resumo-"), "resumo.md");
  try {
    const extra = { BOTOZAP_API_KEY: chave, BOTOZAP_API_URL: api.url, GITHUB_ACTIONS: "true", GITHUB_STEP_SUMMARY: resumo };
    const rodada = await rodarSmoke(["--consumidor", consumidor], extra);
    assert.equal(rodada.status, 0, `${rodada.stdout}\n${rodada.stderr}`);
    for (const conferencia of ["SDK", "erros", "CLI em script", "MCP stdio", "isolamento"]) {
      assert.match(rodada.stdout, new RegExp(`^ok {6}${conferencia}: `, "m"), conferencia);
    }
    assert.match(rodada.stdout, /^Smoke do candidato no sandbox: chave bz_sandbox_\*\*\* em http:\/\/127\.0\.0\.1:\d+\/api\/v1$/m);
    const instalados = rodada.stdout.match(/^Instalados: @botozap\/sdk@[^,]+, @botozap\/cli@[^,]+, @botozap\/mcp@\S+$/m)?.[0];
    assert.ok(instalados, rodada.stdout);
    assert.match(rodada.stdout, /cliente MCP: @modelcontextprotocol\/sdk@\d+\.\d+\.\d+ do @botozap\/mcp instalado/);
    assert.match(rodada.stdout, /Smoke do candidato no sandbox: aprovado\.$/m);
    // O aprovado fica no resumo do job, com o candidato e as versões instaladas.
    assert.equal(
      readFileSync(resumo, "utf8"),
      `### Smoke do candidato no sandbox: aprovado\n\nCandidato: o consumidor já instalado (--consumidor)\n\n${instalados}\n`,
    );
    assert.equal(rodada.stderr, "");
    assert.equal(rodada.barradas, "", "conexão para fora da máquina");
    semVazamento(rodada, chave);
    assert.ok(!rodada.stdout.includes("00000000-0000-4000-8000-000000000001") && !rodada.stdout.includes("Conta do teste"), "dado da Conta no log");

    assert.ok(api.pedidos.every((pedido) => pedido.autorizacao === `Bearer ${chave}`));
    // O /me do começo e o de cada processo do MCP, que lê a identidade ao abrir.
    assert.equal(api.pedidos.filter((pedido) => pedido.caminho === "/me").length, 3);
    const envios = api.pedidos.filter((pedido) => pedido.metodo === "POST" && pedido.caminho === "/messages").map((pedido) => pedido.corpo);
    const para = (to, type) => envios.filter((corpo) => corpo.to === to && corpo.type === type).length;
    // SDK, CLI, MCP e o envio com o MCP fora do ar.
    assert.equal(para("+5500000000001", "text"), 4);
    assert.equal(para("+5500000000002", "template"), 1);
    assert.equal(para("+5500000000003", "template"), 1);
    // A recusa pelo SDK e pela CLI.
    assert.equal(envios.filter((corpo) => corpo.to === undefined).length, 2);
    assert.equal(envios.length, 8, "nenhum outro destinatário");
    assert.ok(api.pedidos.filter((pedido) => /^\/messages\/[0-9a-f-]{36}$/.test(pedido.caminho)).length >= 2, "a consulta pelo SDK e pela CLI");
    // O processo novo do MCP só abriu com os Eventos do envio feito sem ninguém ouvindo já
    // no stream: ele os recuperou pelo cursor, e não como aviso ao vivo.
    const { semNinguem, eventos } = streamNaVoltaDoMcp(api);
    for (const tipo of ["delivered", "read"]) {
      assert.ok(eventos.some((evento) => evento.type === `whatsapp.message.${tipo}` && evento.message_id === semNinguem.wamid), tipo);
    }
  } finally {
    await api.fechar();
  }
});

test("recusa a chave que não é sandbox, e a falta de chave, sem chamar a API nem mostrar a chave", async () => {
  const chave = novaChave("bz_live_");
  const api = await apiDoSandbox(chave);
  try {
    const live = await rodarSmoke(["--consumidor", consumidor], { BOTOZAP_API_KEY: chave, BOTOZAP_API_URL: api.url });
    assert.equal(live.status, 1);
    assert.match(live.stderr, /Chave recusada: o smoke só roda com chave sandbox/);
    semVazamento(live, chave);
    const sem = await rodarSmoke(["--consumidor", consumidor], { BOTOZAP_API_URL: api.url });
    assert.equal(sem.status, 1);
    assert.match(sem.stderr, /BOTOZAP_API_KEY não definida/);
    assert.deepEqual(api.pedidos, []);
  } finally {
    await api.fechar();
  }
});

test("a chave sem os escopos do smoke para no GET /v1/me, antes de qualquer envio", async () => {
  const chave = novaChave();
  const me = [200, { data: { account_id: "00000000-0000-4000-8000-000000000001", environment: "sandbox", scopes: ["messages:send"] } }];
  const api = await apiDoSandbox(chave, { me });
  try {
    const rodada = await rodarSmoke(["--consumidor", consumidor], { BOTOZAP_API_KEY: chave, BOTOZAP_API_URL: api.url });
    assert.equal(rodada.status, 1);
    assert.match(rodada.stderr, /a chave não tem o\(s\) escopo\(s\) messages:read, events:read: o smoke precisa de messages:send, messages:read, events:read/);
    assert.deepEqual(api.pedidos.map((pedido) => pedido.caminho), ["/me"]);
    assert.deepEqual(ESCOPOS, ["messages:send", "messages:read", "events:read"]);
  } finally {
    await api.fechar();
  }
});

test("a chave de outro ambiente no GET /v1/me para o smoke antes de qualquer envio", async () => {
  const chave = novaChave();
  const me = [200, { data: { account_id: CONTA, environment: "live", scopes: ESCOPOS_DA_CHAVE } }];
  const api = await apiDoSandbox(chave, { me });
  try {
    const rodada = await rodarSmoke(["--consumidor", consumidor], { BOTOZAP_API_KEY: chave, BOTOZAP_API_URL: api.url });
    assert.equal(rodada.status, 1);
    assert.match(rodada.stderr, /^Smoke do candidato no sandbox: a chave é do ambiente live, e o smoke só roda no sandbox$/m);
    assert.deepEqual(api.pedidos.map((pedido) => pedido.caminho), ["/me"]);
  } finally {
    await api.fechar();
  }
});

test("a máscara vale no erro: a resposta da API que repete a chave sai mascarada, no log e no resumo do job", async () => {
  const chave = novaChave();
  const me = [401, { error: { code: "unauthorized", message: `A chave ${chave} expirou.` } }];
  const api = await apiDoSandbox(chave, { me });
  const resumo = path.join(pastaTemporaria("botozap-smoke-candidato-resumo-"), "resumo.md");
  try {
    const extra = { BOTOZAP_API_KEY: chave, BOTOZAP_API_URL: api.url, GITHUB_ACTIONS: "true", GITHUB_STEP_SUMMARY: resumo };
    const rodada = await rodarSmoke(["--consumidor", consumidor], extra);
    assert.equal(rodada.status, 1);
    const motivo = "a API recusou a chave no GET /v1/me (401 unauthorized: A chave bz_sandbox_*** expirou.)";
    assert.equal(rodada.stderr, `Smoke do candidato no sandbox: ${motivo}\n`);
    assert.equal(readFileSync(resumo, "utf8"), `### Smoke do candidato no sandbox: não concluído\n\n${motivo}\n`);
    semVazamento(rodada, chave);
  } finally {
    await api.fechar();
  }
});

test("reprova o isolamento com um Evento de outro ambiente no stream, sem imprimir o wamid dele", async () => {
  const chave = novaChave();
  const vazado = {
    id: randomUUID(),
    type: "whatsapp.message.delivered",
    environment: "live",
    message_id: WAMID_REAL,
    external_id: WAMID_REAL,
    occurred_at: new Date().toISOString(),
    created_at: new Date().toISOString(),
    data: { status: "delivered" },
  };
  const api = await apiDoSandbox(chave, { eventosIniciais: [vazado] });
  try {
    const rodada = await rodarSmoke(["--consumidor", consumidor], { BOTOZAP_API_KEY: chave, BOTOZAP_API_URL: api.url });
    assert.equal(rodada.status, 1, rodada.stdout);
    assert.match(rodada.stdout, /^FALHOU {2}isolamento:\n {2}- Evento de outro ambiente no stream da chave \(cursores 1\)\n {2}- Evento com mensagem fora do sandbox \(cursores 1\)$/m);
    assert.match(rodada.stdout, /^ok {6}MCP stdio: /m);
    assert.match(rodada.stdout, /Smoke do candidato no sandbox: reprovado em isolamento\.$/m);
    assert.ok(!`${rodada.stdout}${rodada.stderr}`.includes(WAMID_REAL), "o wamid real saiu no log");
    semVazamento(rodada, chave);
  } finally {
    await api.fechar();
  }
});

test("uma conferência que falha com a chave e um id da Conta na mensagem sai sem os dois, e o reprovado fica no resumo", async () => {
  const chave = novaChave();
  const api = await apiDoSandbox(chave, { recusaDoTemplate: `Template recusado para a chave ${chave} na Conta ${CONTA}.` });
  const resumo = path.join(pastaTemporaria("botozap-smoke-candidato-resumo-"), "resumo.md");
  try {
    const extra = { BOTOZAP_API_KEY: chave, BOTOZAP_API_URL: api.url, GITHUB_ACTIONS: "true", GITHUB_STEP_SUMMARY: resumo };
    const rodada = await rodarSmoke(["--consumidor", consumidor], extra);
    assert.equal(rodada.status, 1, rodada.stdout);
    assert.match(rodada.stdout, /^FALHOU {2}SDK:\n {2}- invalid_template \(400\): Template recusado para a chave bz_sandbox_\*\*\* na Conta <uuid>\.$/m);
    assert.match(rodada.stdout, /Smoke do candidato no sandbox: reprovado em SDK\.$/m);
    assert.match(readFileSync(resumo, "utf8"), /^### Smoke do candidato no sandbox: reprovado em SDK\n\nCandidato: .+\n\nInstalados: @botozap\/sdk@/);
    semVazamento(rodada, chave);
    assert.ok(!`${rodada.stdout}${rodada.stderr}`.includes(CONTA), "o id da Conta saiu no log");
  } finally {
    await api.fechar();
  }
});

test("reprova o failed do 002 sem o erro 131026, pela espera dos Eventos do SDK", async () => {
  const chave = novaChave();
  const api = await apiDoSandbox(chave, { codigoDaFalha: 131047 });
  try {
    const extra = { BOTOZAP_API_KEY: chave, BOTOZAP_API_URL: api.url, SMOKE_PRAZO_EVENTOS_MS: "5000" };
    const rodada = await rodarSmoke(["--consumidor", consumidor], extra);
    assert.equal(rodada.status, 1, rodada.stdout);
    assert.match(rodada.stdout, /^FALHOU {2}SDK:\n {2}- não chegou pelos Eventos em 5 s: o failed do 002 com o erro 131026$/m);
    assert.match(rodada.stdout, /Smoke do candidato no sandbox: reprovado em SDK\.$/m);
  } finally {
    await api.fechar();
  }
});

test("reprova o MCP que repete e perde Evento na reconexão, e o recibo do send_message sem sandbox: true", async () => {
  const chave = novaChave();
  const api = await apiDoSandbox(chave, { mcpErrado: true });
  try {
    const rodada = await rodarSmoke(["--consumidor", consumidor], { BOTOZAP_API_KEY: chave, BOTOZAP_API_URL: api.url });
    assert.equal(rodada.status, 1, rodada.stdout);
    const falhas = rodada.stdout.match(/^FALHOU {2}MCP stdio:\n((?: {2}- .*\n)+)/m)?.[1] ?? "";
    assert.match(falhas, /^ {2}- o recibo do send_message: o recibo não traz sandbox: true$/m);
    assert.match(falhas, /^ {2}- o MCP repetiu Evento \(cursores [\d, ]+\)$/m);
    assert.match(falhas, /^ {2}- o MCP perdeu Evento \(cursores [\d, ]+\)$/m);
    assert.match(rodada.stdout, /Smoke do candidato no sandbox: reprovado em MCP stdio\.$/m);
  } finally {
    await api.fechar();
  }
});

test("reprova o MCP aberto de novo que não lê pelo cursor até onde o stream já ia com ele fora do ar", async () => {
  // O segundo processo não recebe nada pelo cursor: só a exigência de ler até o fim do
  // stream, medido pelo SDK antes de ele abrir, reprova. A comparação entre o MCP e o
  // SDK sozinha não vê nada, porque se limita ao que o MCP leu.
  const chave = novaChave();
  const api = await apiDoSandbox(chave, { mcpSemVolta: true });
  try {
    const extra = { BOTOZAP_API_KEY: chave, BOTOZAP_API_URL: api.url, SMOKE_PRAZO_EVENTOS_MS: "5000" };
    const rodada = await rodarSmoke(["--consumidor", consumidor], extra);
    assert.equal(rodada.status, 1, rodada.stdout);
    const falhas = rodada.stdout.match(/^FALHOU {2}MCP stdio:\n((?: {2}- .*\n)+)/m)?.[1] ?? "";
    const [, leu, ia] =
      /^ {2}- o processo aberto de novo não recuperou pelo cursor os Eventos que entraram com o MCP fora do ar \(leu até o cursor (\d+), e o stream já ia até o (\d+)\)\n$/.exec(falhas) ??
      assert.fail(rodada.stdout);
    assert.ok(Number(leu) < Number(ia), `${leu} < ${ia}`);
    assert.match(rodada.stdout, /Smoke do candidato no sandbox: reprovado em MCP stdio\.$/m);
  } finally {
    await api.fechar();
  }
});

test("sem argumento, o preparar e o que ele roda nascem sem as variáveis do BotoZap", async () => {
  // Uma cópia dos scripts fora do repositório: sem .changeset, o smoke não pula e chega ao
  // preparar, que começa pelo git. O git falso anota os nomes das variáveis do BotoZap
  // que recebeu, nunca o valor, e falha, e o preparar para ali.
  const raiz = pastaTemporaria("botozap-smoke-candidato-raiz-");
  cpSync(path.join(ROOT, "scripts"), path.join(raiz, "scripts"), { recursive: true });
  mkdirSync(path.join(raiz, "bin"));
  const anotado = path.join(raiz, "git.log");
  const gitFalso = path.join(raiz, "git-falso.cjs");
  writeFileSync(
    gitFalso,
    `const nomes = Object.keys(process.env).filter((nome) => nome.startsWith("BOTOZAP_")).sort();
require("node:fs").appendFileSync(${JSON.stringify(anotado)}, "git " + process.argv.slice(2).join(" ") + ": [" + nomes.join(", ") + "]\\n");
process.exit(1);
`,
  );
  writeFileSync(path.join(raiz, "bin/git"), `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(gitFalso)} "$@"\n`);
  chmodSync(path.join(raiz, "bin/git"), 0o755);
  const chave = novaChave();
  const api = await apiDoSandbox(chave);
  try {
    const extra = {
      BOTOZAP_API_KEY: chave,
      BOTOZAP_API_URL: api.url,
      BOTOZAP_CONFIG_DIR: path.join(raiz, "config"),
      PATH: `${path.join(raiz, "bin")}${path.delimiter}${process.env.PATH}`,
    };
    const rodada = await rodarSmoke([], extra, path.join(raiz, "scripts/smoke-sandbox-candidato.mjs"));
    assert.equal(rodada.status, 1, rodada.stdout);
    assert.match(rodada.stderr, /^Smoke do candidato no sandbox: Command failed: git status --porcelain/);
    assert.deepEqual(api.pedidos.map((pedido) => pedido.caminho), ["/me"], "a chave foi conferida antes do preparar");
    assert.equal(readFileSync(anotado, "utf8"), "git status --porcelain: []\n");
    semVazamento(rodada, chave);
  } finally {
    await api.fechar();
  }
});

test("no estouro do prazo das conferências, o vigia apaga a pasta temporária e registra no resumo", async () => {
  // O 002 falha com outro código, e o SDK espera o 131026 até o prazo dos Eventos, que
  // passa do prazo das conferências: quem encerra é o vigia.
  const chave = novaChave();
  const api = await apiDoSandbox(chave, { codigoDaFalha: 131047 });
  const temporarios = pastaTemporaria("botozap-smoke-candidato-tmp-");
  const resumo = path.join(pastaTemporaria("botozap-smoke-candidato-resumo-"), "resumo.md");
  try {
    const extra = {
      BOTOZAP_API_KEY: chave,
      BOTOZAP_API_URL: api.url,
      SMOKE_PRAZO_EVENTOS_MS: "30000",
      SMOKE_PRAZO_CONFERENCIAS_MS: "1500",
      TMPDIR: temporarios,
      GITHUB_ACTIONS: "true",
      GITHUB_STEP_SUMMARY: resumo,
    };
    const rodada = await rodarSmoke(["--consumidor", consumidor], extra);
    assert.equal(rodada.status, 1, rodada.stdout);
    assert.equal(rodada.stderr, "Smoke do candidato no sandbox: as conferências passaram de 1.5 s\n");
    assert.equal(readFileSync(resumo, "utf8"), "### Smoke do candidato no sandbox: não concluído\n\nas conferências passaram de 1.5 s\n");
    assert.deepEqual(readdirSync(temporarios), [], "a pasta do smoke ficou para trás");
  } finally {
    await api.fechar();
  }
});

test(
  "sem versão, num commit com changeset pendente, pula sem chamar a API e avisa no log e no resumo do job",
  { skip: changesetsPendentes(ROOT).length === 0 && "este é o commit da versão: sem changeset pendente, o smoke não pula" },
  async () => {
    const chave = novaChave();
    const api = await apiDoSandbox(chave);
    const resumo = path.join(pastaTemporaria("botozap-smoke-candidato-resumo-"), "resumo.md");
    try {
      const extra = { BOTOZAP_API_KEY: chave, BOTOZAP_API_URL: api.url, GITHUB_ACTIONS: "true", GITHUB_STEP_SUMMARY: resumo };
      const rodada = await rodarSmoke([], extra);
      assert.equal(rodada.status, 0, rodada.stderr);
      const motivo = motivoDoPulo({ tipo: "preparar" }, changesetsPendentes(ROOT));
      assert.equal(rodada.stdout, `Smoke do candidato no sandbox: pulado. ${motivo}\n::warning title=Smoke do candidato pulado::${motivo}\n`);
      assert.equal(readFileSync(resumo, "utf8"), `### Smoke do candidato no sandbox: pulado\n\n${motivo}\n`);
      assert.deepEqual(api.pedidos, []);
    } finally {
      await api.fechar();
    }
  },
);
