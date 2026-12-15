import { expectTypeOf } from "vitest";
import type { AiInput, AiOutput, BotoZap, BotoZapErrorCode } from "../../src/index.js";

type KnownCode<T = BotoZapErrorCode> = T extends string ? (string extends T ? never : T) : never;
expectTypeOf<"credit_not_enabled" | "invalid_pack" | "invalid_document" | "invalid_email" | "provider_error">().toExtend<KnownCode>();
expectTypeOf<AiInput<"credit", "createTopup">["pack"]>().toEqualTypeOf<"20" | "50" | "100">();
expectTypeOf<"future">().toExtend<AiOutput<"credit", "get">["state"]>();
expectTypeOf<"future">().toExtend<AiOutput<"credit", "getTopup">["status"]>();
expectTypeOf<"future">().toExtend<AiOutput<"credit", "entries">["type"]>();
expectTypeOf<AiOutput<"credit", "checkTopup">["balance_brl"]>().toEqualTypeOf<number | null>();

export async function credit(client: BotoZap) {
  const { estimate } = await client.ai.credit.get();
  if (estimate?.replies?.kind === "about") expectTypeOf(estimate.replies.count).toEqualTypeOf<number>();
  // @ts-expect-error a direção da entrada é fechada
  await client.ai.credit.entries({ type: "future" });
  // @ts-expect-error a Conta vem da credencial
  await client.ai.credit.createTopup({ pack: "20", account_id: "outra" });
}
