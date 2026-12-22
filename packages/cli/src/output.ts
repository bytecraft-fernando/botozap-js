import { InvalidArgumentError } from "commander";
import pc from "picocolors";
import type { CursorPaging, OffsetMeta } from "@botozap/sdk";

/** Os valores de `-o/--output`. */
export const OUTPUT_FORMATS = ["human", "json"] as const;

export type OutputFormat = (typeof OUTPUT_FORMATS)[number];

/**
 * Lê o valor de `-o/--output` na linha de comando. Aceita maiúsculas (`JSON`)
 * e recusa formato desconhecido como erro de uso, em vez de cair calado no
 * formato humano.
 */
export function parseFormat(value: string): OutputFormat {
  const format = value.trim().toLowerCase();
  if ((OUTPUT_FORMATS as readonly string[]).includes(format)) return format as OutputFormat;
  throw new InvalidArgumentError("Use human ou json.");
}

/** Resolve o formato a partir do valor da flag `-o/--output`. */
export function resolveFormat(value: string | undefined): OutputFormat {
  return value === "json" ? "json" : "human";
}

/**
 * O JSON indentado da CLI. O `JSON.stringify` escapa o C0 (U+0000 a U+001F);
 * aqui o DEL e o C1 (U+007F a U+009F) também saem escapados, como `\u009b`. Eles
 * só aparecem dentro de string, então o JSON continua válido, e o `JSON.parse`
 * devolve o mesmo valor.
 */
