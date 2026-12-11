import { Command } from "commander";
import {
  readConfig,
  setConfigValue,
  configPath,
  maskKey,
  storedConfigJson,
  type StoredConfig,
} from "../config.js";
import { resolveFormat, printJson, printLine, dim } from "../output.js";

const ALLOWED_KEYS: (keyof StoredConfig)[] = ["apiKey", "baseUrl"];

/** Formato pedido em `-o/--output` (os comandos de config não criam cliente). */
function formatOf(cmd: Command) {
  return resolveFormat(cmd.optsWithGlobals().output);
}

export function registerConfig(program: Command): void {
  const config = program
    .command("config")
    .description("Ler e gravar a configuração local da CLI");

  config
    .command("set <chave> <valor>")
    .description("Define uma chave de config (apiKey | baseUrl)")
    .action((key: string, value: string, _opts, cmd: Command) => {
      if (!ALLOWED_KEYS.includes(key as keyof StoredConfig)) {
        throw new Error(
          `Chave inválida: "${key}". Use uma de: ${ALLOWED_KEYS.join(", ")}.`,
        );
      }
      setConfigValue(key as keyof StoredConfig, value);
      if (formatOf(cmd) === "json") {
        return printJson({ path: configPath(), ...storedConfigJson(readConfig()) });
      }
      printLine(`Gravado em ${configPath()}`);
      printLine(`${key} = ${key === "apiKey" ? maskKey(value) : value}`, dim);
    });

  config
    .command("get")
    .description("Mostra a config atual (apiKey mascarada)")
    .action((_opts, cmd: Command) => {
      const stored = readConfig();
      if (formatOf(cmd) === "json") return printJson(storedConfigJson(stored));
      printLine(`apiKey   ${maskKey(stored.apiKey)}`);
      // Sem baseUrl gravada, só o "(padrão)" sai esmaecido: o estilo recebe o rótulo já trocado e acrescenta a marca.
      if (stored.baseUrl === undefined) printLine("baseUrl  ", (rotulo) => rotulo + dim("(padrão)"));
      else printLine(`baseUrl  ${stored.baseUrl}`);
    });

  config
    .command("path")
    .description("Mostra o caminho do arquivo de configuração")
    .action((_opts, cmd: Command) => {
      if (formatOf(cmd) === "json") return printJson({ path: configPath() });
      printLine(configPath());
    });
}
