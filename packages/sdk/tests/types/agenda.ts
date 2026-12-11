// Checagem só de compilação (`pnpm typecheck`): o vitest não roda este arquivo.
import type { Appointment } from "../../src/index.js";

export function camposDoGoogleRemovidos(appointment: Appointment) {
  // @ts-expect-error removido na 0.33 (item 3 da #423): dado interno da sincronização.
  void appointment.google_etag;
  // @ts-expect-error removido na 0.33 (item 3 da #423): dado interno da sincronização.
  void appointment.google_base_data;
  // O resto da sincronização com o Google continua no tipo.
  const preservados: [string | null, number | null] = [appointment.google_event_id, appointment.google_synced_revision];
  return preservados;
}
