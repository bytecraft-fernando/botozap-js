/**
 * As flags que declaram a lista de valores com `comValores` (src/valores.ts)
 * conferem o valor dentro da ação, e o erro sai no formato pedido: com
 * `-o json`, o JSON de erro no stderr, código 1. Trocar o `comValores` pelo
 * `.choices()` do commander mudaria isso para erro de uso em texto, antes da
 * ação, sem que a base da superfície (que só vê a lista) caísse. Este teste
 * roda o binário construído, como o `process.test.ts`, e pega essa troca.
 */
import { execFileSync } from "node:child_process";
import { createServer, type Server } from "node:http";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Command } from "commander";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createProgram } from "../src/program.js";
import { spawnNode } from "./helpers.js";

const cliRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const distEntry = join(cliRoot, "dist", "index.js");

/** Comando, flag com valor fora da lista e a mensagem do erro, uma linha por flag. */
const CASOS: [string, string[], string][] = [
  ["channel-accounts comment-ai set --enabled", ["channel-accounts", "comment-ai", "set", "ca1", "--enabled", "xyz"], "--enabled deve ser true ou false."],
  ["channel-accounts comment-ai set --reply-mode", ["channel-accounts", "comment-ai", "set", "ca1", "--reply-mode", "xyz"], "--reply-mode deve ser base ou instructions."],
  ["channel-accounts comment-ai set --reply-in-threads", ["channel-accounts", "comment-ai", "set", "ca1", "--reply-in-threads", "xyz"], "--reply-in-threads deve ser true ou false."],
  ["channel-accounts comment-ai set --ads-enabled", ["channel-accounts", "comment-ai", "set", "ca1", "--ads-enabled", "xyz"], "--ads-enabled deve ser true ou false."],
  ["channel-accounts comment-rules create --match-mode", ["channel-accounts", "comment-rules", "create", "ca1", "--match-mode", "xyz"], "--match-mode deve ser word ou exact."],
  ["channel-accounts comment-rules update --match-mode", ["channel-accounts", "comment-rules", "update", "ca1", "r1", "--match-mode", "xyz"], "--match-mode deve ser word ou exact."],
  ["channel-accounts comment-rules create --live", ["channel-accounts", "comment-rules", "create", "ca1", "--live", "xyz"], "--live deve ser true ou false."],
  ["channel-accounts comment-rules create --next-post", ["channel-accounts", "comment-rules", "create", "ca1", "--next-post", "xyz"], "--next-post deve ser true ou false."],
  ["channel-accounts comment-rules create --require-follow", ["channel-accounts", "comment-rules", "create", "ca1", "--require-follow", "xyz"], "--require-follow deve ser true ou false."],
  ["channel-accounts comment-rules update --active", ["channel-accounts", "comment-rules", "update", "ca1", "r1", "--active", "xyz"], "--active deve ser true ou false."],
  ["channel-accounts comment-rules update --live", ["channel-accounts", "comment-rules", "update", "ca1", "r1", "--live", "xyz"], "--live deve ser true ou false."],
  ["channel-accounts comment-rules update --next-post", ["channel-accounts", "comment-rules", "update", "ca1", "r1", "--next-post", "xyz"], "--next-post deve ser true ou false."],
  ["channel-accounts comment-rules update --require-follow", ["channel-accounts", "comment-rules", "update", "ca1", "r1", "--require-follow", "xyz"], "--require-follow deve ser true ou false."],
  ["channel-accounts message-rules create --require-follow", ["channel-accounts", "message-rules", "create", "ca1", "--require-follow", "xyz"], "--require-follow deve ser true ou false."],
  ["channel-accounts message-rules update --require-follow", ["channel-accounts", "message-rules", "update", "ca1", "r1", "--require-follow", "xyz"], "--require-follow deve ser true ou false."],
  ["contacts list --has-customer", ["contacts", "list", "--has-customer", "ture"], "--has-customer deve ser true ou false."],
  ["conversations mark-send --outcome", ["conversations", "mark-send", "c1", "s1", "--outcome", "xyz"], "--outcome deve ser sent ou not_sent."],
  ["conversations request-consent --purpose", ["conversations", "request-consent", "c1", "--purpose", "xyz"], "--purpose deve ser marketing ou utility."],
  ["messages list --sort", ["messages", "list", "--sort", "xyz"], "--sort deve ser created_at ou event_at."],
  ["messages send-interactive --tag", ["messages", "send-interactive", "--to", "5511900000000", "--tag", "xyz"], "--tag deve ser human_agent."],
  ["messages send-media --type", ["messages", "send-media", "--to", "5511900000000", "--type", "xyz"], "--type deve ser image, video, audio ou document."],
  ["numbers history-import set --days", ["numbers", "history-import", "set", "n1", "--days", "xyz"], "--days deve ser 0, 30 ou 180."],
  ["numbers qr create --format", ["numbers", "qr", "create", "n1", "--message", "oi", "--format", "xyz"], "--format deve ser PNG ou SVG."],
  ["numbers qr get --format", ["numbers", "qr", "get", "n1", "q1", "--format", "xyz"], "--format deve ser PNG ou SVG."],
  ["webhooks create --active", ["webhooks", "create", "--url", "https://exemplo.invalid/gancho", "--events", "messages", "--active", "ture"], "--active deve ser true ou false."],
  ["webhooks update --active", ["webhooks", "update", "w1", "--active", "ture"], "--active deve ser true ou false."],
];

