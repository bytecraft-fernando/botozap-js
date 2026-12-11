/**
 * Renderização de saída dos comandos (`human` vs `json`) com o SDK MOCKADO.
 *
 * Aqui não há rede nem servidor: injetamos um cliente falso no lugar do
 * `BotoZap` para exercitar só a camada de apresentação da CLI — tabela + rodapé
 * (cursor E offset), detalhe de item e as respostas 204 ("removido" / {success}).
 * O `BotoZapError` real é preservado (para instanceof no handler). No fim, os
 * caracteres de controle vindos da API, que a saída de texto mostra visíveis.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createColors } from "picocolors";
import ts from "typescript";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { registerAttendance } from "../src/commands/attendance.js";
import { registerContacts } from "../src/commands/contacts.js";
import { registerCustomers } from "../src/commands/customers.js";
import { jsonText, printLine, visibleText } from "../src/output.js";
import { run } from "./helpers.js";

// Cliente falso mutável, injetado no lugar do `new BotoZap(...)`.
const hoisted = vi.hoisted(() => ({ client: {} as Record<string, unknown> }));

vi.mock("@botozap/sdk", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@botozap/sdk")>();
  return { ...actual, BotoZap: vi.fn(() => hoisted.client) };
});

const ORIGINAL_HOME = process.env.HOME;
const ORIGINAL_CONFIG_DIR = process.env.BOTOZAP_CONFIG_DIR;
const ORIGINAL_KEY_ENV = process.env.BOTOZAP_API_KEY;
let home: string;

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "botozap-cli-out-"));
  process.env.HOME = home;
  process.env.BOTOZAP_CONFIG_DIR = join(home, ".botozap", "cli");
  process.env.BOTOZAP_API_KEY = "bz_live_test"; // evita ConfigError no createClient
});

afterEach(() => {
  rmSync(home, { recursive: true, force: true });
  if (ORIGINAL_HOME === undefined) delete process.env.HOME;
  else process.env.HOME = ORIGINAL_HOME;
  if (ORIGINAL_CONFIG_DIR === undefined) delete process.env.BOTOZAP_CONFIG_DIR;
  else process.env.BOTOZAP_CONFIG_DIR = ORIGINAL_CONFIG_DIR;
  if (ORIGINAL_KEY_ENV === undefined) delete process.env.BOTOZAP_API_KEY;
  else process.env.BOTOZAP_API_KEY = ORIGINAL_KEY_ENV;
  vi.clearAllMocks();
});

describe("lista por cursor (contacts list)", () => {
  const page = {
    data: [
      {
        id: "ct_1",
        wa_id: "5511999999999",
        profile_name: "Fulano",
        username: "fulano",
        customer_id: "cus_1",
      },
    ],
    paging: { cursors: { before: null, after: "cur_next" }, next: "cur_next", previous: null },
  };

  it("human: cabeçalho, linha e rodapé de cursor (--after)", async () => {
    hoisted.client = { contacts: { list: vi.fn().mockResolvedValue(page) } };
    const { stdout, error } = await run(registerContacts, ["contacts", "list"]);
    expect(error).toBeUndefined();
    expect(stdout).toContain("WA_ID");
    expect(stdout).toContain("5511999999999");
    expect(stdout).toContain("Fulano");
    expect(stdout).toContain("próxima: --after cur_next");
  });

  it("json: envelope {data,paging} re-parseável", async () => {
    hoisted.client = { contacts: { list: vi.fn().mockResolvedValue(page) } };
    const { stdout, error } = await run(registerContacts, [
      "contacts",
      "list",
      "-o",
      "json",
    ]);
    expect(error).toBeUndefined();
    const parsed = JSON.parse(stdout);
    expect(parsed.data[0].id).toBe("ct_1");
    expect(parsed.paging.next).toBe("cur_next");
  });

  it("human: lista vazia imprime `(nenhum resultado)`", async () => {
    hoisted.client = {
      contacts: {
        list: vi.fn().mockResolvedValue({
          data: [],
          paging: { cursors: { before: null, after: null }, next: null, previous: null },
        }),
      },
    };
    const { stdout } = await run(registerContacts, ["contacts", "list"]);
    expect(stdout).toContain("(nenhum resultado)");
    expect(stdout).not.toContain("próxima:");
  });
});

describe("lista por offset (customers list)", () => {
  const page = {
    data: [
      { id: "cus_1", name: "Acme", external_customer_id: "ext_1", created_at: "2026-01-01" },
    ],
    meta: { page: 1, total_pages: 3, total_count: 42 },
  };

  it("human: tabela + rodapé de offset (página x/y, total)", async () => {
    hoisted.client = { customers: { list: vi.fn().mockResolvedValue(page) } };
    const { stdout, error } = await run(registerCustomers, ["customers", "list"]);
    expect(error).toBeUndefined();
    expect(stdout).toContain("Acme");
    expect(stdout).toContain("página 1/3");
    expect(stdout).toContain("42 no total");
  });

  it("json: envelope {data,meta} re-parseável", async () => {
    hoisted.client = { customers: { list: vi.fn().mockResolvedValue(page) } };
    const { stdout } = await run(registerCustomers, [
      "customers",
      "list",
      "-o",
      "json",
    ]);
    const parsed = JSON.parse(stdout);
    expect(parsed.meta.total_count).toBe(42);
  });
});

describe("detalhe de item (contacts get)", () => {
  const item = { id: "ct_1", wa_id: "5511999999999", profile_name: "Fulano" };

  it("human: pares chave/valor (printDetail)", async () => {
    hoisted.client = { contacts: { get: vi.fn().mockResolvedValue(item) } };
    const { stdout, error } = await run(registerContacts, [
      "contacts",
      "get",
      "ct_1",
    ]);
    expect(error).toBeUndefined();
    expect(stdout).toMatch(/id\s+ct_1/);
    expect(stdout).toMatch(/wa_id\s+5511999999999/);
  });

  it("json: objeto re-parseável", async () => {
    hoisted.client = { contacts: { get: vi.fn().mockResolvedValue(item) } };
    const { stdout } = await run(registerContacts, [
      "contacts",
      "get",
      "ct_1",
      "-o",
      "json",
    ]);
    expect(JSON.parse(stdout)).toEqual(item);
  });
});

describe("resposta 204 (contacts delete)", () => {
  it("human: imprime `Contato removido.`", async () => {
    const del = vi.fn().mockResolvedValue(undefined);
    hoisted.client = { contacts: { delete: del } };
    const { stdout, error } = await run(registerContacts, [
      "contacts",
      "delete",
      "ct_1",
      "--yes",
    ]);
    expect(error).toBeUndefined();
    expect(del).toHaveBeenCalledWith("ct_1");
    expect(stdout).toContain("Contato removido.");
  });

  it("json: `{ success: true, deleted: true }` (deleted continua)", async () => {
    hoisted.client = {
      contacts: { delete: vi.fn().mockResolvedValue(undefined) },
    };
    const { stdout } = await run(registerContacts, [
      "contacts",
      "delete",
      "ct_1",
      "--yes",
      "-o",
      "json",
    ]);
    expect(JSON.parse(stdout)).toEqual({ success: true, deleted: true });
  });
});

// Os caracteres de controle que a saída de texto troca: C0 sem o TAB, DEL e C1.
const CONTROLE = /[\u0000-\u0008\u000a-\u001f\u007f-\u009f]/;

/** As linhas do stdout, sem a quebra que termina cada uma. */
function linhas(stdout: string): string[] {
  return stdout.replace(/\n$/, "").split("\n");
}

