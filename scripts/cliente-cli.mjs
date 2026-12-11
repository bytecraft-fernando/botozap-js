// Cliente de referência da CLI (botozap#423, fase 3). Roda o `botozap` instalado
// de um tarball como um script de verdade roda, contra uma API falsa local e sem
// rede, e confere o contrato da CLI no COMPATIBILITY.md:
//
//   - Varredura: todo comando roda com `-o json`. A lista sai da árvore de
//     comandos da própria CLI instalada (`dist/program.js`), então comando novo
//     entra sozinho. Os pedidos que chegam à API falsa separam a leitura (só GET)
//     da escrita. Leitura e escrita saem com 0, só o JSON no stdout e nada no
//     stderr, e o envio imprime o recibo da API. Só as escritas de
//     ESCRITAS_COM_ERRO saem com 1, com o code esperado: stdout vazio e o erro em
//     `{ "error": { "code", "message", "status" } }` no stderr.
//   - O JSON de entrada leva o tipo de cada campo fixado em EXEMPLOS, e a
//     varredura não o corrige: o campo que a CLI aceitava e passa a recusar
//     derruba o gate.
//   - Erros: 401 e 422 da API, rede, configuração, confirmação recusada e uso.
//     O erro de uso que o commander acha antes de executar sai em texto, como a
//     política diz.
//   - `BOTOZAP_CONFIG_DIR`: o `config.json` sai com 0600, e a chave gravada nele
//     serve à chamada seguinte.
//   - A chave não aparece em nenhum stdout nem stderr da rodada.
//
// Rede: todo processo da CLI carrega a guarda `cliente-cli-rede.cjs`, que barra
// conexão para fora da máquina. Antes da varredura, um canário confere que a CLI
// usa a URL da API falsa; se não usa, o gate para ali.
//
// Uso: node scripts/cliente-cli.mjs <pasta-do-consumidor>
// A pasta precisa ter o @botozap/cli instalado; o gate:tarballs a monta.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { availableParallelism, tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";

/** A guarda de rede que todo processo da CLI carrega pelo NODE_OPTIONS. */
const GUARDA = fileURLToPath(new URL("./cliente-cli-rede.cjs", import.meta.url));

/** Comandos que não chamam a API: saem com 0, como a leitura. Os demais têm de chegar a ela. */
export const LOCAIS = new Set(["config get", "config path", "config set", "login"]);

/**
 * As escritas que saem com erro contra a API falsa, com o `code` esperado. As
 * demais saem com 0, como a leitura. O motivo, nas três: o SDK só manda o arquivo
 * ao armazenamento por https (`putArtifact`), e a API falsa é http. O upload
 * preparado aponta para uma porta https fechada da máquina, e o PUT falha.
 */
export const ESCRITAS_COM_ERRO = {
  "ai files upload": "upload_transport_error",
  "ai knowledge upload": "upload_transport_error",
  "ai skills import-zip": "upload_transport_error",
};

/**
 * Argumentos para os comandos que não chegam à API só com os automáticos: os
 * argumentos e as opções obrigatórios, `--yes` e o JSON de entrada com os campos
 * obrigatórios que a ajuda lista. `args` vai depois deles, `json` completa o JSON
 * de entrada e `posicionais` troca os argumentos. Os arquivos citados estão em
 * ARQUIVOS.
 *
 * O `json` também fixa o tipo dos campos que `valorDoCampo` não acerta pelo nome.
 * O tipo de cada campo é contrato (os valores que a flag `--input-file` aceita):
 * a CLI que passa a recusar um deles não chega à API, e o gate cai.
 */
