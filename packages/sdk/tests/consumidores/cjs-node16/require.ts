// Só no consumidor CommonJS: a forma `import = require` de projeto CJS antigo.
import sdk = require("@botozap/sdk");

export const cliente = new sdk.BotoZap({ apiKey: "bz_sandbox_consumidor" });
export function ehErroDoSdk(err: unknown): err is sdk.BotoZapError {
  return err instanceof sdk.BotoZapError;
}
export const recibo = (): Promise<sdk.SendResult> => cliente.messages.send({ to: "+5500000000001", text: "Olá" });
