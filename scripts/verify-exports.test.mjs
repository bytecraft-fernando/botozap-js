import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { missingValueExports } from "./verify-exports.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TYPESCRIPT = path.dirname(
  createRequire(path.join(ROOT, "packages/sdk/package.json")).resolve("typescript/package.json"),
);

// Como o tsup emite: declarações soltas e um `export { … }` no fim. `Messages`
// sem `type` é o caso do defeito; `Hidden` com `type` é só tipo de verdade.
const TYPES = [
  "declare class Client {}",
  "declare class Messages {}",
  "declare class Hidden {}",
  "interface Options { a: string }",
  "type Alias = string;",
  "declare const VERSION: string;",
  "declare function isThing(value: unknown): boolean;",
  "export { Client, Messages, type Hidden, type Options, Alias, VERSION, isThing };",
].join("\n");
const ALL = ["Client", "Messages", "VERSION", "isThing"];

function consumer({ esm = ALL, cjs = ALL } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), "verify-exports-"));
  const pkg = path.join(dir, "node_modules/@fixture/pkg");
  mkdirSync(pkg, { recursive: true });
  symlinkSync(TYPESCRIPT, path.join(dir, "node_modules/typescript"), "dir");
  writeFileSync(path.join(dir, "package.json"), "{}\n");
  writeFileSync(path.join(pkg, "package.json"), JSON.stringify({
    name: "@fixture/pkg",
    type: "module",
    exports: {
      ".": {
        import: { types: "./index.d.ts", default: "./index.js" },
        require: { types: "./index.d.cts", default: "./index.cjs" },
      },
    },
  }));
  writeFileSync(path.join(pkg, "index.d.ts"), TYPES);
  writeFileSync(path.join(pkg, "index.d.cts"), TYPES);
  writeFileSync(path.join(pkg, "index.js"), esm.map((name) => `export const ${name} = 1;`).join("\n"));
  writeFileSync(path.join(pkg, "index.cjs"), cjs.map((name) => `exports.${name} = 1;`).join("\n"));
  return dir;
}

function check(js) {
  const dir = consumer(js);
  try {
    return missingValueExports(dir, "@fixture/pkg").map(({ format, name }) => `${format}:${name}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("aceita quando todo valor dos tipos existe no JS; o que é só tipo não precisa existir", () => {
  assert.deepEqual(check(), []);
});
test("recusa classe que os tipos anunciam como valor e o JS ESM não exporta", () => {
  assert.deepEqual(check({ esm: ["Client", "VERSION", "isThing"] }), ["ESM:Messages"]);
});
test("confere o CJS à parte", () => {
  assert.deepEqual(check({ cjs: ["Client", "Messages", "VERSION"] }), ["CJS:isThing"]);
});
