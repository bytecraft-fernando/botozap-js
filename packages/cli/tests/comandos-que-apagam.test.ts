/**
 * Comandos que apagam (botozap#423, itens 11 e 12): a confirmação e o JSON da
 * resposta sem corpo. Pedir `--yes` num comando que hoje roda sem ele é mudança
 * major depois da 1.0, então a lista fica travada aqui, sobre a mesma árvore do
 * binário (`createProgram`).
 *
 * Regra: pede `--yes` todo comando cujo nome apaga, remove, cancela, revoga,
 * desconecta ou limpa (`delete`, `remove*`, `cancel*`, `revoke*`, `disconnect`,
 * `clear`), e o `ai routers archive`, que arquiva sem comando de volta. Arquivar
 * com volta (`ai agents archive`, que desarquiva com `"archived": false`, e
 * `ai memory archive-entry`, desfeito por `reactivate-entry`), desfazer vínculo
 * (`unlink-conversation`) e desbloquear não pedem.
 *
 * A trava usa o mesmo `DESTRUCTIVE_NAME` que decide a confirmação de uma
 * operação de IA nova: a palavra em qualquer posição do nome (`bulk-delete`) e
 * também nomes que ainda não existem na árvore (`archive*`, `purge`, `reset`,
 * `destroy`, `wipe`, `erase`, `drop`, `truncate`, `discard`, `uninstall`). Um
 * comando novo com esses nomes precisa de `--yes` ou de entrar, com o motivo, em
 * `WITH_WAY_BACK`.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import type { Command } from "commander";
import { AI_CONFIGURABLE_PURPOSES, AI_OPERATIONS } from "@botozap/sdk";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmationError } from "../src/client.js";
import { AI_CONFIRM } from "../src/commands/ai.js";
import { DESTRUCTIVE_NAME } from "../src/commands/shared.js";
import { createProgram } from "../src/program.js";

const CONFIRMED = [
  "botozap appointments delete",
  "botozap appointments exceptions delete",
  "botozap ai credentials remove",
  "botozap ai providers remove-binding",
  "botozap ai knowledge remove",
  "botozap ai skills remove",
  "botozap ai voice remove",
  "botozap ai followups cancel-promise",
  "botozap ai routers archive",
  "botozap ai eligibility revoke-authorization",
  "botozap ai files remove",
  "botozap saved-replies delete",
  "botozap journeys delete",
  "botozap calendar disconnect",
  "botozap contact-stages delete",
  "botozap contact-fields delete",
  "botozap conversations delete",
  "botozap contacts delete",
  "botozap customers delete",
  "botozap email-campaigns cancel",
  "botozap email-campaigns delete",
  "botozap email-domain disconnect",
  "botozap numbers prompts clear",
  "botozap numbers qr delete",
  "botozap channel-accounts connection disconnect",
  "botozap channel-accounts comment-rules delete",
  "botozap channel-accounts message-rules delete",
  "botozap channel-accounts messenger-profile delete",
  "botozap templates delete",
  "botozap webhooks delete",
  "botozap billing slots cancel",
].sort();

/** Comandos com nome destrutivo que têm volta e por isso não pedem `--yes`. */
const WITH_WAY_BACK: Readonly<Record<string, string>> = {
  "botozap ai agents archive": "o próprio comando desarquiva, com \"archived\": false",
  "botozap ai memory archive-entry": "ai memory reactivate-entry devolve a entrada",
};

interface Leaf {
  path: string;
  command: Command;
}

function leaves(): Leaf[] {
  const found: Leaf[] = [];
  const walk = (command: Command, path: string[]) => {
    for (const child of command.commands) {
      const words = [...path, child.name()];
      if (child.commands.length === 0) found.push({ path: words.join(" "), command: child });
      walk(child, words);
    }
  };
  walk(createProgram(), ["botozap"]);
  return found;
}

const hasYes = (command: Command) => command.options.some((option) => option.long === "--yes");

