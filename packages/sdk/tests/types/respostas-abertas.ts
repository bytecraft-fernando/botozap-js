// Checagem só de compilação (`pnpm typecheck`): o vitest não roda este arquivo.
import type {
  AiAgent,
  AiAgentChannelSync,
  AiAgentConfigRead,
  AiBudget,
  AiCase,
  AiCredential,
  AiFlow,
  AiFlowInput,
  Appointment,
  AppointmentStatus,
  BotoZap,
  Consent,
  ConsentState,
  Conversation,
  CreateAppointment,
  CreateOpportunity,
  Demand,
  HistoryImport,
  Journey,
  JourneyCatalogTrigger,
  JourneyConfig,
  Opportunity,
  RecordConsentParams,
  SetupLink,
  UpdateBroadcastParams,
  WebhookDeliveryReplay,
} from "../../src/index.js";

// Item 6 da #423: todo campo de enum da resposta aceita valor que a API passe a mandar.
export const valoresNovos: [
  AiCase["status"],
  Opportunity["status"],
  Demand["outcome"],
  Journey["trigger_kind"],
  Appointment["status"],
  WebhookDeliveryReplay["status"],
  HistoryImport["status"],
  Consent["channel"],
  SetupLink["channel"],
  Conversation["entry_point"],
  AiAgent["lifecycle"],
  AiCredential["provider"],
  NonNullable<AiAgentConfigRead["style"]>["tone"],
  AiFlow["settings"]["purpose"],
  AiBudget["mode"],
] = [
  "valor_novo", "valor_novo", "valor_novo", "valor_novo", "valor_novo",
  "valor_novo", "valor_novo", "valor_novo", "valor_novo", "valor_novo",
  "valor_novo", "valor_novo", "valor_novo", "valor_novo", "valor_novo",
];

// O tipo com nome é a lista conhecida, a mesma da entrada. Guardar nele o campo da
// resposta pede tratar o valor novo; o tipo do próprio campo aceita tudo.
export function tipoComNomeEhAListaConhecida(appointment: Appointment, consent: Consent) {
  // @ts-expect-error a resposta pode trazer um status que AppointmentStatus não lista.
  const status: AppointmentStatus = appointment.status;
  const state: Consent["state"] = consent.state;
  return [status, state];
}

// Comparar com `===` não estreita para a literal (o `(string & {})` continua no
// tipo); para chegar à lista conhecida, devolva a literal num `switch`.
export function paraListaConhecida(consent: Consent): ConsentState | undefined {
  // @ts-expect-error depois do `===`, o tipo ainda inclui o valor novo.
  const estreitado: ConsentState = consent.state === "granted" ? consent.state : "revoked";
  void estreitado;
  switch (consent.state) {
    case "granted":
      return "granted";
    case "revoked":
      return "revoked";
    default:
      return undefined; // valor novo: decida o que fazer com ele
  }
}

// A entrada aceita só os valores conhecidos: erro de digitação não compila.
// @ts-expect-error UpdateBroadcastParams.status só aceita "stopped" ou "draft".
export const entradaFechada: UpdateBroadcastParams = { status: "valor_novo" };
// @ts-expect-error a entrada de consentimento só aceita os estados conhecidos.
export const estadoDigitadoErrado: RecordConsentParams["state"] = "grantd";
export const estadoConhecido: RecordConsentParams["state"] = "granted";
// @ts-expect-error a oportunidade criada só aceita open, won ou lost.
export const oportunidade: CreateOpportunity = { title: "x", customer_id: "c", contact_id: "k", status: "wonn" };
// @ts-expect-error o compromisso criado só aceita os status conhecidos.
export const compromisso: CreateAppointment = { contact_id: "k", scheduled_at: "2026-12-10T10:00:00Z", status: "pendente" };
// @ts-expect-error a régua criada só aceita os gatilhos conhecidos.
export const regua: JourneyConfig = { customer_id: "c", name: "r", steps: [], trigger_kind: "aniversario" };
export const fluxo = (settings: AiFlowInput["settings"]) =>
  // @ts-expect-error o fluxo salvo só aceita utility ou marketing.
  ({ ...settings, purpose: "promocao" }) satisfies AiFlowInput["settings"];

// Filtro com um valor que veio de uma resposta: `Known` não aceita o valor novo,
// então quem repassa precisa estreitar antes (o compilador avisa).
export async function filtroComValorDaResposta(boto: BotoZap, caso: AiCase) {
  // @ts-expect-error `caso.status` pode ser um valor novo; o filtro só aceita os conhecidos.
  await boto.ai.cases.list({ customer_id: "c", status: caso.status });
  if (caso.status === "open" || caso.status === "resolved") {
    await boto.ai.cases.list({ customer_id: "c", status: caso.status as "open" | "resolved" });
  }
}

// Discriminante continua fechado: o estreitamento por `kind`/`status` funciona.
export function discriminantes(trigger: JourneyCatalogTrigger, sync: AiAgentChannelSync) {
  const dias = trigger.kind === "contact_date" ? trigger.offsetDays : null;
  const codigo = sync.status === "failed" ? sync.code : null;
  return [dias, codigo];
}