export const EXEMPLOS = {
  "ai alerts update": { json: { expected_revision: 1 } },
  "ai cases reply": { json: { expected_revision: 1 } },
  "ai cases update": { json: { expected_revision: 1 } },
  "ai commercial-proposals decide": { json: { seq: 1 } },
  "ai commercial-proposals save-settings": { json: { expected_revision: 1 } },
  "ai eligibility save-settings": { json: { authorization_ttl_days: 1 } },
  "ai notices test": { json: { confirm_send: true } },
  "ai notices update": { json: { expected_revision: 1 } },
  "ai proposals decide": { json: { expected_revision: 1 } },
  "ai proposals save-settings": { json: { expected_revision: 1 } },
  "ai providers remove-binding": { json: { purpose: "default" } },
  "ai providers save-binding": { json: { purpose: "default" } },
  "ai uploads prepare": { json: { byte_size: 1 } },
  "ai usage reprice": { json: { expected_revision: 1, confirm: true } },
  "ai usage save-budget": { json: { expected_revision: 1, alarm_threshold_pct: 1 } },
  "ai usage save-rate": {
    json: {
      expected_revision: 1,
      input_usd_per_million: 1,
      output_usd_per_million: 1,
      cache_read_usd_per_million: 1,
      cache_write_usd_per_million: 1,
    },
  },
  "appointments exceptions delete": { json: { expected_revision: 1 } },
  "appointments exceptions update": { json: { expected_revision: 1 } },
  "appointments schedules update": { json: { expected_revision: 1 } },
  "appointments services update": { json: { expected_revision: 1 } },
  "calendar resolve-conflict": { json: { expected_revision: 1 } },
  "calendar select": { json: { expected_revision: 1 } },
  "channel-accounts comment-ai set": { args: ["--enabled", "false"] },
  "channel-accounts comment-rules create": { args: ["--dm-text", "Oi"] },
  "channel-accounts comment-rules update": { args: ["--dm-text", "Oi"] },
  "channel-accounts message-rules create": { args: ["--input-file", "regra.json"] },
  "channel-accounts message-rules update": { args: ["--json", '{"name":"Preço"}'] },
  "channel-accounts messenger-profile update": { args: ["--json", '{"ice_breakers":null}'] },
  "config set": { posicionais: ["baseUrl", "https://exemplo.invalid/api/v1"] },
  "contacts update": { args: ["--profile-name", "Contato"] },
  "conversations mark-send": { args: ["--outcome", "sent"] },
  "customers update": { args: ["--name", "Cliente"] },
  "messages react": { args: ["--to", "+5500000000001", "--message-id", "ref-mensagem", "--emoji", "👍"] },
  "messages send": { args: ["--to", "+5500000000001", "--text", "Olá"] },
  "messages send-interactive": { args: ["--to", "+5500000000001", "--input-file", "interativo.json"] },
  "messages send-location": { args: ["--to", "+5500000000001", "--latitude", "0", "--longitude", "0"] },
  "messages send-media": { args: ["--to", "+5500000000001", "--type", "image", "--link", "https://exemplo.invalid/foto.jpg"] },
  "numbers blocked block": { args: ["--contact-id", "ref-contato"] },
  "numbers history-import set": { args: ["--days", "30"] },
  "numbers profile photo": { posicionais: ["ref-numero", "foto.jpg"] },
  "numbers profile update": { args: ["--about", "Atendimento"] },
  "numbers prompts update": { args: ["--clear-prompts"] },
  "numbers update": { args: ["--label", "Principal"] },
  "setup-links update": { args: ["--customer", "ref-cliente", "--status", "active"] },
  "templates create": {
    args: ["--name", "boas_vindas", "--language", "pt_BR", "--category", "UTILITY", "--components", "componentes.json"],
  },
  "templates update": { args: ["--clear-opt-out-buttons"] },
  "webhooks update": { args: ["--active", "false"] },
};

/** Arquivos de exemplo, criados na pasta em que os comandos rodam. */
const ARQUIVOS = {
  "anexo.pdf": "%PDF-1.4\n%%EOF\n",
  "foto.jpg": Buffer.from([0xff, 0xd8, 0xff, 0xd9]),
  "componentes.json": JSON.stringify([{ type: "BODY", text: "Olá" }]),
  "interativo.json": JSON.stringify({ type: "button", body: { text: "Olá" }, action: { buttons: [{ type: "reply", reply: { id: "sim", title: "Sim" } }] } }),
  "regra.json": JSON.stringify({ name: "Preço", trigger: "keyword", keywords: ["preço"], actions: [{ type: "message", message: { type: "text", text: "Oi" } }] }),
};

