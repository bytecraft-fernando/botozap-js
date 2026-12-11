/**
 * Os comandos `ai` saem do `AI_OPERATIONS` do SDK instalado. Com `@botozap/sdk`
 * em `^1`, um SDK mais novo chega com operações, grupos e tipos de campo que esta
 * versão da CLI não conhece. Aqui o catálogo do SDK ganha essas entradas, como
 * numa versão nova, e a CLI tem de: subir sem erro, expor a operação nova e
 * executá-la de ponta a ponta, pedir `--yes` na que apaga e manter os próprios
 * comandos quando o nome coincide.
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
  {
    group: "knowledge", name: "purge", method: "DELETE", path: "/ai/knowledge/purge", shape: "empty",
    description: "Apaga tudo.", fields: { customer_id: { type: "uuid", optional: false } },
  },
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
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await rm(directory, { recursive: true, force: true });
});

async function call(argv: string[], input: unknown) {
  const file = join(directory, "input.json");
  await writeFile(file, JSON.stringify(input));
  return run(registerAi, ["ai", ...argv, "--input-file", file,
    "--api-key", "bz_live_unit", "--api-url", "https://api.test/v1", "-o", "json"]);
}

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

  it("pede --yes na operação nova que apaga", async () => {
    const refused = await call(["knowledge", "purge"], { customer_id: CUSTOMER });
    expect(refused.error).toBeInstanceOf(ConfirmationError);
    expect((refused.error as Error).message).toBe(
      "Isto executa ai knowledge purge, que pode não ter volta. Confirme com --yes.");
    expect(fetch).not.toHaveBeenCalled();

    fetch.mockImplementation(async () => new Response(null, { status: 204 }));
    const confirmed = await run(registerAi, ["ai", "knowledge", "purge", "--yes",
      "--input-file", join(directory, "input.json"),
      "--api-key", "bz_live_unit", "--api-url", "https://api.test/v1", "-o", "json"]);
    expect(confirmed.error).toBeUndefined();
    expect((fetch.mock.calls[0]![1] as RequestInit).method).toBe("DELETE");
  });
});
