import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ehPrincipal } from "./principal.mjs";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const AQUI = fileURLToPath(import.meta.url);
const pastas = [];
after(() => pastas.forEach((pasta) => rmSync(pasta, { recursive: true, force: true })));

/** Uma pasta temporária com `repo`, um link simbólico para este checkout. */
function checkoutPorLink() {
  const pasta = mkdtempSync(path.join(tmpdir(), "botozap-principal-"));
  pastas.push(pasta);
  symlinkSync(RAIZ, path.join(pasta, "repo"));
  return path.join(pasta, "repo");
}

test("o módulo é o programa pelo caminho real do argv[1], com ou sem link no caminho", () => {
  assert.equal(ehPrincipal(import.meta.url, AQUI), true);
  const peloLink = path.join(checkoutPorLink(), "scripts", path.basename(AQUI));
  assert.equal(ehPrincipal(import.meta.url, peloLink), true);
  // Com `--preserve-symlinks-main`, o `import.meta.url` do programa fica com o link.
  assert.equal(ehPrincipal(pathToFileURL(peloLink).href, peloLink), true);
  assert.equal(ehPrincipal(pathToFileURL(peloLink).href, AQUI), true);
  assert.equal(ehPrincipal(import.meta.url, path.join(RAIZ, "scripts", "publicar.mjs")), false);
  assert.equal(ehPrincipal(import.meta.url, path.join(RAIZ, "scripts", "nao-existe.mjs")), false);
  // No `node -e` não há argv[1].
  const semArgv = `import(${JSON.stringify(new URL("principal.mjs", import.meta.url).href)})` +
    `.then((m) => console.log(process.argv[1] ?? "sem argv[1]", m.ehPrincipal(${JSON.stringify(import.meta.url)})))`;
  assert.equal(spawnSync(process.execPath, ["-e", semArgv], { encoding: "utf8" }).stdout.trim(), "sem argv[1] false");
});

test("os quatro scripts chamados por um link simbólico, sem argumentos, mostram o uso e saem com erro, com ou sem --preserve-symlinks-main", () => {
  const repo = checkoutPorLink();
  const usos = {
    "publicar.mjs": /uso: node scripts\/publicar\.mjs/,
    "verify-package.mjs": /Uso: verify-package\.mjs tarball/,
    "verify-exports.mjs": /uso: node scripts\/verify-exports\.mjs/,
    "cliente-cli.mjs": /uso: node scripts\/cliente-cli\.mjs/,
  };
  const modos = {
    "sem a opção": { flags: [], env: process.env },
    "com a opção na linha de comando": { flags: ["--preserve-symlinks-main"], env: process.env },
    "com a opção no NODE_OPTIONS": { flags: [], env: { ...process.env, NODE_OPTIONS: "--preserve-symlinks-main" } },
  };
  for (const [modo, { flags, env }] of Object.entries(modos)) {
    for (const [script, uso] of Object.entries(usos)) {
      const rodada = spawnSync(process.execPath, [...flags, path.join(repo, "scripts", script)], { cwd: path.dirname(repo), env, encoding: "utf8" });
      assert.notEqual(rodada.status, 0, `${script} ${modo} saiu com 0: ${rodada.stdout}${rodada.stderr}`);
      assert.match(rodada.stderr, uso, `${script} ${modo}`);
    }
  }
});