/**
 * Valor de exemplo de um campo obrigatório do JSON de entrada, pelo nome. O
 * `json` de EXEMPLOS troca o valor do campo que tem outro tipo naquele comando.
 */
export function valorDoCampo(campo) {
  if (campo === "expected_version" || campo === "version") return 1;
  if (campo === "expected_revision" || campo === "expected_agent_revision") return "1";
  if (campo === "expected_updated_at") return "2026-01-01T00:00:00.000Z";
  if (campo === "file_path") return "anexo.pdf";
  if (campo.endsWith("_ids")) return ["ref-1"];
  return `ref-${campo}`;
}

/** Os comandos com ação, com o nome completo (sem `botozap`). */
export function comandos(programa) {
  const folhas = [];
  const visita = (comando, caminho) => {
    for (const filho of comando.commands) {
      const nome = [...caminho, filho.name()];
      if (filho._actionHandler) folhas.push({ nome: nome.join(" "), palavras: nome, comando: filho });
      visita(filho, nome);
    }
  };
  visita(programa, []);
  return folhas;
}

/** A ajuda do comando, com o texto acrescentado ao fim (os campos obrigatórios do JSON). */
function ajuda(comando) {
  let texto = "";
  comando.configureOutput({ writeOut: (parte) => (texto += parte), writeErr: (parte) => (texto += parte) });
  comando.outputHelp();
  return texto;
}

/**
 * A linha de comando de uma rodada da varredura, sem `-o json`, e o JSON de
 * entrada, quando há. `null` quando o comando não pede JSON.
 */
export function argumentos({ palavras, nome, comando }) {
  const exemplo = EXEMPLOS[nome] ?? {};
  const posicionais =
    exemplo.posicionais ??
    comando.registeredArguments.filter((a) => a.required).map((a) => a.argChoices?.[0] ?? `ref-${a.name()}`);
  const argv = [...palavras, ...posicionais];
  for (const opcao of comando.options) {
    if (opcao.mandatory && !exemplo.args?.includes(opcao.long)) {
      argv.push(opcao.long, opcao.argChoices?.[0] ?? `ref-${opcao.attributeName()}`);
    }
  }
  if (comando.options.some((opcao) => opcao.long === "--yes")) argv.push("--yes");
  const campos = ajuda(comando).match(/Campos obrigatórios no JSON: ([^.]+)\./)?.[1].split(", ") ?? [];
  const json =
    campos.length > 0 || exemplo.json
      ? { ...Object.fromEntries(campos.map((campo) => [campo, valorDoCampo(campo)])), ...exemplo.json }
      : null;
  return { argv: [...argv, ...(exemplo.args ?? [])], json };
}

/** O valor do texto lido como JSON, ou `undefined` se não for JSON. */
function json(texto) {
  try {
    return { valor: JSON.parse(texto) };
  } catch {
    return undefined;
  }
}

/**
 * O que o contrato do `-o json` reprova numa execução: com 0, só o JSON do
 * resultado no stdout e nada no stderr; com 1, stdout vazio e o erro em JSON no
 * stderr. Vazio quando passa.
 */
export function problemasDoJson({ status, sinal, stdout, stderr }) {
  if (status === 0) {
    return [...(json(stdout) ? [] : ["o stdout não é JSON"]), ...(stderr === "" ? [] : ["o stderr não está vazio"])];
  }
  if (status === 1) {
    const erro = json(stderr)?.valor?.error;
    const formato =
      erro && typeof erro.code === "string" && typeof erro.message === "string" && typeof erro.status === "number";
    return [
      ...(stdout === "" ? [] : ["o stdout não está vazio"]),
      ...(formato ? [] : ['o stderr não é { "error": { "code", "message", "status" } }']),
    ];
  }
  return [`saiu com ${status ?? sinal}`];
}

