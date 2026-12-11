import { Command } from "commander";
import { createInterface, type Interface } from "node:readline";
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

/** Os valores das flags booleanas (`<bool>`), declarados com `comValores`. */
export const BOOLEANOS = ["true", "false"] as const;

/**
 * Booleano a partir de "true"/"false" (ou undefined, sem a flag). Outro valor é
 * erro de uso, no formato pedido: antes, `--active ture` virava `undefined` e o
 * comando seguia como se a flag não existisse.
 */
export function toBool(value: string | undefined, flag: string): boolean | undefined {
  if (value === undefined) return undefined;
  if (!(BOOLEANOS as readonly string[]).includes(value)) throw new Error(`--${flag} deve ser true ou false.`);
  return value === "true";
}

/** Acumula uma opção repetível (`--tag a --tag b`). */
export function collect(value: string, previous: string[] | undefined): string[] {
  return [...(previous ?? []), value];
}

/**
 * `--input-file <path>`, o nome da flag de arquivo JSON em todos os comandos,
 * mais `--input <arquivo>`, o nome antigo em 7 comandos, descontinuado (sai na
 * 2.0). Leia o caminho com `inputFilePath`.
 */
export function inputFileOptions(command: Command, description: string): Command {
  return command
    .option("--input-file <path>", description)
    .option("--input <arquivo>", "descontinuada: use --input-file (sai na 2.0)");
}

/**
 * Caminho do arquivo JSON: `--input-file` ou o `--input` descontinuado. No
 * formato humano, o `--input` avisa no stderr. Com `-o json` não avisa: o stderr
 * fica só com o JSON de erro, quando houver, e a descontinuação aparece no
 * `--help`.
 */
export function inputFilePath(
  opts: { inputFile?: string; input?: string },
  format: OutputFormat,
): string | undefined {
  if (opts.input === undefined) return opts.inputFile;
  if (opts.inputFile !== undefined) {
    throw new Error("Use só --input-file: --input é o nome antigo da mesma flag.");
  }
  if (format === "human") {
    process.stderr.write("Aviso: --input está descontinuada e sai na 2.0; use --input-file.\n");
  }
  return opts.input;
}

/** Texto e descrição da flag `--yes` dos comandos que apagam. */
export const YES_FLAG = "--yes";
export const YES_HELP = "confirma sem perguntar (obrigatório fora de um terminal)";

/**
 * Nome de comando que apaga, remove, cancela, revoga, desconecta, limpa, arquiva,
 * descarta, desinstala ou afins. A palavra vale em qualquer posição do nome em
 * kebab (`delete`, `bulk-delete`, `discard-draft`), mas só inteira: `undelete`
 * não conta. O nome sozinho não decide: `drop-offs` conta como `drop`, e por
 * isso uma leitura nunca pede `--yes` (ver `confirmationFor` em `ai.ts`).
 */
export const DESTRUCTIVE_NAME =
  /(^|-)(delete|remove|cancel|revoke|disconnect|clear|archive|purge|reset|destroy|wipe|erase|drop|truncate|discard|uninstall)(-|$)/;

/**
 * Faz uma pergunta e devolve a resposta, ou `null` quando o stdin fecha sem
 * resposta (Ctrl+D, EOF). Sem tratar o fechamento, a pergunta ficava pendente
 * e o Node saía com 0 sem fazer nada. A última linha sem quebra (`printf chave |`)
 * chega pelo evento `line`, não pelo callback da pergunta, e também conta.
 */
export function ask(rl: Interface, query: string): Promise<string | null> {
  return new Promise((resolve) => {
    rl.once("line", resolve);
    rl.once("close", () => resolve(null));
    rl.question(query, resolve);
  });
}

/**
 * Confirma uma ação sem volta. `--yes` confirma direto; sem ele, num terminal
 * pergunta (padrão: não) e, sem terminal (script, pipe), recusa com a instrução
 * de usar `--yes`: nunca apaga sem confirmação. Ctrl+D na pergunta é a mesma
 * recusa de quem não passou `--yes`. Toda recusa sai como `confirmation_required`.
 */
export async function confirmDestructive(
  message: string,
  yes: boolean | undefined,
): Promise<void> {
  if (yes) return;
  const refused = () => new ConfirmationError(`${message} Confirme com --yes.`);
  if (!process.stdin.isTTY) throw refused();
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  try {
    const answer = await ask(rl, `${message} Digite "sim" para confirmar: `);
    if (answer === null) {
      // O Ctrl+D não pula linha: o erro começaria colado na pergunta.
      process.stderr.write("\n");
      throw refused();
    }
    const normalized = answer.trim().toLowerCase();
    if (normalized !== "sim" && normalized !== "s") {
      throw new ConfirmationError("Cancelado. Nada mudou.");
    }
  } finally {
    rl.close();
  }
}
