/**
 * Os comandos `ai` saem do `AI_OPERATIONS` do SDK instalado. Com `@botozap/sdk`
 * em `^1`, um SDK mais novo chega com operações, grupos e tipos de campo que esta
 * versão da CLI não conhece. Aqui o catálogo do SDK ganha essas entradas, como
 * numa versão nova, e a CLI tem de: subir sem erro, expor a operação nova e
 * executá-la de ponta a ponta, pedir `--yes` na que apaga e manter os próprios
 * comandos quando o nome coincide.
 *
 * A confirmação tem dois critérios, e cada operação simulada atende a um só,
 * para cada um reprovar sozinho: o método DELETE, e o nome destrutivo em
 * qualquer posição num método que muda dado. Uma leitura (GET) nunca pede,
 * mesmo com nome destrutivo.
 */
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AI_OPERATIONS, type AiOperation } from "@botozap/sdk";
import type { Command } from "commander";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmationError } from "../src/client.js";
import { registerAi } from "../src/commands/ai.js";
import { createProgram } from "../src/program.js";
import { run } from "./helpers.js";

const ID = "11111111-1111-4111-8111-111111111111";
const CUSTOMER = "22222222-2222-4222-8222-222222222222";

/** Operação simulada só com `customer_id`, para os casos da confirmação. */
const simple = (group: string, name: string, method: string): AiOperation => ({
  group, name, method, path: `/ai/${group}/${name}`, shape: "item",
  description: "Operação que esta CLI não conhece.", fields: { customer_id: { type: "uuid", optional: false } },
});

/** Operações novas que apagam: pedem `--yes`. Cada uma atende a um critério só. */
const ASKS: readonly (readonly [string, string, string, string])[] = [
  ["DELETE de nome neutro (só o método)", "knowledge", "expired", "DELETE"],
  ["POST com o nome no início (só o nome)", "knowledge", "purge", "POST"],
  ["POST com o nome no meio", "knowledge", "bulkDelete", "POST"],
  ["POST discard", "agents", "discardDraft", "POST"],
  ["POST uninstall", "skills", "uninstall", "POST"],
];

/** Operações novas que não pedem `--yes`. */
const DOES_NOT_ASK: readonly (readonly [string, string, string, string])[] = [
  ["GET de nome destrutivo (leitura)", "operator", "dropOffs", "GET"],
  ["GET que começa com reset (leitura)", "operator", "resetHistory", "GET"],
  ["POST com a palavra só dentro de outra (unarchive)", "agents", "unarchive", "POST"],
];

/** O que um SDK mais novo acrescentaria ao catálogo. */
const NEWER: AiOperation[] = [
  {
    group: "agents", name: "novaOperacao", method: "POST", path: "/ai/agents/:id/nova", shape: "item",
    description: "Operação que esta CLI não conhece.",
    fields: { customer_id: { type: "uuid", optional: false }, id: { type: "uuid", optional: false },
      periodo: { type: "dateRange", optional: true } },
  },
  {
    group: "novoGrupo", name: "list", method: "GET", path: "/ai/novo-grupo", shape: "offset",
    description: "Grupo que esta CLI não conhece.", fields: { customer_id: { type: "uuid", optional: false } },
  },
  ...[...ASKS, ...DOES_NOT_ASK].map(([, group, name, method]) => simple(group, name, method)),
  {
    group: "files", name: "upload", method: "POST", path: "/ai/files/upload", shape: "item",
    description: "Mesmo nome do upload próprio da CLI.", fields: { customer_id: { type: "uuid", optional: false } },
  },
  {
    group: "conversationControl", name: "get", method: "GET", path: "/ai/conversation-control", shape: "item",
    description: "Grupo com o nome de um comando próprio da CLI.", fields: {},
  },
];

const catalog = AI_OPERATIONS as AiOperation[];
const fetch = vi.fn();
let directory: string;
let originalTty: PropertyDescriptor | undefined;