describe("quais comandos pedem --yes", () => {
  it("todo comando com nome destrutivo pede --yes, salvo os que têm volta", () => {
    const missing = leaves().filter(({ path, command }) =>
      DESTRUCTIVE_NAME.test(path.split(" ").at(-1)!) && !hasYes(command) && !(path in WITH_WAY_BACK));
    expect(missing.map(({ path }) => path)).toEqual([]);
  });

  it("as exceções com volta existem na árvore e não pedem --yes", () => {
    const byPath = new Map(leaves().map((leaf) => [leaf.path, leaf.command]));
    for (const path of Object.keys(WITH_WAY_BACK)) {
      expect(byPath.has(path), path).toBe(true);
      expect(hasYes(byPath.get(path)!), path).toBe(false);
    }
  });

  it("a lista dos que pedem --yes é exatamente a do contrato", () => {
    const confirmed = leaves().filter(({ command }) => hasYes(command)).map(({ path }) => path).sort();
    expect(confirmed).toEqual(CONFIRMED);
  });

  it("as operações de IA confirmadas existem no SDK", () => {
    const names = new Set(AI_OPERATIONS.map((op) => `${op.group}.${op.name}`));
    expect(Object.keys(AI_CONFIRM).filter((name) => !names.has(name))).toEqual([]);
  });
});

// --- comportamento ----------------------------------------------------------------

const fetch = vi.fn();
const UUID = "00000000-0000-4000-8000-000000000001";
let directory: string;
let originalTty: PropertyDescriptor | undefined;

beforeAll(() => {
  directory = mkdtempSync(join(tmpdir(), "botozap-cli-confirmacao-"));
});
afterAll(() => rmSync(directory, { recursive: true, force: true }));
beforeEach(() => {
  fetch.mockReset().mockImplementation(async () => new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetch);
  originalTty = Object.getOwnPropertyDescriptor(process.stdin, "isTTY");
  Object.defineProperty(process.stdin, "isTTY", { value: false, configurable: true });
});
afterEach(() => {
  vi.unstubAllGlobals();
  if (originalTty) Object.defineProperty(process.stdin, "isTTY", originalTty);
  else delete (process.stdin as { isTTY?: boolean }).isTTY;
});

const kebab = (value: string) => value.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** JSON válido para a operação: campos obrigatórios da IA pelo tipo; CAS para as demais. */
function inputFor(path: string): Record<string, unknown> {
  const [, , group, name] = path.split(" ");
  if (!path.startsWith("botozap ai ")) {
    return { expected_updated_at: "2026-12-10T12:00:00.123456Z", version: 1, expected_revision: 1 };
  }
  const op = AI_OPERATIONS.find((o) => kebab(o.group) === group && kebab(o.name) === name)!;
  const sample: Record<string, unknown> = {
    revision: "1", revisionZero: "0", configurablePurpose: AI_CONFIGURABLE_PURPOSES[0], number: 1, true: true,
    boolean: true, uuid: UUID, nullableUuid: UUID,
  };
  return Object.fromEntries(Object.entries(op.fields)
    .filter(([, field]) => !field.optional)
    .map(([key, field]) => [key, field.type in sample ? sample[field.type] : "x"]));
}

/** Argumentos mínimos para o comando chegar à confirmação (posicionais, obrigatórias e JSON). */
function argvFor({ path, command }: Leaf): string[] {
  const argv = [...path.split(" ").slice(1), ...command.registeredArguments.map(() => UUID)];
  for (const option of command.options) {
    if (option.mandatory) argv.push(option.long!, UUID);
  }
  if (command.options.some((option) => option.long === "--input-file")) {
    const file = join(directory, `${path.replaceAll(" ", "-")}.json`);
    writeFileSync(file, JSON.stringify(inputFor(path)));
    argv.push("--input-file", file);
  }
  return [...argv, "--api-key", "bz_live_unit", "--api-url", "https://api.test/v1", "-o", "json"];
}

/** Roda o comando na árvore do binário; devolve o erro lançado (ou undefined). */
async function runLeafCapturing(leaf: Leaf, extra: string[] = []) {
  const program = createProgram();
  const all = (command: Command): Command[] => [command, ...command.commands.flatMap(all)];
  for (const command of all(program)) command.exitOverride();
  try {
    await program.parseAsync(["node", "botozap", ...argvFor(leaf), ...extra]);
    return undefined;
  } catch (error) {
    return error;
  }
}

