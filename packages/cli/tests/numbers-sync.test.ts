/**
 * CLI `numbers sync`: o Sincronizar da tela de Canais.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerNumbers } from "../src/commands/numbers.js";
import { run } from "./helpers.js";

const fetch = vi.fn();
const base = ["--api-key", "bz_live_fake", "--api-url", "https://example.test/v1"];
const CUSTOMER = "c1000000-0000-4000-8000-0000000000c1";

function request(index = 0) {
  const [url, init] = fetch.mock.calls[index]!;
  return {
    method: init?.method as string | undefined,
    path: new URL(String(url)).pathname.replace(/^\/v1/, ""),
    body: init?.body ? JSON.parse(String(init.body)) : undefined,
  };
}

beforeEach(() => {
  fetch.mockReset();
  vi.stubGlobal("fetch", fetch);
});
afterEach(() => vi.unstubAllGlobals());

describe("numbers sync", () => {
  it("sincroniza a conta toda e diz quantos números atualizou", async () => {
    fetch.mockImplementation(async () => Response.json({ data: { connections: 2, synced: 2, failed: 0, updated: 3 } }));
    const result = await run(registerNumbers, ["numbers", "sync", ...base]);
    expect(result.error).toBeUndefined();
    expect(request()).toEqual({ method: "POST", path: "/phone_numbers/sync", body: {} });
    expect(result.stdout).toContain("3 número(s) atualizado(s) em 2 de 2 conexão(ões).");
    expect(result.stdout).not.toContain("não sincronizaram");
  });

  it("--customer-id manda só o Cliente e avisa as conexões que falharam", async () => {
    fetch.mockImplementation(async () => Response.json({ data: { connections: 2, synced: 1, failed: 1, updated: 1 } }));
    const result = await run(registerNumbers, ["numbers", "sync", "--customer-id", CUSTOMER, ...base]);
    expect(request().body).toEqual({ customer_id: CUSTOMER });
    expect(result.stdout).toContain("1 conexão(ões) não sincronizaram: confira com `botozap numbers health`.");
  });

  it("-o json devolve o resumo cru", async () => {
    const data = { connections: 1, synced: 1, failed: 0, updated: 1 };
    fetch.mockImplementation(async () => Response.json({ data }));
    const result = await run(registerNumbers, ["numbers", "sync", ...base, "-o", "json"]);
    expect(JSON.parse(result.stdout)).toEqual(data);
  });
});
