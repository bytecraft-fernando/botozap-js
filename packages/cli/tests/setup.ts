import { randomUUID } from "node:crypto";
import { mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll } from "vitest";

// Rede de segurança: `os.homedir()` pode ignorar `process.env.HOME` (pool do
// Stryker, por exemplo), então nenhum teste depende do HOME para achar o config.
// Os arquivos que isolam por caso sobrescrevem este diretório e o restauram.
//
// O caminho vale desde a importação, porque alguns arquivos guardam no topo o
// valor original da variável. A pasta só nasce no `beforeAll` e sai no
// `afterAll`: o vitest não roda nenhum dos dois num arquivo que caiu na coleta
// ou que o filtro (`-t`) deixou todo de fora, e uma pasta criada na importação
// ficava para trás nesses casos, uma por arquivo.
const configDir = join(tmpdir(), `botozap-cli-config-${randomUUID()}`);
process.env.BOTOZAP_CONFIG_DIR = configDir;
beforeAll(() => mkdirSync(configDir, { mode: 0o700 }));
afterAll(() => rmSync(configDir, { recursive: true, force: true }));
