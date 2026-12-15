import type { AiCreditTopupPix } from "@botozap/sdk";
import { printDetail, printTable } from "../output.js";

/** A lista de Pix não tem nome nem título. O QR em base64 só é útil no JSON. */
export function creditPrinter(name: string) {
  if (name === "listTopups") return (result: unknown) =>
    printTable(result as Record<string, unknown>[], [
      { header: "ID", key: "id" },
      { header: "CENTAVOS", key: "amount_cents" },
      { header: "ESTADO", key: "status" },
      { header: "VENCE EM", key: "expires_at" },
    ]);
  if (name === "createTopup" || name === "getTopupPix") return (result: unknown) => {
    const { pix, ...topup } = result as AiCreditTopupPix;
    printDetail({ ...topup, "Pix copia e cola": pix?.payload });
  };
}