describe("visibleText: o controle vira caractere visível", () => {
  it("C0 sem o TAB vira o símbolo do Unicode (U+2400 + código)", () => {
    for (let code = 0; code < 0x20; code++) {
      if (code === 0x09) continue;
      expect(visibleText(`a${String.fromCharCode(code)}b`)).toBe(`a${String.fromCharCode(0x2400 + code)}b`);
    }
    expect(visibleText("\u001b")).toBe("␛");
    expect(visibleText("\n")).toBe("␊");
    expect(visibleText("\r")).toBe("␍");
    expect(visibleText("\u0000")).toBe("␀");
    expect(visibleText("\u001f")).toBe("␟");
  });

  it("o TAB fica, o DEL vira ␡ e o C1 vira �", () => {
    expect(visibleText("a\tb")).toBe("a\tb");
    expect(visibleText("a\u007fb")).toBe("a␡b");
    for (let code = 0x80; code <= 0x9f; code++) {
      expect(visibleText(`a${String.fromCharCode(code)}b`)).toBe("a�b");
    }
  });

  it("nos limites, o que não é controle passa igual", () => {
    const vizinhos = " ~ ¡ÿ";
    expect(visibleText(vizinhos)).toBe(vizinhos);
  });

  it("nenhum caractere de U+0000 a U+00FF sai como controle, a não ser o TAB", () => {
    let todos = "";
    for (let code = 0; code <= 0xff; code++) todos += String.fromCharCode(code);
    const saida = visibleText(todos);
    expect(saida).not.toMatch(CONTROLE);
    expect(saida).toContain("\t");
    expect(saida).toHaveLength(todos.length);
  });

  it("sequências de escape ficam inertes: CSI, OSC com BEL e com ST, DCS e o CSI de 8 bits", () => {
    expect(visibleText("\u001b[2J\u001b[H")).toBe("␛[2J␛[H");
    expect(visibleText("\u001b[31mvermelho\u001b[0m")).toBe("␛[31mvermelho␛[0m");
    expect(visibleText("\u001b]8;;https://exemplo.invalid\u0007link\u001b]8;;\u0007")).toBe(
      "␛]8;;https://exemplo.invalid␇link␛]8;;␇",
    );
    expect(visibleText("\u001b]0;título\u001b\\")).toBe("␛]0;título␛\\");
    expect(visibleText("\u001bPq\u001b\\")).toBe("␛Pq␛\\");
    expect(visibleText("\u009b2J")).toBe("�2J");
  });

  it("texto comum em português, emoji e outras escritas passam iguais", () => {
    const comum = [
      "Olá, ação concluída! São Paulo — preço: R$ 1.234,56 (çãõéêíóúàü)",
      "👍🏽 👨‍👩‍👧 🇧🇷 ❤️ 1️⃣",
      "مرحبا · 你好 · Привет",
      "aspas “curvas” ‘simples’ … e – travessão",
    ];
    for (const texto of comum) expect(visibleText(texto)).toBe(texto);
  });
});

