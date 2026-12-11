// Cliente de referência da CLI (botozap#423, fase 3). Roda o `botozap` instalado
// de um tarball como um script de verdade roda, contra uma API falsa local e sem
// rede, e confere o contrato da CLI no COMPATIBILITY.md:
//
//   - Varredura: todo comando roda com `-o json`. A lista sai da árvore de
//     comandos da própria CLI instalada (`dist/program.js`). Os pedidos que
//     chegam à API falsa separam a leitura (só GET) da escrita. Todo comando sai
//     com 0, só o JSON no stdout e nada no stderr. O envio imprime o recibo da
//     API, e os três uploads da IA mandam o arquivo a um armazenamento falso por
//     https e imprimem o que o `complete` devolveu.
//   - Linha congelada: cada comando roda com a linha dele em
//     scripts/cliente-cli-entradas.json, uma por comando: os argumentos e, quando
//     o comando pede, o JSON de entrada (`--input-file`), com os campos que a
//     ajuda lista como obrigatórios e o tipo de cada um. Campo opcional não vai.
//     A varredura não corrige a linha: a CLI que passa a recusar um argumento ou
//     um campo que aceitava não chega à API, e o gate cai. O arquivo só
//     acrescenta. Comando novo entra com `node scripts/cliente-cli.mjs
//     --acrescentar` (depois do `pnpm build`), que grava a linha automática dele
//     (`linhaAutomatica`) e não toca nas outras. A linha de um comando que já
//     existia só muda editada no lugar, e mudar o que a CLI aceita é quebra.
//   - Erros: 401 e 422 da API, rede, configuração, confirmação recusada, uso e
//     o armazenamento fora do ar (status 0) ou recusando o arquivo (o status
//     dele), com código 1, stdout vazio e o erro em `{ "error": { "code",
//     "message", "status" } }` no stderr. O erro de uso que o commander acha
//     antes de executar sai em texto, como a política diz.
//   - `BOTOZAP_CONFIG_DIR`: o `config.json` sai com 0600, e a chave gravada nele
//     serve à chamada seguinte.
//   - A chave não aparece em nenhum stdout nem stderr da rodada.
//
// Rede: todo processo da CLI carrega a guarda `cliente-cli-rede.cjs`, que barra
// conexão para fora da máquina. Antes da varredura, um canário confere que a CLI
// usa a URL da API falsa; se não usa, o gate para ali. O armazenamento falso usa
// um certificado gerado na rodada pelo `openssl`, que só os processos da CLI da
// rodada aceitam (`NODE_EXTRA_CA_CERTS`).
//
// Uso: node scripts/cliente-cli.mjs <pasta-do-consumidor>
// A pasta precisa ter o @botozap/cli instalado; o gate:tarballs a monta.
// Acréscimo: node scripts/cliente-cli.mjs --acrescentar (lê a CLI do workspace).
import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createServer as createHttpsServer } from "node:https";
import { availableParallelism, tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { ehPrincipal } from "./principal.mjs";

/** A guarda de rede que todo processo da CLI carrega pelo NODE_OPTIONS. */
const GUARDA = fileURLToPath(new URL("./cliente-cli-rede.cjs", import.meta.url));

/** Comandos que não chamam a API: saem com 0, como a leitura. Os demais têm de chegar a ela. */
export const LOCAIS = new Set(["config get", "config path", "config set", "login"]);

/** As linhas congeladas: a linha de comando e o JSON de entrada de cada comando. */
const ENTRADAS = fileURLToPath(new URL("./cliente-cli-entradas.json", import.meta.url));
const ARQUIVO_DAS_ENTRADAS = "scripts/cliente-cli-entradas.json";

/** Arquivos de exemplo, criados na pasta em que os comandos rodam. */
const ARQUIVOS = {
  "anexo.pdf": "%PDF-1.4\n%%EOF\n",
  "foto.jpg": Buffer.from([0xff, 0xd8, 0xff, 0xd9]),
  "componentes.json": JSON.stringify([{ type: "BODY", text: "Olá" }]),
  "interativo.json": JSON.stringify({ type: "button", body: { text: "Olá" }, action: { buttons: [{ type: "reply", reply: { id: "sim", title: "Sim" } }] } }),
  "regra.json": JSON.stringify({ name: "Preço", trigger: "keyword", keywords: ["preço"], actions: [{ type: "message", message: { type: "text", text: "Oi" } }] }),
  "upload.json": JSON.stringify({ customer_id: "ref-cliente", file_path: "anexo.pdf", name: "Catálogo", description: "Quando pedirem" }),
};

/**
 * Valor de exemplo de um campo obrigatório do JSON de entrada, pelo nome, para a
 * linha automática de um comando novo. A linha congelada não passa por aqui.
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
 * A linha automática de um comando, que o `--acrescentar` congela quando ele é
 * novo: os argumentos depois do nome (os obrigatórios, as opções obrigatórias e
 * `--yes`) e o JSON de entrada com os campos obrigatórios que a ajuda lista,
 * quando há. Sem `-o json` e sem `--input-file`, que a varredura põe. Se a linha
 * automática não chega à API, acerte a linha nova no arquivo.
 */
export function linhaAutomatica({ comando }) {
  const argv = comando.registeredArguments.filter((a) => a.required).map((a) => a.argChoices?.[0] ?? `ref-${a.name()}`);
  for (const opcao of comando.options.filter((opcao) => opcao.mandatory)) {
    argv.push(opcao.long, opcao.argChoices?.[0] ?? `ref-${opcao.attributeName()}`);
  }
  if (comando.options.some((opcao) => opcao.long === "--yes")) argv.push("--yes");
  const campos = ajuda(comando).match(/Campos obrigatórios no JSON: ([^.]+)\./)?.[1].split(", ") ?? [];
  if (campos.length === 0) return { argv };
  return { argv, json: Object.fromEntries(campos.map((campo) => [campo, valorDoCampo(campo)])) };
}

/** O arquivo das linhas congeladas: uma linha por comando, em ordem. */
export function textoDasEntradas(entradas) {
  const linhas = Object.keys(entradas)
    .sort()
    .map((nome) => `  ${JSON.stringify(nome)}: ${JSON.stringify(entradas[nome])}`);
  return `{\n${linhas.join(",\n")}\n}\n`;
}

/**
 * As linhas congeladas do texto do arquivo, os comandos com mais de uma linha (o
 * `JSON.parse` ficaria só com a última, e uma linha nova de um comando que já
 * existia passaria por comando novo no diff) e se o texto saiu do formato de
 * `textoDasEntradas`, onde a repetição sempre aparece.
 */
export function lerEntradas(texto) {
  const nomes = [...texto.matchAll(/^[ \t]{0,2}("(?:[^"\\]|\\.)*")[ \t]*:/gm)].map(([, nome]) => JSON.parse(nome));
  const repetidas = [...new Set(nomes.filter((nome, indice) => nomes.indexOf(nome) !== indice))];
  const entradas = JSON.parse(texto);
  return { entradas, repetidas, foraDoFormato: textoDasEntradas(entradas) !== texto };
}

/**
 * O que não fecha entre as linhas congeladas e os comandos da CLI: comando sem
 * linha (novo, que entra pelo `--acrescentar`), linha de comando que saiu e
 * comando com mais de uma linha.
 */
export function conferirEntradas({ entradas, repetidas, foraDoFormato }, lista) {
  const nomes = new Set(lista.map((item) => item.nome));
  return {
    novos: lista.filter((item) => !Object.hasOwn(entradas, item.nome)).map((item) => item.nome),
    sairam: Object.keys(entradas).filter((nome) => !nomes.has(nome)),
    repetidas,
    foraDoFormato,
  };
}

/** As falhas de `conferirEntradas`, com o caminho de cada uma. */
export function falhasDasEntradas({ novos, sairam, repetidas, foraDoFormato }) {
  return [
    ...novos.map(
      (nome) =>
        `${nome}: comando sem linha em ${ARQUIVO_DAS_ENTRADAS}; se ele é novo, rode ` +
        "`node scripts/cliente-cli.mjs --acrescentar` depois do `pnpm build` e versione a linha nova",
    ),
    ...sairam.map((nome) => `${ARQUIVO_DAS_ENTRADAS} congela "${nome}", que não é mais comando da CLI: tirar comando é quebra`),
    ...repetidas.map(
      (nome) =>
        `${ARQUIVO_DAS_ENTRADAS} tem mais de uma linha de "${nome}": a linha de um comando que já existia ` +
        "muda no lugar, e não ganha outra",
    ),
    ...(foraDoFormato
      ? [`${ARQUIVO_DAS_ENTRADAS} saiu do formato do --acrescentar: uma linha por comando, em ordem, com o JSON compacto`]
      : []),
  ];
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
  `não chegou à API com a linha congelada em ${ARQUIVO_DAS_ENTRADAS}: a CLI passou a recusar um argumento ou um ` +
  "campo do JSON de entrada que aceitava, e isso é quebra (COMPATIBILITY.md), que não se conserta mudando a linha. " +
  "Só a linha de um comando que entrou nesta mudança se acerta à mão";

/** O que a varredura reprova num comando, pelo tipo dele: todo comando sai com 0. Vazio quando passa. */
export function problemasDaVarredura(nome, execucao, pedidos) {
  const visto = tipo(pedidos);
  const problemas = problemasDoJson(execucao);
  if (visto === "local" && !LOCAIS.has(nome)) return [NAO_CHEGOU, ...problemas];
  if (visto !== "local" && LOCAIS.has(nome)) return ["está em LOCAIS e chamou a API", ...problemas];
  return execucao.status === 0 ? problemas : [`${SUJEITO[visto]} não saiu com 0`, ...problemas];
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

/** O arquivo pronto que o `complete` devolve, e que o upload imprime como veio. */
export const ARQUIVO = { id: "ref-arquivo", status: "ready" };
const PREPARO = "/api/v1/ai/uploads";
const COMPLETE = "/api/v1/ai/uploads/ref-upload/complete";

/** Os uploads da IA: preparo, PUT do arquivo no armazenamento e `complete`. */
export const UPLOADS = new Set(["ai files upload", "ai knowledge upload", "ai skills import-zip"]);

/**
 * O upload que sai com 0 mandou o arquivo ao armazenamento (`puts`, os PUTs que
 * chegaram a ele na rodada) e imprime o que o `complete` devolveu. Vazio quando
 * passa.
 */
export function problemasDoUpload(nome, execucao, pedidos, puts) {
  if (execucao.status !== 0 || !UPLOADS.has(nome)) return [];
  return [
    ...(puts > 0 ? [] : ["o arquivo não chegou ao armazenamento"]),
    ...(pedidos.some((pedido) => pedido.metodo === "POST" && pedido.caminho === COMPLETE) ? [] : ["o upload não foi completado"]),
    ...(isDeepStrictEqual(json(execucao.stdout)?.valor, ARQUIVO) ? [] : ["o stdout não é o arquivo que o complete devolveu"]),
  ];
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
 * Armazenamento falso, por https, com um certificado gerado na rodada para o
 * 127.0.0.1. Guarda quantos PUTs chegaram de cada rodada (`/<rodada>/upload`) e
 * responde 200, ou o status que `recusar` deu à rodada.
 */
async function armazenamentoFalso(pasta) {
  const chave = path.join(pasta, "armazenamento.key");
  const certificado = path.join(pasta, "armazenamento.crt");
  try {
    execFileSync("openssl", [
      "req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes", "-days", "1",
      "-subj", "/CN=127.0.0.1", "-addext", "subjectAltName=IP:127.0.0.1", "-keyout", chave, "-out", certificado,
    ], { stdio: "ignore" });
  } catch (erro) {
    throw new Error(`o cliente de referência precisa do openssl para servir o armazenamento por https: ${erro.message}`);
  }
  const puts = new Map();
  const recusas = new Map();
  const servidor = createHttpsServer({ key: readFileSync(chave), cert: readFileSync(certificado) }, (req, res) => {
    const rodada = req.url.match(/^\/([^/]+)\/upload$/)?.[1] ?? "";
    if (req.method === "PUT") puts.set(rodada, (puts.get(rodada) ?? 0) + 1);
    req.resume();
    req.on("end", () => {
      res.writeHead(recusas.get(rodada) ?? 200, { connection: "close" });
      res.end();
    });
  });
  await new Promise((resolve) => servidor.listen(0, "127.0.0.1", resolve));
  return {
    certificado,
    url: (rodada) => `https://127.0.0.1:${servidor.address().port}/${rodada}/upload`,
    puts: (rodada) => puts.get(rodada) ?? 0,
    recusar: (rodada, status) => recusas.set(rodada, status),
    fechar: () => new Promise((resolve) => servidor.close(resolve)),
  };
}

/**
 * API falsa. Cada rodada usa a própria URL base, `/<rodada>/api/v1`, e a API
 * guarda os pedidos de cada uma. A resposta padrão serve a lista e o item; o
 * envio recebe o recibo, o preparo do upload da IA aponta para o armazenamento
 * (ou para a URL que `uploadEm` deu à rodada), o `complete` devolve o arquivo
 * pronto, e a de arquivo binário vai para quem pede imagem. `respostas` troca a
 * de uma rodada.
 */
async function apiFalsa(armazenamento) {
  const pedidos = new Map();
  const respostas = new Map();
  const uploads = new Map();
  const corpos = {
    [`POST ${ENVIO}`]: () => RECIBO,
    [`POST ${PREPARO}`]: (rodada) => ({
      data: {
        upload_id: "ref-upload",
        upload_url: uploads.get(rodada) ?? armazenamento.url(rodada),
        headers: { "Content-Type": "application/octet-stream" },
        expires_at: "2999-01-01T00:00:00.000Z",
      },
    }),
    [`POST ${COMPLETE}`]: () => ({ data: ARQUIVO }),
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
      res.end(JSON.stringify(corpos[`${req.method} ${caminho}`]?.(rodada) ?? CORPO));
    });
  });
  await new Promise((resolve) => servidor.listen(0, "127.0.0.1", resolve));
  const origem = `http://127.0.0.1:${servidor.address().port}`;
  return {
    url: (rodada) => `${origem}/${rodada}/api/v1`,
    pedidos: (rodada) => pedidos.get(rodada) ?? [],
    todos: () => [...pedidos.values()].flat(),
    responder: (rodada, status, corpo) => respostas.set(rodada, { status, corpo }),
    uploadEm: (rodada, url) => uploads.set(rodada, url),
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
 * O ambiente de todo processo da CLI: o de quem roda, sem cor, com a guarda de rede
 * e sem as variáveis do BotoZap. O FORCE_COLOR sai: com ele e o NO_COLOR juntos, o
 * Node avisa no stderr, e o stderr de cada caso precisa sair vazio.
 */
export function ambienteDaCli(env, extra) {
  const base = {
    ...env,
    NO_COLOR: "1",
    NODE_OPTIONS: [env.NODE_OPTIONS, `--require ${JSON.stringify(GUARDA)}`].filter(Boolean).join(" "),
    ...extra,
  };
  for (const nome of ["BOTOZAP_API_KEY", "BOTOZAP_API_URL", "BOTOZAP_CONFIG_DIR", "FORCE_COLOR"]) delete base[nome];
  return base;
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
  const armazenamento = await armazenamentoFalso(pasta).catch((erro) => {
    rmSync(pasta, { recursive: true, force: true });
    throw erro;
  });
  const api = await apiFalsa(armazenamento);
  const registro = path.join(pasta, "rede-barrada.log");
  const base = ambienteDaCli(process.env, {
    HOME: pasta,
    CLIENTE_CLI_REDE: registro,
    NODE_EXTRA_CA_CERTS: armazenamento.certificado,
  });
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
    armazenamento,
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
      await Promise.all([api.fechar(), armazenamento.fechar()]);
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

/**
 * Todo comando com `-o json`, uma vez, com a linha congelada dele e a chave pelo
 * ambiente. Comando sem linha não roda: falta o `--acrescentar`. Conta o que viu.
 */
async function varrer(r, lista, entradas) {
  for (const [constante, nomes] of Object.entries({ LOCAIS, UPLOADS })) {
    for (const nome of [...nomes].filter((nome) => !lista.some((item) => item.nome === nome))) {
      r.falhas.push(`${constante} cita "${nome}", que não é comando da CLI`);
    }
  }
  r.falhas.push(...falhasDasEntradas(conferirEntradas(entradas, lista)));
  const congelados = lista.filter((item) => Object.hasOwn(entradas.entradas, item.nome));
  const varredura = await emParalelo(congelados, Math.max(2, availableParallelism()), async (item, indice) => {
    const { argv, json: entrada } = entradas.entradas[item.nome];
    const rodada = `v${indice}`;
    const arquivo = `entrada-${indice}.json`;
    if (entrada) writeFileSync(path.join(r.pasta, arquivo), JSON.stringify(entrada));
    const linha = [...item.palavras, ...argv, ...(entrada ? ["--input-file", arquivo] : [])];
    const execucao = await r.roda(linha, { env: r.comChave(rodada) });
    return { item, rodada, execucao };
  });
  const contagem = { leitura: 0, escrita: 0, local: 0 };
  for (const { item, rodada, execucao } of varredura) {
    const pedidos = r.api.pedidos(rodada);
    contagem[tipo(pedidos)]++;
    r.reprova(item.nome, execucao, [
      ...problemasDaVarredura(item.nome, execucao, pedidos),
      ...problemasDoRecibo(execucao, pedidos),
      ...problemasDoUpload(item.nome, execucao, pedidos, r.armazenamento.puts(rodada)),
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
  r.api.uploadEm("upload-fora", `https://127.0.0.1:${await portaFechada()}/upload`);
  r.armazenamento.recusar("upload-recusado", 403);
  const upload = ["ai", "files", "upload", "--input-file", "upload.json"];
  const casos = [
    ["401 da API", ["contacts", "list", "--api-key", r.chave, "--api-url", r.api.url("e401")], "unauthorized", 401],
    ["422 da API", ["contacts", "create", "--wa-id", "5500000000001"], "validation_error", 422, r.comChave("e422")],
    ["erro de rede", ["contacts", "list"], "network_error", 0, r.ambiente({ BOTOZAP_API_KEY: r.chave, BOTOZAP_API_URL: rede })],
    ["sem chave", ["contacts", "list"], "config_error", 0, r.ambiente({ BOTOZAP_API_URL: r.api.url("local"), BOTOZAP_CONFIG_DIR: path.join(r.pasta, "config-vazia") })],
    ["apagar sem --yes", ["contacts", "delete", "ref-contato"], "confirmation_required", 0, r.comChave("local")],
    // A recusa dentro do comando sai em JSON, mas o code dela a política não fixa.
    ["uso: falta --to", ["messages", "send", "--text", "Olá"], null, 0, r.comChave("local")],
    // O upload da IA: o armazenamento que não responde dá status 0, e o que recusa, o status dele.
    ["upload: armazenamento fora do ar", upload, "upload_transport_error", 0, r.comChave("upload-fora")],
    ["upload: armazenamento recusa o arquivo", upload, "upload_transport_error", 403, r.comChave("upload-recusado")],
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
async function conferir(r, lista, entradas) {
  if (!(await conferirCanario(r))) return null;
  const contagem = await varrer(r, lista, entradas);
  const erros = await conferirErros(r);
  await conferirConfig(r);
  return { contagem, erros };
}

/** Os comandos com ação da CLI construída em `pacote` (a pasta do @botozap/cli). */
async function comandosDe(pacote) {
  const { createProgram } = await import(pathToFileURL(path.join(pacote, "dist/program.js")).href);
  return comandos(createProgram());
}

async function main(consumidor) {
  const lista = await comandosDe(realpathSync(path.join(consumidor, "node_modules/@botozap/cli")));
  const entradas = lerEntradas(readFileSync(ENTRADAS, "utf8"));
  const r = await novaRodada(path.join(consumidor, "node_modules/.bin/botozap"));
  try {
    const resultado = await conferir(r, lista, entradas);
    conferirChave(r);
    conferirRede(r);
    if (r.falhas.length > 0) {
      console.error(`\nO cliente de referência da CLI reprovou ${r.falhas.length} caso(s):`);
      for (const falha of r.falhas) console.error(`  - ${falha.replaceAll(r.chave, "<chave>")}`);
      process.exitCode = 1;
      return;
    }
    const { contagem, erros } = resultado;
    // Marca do ensaio: o scripts/ensaio-publicacao.sh conta as linhas com "Cliente de referência da CLI:"
    // para saber que este passo conferiu. Quem mudar a frase muda também a linha dela no MARCAS de lá.
    console.log(
      `Cliente de referência da CLI: ${lista.length} comandos com -o json (${contagem.leitura} leituras, ` +
        `${contagem.escrita} escritas e ${contagem.local} locais), ${erros} erros, config.json com 0600, a chave ` +
        `fora das ${r.execucoes.length} saídas e nenhuma conexão para fora da máquina.`,
    );
  } finally {
    await r.fechar();
  }
}

/**
 * `--acrescentar`: grava a linha automática de cada comando novo da CLI do
 * workspace e não toca nas linhas que já existem. Recusa gravar se uma linha
 * congelada é de comando que saiu ou se um comando tem mais de uma linha.
 */
async function acrescentar() {
  const pacote = fileURLToPath(new URL("../packages/cli", import.meta.url));
  if (!existsSync(path.join(pacote, "dist/program.js"))) throw new Error("rode `pnpm build` antes do --acrescentar");
  const lista = await comandosDe(pacote);
  const lidas = lerEntradas(readFileSync(ENTRADAS, "utf8"));
  const { novos, sairam, repetidas } = conferirEntradas(lidas, lista);
  if (sairam.length > 0 || repetidas.length > 0) {
    console.error(`Nada foi gravado:\n${falhasDasEntradas({ novos: [], sairam, repetidas, foraDoFormato: false }).map((falha) => `  - ${falha}`).join("\n")}`);
    process.exitCode = 1;
    return;
  }
  if (novos.length === 0) return console.log(`${ARQUIVO_DAS_ENTRADAS} já tem a linha de todo comando da CLI.`);
  const entradas = { ...lidas.entradas };
  for (const item of lista.filter((item) => novos.includes(item.nome))) entradas[item.nome] = linhaAutomatica(item);
  writeFileSync(ENTRADAS, textoDasEntradas(entradas));
  console.log(`Acrescentado a ${ARQUIVO_DAS_ENTRADAS}:\n${novos.map((nome) => `  - ${nome}`).join("\n")}`);
}

if (ehPrincipal(import.meta.url)) {
  if (process.argv[2] === "--acrescentar") {
    await acrescentar();
  } else if (!process.argv[2]) {
    console.error("uso: node scripts/cliente-cli.mjs <pasta-do-consumidor> | --acrescentar");
    process.exit(2);
  } else {
    await main(path.resolve(process.argv[2]));
  }
}
