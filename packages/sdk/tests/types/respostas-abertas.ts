// Checagem só de compilação (`pnpm typecheck`): o vitest não roda este arquivo.
import type {
  AiAgent,
  AiAgentChannelSync,
  AiAgentConfigRead,
  AiBudget,
  AiCase,
  AiCatalogModel,
  AiCredential,
  AiEvolution,
  AiFlow,
  AiFlowInput,
  AiStyleAdjustment,
  Appointment,
  AppointmentStatus,
  BotoZap,
  Consent,
  ConsentRequestResult,
  ConsentState,
  Conversation,
  CreateAppointment,
  CreateOpportunity,
  Demand,
  HistoryImport,
  HistoryImportWindowDays,
  InstagramCommentAiRepliedEvent,
  Journey,
  JourneyCatalogTrigger,
  JourneyConfig,
  MessageStatus,
  Opportunity,
  PhoneNumberSyncFailure,
  RecordConsentParams,
  SetHistoryImportParams,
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
  // Também o campo de uma literal só: a API pode acrescentar um segundo valor.
  AiStyleAdjustment["adjustment"],
  ConsentRequestResult["type"],
  NonNullable<AiCatalogModel["pricing"]>["source"],
  InstagramCommentAiRepliedEvent["data"]["channel"],
  PhoneNumberSyncFailure["code"],
] = [
  "valor_novo", "valor_novo", "valor_novo", "valor_novo", "valor_novo",
  "valor_novo", "valor_novo", "valor_novo", "valor_novo", "valor_novo",
  "valor_novo", "valor_novo", "valor_novo", "valor_novo", "valor_novo",
  "valor_novo", "valor_novo", "valor_novo", "valor_novo", "valor_novo",
];

export const motivosDaPausa: Conversation["agent_paused_reason"][] = [
  "app_echo", "panel", "handoff", null, "valor_novo",
];

export async function motivosDasConversas(boto: BotoZap, id: string): Promise<(string | null)[]> {
  const pagina = await boto.conversations.list();
  const conversa = await boto.conversations.get(id);
  const atualizada = await boto.conversations.update(id, { status: "active" });
  return [
    ...pagina.data.map((item) => item.agent_paused_reason),
    conversa.agent_paused_reason,
    atualizada.agent_paused_reason,
  ];
}

// Enum de números: a janela das conversas antigas aceita um número novo na
// resposta, e a entrada continua com os conhecidos (0, 30 ou 180).
export const janelaNova: [HistoryImport["window_days"], HistoryImport["default_window_days"], AiEvolution["days"]] = [90, 90, 14];
// @ts-expect-error a resposta pode trazer uma janela que HistoryImportWindowDays não lista.
export const janelaConhecida = (historico: HistoryImport): HistoryImportWindowDays => historico.default_window_days;
// @ts-expect-error a escolha só aceita 0, 30 ou 180.
export const janelaEscolhida: SetHistoryImportParams = { window_days: 90 };
export const periodoDaEvolucao = (boto: BotoZap) =>
  // @ts-expect-error o período pedido só aceita 7, 30 ou 90.
  boto.ai.evolution.get({ customer_id: "c", days: 14 });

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
export const ajusteDeEstilo = (boto: BotoZap) =>
  // @ts-expect-error o ajuste salvo só aceita os ajustes conhecidos.
  boto.ai.styleAdjustments.save({ customer_id: "c", expected_revision: "0", adjustment: "sem_emoji", enabled: true });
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

// Devolver à entrada um campo lido da resposta: o valor pode ser um que o SDK não
// conhece. Confira antes com uma função que devolve a lista conhecida, ou mande só
// os campos que mudaram (o exemplo do docs/migracao-1.0.md).
const STATUS_DO_COMPROMISSO: readonly AppointmentStatus[] = ["pending", "confirmed", "cancelled", "completed", "no_show"];
const statusConhecido = (status: string): status is AppointmentStatus =>
  (STATUS_DO_COMPROMISSO as readonly string[]).includes(status);

export async function idaEVolta(boto: BotoZap, ap: Appointment) {
  // @ts-expect-error `ap.status` pode ser um valor novo; a entrada só aceita os conhecidos.
  await boto.appointments.update(ap.id, { status: ap.status });
  // @ts-expect-error copiar o registro inteiro para criar outro leva o status junto.
  await boto.appointments.create({ ...ap, scheduled_at: "2026-12-11T10:00:00Z" });
  if (statusConhecido(ap.status)) {
    await boto.appointments.update(ap.id, { status: ap.status, expected_revision: ap.revision });
  }
  const { status, ...copia } = ap;
  void status;
  await boto.appointments.create({ ...copia, scheduled_at: "2026-12-11T10:00:00Z" });
}

// `MessageStatus` aceita valor novo sem virar `string`: a lista conhecida continua
// no autocompletar, e `Record` com o tipo exige as chaves conhecidas.
export const statusNovo: MessageStatus = "valor_novo";
// @ts-expect-error faltam sent, delivered, read e failed; use `Partial<Record<…>>`.
export const contagem: Record<MessageStatus, number> = {};
export const contagemParcial: Partial<Record<MessageStatus, number>> = { valor_novo: 1 };

// Discriminante continua fechado: o estreitamento por `kind`/`status` funciona.
export function discriminantes(trigger: JourneyCatalogTrigger, sync: AiAgentChannelSync) {
  const dias = trigger.kind === "contact_date" ? trigger.offsetDays : null;
  const codigo = sync.status === "failed" ? sync.code : null;
  return [dias, codigo];
}