/** Leitura (só GET), escrita ou local (nenhum pedido), pelos pedidos que chegaram à API. */
export function tipo(pedidos) {
  if (pedidos.length === 0) return "local";
  return pedidos.every((pedido) => pedido.metodo === "GET") ? "leitura" : "escrita";
}

const SUJEITO = { leitura: "a leitura", escrita: "a escrita", local: "o comando local" };
const NAO_CHEGOU =
  "não chegou à API: argumento ou campo do JSON de entrada que a CLI aceitava e passou a recusar é quebra; " +
  "o que é novo entra em EXEMPLOS";

/**
 * O que a varredura reprova num comando, pelo tipo dele: todo comando sai com 0,
 * menos as escritas de ESCRITAS_COM_ERRO, que saem com o erro esperado. Vazio
 * quando passa.
 */
export function problemasDaVarredura(nome, execucao, pedidos) {
  const visto = tipo(pedidos);
  const problemas = problemasDoJson(execucao);
  if (visto === "local" && !LOCAIS.has(nome)) return [NAO_CHEGOU, ...problemas];
  if (visto !== "local" && LOCAIS.has(nome)) return ["está em LOCAIS e chamou a API", ...problemas];
  const esperado = ESCRITAS_COM_ERRO[nome];
  if (esperado === undefined) {
    return execucao.status === 0 ? problemas : [`${SUJEITO[visto]} não saiu com 0`, ...problemas];
  }
  const veio = json(execucao.stderr)?.valor?.error?.code;
  if (execucao.status === 1 && veio === esperado) return problemas;
  const saida = [execucao.status ?? execucao.sinal, veio].filter((parte) => parte !== undefined).join(" e ");
  return [`está em ESCRITAS_COM_ERRO com ${esperado}, e saiu com ${saida}`, ...problemas];
}

/** O recibo do envio, que o SDK confere e a CLI imprime como veio. */
export const RECIBO = { id: "ref-envio", wamid: "wamid.ref-envio", to: "+5500000000001", status: "accepted" };
const ENVIO = "/api/v1/messages";

/** O envio que sai com 0 imprime o recibo da API. Vazio quando passa. */
export function problemasDoRecibo(execucao, pedidos) {
  const envio = pedidos.some((pedido) => pedido.metodo === "POST" && pedido.caminho === ENVIO);
  if (execucao.status !== 0 || !envio) return [];
  return isDeepStrictEqual(json(execucao.stdout)?.valor, RECIBO) ? [] : ["o stdout não é o recibo da API"];
}

/** As execuções em que a chave aparece: o trecho que a máscara esconde basta. */
export function vazamentos(execucoes, segredo) {
  const trecho = segredo.slice(0, -4);
  return execucoes.filter(({ stdout, stderr }) => stdout.includes(trecho) || stderr.includes(trecho));
}

const CORPO = {
  data: [],
  paging: { cursors: { before: null, after: null }, next: null, previous: null },
  meta: { page: 1, per_page: 30, total_count: 0, total_pages: 0 },
};

/**
 * API falsa. Cada rodada usa a própria URL base, `/<rodada>/api/v1`, e a API
 * guarda os pedidos de cada uma. A resposta padrão serve a lista e o item; o
 * envio recebe o recibo, o preparo do upload da IA aponta para uma porta https
 * fechada, e a de arquivo binário vai para quem pede imagem. `respostas` troca a
 * de uma rodada.
 */
