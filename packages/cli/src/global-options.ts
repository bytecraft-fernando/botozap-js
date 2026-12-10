import { Option, type Command } from "commander";
import { parseFormat } from "./output.js";

/**
 * Opções globais do programa (`--api-key`, `--api-url`, `-o/--output`). Ficam
 * num módulo sem efeito no import para o `index.ts` e os testes montarem o
 * programa com as mesmas opções.
 */
export function addGlobalOptions(program: Command): Command {
  return program
    .option(
      "--api-key <chave>",
      "API key (sobrepõe env e config; prefira BOTOZAP_API_KEY ou `botozap login` — argv fica no histórico do shell)",
    )
    .option("--api-url <url>", "URL base da API (sobrepõe env e config)")
    .addOption(
      new Option("-o, --output <formato>", "formato de saída: human | json")
        .argParser(parseFormat)
        .default("human"),
    );
}
