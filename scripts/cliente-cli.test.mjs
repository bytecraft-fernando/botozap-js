import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
  comandos,
  conferirEntradas,
  falhasDasEntradas,
  lerEntradas,
  linhaAutomatica,
  problemasDaVarredura,
  problemasDoJson,
  problemasDoRecibo,
  RECIBO,
  textoDasEntradas,
  tipo,
  vazamentos,
} from "./cliente-cli.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { Command, Option } = createRequire(path.join(ROOT, "packages/cli/package.json"))("commander");

const ERRO = JSON.stringify({ error: { code: "unauthorized", message: "Chave inválida.", status: 401 } }, null, 2);
const GET = { metodo: "GET" };
const POST = { metodo: "POST" };

test("com 0, o stdout é só o JSON e o stderr fica vazio", () => {
  assert.deepEqual(problemasDoJson({ status: 0, stdout: '{ "data": [] }\n', stderr: "" }), []);
  assert.deepEqual(problemasDoJson({ status: 0, stdout: 'Contatos:\n{ "data": [] }\n', stderr: "" }), [
    "o stdout não é JSON",
  ]);
  assert.deepEqual(problemasDoJson({ status: 0, stdout: "[]\n", stderr: "Aviso: --input está descontinuada\n" }), [
    "o stderr não está vazio",
  ]);
});

test("com 1, o stdout fica vazio e o stderr é o erro em JSON", () => {
  assert.deepEqual(problemasDoJson({ status: 1, stdout: "", stderr: ERRO }), []);
  assert.deepEqual(problemasDoJson({ status: 1, stdout: "", stderr: "Erro [unauthorized]: Chave inválida.\n" }), [
    'o stderr não é { "error": { "code", "message", "status" } }',
  ]);
  assert.deepEqual(problemasDoJson({ status: 1, stdout: "{}", stderr: '{ "error": { "code": "x" } }' }), [
    "o stdout não está vazio",
    'o stderr não é { "error": { "code", "message", "status" } }',
  ]);
  assert.deepEqual(problemasDoJson({ status: null, sinal: "SIGKILL", stdout: "", stderr: "" }), ["saiu com SIGKILL"]);
});

test("o tipo do comando sai dos pedidos que chegaram à API", () => {
  assert.equal(tipo([]), "local");
  assert.equal(tipo([GET, GET]), "leitura");
  assert.equal(tipo([GET, POST]), "escrita");
});

test("leitura e escrita saem com 0, e só os comandos locais ficam sem chamar a API", () => {
  const recusada = { status: 1, stdout: "", stderr: ERRO };
  const certa = { status: 0, stdout: "{}", stderr: "" };
  assert.deepEqual(problemasDaVarredura("contacts list", recusada, [GET]), ["a leitura não saiu com 0"]);
  assert.deepEqual(problemasDaVarredura("contacts create", recusada, [POST]), ["a escrita não saiu com 0"]);
  assert.deepEqual(problemasDaVarredura("contacts create", certa, [POST]), []);
  assert.match(problemasDaVarredura("contacts update", recusada, [])[0], /^não chegou à API/);
  assert.deepEqual(problemasDaVarredura("config path", certa, []), []);
  assert.deepEqual(problemasDaVarredura("config set", recusada, []), ["o comando local não saiu com 0"]);
  assert.deepEqual(problemasDaVarredura("login", certa, [GET]), ["está em LOCAIS e chamou a API"]);
});

test("a escrita de ESCRITAS_COM_ERRO sai com o erro esperado, e só com ele", () => {
  const erro = (code) => ({ status: 1, stdout: "", stderr: JSON.stringify({ error: { code, message: "x", status: 0 } }) });
  assert.deepEqual(problemasDaVarredura("ai files upload", erro("upload_transport_error"), [POST]), []);
  assert.deepEqual(problemasDaVarredura("ai files upload", erro("error"), [POST]), [
    "está em ESCRITAS_COM_ERRO com upload_transport_error, e saiu com 1 e error",
  ]);
  assert.deepEqual(problemasDaVarredura("ai files upload", { status: 0, stdout: "{}", stderr: "" }, [POST]), [
    "está em ESCRITAS_COM_ERRO com upload_transport_error, e saiu com 0",
  ]);
});

test("o envio que sai com 0 imprime o recibo da API", () => {
  const envio = [{ metodo: "POST", caminho: "/api/v1/messages" }];
  const saida = (stdout) => ({ status: 0, stdout, stderr: "" });
  assert.deepEqual(problemasDoRecibo(saida(JSON.stringify(RECIBO, null, 2)), envio), []);
  assert.deepEqual(problemasDoRecibo(saida('{ "id": "ref-envio" }'), envio), ["o stdout não é o recibo da API"]);
  assert.deepEqual(problemasDoRecibo(saida("{}"), [{ metodo: "POST", caminho: "/api/v1/contacts" }]), []);
});

test("a linha automática leva o tipo pelo nome do campo, e a congelada não muda com ela", () => {
  const programa = new Command("botozap");
  programa
    .command("ai")
    .command("usage")
    .command("save-rate")
    .option("--input-file <path>")
    .addHelpText("after", "\nCampos obrigatórios no JSON: customer_id, expected_revision, input_usd_per_million.")
    .action(() => {});
  const [item] = comandos(programa);
  assert.deepEqual(linhaAutomatica(item), {
    argv: [],
    json: { customer_id: "ref-customer_id", expected_revision: "1", input_usd_per_million: "ref-input_usd_per_million" },
  });
  // A linha congelada no repositório tem os números que a CLI aceita, e é ela que roda.
  const congelada = lerEntradas(readFileSync(path.join(ROOT, "scripts/cliente-cli-entradas.json"), "utf8")).entradas;
  assert.equal(congelada["ai usage save-rate"].json.expected_revision, 1);
  assert.equal(congelada["ai usage save-rate"].json.input_usd_per_million, 1);
});

