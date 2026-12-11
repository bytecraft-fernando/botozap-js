// O smoke do candidato contra uma API local que imita o sandbox, sem rede: o
// consumidor usa os pacotes construídos do workspace (rode `pnpm build` antes), e
// todo processo da rodada carrega a guarda de rede do cliente de referência da CLI.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  credencial,
  ESCOPOS,
  eventosEsperados,
  idDoSandbox,
  instalacao,
  lerArgumentos,
  mascarar,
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

const pastas = [];
let consumidor;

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

/**
 * API local do sandbox, em `/api/v1`. Só aceita a chave da rodada. O envio segue os
 * números fictícios como o sandbox de verdade: o 001 é entregue e lido, o 002 falha
 * com 131026, o 003 é entregue e o contato responde; texto livre fora do 001 cai na
 * janela de 24h. Os Eventos entram no stream por cursor, depois da resposta.
 * `eventosIniciais` já estão no stream; `me` troca a resposta do GET /v1/me.
 */
async function apiDoSandbox(chave, { eventosIniciais = [], me } = {}) {
  const pedidos = [];
  const mensagens = [];
  const eventos = [];
  const acrescentar = (evento) => eventos.push({ ...evento, cursor: String(eventos.length + 1) });
  for (const evento of eventosIniciais) acrescentar(evento);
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
  const ciclo = (mensagem, numero) => {
    const passos = { "5500000000001": ["delivered", "read"], "5500000000002": ["failed"], "5500000000003": ["delivered", "resposta"] }[numero];
    passos.forEach((passo, indice) =>
      setTimeout(() => {
        if (passo !== "resposta") {
          mensagem.status = passo;
          const erros = passo === "failed" ? { errors: [{ code: 131026, title: "Message undeliverable" }] } : {};
          return doStatus(`whatsapp.message.${passo}`, mensagem, { status: passo, message_id: mensagem.wamid, recipient_id: numero, ...erros });
        }
        const recebida = { id: randomUUID(), wamid: wamidDoSandbox(), external_id: null, direction: "inbound", status: "received" };
        recebida.external_id = recebida.wamid;
        mensagens.push(recebida);
        doStatus("whatsapp.message.received", recebida, { message: { id: recebida.wamid, direction: "inbound", type: "text" }, contact: { wa_id: numero, profile_name: "Contato Sandbox" } });
      }, 40 * (indice + 1)),
    );
  };
  const enviar = (corpo) => {
    const to = typeof corpo?.to === "string" ? corpo.to : "";
    if (!/^\+?\d{8,15}$/.test(to)) {
      return [422, { error: { code: "missing_to", message: "Campo 'to' obrigatório.", outcome: "rejected", retry: "after_correction" } }];
    }
    const numero = to.replace(/\D/g, "");
    if (!["5500000000001", "5500000000002", "5500000000003"].includes(numero)) return [422, { error: { code: "invalid_request", message: "Só os números do sandbox." } }];
    if (corpo.type !== "template" && numero !== "5500000000001") {
      return [422, { error: { code: "outside_window", message: "Fora da janela de 24h.", outcome: "rejected", retry: "after_correction" } }];
    }
    const mensagem = { id: randomUUID(), wamid: wamidDoSandbox(), external_id: null, direction: "outbound", status: "sent" };
    mensagem.external_id = mensagem.wamid;
    mensagens.push(mensagem);
    ciclo(mensagem, numero);
    return [201, { id: mensagem.id, wamid: mensagem.wamid, to, sent_to: numero, status: "sent", sandbox: true }];
  };
  const eventosDepois = (params) => {
    const after = Number(params.get("after") ?? "0");
    const limit = Number(params.get("limit") ?? "100");
    const depois = eventos.filter((evento) => Number(evento.cursor) > after);
    const pagina = depois.slice(0, limit);
    const cursor = pagina.length > 0 ? pagina[pagina.length - 1].cursor : String(after);
    const mais = depois.length > limit;
    return [200, { data: pagina, paging: { cursor, next: mais ? cursor : null, has_more: mais } }];
  };
  const rotear = (metodo, caminho, params, corpo) => {
    if (metodo === "GET" && caminho === "/me") {
      return me ?? [200, { data: { account_id: "00000000-0000-4000-8000-000000000001", account_name: "Conta do teste", environment: "sandbox", scopes: ESCOPOS_DA_CHAVE, auth_type: "api_key" } }];
    }
    if (metodo === "POST" && caminho === "/messages") return enviar(corpo);
    if (metodo === "GET" && caminho === "/events") return eventosDepois(params);
    if (metodo === "GET" && caminho === "/messages") {
      return [200, { data: [...mensagens].reverse(), paging: { cursors: { before: null, after: null }, next: null, previous: null } }];
    }
    const lida = metodo === "GET" && mensagens.find((mensagem) => caminho === `/messages/${mensagem.id}`);
    return lida ? [200, { data: lida }] : [404, { error: { code: "not_found", message: "Rota fora da API local." } }];
  };
  const servidor = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    let texto = "";
    for await (const parte of req) texto += parte;
    const caminho = url.pathname.replace(/^\/api\/v1/, "");
    const corpo = jsonDe(texto);
    pedidos.push({ metodo: req.method, caminho, autorizacao: req.headers.authorization, corpo });
    const [status, resposta] =
      req.headers.authorization === `Bearer ${chave}`
        ? rotear(req.method, caminho, url.searchParams, corpo)
        : [401, { error: { code: "unauthorized", message: "Chave de API inválida." } }];
    res.writeHead(status, { "content-type": "application/json", connection: "close" });
    res.end(JSON.stringify(resposta));
  });
  await new Promise((resolve) => servidor.listen(0, "127.0.0.1", resolve));
  return {
    url: `http://127.0.0.1:${servidor.address().port}/api/v1`,
    pedidos,
    fechar: () => new Promise((resolve) => servidor.close(resolve)),
  };
}

