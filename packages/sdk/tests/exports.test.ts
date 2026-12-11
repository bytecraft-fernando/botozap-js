import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import * as sdk from "../src/index.js";

const RESOURCES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src/resources");

function resourceClasses(): string[] {
  const names: string[] = [];
  for (const entry of readdirSync(RESOURCES, { recursive: true, encoding: "utf8" })) {
    if (!entry.endsWith(".ts")) continue;
    const source = readFileSync(path.join(RESOURCES, entry), "utf8");
    for (const match of source.matchAll(/^export class (\w+)/gm)) names.push(match[1]!);
  }
  return names.sort();
}

// Classe exportada só como tipo some do JS, mas o bundler de tipos a anuncia
// como valor no d.ts: o import compila e quebra ao rodar. Toda classe de
// recurso sai como valor.
it("toda classe de recurso é exportada como valor", () => {
  const names = resourceClasses();
  expect(names.length).toBeGreaterThan(50);
  const missing = names.filter((name) => typeof (sdk as Record<string, unknown>)[name] !== "function");
  expect(missing).toEqual([]);
});
