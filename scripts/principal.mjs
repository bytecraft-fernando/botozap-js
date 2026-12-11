// A guarda dos scripts do repositório que também rodam na linha de comando: o
// bloco da linha de comando só roda quando o arquivo é o programa que o `node`
// recebeu, e não quando um teste ou outro script o importa.
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * O módulo de `url` (o `import.meta.url` dele) é o arquivo que o `process.argv[1]`
 * aponta. A comparação é entre os caminhos reais dos dois lados, então vale com ou
 * sem link simbólico no caminho e com ou sem `--preserve-symlinks-main`, que
 * decide se o Node resolve o link no `import.meta.url` do programa. Sem
 * `argv[1]`, ou com um que não existe, o módulo não é o programa.
 */
export function ehPrincipal(url, chamado = process.argv[1]) {
  try {
    return realpathSync(chamado) === realpathSync(fileURLToPath(url));
  } catch {
    return false;
  }
}