describe("printLine: uma chamada, uma linha", () => {
  function capturar(fn: () => void): string {
    const pedacos: string[] = [];
    const original = process.stdout.write.bind(process.stdout);
    process.stdout.write = ((s: string) => {
      pedacos.push(s);
      return true;
    }) as typeof process.stdout.write;
    try {
      fn();
    } finally {
      process.stdout.write = original;
    }
    return pedacos.join("");
  }

  it("quebra de linha e escape do texto saem visíveis, numa linha só", () => {
    const saida = capturar(() => printLine("Aviso: x\nErro [falso]: y\u001b[2K"));
    expect(saida).toBe("Aviso: x␊Erro [falso]: y␛[2K\n");
  });

  it("o estilo da CLI entra depois da troca e continua valendo", () => {
    const saida = capturar(() => printLine("a\u001b[2J", (t) => `<${t}>`));
    expect(saida).toBe("<a␛[2J>\n");
  });

  it("com a cor ligada, só o escape do estilo chega cru ao terminal", () => {
    const { dim } = createColors(true);
    const saida = capturar(() => printLine("cursor\u001b[8m", dim));
    expect(saida).toBe(`${dim("cursor␛[8m")}\n`);
    expect(saida.match(/\u001b/g)).toHaveLength(2);
  });

  it("nenhum printLine de src/ recebe no texto uma cor, em qualquer ponto do argumento", () => {
    const src = join(dirname(fileURLToPath(import.meta.url)), "../src");
    const arquivos = readdirSync(src, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".ts"));
    expect(arquivos.length).toBeGreaterThan(10);
    const achados = arquivos.flatMap((arquivo) => textoColorido(arquivo, readFileSync(join(src, arquivo), "utf8")));
    expect(achados).toEqual([]);
  });

  it("a conferência pega a cor no template, no ternário e na concatenação, e deixa a cor no estilo", () => {
    const formas = [
      'printLine(dim("x"));',
      'printLine(`baseUrl  ${stored.baseUrl ?? dim("(padrão)")}`);',
      'printLine(ok ? pc.green("a") : "b");',
      'printLine("a" + pc.bold("b"));',
    ];
    for (const forma of formas) expect(textoColorido("forma.ts", forma), forma).toHaveLength(1);
    const comEstilo = 'printLine("a", dim); printLine("b", pc.green); printLine("c", (t) => t + dim("d"));';
    expect(textoColorido("estilo.ts", comEstilo)).toEqual([]);
  });
});

/**
 * As chamadas de `printLine` cujo texto (o 1º argumento) usa `dim(…)` ou `pc.*`
 * em qualquer ponto, como `arquivo:linha`. Uma variável já colorida não aparece
 * aqui; o `cor-ligada.test.ts` roda os comandos com a cor ligada.
 */
function textoColorido(arquivo: string, codigo: string): string[] {
  const fonte = ts.createSourceFile(arquivo, codigo, ts.ScriptTarget.Latest, true);
  const temCor = (no: ts.Node): boolean =>
    (ts.isCallExpression(no) && ts.isIdentifier(no.expression) && no.expression.text === "dim") ||
    (ts.isPropertyAccessExpression(no) && ts.isIdentifier(no.expression) && no.expression.text === "pc") ||
    ts.forEachChild(no, temCor) === true;
  const achados: string[] = [];
  const visitar = (no: ts.Node): void => {
    const texto = ts.isCallExpression(no) && ts.isIdentifier(no.expression) && no.expression.text === "printLine"
      ? no.arguments[0]
      : undefined;
    if (texto && temCor(texto)) achados.push(`${arquivo}:${fonte.getLineAndCharacterOfPosition(no.getStart()).line + 1}`);
    ts.forEachChild(no, visitar);
  };
  visitar(fonte);
  return achados;
}

