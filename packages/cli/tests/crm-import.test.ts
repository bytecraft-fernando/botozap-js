/**
 * CLI `demands import` e `opportunities import`: o Importar planilha de Oportunidades e
 * demandas pela linha de comando (`POST /v1/{opportunities,demands}/import`).
 */
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerAttendance } from "../src/commands/attendance.js";
import { run } from "./helpers.js";

const fetch = vi.fn();
const CUSTOMER = "c1000000-0000-4000-8000-0000000000c1";
const RESULT = {
  created: 2,
  updated: 1,
  refused: [{ line: 4, code: "contact_not_found", message: "Nenhum contato do WhatsApp com este telefone neste negócio." }],
  records: [],
};
let directory: string;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "botozap-crm-import-"));
  vi.stubGlobal("fetch", fetch.mockReset());
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await rm(directory, { recursive: true, force: true });
});

async function call(resource: string, input: unknown, format = "human") {
  const file = join(directory, "input.json");
  await writeFile(file, typeof input === "string" ? input : JSON.stringify(input));
  return run(registerAttendance, [
    resource, "import", "--input-file", file,
    "--api-key", "bz_live_fake", "--api-url", "https://example.test/v1", "-o", format,
  ]);
}

function request() {
  const [url, init] = fetch.mock.calls[0]!;
  return { method: init?.method, path: new URL(String(url)).pathname, body: JSON.parse(String(init?.body)) };
}

describe.each([
  ["demands", "demanda"],
  ["opportunities", "oportunidade"],
])("%s import", (resource, noun) => {
  it("manda o arquivo como corpo e resume o que entrou e cada linha que ficou de fora", async () => {
    fetch.mockImplementation(async () => Response.json({ data: RESULT }));
    const input = { customer_id: CUSTOMER, key_field: "processo", rows: [{ phone: "66999990001", title: "Lote 45", metadata: { processo: "123" } }] };
    const result = await call(resource, input);
    expect(result.error).toBeUndefined();
    expect(request()).toEqual({ method: "POST", path: `/v1/${resource}/import`, body: input });
    expect(result.stdout).toContain(`2 ${noun}(s) criada(s) e 1 atualizada(s).`);
    expect(result.stdout).toContain("1 linha(s) ficaram de fora:");
    expect(result.stdout).toContain("Linha 4 (contact_not_found): Nenhum contato do WhatsApp com este telefone neste negócio.");
  });

  it("sem recusa, só o resumo; em JSON, o retorno inteiro", async () => {
    fetch.mockImplementation(async () => Response.json({ data: { ...RESULT, refused: [] } }));
    const human = await call(resource, { customer_id: CUSTOMER, rows: [] });
    expect(human.stdout).not.toContain("ficaram de fora");
    const json = await call(resource, { customer_id: CUSTOMER, rows: [] }, "json");
    expect(JSON.parse(json.stdout)).toEqual({ ...RESULT, refused: [] });
  });

  it("pede customer_id e rows no arquivo, e aceita arquivo de até 1 MiB", async () => {
    expect((await call(resource, { rows: [] })).error?.message).toContain("customer_id");
    expect((await call(resource, { customer_id: CUSTOMER })).error?.message).toContain("rows");
    fetch.mockImplementation(async () => Response.json({ data: RESULT }));
    const grande = { customer_id: CUSTOMER, rows: [{ phone: "66999990001", title: "Lote", notes: "x".repeat(300 * 1024) }] };
    expect((await call(resource, grande)).error).toBeUndefined();
    const demais = { customer_id: CUSTOMER, rows: [{ phone: "66999990001", title: "Lote", notes: "x".repeat(1024 * 1024) }] };
    expect((await call(resource, demais)).error?.message).toContain("JSON excede 1048576 bytes.");
  });
});