beforeAll(() => {
  catalog.push(...NEWER);
});
afterAll(() => {
  catalog.splice(catalog.length - NEWER.length, NEWER.length);
});
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "botozap-cli-sdk-novo-"));
  fetch.mockReset().mockImplementation(async () => Response.json({ data: { id: ID } }));
  vi.stubGlobal("fetch", fetch);
  // Fora de um terminal: sem `--yes`, a confirmação recusa em vez de perguntar.
  originalTty = Object.getOwnPropertyDescriptor(process.stdin, "isTTY");
  Object.defineProperty(process.stdin, "isTTY", { value: false, configurable: true });
});
afterEach(async () => {
  vi.unstubAllGlobals();
  if (originalTty) Object.defineProperty(process.stdin, "isTTY", originalTty);
  else delete (process.stdin as { isTTY?: boolean }).isTTY;
  await rm(directory, { recursive: true, force: true });
});

async function call(argv: string[], input: unknown, extra: string[] = []) {
  const file = join(directory, "input.json");
  await writeFile(file, JSON.stringify(input));
  return run(registerAi, ["ai", ...argv, "--input-file", file, ...extra,
    "--api-key", "bz_live_unit", "--api-url", "https://api.test/v1", "-o", "json"]);
}

const kebab = (value: string) => value.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

function find(parent: Command, ...path: string[]): Command | undefined {
  let current: Command | undefined = parent;
  for (const name of path) current = current?.commands.find((command) => command.name() === name);
  return current;
}

describe("a CLI com um SDK mais novo", () => {
  it("sobe sem erro, mesmo com nomes que coincidem com os comandos próprios", () => {
    expect(() => createProgram()).not.toThrow();
  });

  it("mostra a operação e o grupo novos como comandos", () => {
    const program = createProgram();
    expect(find(program, "ai", "agents", "nova-operacao")).toBeDefined();
    expect(find(program, "ai", "novo-grupo", "list")).toBeDefined();
  });

  it("mantém os comandos próprios quando o nome coincide", () => {
    const program = createProgram();
    expect(find(program, "ai", "files", "upload")!.description()).toMatch(/^POST \/ai\/uploads \(kind=file\)/);
    expect(find(program, "ai", "conversation-control")!.registeredArguments).toHaveLength(1);
  });

  it("executa a operação nova de ponta a ponta, com o campo de tipo novo como veio", async () => {
    const periodo = { from: "2026-12-01", to: "2026-12-31" };
    const result = await call(["agents", "nova-operacao"], { customer_id: CUSTOMER, id: ID, periodo });
    expect(result.error).toBeUndefined();
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0]! as [string, RequestInit];
    expect(init.method).toBe("POST");
    expect(String(url)).toBe(`https://api.test/v1/ai/agents/${ID}/nova`);
    expect(JSON.parse(String(init.body))).toEqual({ customer_id: CUSTOMER, periodo });
    expect(JSON.parse(result.stdout)).toEqual({ id: ID });
    expect(result.stderr).toBe("");
  });

  it("executa o grupo novo de ponta a ponta", async () => {
    fetch.mockImplementation(async () => Response.json({ data: [], meta: { page: 1, per_page: 20, total: 0 } }));
    const result = await call(["novo-grupo", "list"], { customer_id: CUSTOMER });
    expect(result.error).toBeUndefined();
    expect(String(fetch.mock.calls[0]![0])).toBe(`https://api.test/v1/ai/novo-grupo?customer_id=${CUSTOMER}`);
  });

  it.each(ASKS)("pede --yes na operação nova que apaga: %s", async (_case, group, name, method) => {
    const argv = [kebab(group), kebab(name)];
    const refused = await call(argv, { customer_id: CUSTOMER });
    expect(refused.error).toBeInstanceOf(ConfirmationError);
    expect((refused.error as Error).message).toBe(
      `Isto executa ai ${argv.join(" ")}, que pode não ter volta. Confirme com --yes.`);
    expect(fetch).not.toHaveBeenCalled();

    const confirmed = await call(argv, { customer_id: CUSTOMER }, ["--yes"]);
    expect(confirmed.error).toBeUndefined();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect((fetch.mock.calls[0]![1] as RequestInit).method).toBe(method);
  });

  it.each(DOES_NOT_ASK)("não pede --yes: %s", async (_case, group, name, method) => {
    const result = await call([kebab(group), kebab(name)], { customer_id: CUSTOMER });
    expect(result.error).toBeUndefined();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect((fetch.mock.calls[0]![1] as RequestInit).method).toBe(method);
  });
});
