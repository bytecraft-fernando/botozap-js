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
  argumentos,
  comandos,
  problemasDaVarredura,
  problemasDoJson,
  problemasDoRecibo,
  RECIBO,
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

test("os campos do JSON de entrada vão com o tipo fixado, sem correção", () => {
  const programa = new Command("botozap");
  programa
    .command("ai")
    .command("usage")
    .command("save-rate")
    .option("--input-file <path>")
    .addHelpText("after", "\nCampos obrigatórios no JSON: customer_id, expected_revision, input_usd_per_million.")
    .action(() => {});
  assert.deepEqual(argumentos(comandos(programa)[0]).json, {
    customer_id: "ref-customer_id",
    expected_revision: 1,
    input_usd_per_million: 1,
    output_usd_per_million: 1,
    cache_read_usd_per_million: 1,
    cache_write_usd_per_million: 1,
  });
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

test("a varredura lê os comandos e os argumentos obrigatórios da árvore da CLI", () => {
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
  assert.deepEqual(argumentos(lista[0]), { argv: ["grupo", "ler", "ref-id"], json: null });
  assert.deepEqual(argumentos(lista[1]), {
    argv: ["grupo", "apagar", "ref-id", "--canal", "whatsapp", "--cliente", "ref-cliente", "--yes"],
    json: { customer_id: "ref-customer_id", expected_version: 1, stage_ids: ["ref-1"] },
  });
});

test("os exemplos completam os comandos que não chegam à API só com o automático", () => {
  const programa = new Command("botozap");
  programa.command("messages").command("send").option("--to <destino>").option("--text <texto>").action(() => {});
  const media = programa.commands[0].command("send-media").requiredOption("--to <destino>").requiredOption("--type <tipo>");
  media.option("--link <url>").action(() => {});
  programa.command("config").command("set <chave> <valor>").action(() => {});
  const [send, sendMedia, configSet] = comandos(programa).map((item) => argumentos(item).argv);
  assert.deepEqual(send, ["messages", "send", "--to", "+5500000000001", "--text", "Olá"]);
  assert.deepEqual(sendMedia, [
    "messages", "send-media", "--to", "+5500000000001", "--type", "image", "--link", "https://exemplo.invalid/foto.jpg",
  ]);
  assert.deepEqual(configSet, ["config", "set", "baseUrl", "https://exemplo.invalid/api/v1"]);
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
