import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { registerAi } from "../src/commands/ai.js";
import { fileURLToPath } from "node:url";
import { run, spawnNode } from "./helpers.js";

const entry = fileURLToPath(new URL("../dist/index.js", import.meta.url));
const fetch = vi.fn();
const id = "11111111-1111-4111-8111-111111111111";
const topup = { id, status: "open", amount_cents: 5000, expires_at: "2026-01-02T00:00:00Z" };
const pix = { payload: "PIX-FICTICIO", encoded_image: "UE5H" };
let directory: string;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "botozap-credit-"));
  vi.stubGlobal("fetch", fetch.mockReset());
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await rm(directory, { recursive: true, force: true });
});

async function call(command: string, input?: object, format = "json") {
  const file = join(directory, "input.json");
  if (input) await writeFile(file, JSON.stringify(input));
  return run(registerAi, [
    "ai", "credit", command, ...(input ? ["--input-file", file] : []),
    "--api-key", "bz_live_fake", "--api-url", "https://example.test/v1", "-o", format,
  ]);
}

it.each([
  ["get", undefined, "GET", "", { state: "own", wallet: null }],
  ["entries", { type: "out" }, "GET", "/entries?type=out", { entries: [], truncated: false }],
  ["list-topups", undefined, "GET", "/topups", [topup]],
  ["create-topup", { pack: "50" }, "POST", "/topups", { ...topup, pix }],
  ["get-topup", { id }, "GET", `/topups/${id}`, { ...topup, balance_brl: null }],
  ["get-topup-pix", { id }, "GET", `/topups/${id}/pix`, { ...topup, pix }],
  ["check-topup", { id }, "POST", `/topups/${id}/check`, { ...topup, status: "paid", balance_brl: 50 }],
] as const)("ai credit %s preserva o JSON do SDK", async (name, input, method, path, data) => {
  fetch.mockResolvedValueOnce(Response.json({ data }));
  const result = await call(name, input);
  expect(result.error).toBeUndefined();
  expect(JSON.parse(result.stdout)).toEqual(data);
  expect(fetch).toHaveBeenCalledWith("https://example.test/v1/ai/credit" + path, expect.objectContaining({
    method, body: name === "create-topup" ? JSON.stringify(input) : undefined,
  }));
});

it("mostra valor e validade na lista e o copia e cola sem base64 no terminal", async () => {
  fetch.mockResolvedValueOnce(Response.json({ data: [topup] }));
  const list = await call("list-topups", undefined, "human");
  expect(list.stdout).toContain("5000");
  expect(list.stdout).toContain(topup.expires_at);
  fetch.mockResolvedValueOnce(Response.json({ data: { ...topup, pix } }));
  const created = await call("create-topup", { pack: "50" }, "human");
  expect(created.stdout).toContain(pix.payload);
  expect(created.stdout).not.toContain(pix.encoded_image);
});

it.each(["human", "json"])("oculta o conteúdo de JSON inválido em %s no binário", async (format) => {
  const file = join(directory, "pedido.json");
  const email = "teste@example.invalid";
  const document = "DOC-FICTICIO";
  await writeFile(file, `{"pack":"20","cpf_cnpj":"${document}","email":${email}}`);
  const result = await spawnNode(entry, [
    "ai", "credit", "create-topup", "--input-file", file, "-o", format,
    "--api-key", "bz_live_fake", "--api-url", "http://127.0.0.1:1/v1",
  ], { env: { HOME: directory, NO_COLOR: "1" } });
  expect(result.status).toBe(1);
  expect(result.stdout).toBe("");
  const message = "O arquivo de entrada contém JSON inválido.";
  if (format === "json")
    expect(JSON.parse(result.stderr)).toEqual({ error: { code: "error", message, status: 0 } });
  else expect(result.stderr.trim()).toBe(`Erro: ${message}`);
  expect(result.stderr).not.toContain(email);
  expect(result.stderr).not.toContain(document);
});

it("exige pack e não ecoa dados de quem paga ao falhar", async () => {
  expect(String((await call("create-topup")).error)).toContain("pack");
  expect(fetch).not.toHaveBeenCalled();
  const error = { code: "invalid_email", message: "Informe um e-mail válido de quem paga." };
  fetch.mockResolvedValueOnce(Response.json({ error }, { status: 422 }));
  const result = await call("create-topup", { pack: "20", email: "privado", cpf_cnpj: "privado" });
  expect(result.error).toMatchObject({ ...error, status: 422 });
  expect(result.stdout + result.stderr).not.toContain("privado");
  expect(fetch).toHaveBeenCalledOnce();
});
