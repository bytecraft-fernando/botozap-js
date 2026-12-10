import { Command } from "commander";
import { createInterface } from "node:readline/promises";
import type { BotoZap } from "@botozap/sdk";
import { ConfirmationError, createClient, type GlobalOptions } from "../client.js";
import { resolveFormat, type OutputFormat } from "../output.js";

/** Opções globais combinadas (herdadas do programa raiz) de um comando. */
export interface CommonContext {
  client: BotoZap;
  format: OutputFormat;
}

/** Lê as flags globais (--api-key/--api-url/--output) de qualquer subcomando. */
export function readGlobals(cmd: Command): {
  apiKey?: string;
  apiUrl?: string;
  output?: string;
} {
  const opts = cmd.optsWithGlobals();
  return {
    apiKey: opts.apiKey,
    apiUrl: opts.apiUrl,
    output: opts.output,
  };
}

/** Constrói client (SDK) + formato a partir do comando atual. */
export function context(cmd: Command): CommonContext {
  const g = readGlobals(cmd);
  const global: GlobalOptions = { apiKey: g.apiKey, apiUrl: g.apiUrl };
  return {
    client: createClient(global),
    format: resolveFormat(g.output),
  };
}

/** Converte string para inteiro, ou undefined se vazio/ inválido. */
export function toInt(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const n = Number.parseInt(value, 10);
  return Number.isNaN(n) ? undefined : n;
}

/** Booleano a partir de string "true"/"false" (ou undefined). */
export function toBool(value: string | undefined): boolean | undefined {
  if (value === undefined) return undefined;
  if (value === "true") return true;
  if (value === "false") return false;
  return undefined;
}

/** Acumula uma opção repetível (`--tag a --tag b`). */
export function collect(value: string, previous: string[] | undefined): string[] {
  return [...(previous ?? []), value];
}

/** Texto e descrição da flag `--yes` dos comandos que apagam. */
export const YES_FLAG = "--yes";
export const YES_HELP = "confirma sem perguntar (obrigatório fora de um terminal)";

/**
 * Confirma uma ação sem volta. `--yes` confirma direto; sem ele, num terminal
 * pergunta (padrão: não) e, sem terminal (script, pipe), recusa com a instrução
 * de usar `--yes`: nunca apaga sem confirmação. A recusa sai como
 * `confirmation_required`.
 */
export async function confirmDestructive(
  message: string,
  yes: boolean | undefined,
): Promise<void> {
  if (yes) return;
  if (!process.stdin.isTTY) {
    throw new ConfirmationError(`${message} Confirme com --yes.`);
  }
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  try {
    const answer = (await rl.question(`${message} Digite "sim" para confirmar: `)).trim().toLowerCase();
    if (answer !== "sim" && answer !== "s") {
      throw new ConfirmationError("Cancelado. Nada mudou.");
    }
  } finally {
    rl.close();
  }
}
