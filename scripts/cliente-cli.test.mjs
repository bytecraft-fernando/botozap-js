import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  argumentos,
  comandos,
  corrigirEntrada,
  problemasDaVarredura,
  problemasDoJson,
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

test("a leitura tem de sair com 0, e só os comandos locais ficam sem chamar a API", () => {
  const recusada = { status: 1, stdout: "", stderr: ERRO };
  assert.deepEqual(problemasDaVarredura("contacts list", recusada, [GET]), ["a leitura não saiu com 0"]);
  assert.deepEqual(problemasDaVarredura("contacts create", recusada, [POST]), []);
  assert.match(problemasDaVarredura("contacts update", recusada, [])[0], /^não chegou à API/);
  assert.deepEqual(problemasDaVarredura("config path", { status: 0, stdout: "{}", stderr: "" }, []), []);
  assert.deepEqual(problemasDaVarredura("config set", recusada, []), ["o comando local não saiu com 0"]);
  assert.deepEqual(problemasDaVarredura("login", { status: 0, stdout: "{}", stderr: "" }, [GET]), [
    "está em LOCAIS e chamou a API",
  ]);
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

test("o JSON de entrada recusado volta com o campo corrigido, sem repetir a mesma correção", () => {
  const recusa = (message) => JSON.stringify({ error: { code: "error", message, status: 0 } });
  assert.deepEqual(corrigirEntrada({}, recusa("Campo obrigatório no JSON: customer_id.")), {
    customer_id: "ref-customer_id",
  });
  assert.deepEqual(corrigirEntrada({ expected_revision: "1" }, recusa("expected_revision deve ser número.")), {
    expected_revision: 1,
  });
  assert.deepEqual(corrigirEntrada({ version: "x" }, recusa("version deve ser inteiro positivo.")), { version: 1 });
  assert.deepEqual(
    corrigirEntrada({ expected_revision: 1 }, recusa("expected_revision deve ser a string de revisão recebida da API.")),
    { expected_revision: "1" },
  );
  assert.deepEqual(corrigirEntrada({}, recusa("confirm exige confirmação true.")), { confirm: true });
  assert.equal(corrigirEntrada({ expected_revision: 1 }, recusa("expected_revision deve ser número.")), null);
  assert.equal(corrigirEntrada({}, recusa("Esta finalidade é configurada na versão do agente.")), null);
  assert.equal(corrigirEntrada({}, "Erro: texto"), null);
  assert.deepEqual(corrigirEntrada({}, recusa("seq deve ser número. (detalhe)")), { seq: 1 });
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
