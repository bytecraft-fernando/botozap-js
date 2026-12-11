import { BotoZap } from "@botozap/sdk";
import { resolveAuth } from "./config.js";

// `BotoZapError` (erro de API: `.code`/`.message`/`.status`) vem do SDK — a CLI
// não tem mais cliente HTTP próprio. Re-exporta para o handler central de erro.
export { BotoZapError } from "@botozap/sdk";

/**
 * Erro local da CLI, que nunca chegou à API: sai com o próprio `code` e
 * `status: 0` no `-o json`. Não sai do SDK.
 */
export class CliError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

/** Erro de configuração local (ex.: falta de API key). */
export class ConfigError extends CliError {
  constructor(message: string) {
    super("config_error", message);
  }
}

/** Operação que apaga recusada por falta de confirmação (`--yes` ou "sim"). */
export class ConfirmationError extends CliError {
  constructor(message: string) {
    super("confirmation_required", message);
  }
}

export interface GlobalOptions {
  apiKey?: string;
  apiUrl?: string;
}

/**
 * Resolve credenciais (flag > env > config) e instancia o cliente do SDK.
 * A ausência de chave é um erro LOCAL (`ConfigError`) — nunca chega a rede.
 */
export function createClient(global: GlobalOptions): BotoZap {
  const auth = resolveAuth({ apiKey: global.apiKey, apiUrl: global.apiUrl });
  if (!auth.apiKey) {
    throw new ConfigError(
      "Nenhuma API key encontrada. Defina com `botozap config set apiKey bz_live_…`, " +
        "exporte BOTOZAP_API_KEY ou passe --api-key. Crie uma chave em /chaves no painel.",
    );
  }
  return new BotoZap({ apiKey: auth.apiKey, baseUrl: auth.baseUrl });
}
