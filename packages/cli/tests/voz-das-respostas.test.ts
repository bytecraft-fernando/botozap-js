import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { registerAi } from "../src/commands/ai.js";
import { run } from "./helpers.js";

/** A voz das respostas (#2101) na CLI: a leitura sem configuração e a tabela das vozes. */
const fetch = vi.fn(),
  customer = "11111111-1111-4111-8111-111111111111",
  api = ["--api-key", "bz_live_fake", "--api-url", "https://example.test/v1"];
let directory: string, input: string;
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "botozap-voz-"));
  input = join(directory, "input.json");
  await writeFile(input, JSON.stringify({ customer_id: customer }));
  fetch.mockReset();
  vi.stubGlobal("fetch", fetch);
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await rm(directory, { recursive: true, force: true });
});

it("ai voice get -o json sem configuração imprime null, como a API", async () => {
  fetch.mockImplementation(async () => Response.json({ data: null }));
  const result = await run(registerAi, ["ai", "voice", "get", "--input-file", input, ...api, "-o", "json"]);
  expect(result.error).toBeUndefined();
  expect(JSON.parse(result.stdout)).toBeNull();
  expect(String(fetch.mock.calls[0]![0])).toBe(`https://example.test/v1/ai/voice?customer_id=${customer}`);
});

it("ai voice remove -o json sem corpo segue como sucesso", async () => {
  fetch.mockImplementation(async () => new Response(null, { status: 204 }));
  const result = await run(registerAi, ["ai", "voice", "remove", "--input-file", input, "--yes", ...api, "-o", "json"]);
  expect(result.error).toBeUndefined();
  expect(JSON.parse(result.stdout)).toEqual({ success: true });
});

it("ai voice voices mostra o voice_id na coluna ID", async () => {
  fetch.mockImplementation(async () => Response.json({ data: [{ voice_id: "21m00Tcm4TlvDq8ikWAM", name: "Rachel", category: "premade", preview_url: null }] }));
  const result = await run(registerAi, ["ai", "voice", "voices", "--input-file", input, ...api]);
  expect(result.error).toBeUndefined();
  expect(result.stdout).toMatch(/21m00Tcm4TlvDq8ikWAM\s+Rachel/);
});
