import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll } from "vitest";

// Rede de segurança: `os.homedir()` pode ignorar `process.env.HOME` (pool do
// Stryker, por exemplo), então nenhum teste depende do HOME para achar o config.
// Os arquivos que isolam por caso sobrescrevem este diretório e o restauram.
// O setup roda uma vez por arquivo de teste, e a pasta sai no fim de cada um.
const configDir = mkdtempSync(join(tmpdir(), "botozap-cli-config-"));
process.env.BOTOZAP_CONFIG_DIR = configDir;
afterAll(() => rmSync(configDir, { recursive: true, force: true }));