test("a chave vaza inteira ou sem o prefixo; a máscara da CLI não conta", () => {
  const segredo = "0123456789abcdef0123456789abcdef";
  const execucoes = [
    { stdout: '{ "apiKey": "bz_sandb…cdef" }', stderr: "" },
    { stdout: "", stderr: `{ "error": { "message": "chave bz_sandbox_${segredo} recusada" } }` },
    { stdout: `token ${segredo}`, stderr: "" },
  ];
  assert.deepEqual(vazamentos(execucoes, segredo), [execucoes[1], execucoes[2]]);
});

test("a varredura lê os comandos da árvore da CLI, e a linha automática os obrigatórios", () => {
  const programa = new Command("botozap");
  const grupo = programa.command("grupo");
  grupo.command("ler <id>").action(() => {});
  grupo
    .command("apagar <id> [motivo]")
    .addOption(new Option("--canal <canal>").choices(["whatsapp", "instagram"]).makeOptionMandatory())
    .requiredOption("--cliente <id>")
    .option("--yes")
    .option("--input-file <path>")
    .addHelpText("after", "\nCampos obrigatórios no JSON: customer_id, expected_version, stage_ids.")
    .action(() => {});

  const lista = comandos(programa);
  assert.deepEqual(lista.map((item) => item.nome), ["grupo ler", "grupo apagar"]);
  assert.deepEqual(linhaAutomatica(lista[0]), { argv: ["ref-id"] });
  assert.deepEqual(linhaAutomatica(lista[1]), {
    argv: ["ref-id", "--canal", "whatsapp", "--cliente", "ref-cliente", "--yes"],
    json: { customer_id: "ref-customer_id", expected_version: 1, stage_ids: ["ref-1"] },
  });
});

test("o arquivo das linhas congeladas tem uma linha por comando, em ordem, e volta igual", () => {
  const entradas = { "grupo ler": { argv: ["ref-id"] }, "grupo apagar": { argv: ["--yes"], json: { versao: 1 } } };
  const texto = textoDasEntradas(entradas);
  assert.equal(texto, '{\n  "grupo apagar": {"argv":["--yes"],"json":{"versao":1}},\n  "grupo ler": {"argv":["ref-id"]}\n}\n');
  assert.deepEqual(lerEntradas(texto), { entradas, repetidas: [] });
  // O do repositório também: uma linha nova de um comando que já existia apareceria aqui.
  const doRepositorio = readFileSync(path.join(ROOT, "scripts/cliente-cli-entradas.json"), "utf8");
  const lido = lerEntradas(doRepositorio);
  assert.deepEqual(lido.repetidas, []);
  assert.equal(textoDasEntradas(lido.entradas), doRepositorio);
});

test("comando novo pede o --acrescentar, e a linha que saiu ou se repete reprova", () => {
  const lista = [{ nome: "grupo ler" }, { nome: "grupo novo" }];
  // A segunda linha do mesmo comando: o JSON.parse fica só com a última, e o diff a mostra como acréscimo.
  const texto = '{\n  "grupo ler": {"argv":["ref-id"]},\n  "grupo saiu": {"argv":[]},\n  "grupo ler": {"argv":["1"]}\n}\n';
  const lido = lerEntradas(texto);
  assert.deepEqual(lido.entradas["grupo ler"], { argv: ["1"] });
  const conferido = conferirEntradas(lido, lista);
  assert.deepEqual(conferido, { novos: ["grupo novo"], sairam: ["grupo saiu"], repetidas: ["grupo ler"] });
  const falhas = falhasDasEntradas(conferido);
  assert.equal(falhas.length, 3);
  assert.match(falhas[0], /^grupo novo: comando sem linha em scripts\/cliente-cli-entradas\.json; .*--acrescentar/);
  assert.match(falhas[1], /congela "grupo saiu", que não é mais comando da CLI: tirar comando é quebra$/);
  assert.match(falhas[2], /mais de uma linha de "grupo ler": a linha de um comando que já existia muda no lugar/);
});

test("a guarda de rede barra a conexão para fora da máquina e deixa a local", async () => {
  const guarda = path.join(ROOT, "scripts/cliente-cli-rede.cjs");
  const pasta = mkdtempSync(path.join(tmpdir(), "botozap-cliente-cli-rede-"));
  const servidor = createServer((_, res) => res.end("local"));
  await new Promise((resolve) => servidor.listen(0, "127.0.0.1", resolve));
  try {
    // `.invalid` nunca resolve: mesmo sem a guarda, nada sairia da máquina.
    const script = path.join(pasta, "cli.mjs");
    writeFileSync(
      script,
      `const local = await (await fetch("http://127.0.0.1:${servidor.address().port}/")).text();
      const fora = await fetch("https://botozap.invalid/api/v1/me").catch((erro) => erro.cause.message);
      console.log(JSON.stringify({ local, fora }));`,
    );
    const env = {
      ...process.env,
      CLIENTE_CLI_REDE: path.join(pasta, "rede.log"),
      NODE_OPTIONS: `--require ${JSON.stringify(guarda)}`,
    };
    const { stdout } = await promisify(execFile)(process.execPath, [script, "contacts", "list"], { env });
    assert.deepEqual(JSON.parse(stdout), {
      local: "local",
      fora: "conexão para fora da máquina barrada pelo cliente de referência: botozap.invalid:443",
    });
    assert.equal(readFileSync(path.join(pasta, "rede.log"), "utf8"), "botozap.invalid:443 (botozap contacts list)\n");
  } finally {
    servidor.close();
    rmSync(pasta, { recursive: true, force: true });
  }
});
