/**
 * CLI `templates update`, `templates delete` e `numbers sync`: as recusas da
 * Meta (botozap#2075). A ajuda diz o que fazer com cada uma, e o erro da API
 * chega com o código e o status.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Command } from "commander";
import { registerNumbers } from "../src/commands/numbers.js";
import { registerTemplates } from "../src/commands/templates.js";
import { buildProgram, run } from "./helpers.js";

const fetch = vi.fn();
const base = ["--api-key", "bz_live_fake", "--api-url", "https://example.test/v1"];
const ID = "d1000000-0000-4000-8000-0000000000d1";
let directory = "";
let components = "";

beforeAll(() => {
  directory = mkdtempSync(join(tmpdir(), "botozap-cli-recusas-"));
  components = join(directory, "componentes.json");
  writeFileSync(components, JSON.stringify([{ type: "BODY", text: "Oi!" }]));
});
afterAll(() => rmSync(directory, { recursive: true, force: true }));

function description(register: (p: Command) => void, group: string, command: string): string {
  const program = buildProgram(register);
  return program.commands.find((c) => c.name() === group)!.commands.find((c) => c.name() === command)!.description();
}

beforeEach(() => {
  fetch.mockReset();
  vi.stubGlobal("fetch", fetch);
});
afterEach(() => vi.unstubAllGlobals());

describe("recusas da Meta na ajuda", () => {
  it("templates update e delete: reconectar no 409 e sincronizar no 404", () => {
    for (const command of ["update", "delete"]) {
      const help = description(registerTemplates, "templates", command);
      expect(help).toContain("reconnect_required (409) pede reconectar o número em Configurações › Canais");
      expect(help).toContain("not_found (404)");
      expect(help).toContain("botozap templates sync");
    }
    expect(description(registerTemplates, "templates", "delete")).toContain("Quando a Meta recusa, nada é apagado aqui");
  });

  it("numbers sync: 409 quando todas falharam por acesso, 502 quando alguma falhou por outro erro", () => {
    const help = description(registerNumbers, "numbers", "sync");
    expect(help).toContain("reconnect_required (409) se todas falharam por acesso");
    expect(help).toContain("Configurações › Canais");
    expect(help).toContain("meta_error (502) se alguma falhou por outro erro da Meta");
  });
});

describe("recusas da Meta na execução", () => {
  const COMANDOS = {
    "templates update": () => [registerTemplates, ["templates", "update", ID, "--components", components]] as const,
    "templates delete": () => [registerTemplates, ["templates", "delete", ID, "--yes"]] as const,
    "numbers sync": () => [registerNumbers, ["numbers", "sync"]] as const,
  };

  it.each([
    ["templates update", 409, "reconnect_required"],
    ["templates update", 404, "not_found"],
    ["templates update", 502, "meta_error"],
    ["templates delete", 409, "reconnect_required"],
    ["templates delete", 404, "not_found"],
    ["templates delete", 502, "meta_error"],
    ["numbers sync", 409, "reconnect_required"],
    ["numbers sync", 502, "meta_error"],
  ] as const)("%s propaga o %i %s", async (name, status, code) => {
    fetch.mockImplementation(async () => Response.json({ error: { code, message: "recusa" } }, { status }));
    const [register, argv] = COMANDOS[name]();
    const result = await run(register, [...argv, ...base]);
    expect(result.error).toMatchObject({ code, status });
  });
});
