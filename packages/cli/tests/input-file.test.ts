/**
 * Arquivo JSON de entrada (botozap#423, item 13): `--input-file <path>` é o nome
 * da flag em todos os comandos. `--input <arquivo>`, o nome antigo em 7 comandos,
 * continua aceito até a 2.0. No formato humano, avisa no stderr. Com `-o json`
 * não avisa: o stdout leva só o resultado e o stderr fica só com o JSON de erro,
 * quando houver.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Command } from "commander";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { registerChannelAccounts } from "../src/commands/channel-accounts.js";
import { registerMessages } from "../src/commands/messages.js";
import { createProgram } from "../src/program.js";
import { run } from "./helpers.js";

const ACCOUNT = "10000000-0000-4000-8000-000000000001";
const RULE = "20000000-0000-4000-8000-000000000002";
const auth = ["--api-key", "bz_live_unit", "--api-url", "https://api.test/v1"];
const json = [...auth, "-o", "json"];
const WARNING = "Aviso: --input está descontinuada e sai na 2.0; use --input-file.";

/** Os 7 comandos que tinham `--input`, com o JSON do arquivo e onde ele chega no corpo. */
const CASES = [
  { argv: ["messages", "send"], payload: { to: "5511999999999", type: "text", text: { body: "Oi" } }, at: (body: Record<string, unknown>) => body },
  { argv: ["messages", "send-interactive", "--to", "5511999999999"],
    payload: { type: "button", body: { text: "Escolha" }, action: { buttons: [{ type: "reply", reply: { id: "a", title: "A" } }] } },
    at: (body: Record<string, unknown>) => body.interactive },
  { argv: ["channel-accounts", "comment-rules", "create", ACCOUNT], payload: { dm_text: "Oi", keyword: null }, at: (body: Record<string, unknown>) => body },
  { argv: ["channel-accounts", "comment-rules", "update", ACCOUNT, RULE], payload: { delivery_text: null }, at: (body: Record<string, unknown>) => body },
  { argv: ["channel-accounts", "message-rules", "create", ACCOUNT], payload: { name: "Preço", trigger: "keyword", keywords: ["preço"], actions: [] },
    at: (body: Record<string, unknown>) => body },
  { argv: ["channel-accounts", "message-rules", "update", ACCOUNT, RULE], payload: { is_active: false }, at: (body: Record<string, unknown>) => body },
  { argv: ["channel-accounts", "messenger-profile", "update", "--channel-account-id", ACCOUNT], payload: { ice_breakers: [] },
    at: (body: Record<string, unknown>) => body },
];
const NAMES = CASES.map(({ argv }) => argv.filter((word) => !word.startsWith("-") && word !== ACCOUNT && word !== RULE && !/^\d+$/.test(word)).join(" "));

const register = (program: Command) => {
  registerMessages(program);
  registerChannelAccounts(program);
};

const fetch = vi.fn();
let directory: string;
beforeAll(() => {
  directory = mkdtempSync(join(tmpdir(), "botozap-cli-input-file-"));
});
afterAll(() => rmSync(directory, { recursive: true, force: true }));
beforeEach(() => {
  fetch.mockReset().mockImplementation(async (url: string) =>
    String(url).endsWith("/messages")
      ? Response.json({ id: "m1", wamid: "wamid.1", to: "5511999999999", status: "accepted" }, { status: 201 })
      : Response.json({ data: { id: RULE } }));
  vi.stubGlobal("fetch", fetch);
});
afterEach(() => vi.unstubAllGlobals());

function file(payload: unknown): string {
  const path = join(directory, `${Math.random().toString(36).slice(2)}.json`);
  writeFileSync(path, JSON.stringify(payload));
  return path;
}

const sentBody = () => JSON.parse(String(fetch.mock.calls[0]![1]!.body)) as Record<string, unknown>;

describe("as flags na árvore do binário", () => {
  it("só os 7 comandos antigos têm --input, sempre ao lado de --input-file e marcada como descontinuada", () => {
    const withInput: string[] = [];
    const walk = (command: Command, path: string[]) => {
      for (const child of command.commands) {
        const words = [...path, child.name()];
        const input = child.options.find((option) => option.long === "--input");
        if (input) {
          withInput.push(words.join(" "));
          expect(child.options.some((option) => option.long === "--input-file"), words.join(" ")).toBe(true);
          expect(input.description).toContain("descontinuada");
        }
        walk(child, words);
      }
    };
    walk(createProgram(), []);
    expect(withInput.sort()).toEqual([...NAMES].sort());
  });
});

describe.each(CASES.map((testCase, index) => [NAMES[index], testCase] as const))("%s", (_name, { argv, payload, at }) => {
  it("--input-file lê o JSON, sem aviso", async () => {
    const result = await run(register, [...argv, "--input-file", file(payload), ...json]);
    expect(result.error).toBeUndefined();
    expect(at(sentBody())).toEqual(payload);
    expect(result.stderr).toBe("");
    JSON.parse(result.stdout);
  });

  it("--input continua aceito e, no formato humano, avisa só no stderr", async () => {
    const result = await run(register, [...argv, "--input", file(payload), ...auth]);
    expect(result.error).toBeUndefined();
    expect(at(sentBody())).toEqual(payload);
    expect(result.stderr.trim()).toBe(WARNING);
    expect(result.stdout).not.toContain("Aviso");
  });

  it("--input com -o json não escreve no stderr: só o JSON no stdout", async () => {
    const result = await run(register, [...argv, "--input", file(payload), ...json]);
    expect(result.error).toBeUndefined();
    expect(at(sentBody())).toEqual(payload);
    expect(result.stderr).toBe("");
    JSON.parse(result.stdout);
  });

  it("--input com --input-file é recusado antes da API", async () => {
    const path = file(payload);
    const result = await run(register, [...argv, "--input", path, "--input-file", path, ...json]);
    expect(String((result.error as Error).message)).toContain("Use só --input-file");
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("uma fonte só nos comandos de mensagem", () => {
  const interactive = CASES[1]!;
  it.each([
    ["--json e --input-file", ["--json", "{}", "--input-file", "PATH"]],
    ["--json e --input", ["--json", "{}", "--input", "PATH"]],
    ["--input-file e --stdin", ["--input-file", "PATH", "--stdin"]],
  ])("send-interactive recusa %s antes da API", async (_name, flags) => {
    const path = file(interactive.payload);
    const result = await run(register, [...interactive.argv, ...flags.map((flag) => flag === "PATH" ? path : flag), ...json]);
    expect(String((result.error as Error).message)).toBe("Use uma fonte só: --json, --input-file ou --stdin.");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("send recusa --input-file com --stdin antes da API", async () => {
    const result = await run(register, ["messages", "send", "--input-file", file(CASES[0]!.payload), "--stdin", ...json]);
    expect(String((result.error as Error).message)).toBe("Use uma fonte só: --input-file ou --stdin.");
    expect(fetch).not.toHaveBeenCalled();
  });
});