describe("saída de texto com controle vindo da API", () => {
  it("tabela: quebra de linha vira espaço, escape fica visível, uma linha por registro", async () => {
    hoisted.client = {
      contacts: {
        list: vi.fn().mockResolvedValue({
          data: [
            { id: "ct_1", wa_id: "5511999999999", profile_name: "Fulano\u001b[2J\nLinha\u0007falsa" },
            { id: "ct_2", wa_id: "5511888888888", profile_name: "Ação 👍🏽" },
          ],
          paging: { cursors: { before: null, after: "cur\u001b]0;x\u0007" }, next: "cur", previous: null },
        }),
      },
    };
    const { stdout, error } = await run(registerContacts, ["contacts", "list"]);
    expect(error).toBeUndefined();
    const saida = linhas(stdout);
    expect(saida).toHaveLength(4);
    for (const linha of saida) expect(linha).not.toMatch(CONTROLE);
    expect(saida[1]).toContain("Fulano␛[2J Linha␇falsa");
    expect(saida[2]).toContain("Ação 👍🏽");
    expect(saida[3]).toBe("próxima: --after cur␛]0;x␇");
  });

  it("detalhe: chave e valor visíveis; a continuação recua até a coluna dos valores", async () => {
    hoisted.client = {
      contacts: {
        get: vi.fn().mockResolvedValue({
          id: "ct_1",
          "nome\u001b[8m": "Fulano",
          notes: "linha 1\r\nid     ct_falso\nfim\rsobrescrito",
        }),
      },
    };
    const { stdout, error } = await run(registerContacts, ["contacts", "get", "ct_1"]);
    expect(error).toBeUndefined();
    const saida = linhas(stdout);
    for (const linha of saida) expect(linha).not.toMatch(CONTROLE);
    expect(saida).toEqual([
      "id        ct_1",
      "nome␛[8m  Fulano",
      "notes     linha 1",
      "          id     ct_falso",
      "          fim␍sobrescrito",
    ]);
  });

  it("detalhe sem quebra de linha sai como antes", async () => {
    hoisted.client = {
      contacts: { get: vi.fn().mockResolvedValue({ id: "ct_1", profile_name: "Fulano", tags: ["a", "b"] }) },
    };
    const { stdout } = await run(registerContacts, ["contacts", "get", "ct_1"]);
    expect(linhas(stdout)).toEqual(["id            ct_1", "profile_name  Fulano", 'tags          ["a","b"]']);
  });

  it("-o json: o C0, o DEL e o C1 saem escapados, e o JSON.parse devolve o texto da API como veio", async () => {
    const item = { id: "ct_1", profile_name: "Fulano\u001b[2J\n\u009b\u0085\u009d\u007f\tfim", "chave\u009c": "ok" };
    hoisted.client = { contacts: { get: vi.fn().mockResolvedValue(item) } };
    const { stdout, error } = await run(registerContacts, ["contacts", "get", "ct_1", "-o", "json"]);
    expect(error).toBeUndefined();
    expect(stdout).not.toMatch(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/);
    expect(stdout).toContain('"profile_name": "Fulano\\u001b[2J\\n\\u009b\\u0085\\u009d\\u007f\\tfim"');
    expect(stdout).toContain('"chave\\u009c": "ok"');
    expect(JSON.parse(stdout)).toEqual(item);
  });

  it("modo texto: um item que não é objeto sai pelo JSON, com o C1 e o DEL escapados", async () => {
    hoisted.client = { savedReplies: { get: vi.fn().mockResolvedValue("resposta \u009b2J \u007f fim") } };
    const { stdout, error } = await run(registerAttendance, ["saved-replies", "get", "sr_1"]);
    expect(error).toBeUndefined();
    expect(stdout).toBe('"resposta \\u009b2J \\u007f fim"\n');
  });
});

describe("jsonText: o JSON da CLI escapa também o DEL e o C1", () => {
  it("de U+007F a U+009F sai como \\u00XX, e o JSON.parse devolve o caractere", () => {
    for (let code = 0x7f; code <= 0x9f; code++) {
      const caractere = String.fromCharCode(code);
      expect(jsonText(caractere)).toBe(`"\\u${code.toString(16).padStart(4, "0")}"`);
      expect(JSON.parse(jsonText(caractere))).toBe(caractere);
    }
  });

  it("fora dessa faixa, sai como o JSON.stringify indentado", () => {
    const comum = { texto: "~\u00a0¡ Ação 👍🏽 \u001b\n\t", numero: 1.5, lista: [true, null], vazio: {} };
    expect(jsonText(comum)).toBe(JSON.stringify(comum, null, 2));
    expect(jsonText(undefined)).toBe("undefined");
  });
});
