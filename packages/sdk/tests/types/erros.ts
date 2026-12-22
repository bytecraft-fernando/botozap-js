// Checagem só de compilação (`pnpm typecheck`): o vitest não roda este arquivo.
import { expectTypeOf } from "vitest";
import {
  BotoZapError,
  type BotoZapErrorCode,
  isBusinessPaymentRequired,
  isConsentOptedOut,
  isConsentRevoked,
  isFreeCap,
  isFreeNumberCap,
  isNotConnected,
  isPlanError,
} from "../../src/index.js";

// Item 1 da #423: depois de `instanceof BotoZapError`, o ramo falso de cada `is*`
// continuava BotoZapError na execução, mas virava `never` no tipo.
export function ramoFalsoContinuaBotoZapError(error: unknown): string {
  if (!(error instanceof BotoZapError)) throw error;
  if (isPlanError(error)) return error.code;
  if (isBusinessPaymentRequired(error)) return error.code;
  if (isFreeCap(error)) return error.code;
  if (isFreeNumberCap(error)) return error.code;
  if (isConsentOptedOut(error)) return error.code;
  if (isConsentRevoked(error)) return error.code;
  if (isNotConnected(error)) return error.code;
  expectTypeOf(error).toEqualTypeOf<BotoZapError>();
  return error.code;
}

export function ramoVerdadeiroTrazOCodigo(error: unknown) {
  if (isPlanError(error)) {
    expectTypeOf(error).toExtend<BotoZapError>();
    expectTypeOf(error.code).toEqualTypeOf<
      "plan_restricted" | "free_form_limit_reached" | "free_number_cap" | "free_cap" | "feature_unavailable"
    >();
  }
  if (isFreeCap(error)) expectTypeOf(error.code).toEqualTypeOf<"free_cap">();
  if (isNotConnected(error)) expectTypeOf(error.status).toEqualTypeOf<number>();
}

/** Os valores conhecidos de `BotoZapErrorCode`, sem o `string & {}` que deixa a união aberta. */
type CodigoConhecido<T = BotoZapErrorCode> = T extends string ? (string extends T ? never : T) : never;

// botozap#847: as rotas do número deixaram de devolver `sandbox_not_supported`, mas o valor continua
// na lista conhecida: a edição de template no sandbox ainda o devolve, e a política de
// compatibilidade não tira valor de enum numa minor.
expectTypeOf<"sandbox_not_supported">().toExtend<CodigoConhecido>();
expectTypeOf<"insufficient_credit" | "budget_exceeded" | "embedding_unavailable">().toExtend<CodigoConhecido>();
expectTypeOf<"codigo_que_nao_existe">().not.toExtend<CodigoConhecido>();
