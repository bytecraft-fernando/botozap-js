// A guarda dos scripts do repositório que também rodam na linha de comando: o
// bloco da linha de comando só roda quando o arquivo é o programa que o `node`
// recebeu, e não quando um teste ou outro script o importa.
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * O módulo de `url` (o `import.meta.url` dele) é o programa que o `node` está
 * rodando. O Node resolve o `import.meta.url` do programa sem link simbólico, então
 * a comparação é com o caminho real do `process.argv[1]`. Pelo caminho com link
 * (o TMPDIR do macOS fica em /var -> /private/var), o script não sai com 0 sem
 * fazer nada. Sem `argv[1]`, ou com um que não existe, o módulo não é o programa.
 */
export function ehPrincipal(url, chamado = process.argv[1]) {
  try {
    return realpathSync(chamado) === fileURLToPath(url);
  } catch {
    return false;
  }
}
