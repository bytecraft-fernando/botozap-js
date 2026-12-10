// Checagem só de compilação (`pnpm typecheck`): o vitest não roda este arquivo.
import type {
  AiAgentChannelSync,
  AiCase,
  Appointment,
  AppointmentStatus,
  Consent,
  ConsentState,
  HistoryImport,
  JourneyCatalogTrigger,
  Opportunity,
  WebhookDeliveryReplay,
  RecordConsentParams,
  UpdateBroadcastParams,
} from "../../src/index.js";

// Item 6 da #423: o campo da resposta aceita valor que a API passe a mandar.
export const valoresNovos: [AiCase["status"], Opportunity["status"], WebhookDeliveryReplay["status"], HistoryImport["status"]] = [
  "valor_novo",
  "valor_novo",
  "valor_novo",
  "valor_novo",
];

// Quem dava nome ao tipo continua compilando: o alias também aceita o valor novo.
export function aliasContinuaAtribuivel(appointment: Appointment, consent: Consent) {
  const status: AppointmentStatus | undefined = appointment.status;
  const state: ConsentState = consent.state;
  return [status, state];
}

// Entrada que só existe na entrada continua fechada.
// @ts-expect-error UpdateBroadcastParams.status só aceita "stopped" ou "draft".
export const entradaFechada: UpdateBroadcastParams = { status: "valor_novo" };

// Tipo compartilhado com a resposta aceita mais na entrada; a API valida.
export const entradaCompartilhada: RecordConsentParams["state"] = "granted";

// Discriminante continua fechado: o estreitamento por `kind`/`status` funciona.
export function discriminantes(trigger: JourneyCatalogTrigger, sync: AiAgentChannelSync) {
  const dias = trigger.kind === "contact_date" ? trigger.offsetDays : null;
  const codigo = sync.status === "failed" ? sync.code : null;
  return [dias, codigo];
}