/** Como `runLeafCapturing`, sem deixar a saída chegar ao terminal do teste. */
async function runLeaf(leaf: Leaf, extra: string[] = []) {
  const silent = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  try {
    return await runLeafCapturing(leaf, extra);
  } finally {
    silent.mockRestore();
  }
}

describe("sem --yes e sem terminal", () => {
  const confirmed = leaves().filter(({ command }) => hasYes(command));
  it.each(confirmed.map((leaf) => [leaf.path, leaf] as const))("%s recusa com confirmation_required e não chama a API", async (_path, leaf) => {
    const error = await runLeaf(leaf);
    expect(error).toBeInstanceOf(ConfirmationError);
    expect(error).toMatchObject({ code: "confirmation_required" });
    expect((error as Error).message).toContain("Confirme com --yes.");
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each(confirmed.map((leaf) => [leaf.path, leaf] as const))("%s com --yes chega à API", async (_path, leaf) => {
    const error = await runLeaf(leaf, ["--yes"]);
    expect(error).not.toBeInstanceOf(ConfirmationError);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe("no terminal, a pergunta", () => {
  const contacts = leaves().find(({ path }) => path === "botozap contacts delete")!;

  /** Troca o stdin por um terminal falso com o que a pessoa digitaria e cala o stderr. */
  async function inTerminal(typed: string) {
    const stdin = Object.assign(new PassThrough(), { isTTY: true });
    const stdinSpy = vi.spyOn(process, "stdin", "get").mockReturnValue(stdin as unknown as typeof process.stdin);
    const stderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    try {
      stdin.end(typed);
      const error = await runLeaf(contacts);
      return { error, stderr: stderr.mock.calls.map(([chunk]) => String(chunk)).join("") };
    } finally {
      stdinSpy.mockRestore();
      stderr.mockRestore();
    }
  }

  it.each(["sim\n", "s\n", " SIM \n", "sim"])("%j confirma e chama a API", async (typed) => {
    const { error, stderr } = await inTerminal(typed);
    expect(error).toBeUndefined();
    expect(stderr).toContain('Digite "sim" para confirmar: ');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("outra resposta cancela com confirmation_required, sem chamar a API", async () => {
    const { error } = await inTerminal("nao\n");
    expect(error).toBeInstanceOf(ConfirmationError);
    expect(error).toMatchObject({ code: "confirmation_required", message: "Cancelado. Nada mudou." });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("Ctrl+D (stdin fechado sem resposta) é a mesma recusa de quem não passou --yes", async () => {
    const withoutTerminal = await runLeaf(contacts);
    const { error, stderr } = await inTerminal("");
    expect(error).toBeInstanceOf(ConfirmationError);
    expect(error).toMatchObject({ code: "confirmation_required", message: (withoutTerminal as Error).message });
    expect(stderr).toMatch(/\n$/);
    expect(fetch).not.toHaveBeenCalled();
  });
});

// --- JSON das operações sem corpo (item 12) ----------------------------------------

describe("operação sem corpo de resposta responde { success: true }", () => {
  // `deleted`/`canceled` são os campos que esses comandos já imprimiam: continuam,
  // ao lado de `success`. Os demais sem corpo respondem só `success`.
  const previous: Record<string, Record<string, true>> = {
    "botozap contacts delete": { deleted: true },
    "botozap customers delete": { deleted: true },
    "botozap webhooks delete": { deleted: true },
    "botozap conversations delete": { deleted: true },
    "botozap numbers qr delete": { deleted: true },
    "botozap billing slots cancel": { canceled: true },
  };
  const noBody = leaves().filter(({ path }) =>
    path in previous || ["botozap calendar disconnect", "botozap contact-fields delete", "botozap ai files remove", "botozap ai voice remove"].includes(path));

  it.each(noBody.map((leaf) => [leaf.path, leaf] as const))("%s", async (path, leaf) => {
    const out = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    try {
      const error = await runLeafCapturing(leaf, ["--yes"]);
      expect(error).toBeUndefined();
      const printed = out.mock.calls.map(([chunk]) => String(chunk)).join("");
      expect(JSON.parse(printed)).toEqual({ success: true, ...previous[path] });
    } finally {
      out.mockRestore();
    }
  });
});
