#!/usr/bin/env node
import pc from "picocolors";
import { createProgram } from "./program.js";
import { resolveFormat, type OutputFormat } from "./output.js";
import { renderErrorText, renderErrorJson } from "./render-error.js";

const program = createProgram();

// Captura o formato de saída resolvido (flag global -o/--output) antes de cada
// ação, para o handler central de erro renderizar human vs. json de forma
// consistente com o que o comando usaria. `preAction` só roda para comandos com
// ação (não para --help/--version), então não altera esses caminhos.
let selectedFormat: OutputFormat = "human";
program.hook("preAction", (_thisCommand, actionCommand) => {
  selectedFormat = resolveFormat(
    actionCommand.optsWithGlobals().output as string | undefined,
  );
});

async function main(): Promise<void> {
  try {
    await program.parseAsync(process.argv);
  } catch (err) {
    // Erros (incl. o objeto json estruturado) vão para stderr — stdout fica
    // reservado à saída de sucesso, para não poluir um `-o json` consumido por
    // script. Exit code uniforme = 1 é decisão de design.
    if (selectedFormat === "json") {
      process.stderr.write(JSON.stringify(renderErrorJson(err), null, 2) + "\n");
    } else {
      process.stderr.write(pc.red(renderErrorText(err)) + "\n");
    }
    process.exit(1);
  }
}

void main();
