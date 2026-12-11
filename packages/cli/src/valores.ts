import type { Option } from "commander";

/**
 * Declara a lista fechada de valores de uma flag que a própria ação confere, com
 * a mesma lista. A ajuda mostra os valores, e o inventário da superfície pública
 * (`scripts/superficie-publica.mjs`) os congela como os de `.choices()`: tirar um
 * valor quebra quem usa a CLI em script. Não usa `.choices()` porque o commander
 * recusaria o valor antes da ação, com erro de uso em texto; estes erros saem no
 * formato pedido (JSON com `-o json`).
 */
export function comValores(opcao: Option, valores: readonly (string | number)[]): Option {
  opcao.argChoices = valores.map(String);
  return opcao;
}
