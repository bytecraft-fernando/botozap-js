/**
 * A saída de texto com a cor ligada (`FORCE_COLOR=1`) e dado comum. O
 * `printLine` troca o controle do texto e só depois aplica o estilo da CLI;
 * um texto já colorido antes de chegar a ele sairia como `␛[2m…␛[22m` na tela.
 *
 * O `picocolors` decide a cor uma vez, no import, e o vitest.config põe
 * `NO_COLOR`: o `vi.hoisted` liga a cor antes de qualquer import deste arquivo.
 * Cada caso confere também que a cor da CLI chegou crua, para não passar com a
 * cor desligada.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const hoisted = vi.hoisted(() => {
  const antes = { NO_COLOR: process.env.NO_COLOR, FORCE_COLOR: process.env.FORCE_COLOR };
  delete process.env.NO_COLOR;
  process.env.FORCE_COLOR = "1";
  return { antes, client: {} as Record<string, unknown> };
});

vi.mock("@botozap/sdk", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@botozap/sdk")>();
  return { ...actual, BotoZap: vi.fn(() => hoisted.client) };
});

import { registerBilling } from "../src/commands/billing.js";
import { registerConfig } from "../src/commands/config.js";
import { registerContacts } from "../src/commands/contacts.js";
import { registerStatus } from "../src/commands/status.js";
import { registerUsage } from "../src/commands/usage.js";
import { registerWebhooks } from "../src/commands/webhooks.js";
import { run } from "./helpers.js";

const ORIGINAL_CONFIG_DIR = process.env.BOTOZAP_CONFIG_DIR;
const ORIGINAL_KEY_ENV = process.env.BOTOZAP_API_KEY;
let home: string;

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "botozap-cli-cor-"));
  process.env.BOTOZAP_CONFIG_DIR = join(home, ".botozap", "cli");
  process.env.BOTOZAP_API_KEY = "bz_live_test";
});

afterEach(() => {
  rmSync(home, { recursive: true, force: true });
  if (ORIGINAL_CONFIG_DIR === undefined) delete process.env.BOTOZAP_CONFIG_DIR;
  else process.env.BOTOZAP_CONFIG_DIR = ORIGINAL_CONFIG_DIR;
  if (ORIGINAL_KEY_ENV === undefined) delete process.env.BOTOZAP_API_KEY;
  else process.env.BOTOZAP_API_KEY = ORIGINAL_KEY_ENV;
  vi.clearAllMocks();
});

afterAll(() => {
  for (const [nome, valor] of Object.entries(hoisted.antes)) {
    if (valor === undefined) delete process.env[nome];
    else process.env[nome] = valor;
  }
});

const ESC = "\u001b";
const DIM = `${ESC}[2m`;

/** O stdout de um comando com a cor ligada: nenhuma cor da CLI pode ter virado texto. */
async function saida(register: Parameters<typeof run>[0], argv: string[]): Promise<string> {
  const { stdout, error } = await run(register, argv);
  expect(error).toBeUndefined();
  expect(stdout).not.toContain("␛");
  return stdout;
}

describe("com a cor ligada, a cor da CLI sai crua e o texto sai sem ␛", () => {
  it("status: a linha verde e a sonda esmaecida", async () => {
    hoisted.client = {
      phoneNumbers: { list: vi.fn().mockResolvedValue({ data: [], meta: { total_count: 2 } }) },
    };
    const stdout = await saida(registerStatus, ["status"]);
    expect(stdout).toContain(`${ESC}[32mAutenticado. Conta acessível.${ESC}[39m`);
    expect(stdout).toContain(`${DIM}Sonda: GET /phone_numbers?per_page=1${ESC}[22m`);
  });

  it("config set e config get: só o (padrão) sai esmaecido", async () => {
    const set = await saida(registerConfig, ["config", "set", "apiKey", "bz_live_abcdefgh12345678"]);
    expect(set).toContain(DIM);
    const get = await saida(registerConfig, ["config", "get"]);
    expect(get.split("\n")).toContain(`baseUrl  ${DIM}(padrão)${ESC}[22m`);
  });

  it("webhooks get: canais saudáveis em linha esmaecida", async () => {
    hoisted.client = {
      webhooks: { get: vi.fn().mockResolvedValue({ id: "wh_1", url: "https://exemplo.invalid/h", channels_health: [] }) },
    };
    const stdout = await saida(registerWebhooks, ["webhooks", "get", "wh_1"]);
    expect(stdout).toContain(`${DIM}Saúde por canal: todos os canais saudáveis.${ESC}[22m`);
  });

  it("billing slots create: o aviso da fatura esmaecido", async () => {
    hoisted.client = {
      billing: { slots: { create: vi.fn().mockResolvedValue({ id: "slot_1", invoice_url: null }) } },
    };
    const stdout = await saida(registerBilling, ["billing", "slots", "create"]);
    expect(stdout).toContain(`${DIM}A fatura chega em instantes; consulte com \`botozap billing\`.${ESC}[22m`);
  });

  it("usage meta-costs: a linha da sincronização esmaecida", async () => {
    hoisted.client = {
      usage: {
        metaCosts: vi.fn().mockResolvedValue({
          from: "2026-01-01",
          to: "2026-01-30",
          customer_id: null,
          totals: [{ currency: "BRL", volume: 3, cost: 1.5, estimated_cost: 1.5, cost_source: "meta" }],
          by_category: [],
          unavailable: false,
          unavailable_reason: null,
          sync: { synced_connections: 1, connections: 1, last_synced_at: null, covered_from: null },
        }),
      },
    };
    const stdout = await saida(registerUsage, ["usage", "meta-costs"]);
    expect(stdout).toContain(`${DIM}Sincronizadas 1/1 conexões.`);
  });

  it("contacts list e get: o cabeçalho e as chaves em negrito, o rodapé esmaecido", async () => {
    hoisted.client = {
      contacts: {
        list: vi.fn().mockResolvedValue({
          data: [{ id: "ct_1", wa_id: "5511999999999", profile_name: "Ação 👍🏽" }],
          paging: { cursors: { before: null, after: "cur_2" }, next: "cur_2", previous: null },
        }),
        get: vi.fn().mockResolvedValue({ id: "ct_1", profile_name: "Ação 👍🏽" }),
      },
    };
    const lista = await saida(registerContacts, ["contacts", "list"]);
    expect(lista).toContain(`${ESC}[1m`);
    expect(lista).toContain(`${DIM}próxima: --after cur_2${ESC}[22m`);
    const detalhe = await saida(registerContacts, ["contacts", "get", "ct_1"]);
    expect(detalhe).toContain(`${ESC}[1mprofile_name${ESC}[22m  Ação 👍🏽`);
  });
});