async function apiFalsa() {
  const pedidos = new Map();
  const respostas = new Map();
  const corpos = {
    [`POST ${ENVIO}`]: RECIBO,
    "POST /api/v1/ai/uploads": {
      data: {
        upload_id: "ref-upload",
        upload_url: `https://127.0.0.1:${await portaFechada()}/upload`,
        headers: { "Content-Type": "application/octet-stream" },
        expires_at: "2999-01-01T00:00:00.000Z",
      },
    },
  };
  const servidor = createServer((req, res) => {
    const [, rodada = "", caminho = ""] = req.url.match(/^\/([^/]+)(\/.*)$/) ?? [];
    if (!pedidos.has(rodada)) pedidos.set(rodada, []);
    pedidos.get(rodada).push({ metodo: req.method, caminho, autorizacao: req.headers.authorization });
    req.resume();
    req.on("end", () => {
      const resposta = respostas.get(rodada);
      if (resposta) {
        res.writeHead(resposta.status, { "content-type": "application/json", connection: "close" });
        return res.end(JSON.stringify(resposta.corpo));
      }
      if (req.headers.accept?.startsWith("image/")) {
        res.writeHead(200, { "content-type": "image/png", connection: "close" });
        return res.end(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
      }
      res.writeHead(200, { "content-type": "application/json", connection: "close" });
      res.end(JSON.stringify(corpos[`${req.method} ${caminho}`] ?? CORPO));
    });
  });
  await new Promise((resolve) => servidor.listen(0, "127.0.0.1", resolve));
  const origem = `http://127.0.0.1:${servidor.address().port}`;
  return {
    url: (rodada) => `${origem}/${rodada}/api/v1`,
    pedidos: (rodada) => pedidos.get(rodada) ?? [],
    todos: () => [...pedidos.values()].flat(),
    responder: (rodada, status, corpo) => respostas.set(rodada, { status, corpo }),
    fechar: () => new Promise((resolve) => servidor.close(resolve)),
  };
}

/** Uma porta local sem ninguém escutando, para o erro de rede. */
async function portaFechada() {
  const servidor = createServer();
  await new Promise((resolve) => servidor.listen(0, "127.0.0.1", resolve));
  const { port } = servidor.address();
  await new Promise((resolve) => servidor.close(resolve));
  return port;
}

const PRAZO_MS = 30_000;

/** Roda o bin instalado e devolve código, sinal, stdout e stderr. */
function executar(bin, argv, { env, cwd, entrada }) {
  return new Promise((resolve, reject) => {
    const filho = spawn(bin, argv, { env, cwd, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    filho.stdout.on("data", (parte) => (stdout += parte));
    filho.stderr.on("data", (parte) => (stderr += parte));
    const prazo = setTimeout(() => filho.kill("SIGKILL"), PRAZO_MS);
    filho.on("error", reject);
    filho.on("close", (status, sinal) => {
      clearTimeout(prazo);
      resolve({ argv, status, sinal, stdout, stderr });
    });
    filho.stdin.end(entrada ?? "");
  });
}

/** Executa as tarefas com no máximo `limite` ao mesmo tempo, na ordem da lista. */
async function emParalelo(itens, limite, tarefa) {
  const resultados = new Array(itens.length);
  let proximo = 0;
  const trabalhador = async () => {
    while (proximo < itens.length) {
      const indice = proximo++;
      resultados[indice] = await tarefa(itens[indice], indice);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limite, itens.length) }, trabalhador));
  return resultados;
}

/**
 * A rodada: a chave aleatória, a pasta em que os comandos rodam, a API falsa e o
 * que se juntou das execuções. `roda` acrescenta `-o json`; `rodaHumano`, não.
 */
async function novaRodada(bin) {
  const segredo = randomBytes(16).toString("hex");
  const chave = `bz_sandbox_${segredo}`;
  const pasta = mkdtempSync(path.join(tmpdir(), "botozap-cliente-cli-"));
  for (const [nome, conteudo] of Object.entries(ARQUIVOS)) writeFileSync(path.join(pasta, nome), conteudo);
  const api = await apiFalsa();
  const registro = path.join(pasta, "rede-barrada.log");
  const base = {
    ...process.env,
    HOME: pasta,
    NO_COLOR: "1",
    CLIENTE_CLI_REDE: registro,
    NODE_OPTIONS: [process.env.NODE_OPTIONS, `--require ${JSON.stringify(GUARDA)}`].filter(Boolean).join(" "),
  };
  for (const nome of ["BOTOZAP_API_KEY", "BOTOZAP_API_URL", "BOTOZAP_CONFIG_DIR"]) delete base[nome];
  const ambiente = (extra) => ({ ...base, BOTOZAP_CONFIG_DIR: path.join(pasta, "config"), ...extra });
  const execucoes = [];
  const falhas = [];
  const rodaHumano = async (argv, opcoes = {}) => {
    const execucao = await executar(bin, argv, { cwd: pasta, entrada: opcoes.entrada, env: opcoes.env ?? ambiente() });
    execucoes.push(execucao);
    return execucao;
  };
  return {
    segredo,
    chave,
    pasta,
    api,
    ambiente,
    execucoes,
    falhas,
    rodaHumano,
    roda: (argv, opcoes) => rodaHumano([...argv, "-o", "json"], opcoes),
    /** As conexões para fora da máquina que a guarda de rede barrou. */
    barradas: () => (existsSync(registro) ? readFileSync(registro, "utf8").trim().split("\n") : []),
    /** O ambiente com a chave e a URL base da rodada na API falsa. */
    comChave: (rodada) => ambiente({ BOTOZAP_API_KEY: chave, BOTOZAP_API_URL: api.url(rodada) }),
    reprova(rotulo, execucao, problemas) {
      if (problemas.length === 0) return;
      const trecho = (texto) => texto.slice(0, 300).trim() || "(vazio)";
      falhas.push(
        `${rotulo} (botozap ${execucao.argv.join(" ")}): ${problemas.join("; ")}\n` +
          `    stdout: ${trecho(execucao.stdout)}\n    stderr: ${trecho(execucao.stderr)}`,
      );
    },
    async fechar() {
      await api.fechar();
      rmSync(pasta, { recursive: true, force: true });
    },
  };
}

/**
 * O canário: uma leitura antes de tudo. Se ela não chega à API falsa, a CLI não
 * usou o BOTOZAP_API_URL, e o gate para aqui, antes dos outros comandos; a
 * guarda de rede barrou o pedido que ia para fora.
 */
async function conferirCanario(r) {
  const execucao = await r.roda(["contacts", "list"], { env: r.comChave("canario") });
  const chegou = r.api.pedidos("canario").length > 0;
  const problema = "o pedido não chegou à API falsa: a CLI não usou o BOTOZAP_API_URL, e o gate parou aqui";
  r.reprova("canário", execucao, chegou ? [] : [problema]);
  return chegou;
}

/** Todo comando com `-o json`, uma vez, com a chave pelo ambiente. Conta o que viu. */
async function varrer(r, lista) {
  const citados = {
    EXEMPLOS: Object.keys(EXEMPLOS),
    ESCRITAS_COM_ERRO: Object.keys(ESCRITAS_COM_ERRO),
    LOCAIS: [...LOCAIS],
  };
  for (const [constante, nomes] of Object.entries(citados)) {
    for (const nome of nomes.filter((nome) => !lista.some((item) => item.nome === nome))) {
      r.falhas.push(`${constante} cita "${nome}", que não é comando da CLI`);
    }
  }
  const varredura = await emParalelo(lista, Math.max(2, availableParallelism()), async (item, indice) => {
    const { argv, json: entrada } = argumentos(item);
    const rodada = `v${indice}`;
    const arquivo = `entrada-${indice}.json`;
    if (entrada) writeFileSync(path.join(r.pasta, arquivo), JSON.stringify(entrada));
    const execucao = await r.roda(entrada ? [...argv, "--input-file", arquivo] : argv, { env: r.comChave(rodada) });
    return { item, rodada, execucao };
  });
  const contagem = { leitura: 0, escrita: 0, local: 0 };
  for (const { item, rodada, execucao } of varredura) {
    const pedidos = r.api.pedidos(rodada);
    contagem[tipo(pedidos)]++;
    r.reprova(item.nome, execucao, [
      ...problemasDaVarredura(item.nome, execucao, pedidos),
      ...problemasDoRecibo(execucao, pedidos),
    ]);
  }
  return contagem;
}

/**
 * Os erros: código 1, stdout vazio e o erro em JSON com o code e o status certos.
 * Devolve quantos casos conferiu.
 */
async function conferirErros(r) {
  r.api.responder("e401", 401, { error: { code: "unauthorized", message: "Chave de API inválida." } });
  r.api.responder("e422", 422, { error: { code: "validation_error", message: "wa_id inválido." } });
  const rede = `http://127.0.0.1:${await portaFechada()}/api/v1`;
  const casos = [
    ["401 da API", ["contacts", "list", "--api-key", r.chave, "--api-url", r.api.url("e401")], "unauthorized", 401],
    ["422 da API", ["contacts", "create", "--wa-id", "5500000000001"], "validation_error", 422, r.comChave("e422")],
    ["erro de rede", ["contacts", "list"], "network_error", 0, r.ambiente({ BOTOZAP_API_KEY: r.chave, BOTOZAP_API_URL: rede })],
    ["sem chave", ["contacts", "list"], "config_error", 0, r.ambiente({ BOTOZAP_API_URL: r.api.url("local"), BOTOZAP_CONFIG_DIR: path.join(r.pasta, "config-vazia") })],
    ["apagar sem --yes", ["contacts", "delete", "ref-contato"], "confirmation_required", 0, r.comChave("local")],
    // A recusa dentro do comando sai em JSON, mas o code dela a política não fixa.
    ["uso: falta --to", ["messages", "send", "--text", "Olá"], null, 0, r.comChave("local")],
  ];
  for (const [rotulo, argv, code, status, env] of casos) {
    const execucao = await r.roda(argv, { env });
    const problemas = problemasDoJson(execucao);
    if (execucao.status !== 1) problemas.unshift("não saiu com 1");
    const erro = json(execucao.stderr)?.valor?.error;
    if (erro && ((code !== null && erro.code !== code) || erro.status !== status)) {
      problemas.push(`esperava code ${code ?? "qualquer"} e status ${status}, veio ${erro.code} e ${erro.status}`);
    }
    r.reprova(rotulo, execucao, problemas);
  }
  // Pela política, o erro de uso que o commander acha antes de executar sai em texto.
  const uso = await r.roda(["contacts", "list", "--opcao-que-nao-existe"], { env: r.comChave("local") });
  r.reprova("uso: opção desconhecida", uso, [
    ...(uso.status === 1 ? [] : [`saiu com ${uso.status ?? uso.sinal}`]),
    ...(uso.stdout === "" ? [] : ["o stdout não está vazio"]),
    ...(uso.stderr.includes("--opcao-que-nao-existe") ? [] : ["o stderr não cita a opção"]),
  ]);
  const locais = r.api.pedidos("local");
  if (locais.length > 0) r.falhas.push(`erro local que chamou a API: ${locais.map((p) => `${p.metodo} ${p.caminho}`).join(", ")}`);
  return casos.length + 1;
}

/**
 * `BOTOZAP_CONFIG_DIR`: o login grava a chave numa pasta que ainda não existe,
 * com 0600, e o `status` seguinte usa a chave e a URL base do arquivo. Se o
 * pedido do `status` não chega à API falsa, a conferência para ali.
 */
async function conferirConfig(r) {
  const pasta = path.join(r.pasta, "config-login", "botozap");
  const env = r.ambiente({ BOTOZAP_CONFIG_DIR: pasta });
  const arquivo = path.join(pasta, "config.json");
  const login = await r.roda(["login"], { env, entrada: `${r.chave}\n` });
  const problemas = problemasDoJson(login);
  const gravado = json(login.stdout)?.valor;
  if (gravado?.saved !== true || gravado.path !== arquivo) problemas.push(`esperava saved true em ${arquivo}`);
  try {
    const modo = statSync(arquivo).mode & 0o777;
    if (modo !== 0o600) problemas.push(`config.json com ${modo.toString(8)}, não 600`);
    if (JSON.parse(readFileSync(arquivo, "utf8")).apiKey !== r.chave) problemas.push("o config.json não tem a chave");
  } catch (erro) {
    problemas.push(`sem config.json: ${erro.message}`);
  }
  r.reprova("login com BOTOZAP_CONFIG_DIR", login, problemas);

  const url = await r.roda(["config", "set", "baseUrl", r.api.url("config")], { env });
  r.reprova("config set baseUrl", url, problemasDoJson(url));
  const status = await r.roda(["status"], { env });
  const recebidos = r.api.pedidos("config");
  const doStatus = problemasDoJson(status);
  if (json(status.stdout)?.valor?.api_key_source !== "config") doStatus.push("a chave não veio do config.json");
  if (recebidos.length === 0) {
    doStatus.push("o pedido não chegou à API falsa: a CLI não usou o baseUrl do config.json");
  } else if (!recebidos.some((pedido) => pedido.autorizacao === `Bearer ${r.chave}`)) {
    doStatus.push("a API não recebeu a chave do config.json");
  }
  r.reprova("status com o config.json", status, doStatus);
  if (recebidos.length === 0) return;
  const lida = await r.roda(["config", "get"], { env });
  r.reprova("config get", lida, problemasDoJson(lida));

  // No modo humano também: só a saída é texto, e a chave fica fora dela.
  r.api.responder("humano-401", 401, { error: { code: "unauthorized", message: "Chave de API inválida." } });
  const humano = r.ambiente({ BOTOZAP_CONFIG_DIR: path.join(r.pasta, "config-humano") });
  await r.rodaHumano(["login"], { env: humano, entrada: `${r.chave}\n` });
  await r.rodaHumano(["config", "get"], { env: humano });
  await r.rodaHumano(["status", "--api-url", r.api.url("humano")], { env: humano });
  await r.rodaHumano(["contacts", "list", "--api-url", r.api.url("humano-401")], { env: humano });
}

/** A chave foi em todo pedido e não aparece em nenhuma saída. */
function conferirChave(r) {
  const semChave = r.api.todos().filter((pedido) => pedido.autorizacao !== `Bearer ${r.chave}`);
  if (semChave.length > 0) {
    r.falhas.push(`pedidos sem a chave da rodada: ${semChave.map((p) => `${p.metodo} ${p.caminho}`).join(", ")}`);
  }
  for (const execucao of vazamentos(r.execucoes, r.segredo)) {
    r.falhas.push(`a chave aparece na saída de botozap ${execucao.argv.join(" ")}`);
  }
}

/** A guarda de rede não barrou nenhuma conexão: cada uma que barrou reprova. */
function conferirRede(r) {
  for (const linha of r.barradas()) {
    r.falhas.push(`conexão para fora da máquina, barrada pela guarda de rede: ${linha}`);
  }
}

/** O canário e, se ele chegou à API falsa, o resto. `null` quando o canário parou o gate. */
async function conferir(r, lista) {
  if (!(await conferirCanario(r))) return null;
  const contagem = await varrer(r, lista);
  const erros = await conferirErros(r);
  await conferirConfig(r);
  return { contagem, erros };
}

async function main(consumidor) {
  const pacote = realpathSync(path.join(consumidor, "node_modules/@botozap/cli"));
  const { createProgram } = await import(pathToFileURL(path.join(pacote, "dist/program.js")).href);
  const lista = comandos(createProgram());
  const r = await novaRodada(path.join(consumidor, "node_modules/.bin/botozap"));
  try {
    const resultado = await conferir(r, lista);
    conferirChave(r);
    conferirRede(r);
    if (r.falhas.length > 0) {
      console.error(`\nO cliente de referência da CLI reprovou ${r.falhas.length} caso(s):`);
      for (const falha of r.falhas) console.error(`  - ${falha.replaceAll(r.chave, "<chave>")}`);
      process.exitCode = 1;
      return;
    }
    const { contagem, erros } = resultado;
    console.log(
      `Cliente de referência da CLI: ${lista.length} comandos com -o json (${contagem.leitura} leituras, ` +
        `${contagem.escrita} escritas e ${contagem.local} locais), ${erros} erros, config.json com 0600, a chave ` +
        `fora das ${r.execucoes.length} saídas e nenhuma conexão para fora da máquina.`,
    );
  } finally {
    await r.fechar();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  if (!process.argv[2]) {
    console.error("uso: node scripts/cliente-cli.mjs <pasta-do-consumidor>");
    process.exit(2);
  }
  await main(path.resolve(process.argv[2]));
}