/** Roda o script como o CI roda, com a guarda de rede em todo processo; nunca com o ambiente do BotoZap de quem testa. */
function rodarSmoke(argv, extra) {
  const pasta = pastaTemporaria("botozap-smoke-candidato-rede-");
  const rede = path.join(pasta, "rede.log");
  const env = { ...semCredencial(process.env), NODE_OPTIONS: `--require ${JSON.stringify(GUARDA)}`, CLIENTE_CLI_REDE: rede, ...extra };
  delete env.FORCE_COLOR;
  return new Promise((resolve, reject) => {
    const filho = spawn(process.execPath, [SCRIPT, ...argv], { env, stdio: ["ignore", "pipe", "pipe"] });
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
  assert.equal(respondeu.achou({ type: "whatsapp.message.received", data: { contact: { wa_id: "5500000000003" } } }), true);
  assert.equal(respondeu.achou({ type: "whatsapp.message.received", data: { contact: { wa_id: "5500000000001" } } }), false);
  assert.equal(respondeu.achou({ type: "whatsapp.message.delivered", data: { contact: { wa_id: "5500000000003" } } }), false);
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

test("aprova o candidato contra a API local, sem rede e sem mostrar a chave", async () => {
  const chave = novaChave();
  const api = await apiDoSandbox(chave);
  try {
    const rodada = await rodarSmoke(["--consumidor", consumidor], { BOTOZAP_API_KEY: chave, BOTOZAP_API_URL: api.url });
    assert.equal(rodada.status, 0, `${rodada.stdout}\n${rodada.stderr}`);
    for (const conferencia of ["SDK", "erros", "CLI em script", "MCP stdio", "isolamento"]) {
      assert.match(rodada.stdout, new RegExp(`^ok {6}${conferencia}: `, "m"), conferencia);
    }
    assert.match(rodada.stdout, /^Smoke do candidato no sandbox: chave bz_sandbox_\*\*\* em http:\/\/127\.0\.0\.1:\d+\/api\/v1$/m);
    assert.match(rodada.stdout, /^Instalados: @botozap\/sdk@[^,]+, @botozap\/cli@[^,]+, @botozap\/mcp@\S+$/m);
    assert.match(rodada.stdout, /cliente MCP: @modelcontextprotocol\/sdk@\d+\.\d+\.\d+ do @botozap\/mcp instalado/);
    assert.match(rodada.stdout, /Smoke do candidato no sandbox: aprovado\.$/m);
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

test("a máscara vale no erro: a resposta da API que repete a chave sai mascarada", async () => {
  const chave = novaChave();
  const me = [401, { error: { code: "unauthorized", message: `A chave ${chave} expirou.` } }];
  const api = await apiDoSandbox(chave, { me });
  try {
    const rodada = await rodarSmoke(["--consumidor", consumidor], { BOTOZAP_API_KEY: chave, BOTOZAP_API_URL: api.url });
    assert.equal(rodada.status, 1);
    assert.match(rodada.stderr, /a API recusou a chave no GET \/v1\/me \(401 unauthorized: A chave bz_sandbox_\*\*\* expirou\.\)/);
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
