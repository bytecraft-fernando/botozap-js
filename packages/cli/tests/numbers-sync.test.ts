/**
 * CLI `numbers sync`: o Sincronizar da tela de Canais.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerNumbers } from "../src/commands/numbers.js";
import { buildProgram, run } from "./helpers.js";

const fetch = vi.fn();
const base = ["--api-key", "bz_live_fake", "--api-url", "https://example.test/v1"];
const CUSTOMER = "c1000000-0000-4000-8000-0000000000c1";
const CONNECTION = "c2000000-0000-4000-8000-0000000000c2";
const FAILURE = {
  waba_connection_id: CONNECTION,
  customer_id: CUSTOMER,
  code: "reconnect_required",
  message: "O BotoZap não tem mais acesso aos números na Meta. Reconecte em Canais.",
};

function request(index = 0) {
  const [url, init] = fetch.mock.calls[index]!;
  return {
    method: init?.method as string | undefined,
    path: new URL(String(url)).pathname.replace(/^\/v1/, ""),
    body: init?.body ? JSON.parse(String(init.body)) : undefined,
  };
}

/** A ajuda de `numbers sync`. */
function description(): string {
  const numbers = buildProgram(registerNumbers).commands.find((c) => c.name() === "numbers")!;
  return numbers.commands.find((c) => c.name() === "sync")!.description();
}

beforeEach(() => {
  fetch.mockReset();
  vi.stubGlobal("fetch", fetch);
});
afterEach(() => vi.unstubAllGlobals());

describe("numbers sync", () => {
  it("sincroniza a conta toda e diz quantos números atualizou", async () => {
    fetch.mockImplementation(async () => Response.json({ data: { connections: 2, synced: 2, failed: 0, updated: 3, failures: [] } }));
    const result = await run(registerNumbers, ["numbers", "sync", ...base]);
    expect(result.error).toBeUndefined();
    expect(request()).toEqual({ method: "POST", path: "/phone_numbers/sync", body: {} });
    expect(result.stdout).toContain("3 número(s) atualizado(s) em 2 de 2 conexão(ões).");
    expect(result.stdout).not.toContain("não sincronizaram");
  });

  it("--customer-id manda só o Cliente e lista cada conexão que falhou, com o código e o motivo", async () => {
    const segunda = { ...FAILURE, waba_connection_id: "c3000000-0000-4000-8000-0000000000c3", code: "meta_error", message: "A Meta não respondeu." };
    fetch.mockImplementation(async () =>
      Response.json({ data: { connections: 3, synced: 1, failed: 2, updated: 1, failures: [FAILURE, segunda] } }),
    );
    const result = await run(registerNumbers, ["numbers", "sync", "--customer-id", CUSTOMER, ...base]);
    expect(request().body).toEqual({ customer_id: CUSTOMER });
    expect(result.stdout.split("\n").filter(Boolean)).toEqual([
      "1 número(s) atualizado(s) em 1 de 3 conexão(ões).",
      "2 conexão(ões) não sincronizaram:",
      `- reconnect_required na conexão ${CONNECTION} (cliente ${CUSTOMER}): ${FAILURE.message}`,
      `- meta_error na conexão c3000000-0000-4000-8000-0000000000c3 (cliente ${CUSTOMER}): A Meta não respondeu.`,
    ]);
  });

  it("resposta sem failures (servidor anterior ao botozap#2173): mostra o resumo e sai com sucesso", async () => {
    fetch.mockImplementation(async () => Response.json({ data: { connections: 2, synced: 1, failed: 1, updated: 1 } }));
    const result = await run(registerNumbers, ["numbers", "sync", ...base]);
    expect(result.error).toBeUndefined();
    expect(result.stdout.split("\n").filter(Boolean)).toEqual([
      "1 número(s) atualizado(s) em 1 de 2 conexão(ões).",
      "1 conexão(ões) não sincronizaram.",
    ]);
  });

  it("a ajuda cita failures e manda reconectar com reconnect_required", () => {
    const help = description();
    expect(help).toContain("Quando só parte das conexões falha, lista cada uma com o código e o motivo (failures, no -o json)");
    expect(help).toContain("com reconnect_required, reconecte os números daquela conexão em Configurações › Canais");
  });

  it("-o json devolve o resumo cru, com failures", async () => {
    const data = { connections: 2, synced: 1, failed: 1, updated: 1, failures: [FAILURE] };
    fetch.mockImplementation(async () => Response.json({ data }));
    const result = await run(registerNumbers, ["numbers", "sync", ...base, "-o", "json"]);
    expect(JSON.parse(result.stdout)).toEqual(data);
  });
});
