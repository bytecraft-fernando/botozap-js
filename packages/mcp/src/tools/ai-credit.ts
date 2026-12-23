import { z } from "zod/v3";
import { imageToolResult } from "../register.js";

export const creditFields = {
  creditMonth: z.string().regex(/^2\d{3}-(0[1-9]|1[0-2])$/),
  payerDocument: z.string().max(32).describe("CPF ou CNPJ de quem paga, só na primeira cobrança no Asaas."),
  payerEmail: z.string().max(254).describe("E-mail de quem paga, só na primeira cobrança no Asaas."),
};

const topup = z.object({
  id: z.string(),
  amount_cents: z.number(),
  status: z.string(),
  expires_at: z.string(),
});

export const topupPixOutput = z.object({
  data: topup.extend({ pix: z.object({ payload: z.string() }).nullable() }),
});

const withImage = topup.extend({
  pix: z.object({ payload: z.string(), encoded_image: z.string() }).nullable(),
});

export function topupPixResult(value: unknown): ReturnType<typeof imageToolResult> | z.infer<typeof topupPixOutput> {
  return pixResult(withImage.parse(value));
}

/** O copia e cola no texto e no estruturado; o QR, só no bloco de imagem. */
export function pixResult<T extends { pix: { payload: string; encoded_image: string } | null }>(
  { pix, ...rest }: T,
): ReturnType<typeof imageToolResult> | { data: Omit<T, "pix"> & { pix: null } } {
  if (!pix) return { data: { ...rest, pix: null } };
  return imageToolResult({ data: { ...rest, pix: { payload: pix.payload } } }, pix.encoded_image);
}