/** A opção global, que confere o valor na leitura da linha (`parseFormat`), em texto. */
const SAIDA = "--output";

/** As que usam `.choices()`: o commander recusa antes da ação, em texto, como sempre fez. */
const COM_CHOICES = [
  "channel-accounts message-rules qr --format",
  "contacts list --follows-business",
  "contacts record-consent --channel",
  "contacts record-consent --purpose",
  "contacts record-consent --state",
  "conversations list --follows-business",
  "exports create --format",
  "setup-links create --channel",
];

let server: Server;
let pedidos = 0;
let home: string;

function cli(args: string[]) {
  return spawnNode(distEntry, args, {
    env: {
      PATH: process.env.PATH ?? "",
      HOME: home,
      BOTOZAP_CONFIG_DIR: join(home, ".botozap", "cli"),
      BOTOZAP_API_KEY: "bz_test_valores",
      BOTOZAP_API_URL: `http://127.0.0.1:${(server.address() as { port: number }).port}`,
      NO_COLOR: "1",
    },
    timeoutMs: 20000,
  });
}

beforeAll(async () => {
  if (!existsSync(distEntry)) {
    execFileSync(process.execPath, [join(cliRoot, "node_modules", "typescript", "bin", "tsc"), "-p", join(cliRoot, "tsconfig.json")], {
      cwd: cliRoot,
      stdio: "inherit",
    });
  }
  server = createServer((_req, res) => {
    pedidos += 1;
    res.writeHead(500, { "content-type": "application/json", connection: "close" });
    res.end(JSON.stringify({ error: { code: "nao_devia_chegar", message: "o valor devia ter sido recusado antes" } }));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
});

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "botozap-cli-valores-"));
  pedidos = 0;
});
afterEach(() => rmSync(home, { recursive: true, force: true }));

describe("valor fora da lista de uma flag com comValores", () => {
  it.each(CASOS)("%s: com -o json, sai com 1 e o JSON de erro, sem chamar a API", async (_flag, args, mensagem) => {
    const r = await cli([...args, "-o", "json"]);
    expect(r.status).toBe(1);
    expect(r.stdout).toBe("");
    expect(JSON.parse(r.stderr)).toEqual({ error: { code: "error", message: mensagem, status: 0 } });
    expect(pedidos).toBe(0);
  });

  it("-o: aceita maiúsculas e recusa o resto na leitura da linha, com a mensagem do parseFormat", async () => {
    const aceito = await cli(["config", "path", "-o", "JSON"]);
    expect(aceito.status).toBe(0);
    expect(JSON.parse(aceito.stdout)).toHaveProperty("path");
    const recusado = await cli(["messages", "list", "-o", "xml"]);
    expect(recusado.status).toBe(1);
    expect(recusado.stderr).toContain("Use human ou json.");
    expect(pedidos).toBe(0);
  });
});

describe("toda flag com lista está num dos dois grupos", () => {
  it("as 27 de comValores têm caso aqui, e as outras usam .choices()", () => {
    const comLista: string[] = [];
    const walk = (command: Command, path: string[]) => {
      for (const option of command.options) {
        if (option.argChoices) comLista.push([...path, option.long ?? option.short].join(" "));
      }
      for (const child of command.commands) walk(child, [...path, child.name()]);
    };
    walk(createProgram(), []);
    const esperado = [...CASOS.map(([flag]) => flag), SAIDA, ...COM_CHOICES];
    expect(comLista.sort()).toEqual(esperado.sort());
    expect(CASOS.length + 1).toBe(27);
  });
});
