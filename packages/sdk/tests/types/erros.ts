// Checagem só de compilação (`pnpm typecheck`): o vitest não roda este arquivo.
import { expectTypeOf } from "vitest";
import {
  BotoZapError,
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
      "plan_restricted" | "free_form_limit_reached" | "free_number_cap" | "free_cap"
    >();
  }
  if (isFreeCap(error)) expectTypeOf(error.code).toEqualTypeOf<"free_cap">();
  if (isNotConnected(error)) expectTypeOf(error.status).toEqualTypeOf<number>();
}