export function jsonText(value: unknown): string {
  const text = JSON.stringify(value, null, 2);
  return text === undefined
    ? String(text)
    : text.replace(/[\u007f-\u009f]/g, (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`);
}

/** Imprime JSON (indentado) — modo `--output json` para scripting. */
export function printJson(value: unknown): void {
  process.stdout.write(jsonText(value) + "\n");
}

/**
 * JSON de operação sem corpo de resposta (204): `{ "success": true }`, como no
 * MCP. `field` mantém o campo que o comando já imprimia (`deleted`,
 * `canceled`), que continua valendo, ou diz o que aconteceu (`disconnected`).
 */
export function printSuccess(field?: "deleted" | "canceled" | "disconnected"): void {
  printJson(field ? { success: true, [field]: true } : { success: true });
}

/** C0 sem o TAB, DEL e C1: os caracteres de controle que `visibleText` troca. */
const CONTROL = /[\u0000-\u0008\u000a-\u001f\u007f-\u009f]/g;

/**
 * Texto para o terminal com cada caractere de controle trocado por um
 * caractere visível. Um campo vindo da API não move o cursor, não apaga a tela
 * e não abre sequência de escape (CSI, OSC, DCS), seja de 7 ou de 8 bits.
 *
 * - C0 (U+0000 a U+001F) e DEL (U+007F) viram o símbolo do Unicode para o
 *   caractere (U+2400 a U+241F e U+2421): o ESC vira `␛`, a quebra de linha
 *   vira `␊`. Sem o ESC, o resto da sequência (`[2J`, `]8;;…`) é texto comum.
 * - C1 (U+0080 a U+009F), sem símbolo no Unicode, vira `�` (U+FFFD).
 * - O TAB fica como está: só avança até a próxima parada.
 *
 * Acento, emoji (com o ZWJ das sequências) e o resto do Unicode passam iguais.
 * O `-o json` não passa por aqui.
 */
export function visibleText(text: string): string {
  return text.replace(CONTROL, (char) => {
    const code = char.charCodeAt(0);
    if (code < 0x20) return String.fromCharCode(0x2400 + code);
    return code === 0x7f ? "␡" : "�";
  });
}

function writeLine(line: string): void {
  process.stdout.write(line + "\n");
}

/**
 * Uma linha no stdout, com o controle trocado por `visibleText`: uma chamada é
 * uma linha do terminal, mesmo com quebra de linha num valor da API. A cor da
 * CLI vem em `style`, aplicada depois da troca; uma cor já aplicada no texto
 * sairia visível, como `␛[2m`.
 */
export function printLine(line: string, style?: (text: string) => string): void {
  const text = visibleText(line);
  writeLine(style ? style(text) : text);
}

export function dim(text: string): string {
  return pc.dim(text);
}

function valueToString(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

/** Célula da tabela: espaço em branco (TAB e quebra de linha inclusive) vira um espaço, e o resto do controle, visível. */
function truncate(text: string, max = 48): string {
  const flat = visibleText(text.replace(/\s+/g, " "));
  return flat.length > max ? flat.slice(0, max - 1) + "…" : flat;
}

export interface Column {
  /** Cabeçalho exibido. */
  header: string;
  /** Chave a extrair do registro (suporta caminho com ponto, ex.: "language.code"). */
  key: string;
  /** Transformação opcional do valor. */
  format?: (value: unknown, row: Record<string, unknown>) => string;
  /** Largura máxima da célula (trunca com …). */
  max?: number;
}

function pick(row: Record<string, unknown>, key: string): unknown {
  if (!key.includes(".")) return row[key];
  return key.split(".").reduce<unknown>((acc, part) => {
    if (acc && typeof acc === "object") {
      return (acc as Record<string, unknown>)[part];
    }
    return undefined;
  }, row);
}

/** Tabela compacta de largura fixa para o modo `human`. */
export function printTable(
  rows: Record<string, unknown>[],
  columns: Column[],
): void {
  if (rows.length === 0) {
    printLine("(nenhum resultado)", dim);
    return;
  }

  const cells: string[][] = rows.map((row) =>
    columns.map((col) => {
      const raw = pick(row, col.key);
      const str = col.format ? col.format(raw, row) : valueToString(raw);
      return truncate(str, col.max ?? 48);
    }),
  );

  const widths = columns.map((col, i) => {
    const headerLen = col.header.length;
    const maxCell = cells.reduce((w, r) => Math.max(w, (r[i] ?? "").length), 0);
    return Math.max(headerLen, maxCell);
  });

  const headerLine = columns
    .map((col, i) => pc.bold(col.header.padEnd(widths[i] ?? 0)))
    .join("  ");
  writeLine(headerLine);

  // As células já passaram pelo `truncate`, que troca o controle.
  for (const row of cells) {
    writeLine(row.map((cell, i) => cell.padEnd(widths[i] ?? 0)).join("  "));
  }
}

/**
 * Pares chave/valor para detalhe de um único recurso (modo `human`). A chave e
 * o valor passam por `visibleText`. Um valor com quebra de linha continua nas
 * linhas de baixo, recuado até a coluna dos valores, para não parecer outra
 * chave; o CR solto sai visível.
 */
export function printDetail(
  obj: Record<string, unknown>,
  keys?: string[],
): void {
  const entries = keys
    ? keys.map((k) => [k, pick(obj, k)] as const)
    : Object.entries(obj);
  const labels = entries.map(([k]) => visibleText(k));
  const width = Math.max(0, ...labels.map((label) => label.length));
  const indent = "\n" + " ".repeat(width + 2);
  entries.forEach(([, value], i) => {
    if (value === undefined) return;
    const lines = valueToString(value).split(/\r?\n/).map(visibleText);
    writeLine(`${pc.bold((labels[i] ?? "").padEnd(width))}  ${lines.join(indent)}`);
  });
}

/** Rodapé de paginação por cursor. */
export function printCursorFooter(paging?: CursorPaging): void {
  if (!paging) return;
  const after = paging.cursors?.after;
  const before = paging.cursors?.before;
  const parts: string[] = [];
  if (after) parts.push(`próxima: --after ${after}`);
  if (before) parts.push(`anterior: --before ${before}`);
  if (parts.length) printLine(parts.join("   "), dim);
}

/** Rodapé de paginação por offset. */
export function printOffsetFooter(meta?: OffsetMeta): void {
  if (!meta) return;
  const { page, total_pages, total_count } = meta;
  const bits: string[] = [];
  if (page !== undefined && total_pages !== undefined) {
    bits.push(`página ${page}/${total_pages}`);
  }
  if (total_count !== undefined) bits.push(`${total_count} no total`);
  if (bits.length) printLine(bits.join("   "), dim);
}
