/** Public /api/v1/ai contracts. Revisions are opaque strings unless the endpoint explicitly uses a number. */
import type { Known } from "../../types.js";
/**
 * Provedores do catálogo de IA hoje: só `openai` e `anthropic`. É o que as
 * entradas aceitam. Ao criar credencial, um provedor descontinuado recebe
 * 422 `provider_not_enabled`. No classificador do roteador, recebe 422 `invalid`.
 */
export const AI_CREDENTIAL_PROVIDERS = ["openai", "anthropic"] as const;
export type AiEnabledProvider = (typeof AI_CREDENTIAL_PROVIDERS)[number];
/**
 * Provedor como a leitura devolve. Além dos do catálogo, mantém os seis
 * históricos porque credenciais, vínculos e agentes antigos podem continuar
 * guardados com um provedor descontinuado (`google`, `openrouter`, `deepseek`,
 * `xai`), desativados. Para ENTRADA use {@link AiEnabledProvider}.
 */
export type AiProvider =
  | AiEnabledProvider
  | "google"
  | "openrouter"
  | "deepseek"
  | "xai";
/** Item de `ai.providers.get().providers`. */
export type AiProviderInfo = {
  /** `GET /ai/providers` lista só os provedores do catálogo (`openai` e `anthropic`). */
  id: AiProvider | (string & {});
  label: string;
  key_url: string | null;
  description: string | null;
  /** false: criar credencial desse provedor responde 422 `provider_not_enabled`. */
  accepts_new_credentials: boolean;
  [key: string]: unknown;
};
/** Every BYOK purpose. #498 added granular purposes; without their own binding they inherit the Customer default. */
export const AI_PURPOSES = [
  "default",
  "agent_turn",
  "agent_operator",
  "router",
  "followup",
  "proposal",
  "transcription",
  "embedding",
  "guard",
  "evaluator",
  "classification",
  "compaction",
  "case_chat",
  "learning_judge",
  "learning_distiller",
  "vision",
  "commercial_proposal",
] as const;
export type AiPurpose = (typeof AI_PURPOSES)[number];
/** Purposes bound in Providers; agent_turn/agent_operator/router come from the agent version or router. */
export const AI_CONFIGURABLE_PURPOSES = AI_PURPOSES.filter(
  (p): p is Exclude<AiPurpose, "agent_turn" | "agent_operator" | "router"> =>
    p !== "agent_turn" && p !== "agent_operator" && p !== "router",
);
export type AiConfigurablePurpose = Exclude<
  AiPurpose,
  "agent_turn" | "agent_operator" | "router"
>;
export type AiScope = { customer_id: string };
export type AiRevision = AiScope & { expected_revision: string };
export type AiRecord = Record<string, unknown>;
export type AiPage = AiScope & { page?: number; per_page?: number };
/**
 * Destino de um vínculo na ENTRADA (`providers.saveBinding`, classificador do
 * roteador): só provedores do catálogo (`openai` e `anthropic`).
 */
export type AiBindingTarget = {
  provider: AiEnabledProvider;
  model: string;
  credential_id: string;
};
/** Destino de um vínculo como a leitura devolve: pode ser de um provedor descontinuado. */
export type AiBindingTargetRead = Omit<AiBindingTarget, "provider"> & {
  provider: AiProvider | (string & {});
};
export type AiBinding = AiBindingTargetRead & {
  purpose: AiPurpose | (string & {});
  fallback: AiBindingTargetRead | null;
};
export type AiCredential = {
  id: string;
  customer_id: string;
  provider: AiProvider | (string & {});
  label: string;
  last4: string;
  revision: string;
  active: boolean;
  validation_status: "pending" | "valid" | "invalid" | (string & {});
  validated_at: string | null;
  last_error: string | null;
  models: string[];
  usage_count: number;
  usages: { kind: string; id: string; label: string }[];
};
/** Os modelos de voz da ElevenLabs que a API aceita (#2101). */
export const AI_VOICE_MODELS = ["eleven_flash_v2_5", "eleven_multilingual_v2", "eleven_v4_turbo", "eleven_v4"] as const;
export type AiVoiceModel = (typeof AI_VOICE_MODELS)[number];
/** A voz das respostas do Cliente (#2101): a chave da ElevenLabs dele nunca volta, só `last4`. */
export type AiVoiceSettings = {
  customer_id: string;
  provider: "elevenlabs" | (string & {});
  model: AiVoiceModel | (string & {});
  last4: string;
  revision: string;
  validation_status: "pending" | "valid" | "invalid" | (string & {});
  validated_at: string | null;
  /** `auth_failed`, `missing_permissions`, `quota_exceeded`, `rate_limited`, `provider_unavailable`… */
  last_error: string | null;
  /** A mesma frase do painel, para mostrar a quem opera. */
  last_error_message: string | null;
  updated_at: string;
};
/** Uma voz da conta ElevenLabs do Cliente. */
export type AiVoice = { voice_id: string; name: string; category: string | null; preview_url: string | null };
export type AiWindow = { start: string; end: string; weekdays: number[] };
export type AiToolId =
  | "contacts.read"
  | "contacts.update"
  | "conversations.read"
  | "conversations.note"
  | "crm.opportunities.read"
  | "crm.opportunities.write"
  | "crm.demands.read"
  | "crm.demands.write"
  | "crm.stages.read"
  | "crm.stages.write"
  | "agenda.availability"
  | "agenda.propose"
  | "agenda.appointments.read"
  | "agenda.appointments.reschedule"
  | "agenda.appointments.cancel"
  | "knowledge.search"
  | "memory.read"
  | "memory.propose"
  | "skills.read"
  | "followups.enroll"
  | "followups.pause"
  | "followups.cancel"
  | "cases.open"
  | "cases.update"
  | "followups.schedule"
  | "followups.list"
  | "handoff"
  | "alerts.create"
  | "contacts.search"
  | "contacts.get"
  | "contacts.propose_update"
  | "conversations.list"
  | "conversations.get"
  | "conversations.history"
  | "conversations.assign"
  | "team.members.read"
  | "inbox.queue.read"
  | "tags.read"
  | "tags.manage"
  | "saved_replies.read"
  | "saved_replies.render"
  | "automations.read"
  | "automations.runs.read"
  | "radar.read"
  | "radar.propose_reactivation"
  | "catalog.products.search"
  | "privacy.consent.read"
  | "knowledge.sources.read"
  | "proposals.read"
  | "cases.read"
  | "crm.search"
  | "agenda.schedule.read"
  | "agenda.appointments.confirm"
  | "cases.note"
  | "cases.close"
  /** Opções para o contato tocar (botões ou lista), anexadas à resposta final do turno. Só o agente; o operador é recusado. */
  | "conversations.reply_options"
  /** Anexa à resposta final fotos, vídeos e PDFs da biblioteca escolhidos em `file_ids` (#1447). Só o agente. */
  | "conversations.attach_files";

/** As leituras que aceitam trava por campo do contato (`tool_conditions`). */
export type AiLockableToolId = "crm.demands.read" | "crm.opportunities.read";

/**
 * Configuração do agente na ENTRADA (`ai.agents.create` e `saveDraft`): o
 * provedor só pode ser `openai` ou `anthropic`. A leitura devolve
 * {@link AiAgentConfigRead}. `V` abre os campos de enum: `never` (o padrão) na entrada, que aceita só os valores conhecidos, e `string & {}` na resposta.
 */
export interface AiAgentConfig<V extends string = never> {
  system_prompt?: string;
  provider?: AiEnabledProvider;
  model?: string;
  credential_id?: string | null;
  /**
   * Primeiro canal da versão. Valor fora da lista manda nela (a lista vira esse canal); valor que está
   * na lista fora do primeiro lugar é recusado com 422 `invalid`.
   */
  channel_account_id?: string | null;
  /**
   * Canais em que o mesmo agente atende (Número do WhatsApp e conta do Instagram do Cliente), até 10,
   * sem repetir. Com dois ou mais, `channel_account_id` é o primeiro; com um, a lista não é gravada.
   */
  channel_account_ids?: string[];
  tool_ids?: (AiToolId | V)[];
  operator?: {
    enabled?: boolean;
    provider?: AiEnabledProvider | null;
    model?: string | null;
    credential_id?: string | null;
    tool_ids?: (AiToolId | V)[];
  };
  trigger?: {
    keywords?: string[];
    match?: "any" | "all" | V;
    ignore_groups?: true;
    ignore_self?: true;
  };
  time_zone?: string;
  business_hours?: AiWindow | null;
  /**
   * Outros horários de atendimento, até 20, além de `business_hours` (obrigatório quando há outros): o agente atende
   * quando qualquer um está aberto, como manhã e tarde ou outro horário no fim de semana. Fora de todos, vale
   * `outside_hours`.
   */
  extra_business_hours?: AiWindow[];
  outside_hours?: "respond" | "wait" | "handoff" | V;
  max_steps?: number;
  token_budget?: number;
  estimated_cost_limit_usd?: number | null;
  history_message_window?: number;
  history_token_window?: number;
  handoff_keywords?: string[];
  handoff_enabled?: boolean;
  cases_enabled?: boolean;
  split_messages?: boolean;
  split_max_chars?: number;
  crm_scopes?: ("contacts" | "opportunities" | "demands" | V)[];
  allowed_stage_ids?: string[];
  knowledge_source_ids?: string[];
  skill_ids?: string[];
  /** Arquivos da biblioteca (`ai.files`) que o agente pode mandar, até 40; com `conversations.attach_files` em `tool_ids` (#1447). */
  file_ids?: string[];
  /**
   * Procura os arquivos achados pelo nome (`lookup: true` no upload, até 5.000 por cliente) que o contato pede pelo
   * nome, como "lote 313"; com `conversations.attach_files` em `tool_ids`. Vários achados: o agente pergunta qual é.
   */
  file_lookup?: boolean;
  /**
   * Fechar a conversa parada (botozap#2438): horas sem o contato escrever até o BotoZap fechar na Inbox a conversa que
   * este agente respondeu por último, como o Fechar da Inbox; se o contato escrever de novo, ela reabre e a IA começa
   * um atendimento novo. Não fecha com a IA pausada, resposta esperando aprovação, caso aberto, régua, retorno combinado
   * ou envio saindo. Sem a chave, nada fecha sozinho.
   */
  idle_close_hours?: 1 | 2 | 4 | 8 | 12 | 24 | 48 | 72;
  /**
   * A IA volta sozinha depois da equipe: horas sem a equipe responder até a IA deste agente voltar na conversa pausada
   * por uma resposta da equipe (painel, API ou celular) ou pelo Pausar IA. A transferência espera a equipe responder.
   * Não volta com envio saindo ou incerto e não autoriza o contato no modo Contatos autorizados. Sem a chave, a IA só
   * volta com Devolver à IA (`resume`).
   */
  resume_after_team_hours?: 1 | 2 | 4 | 8 | 12 | 24 | 48 | 72;
  /**
   * Resposta em áudio no WhatsApp com uma voz da ElevenLabs do Cliente (#2101). `when_audio`: quando a
   * última mensagem do contato é áudio; `always`: toda resposta. `voice_id` vem de `ai.voice.voices`;
   * `voice_name` é só para mostrar. Precisa da chave em `ai.voice.saveKey`. Ligado sem `voice_id`, o
   * rascunho salva, mas a publicação pede a voz. O que o contato precisa copiar sai por escrito.
   */
  voice_reply?: { mode: "off" | "when_audio" | "always" | V; voice_id?: string | null; voice_name?: string | null };
  /** Opt-in platform skills composed at runtime; Customer copies override them. */
  platform_skills?: "none" | "all" | V;
  memory_enabled?: boolean;
  /**
   * Trava por campo do contato, até 30, só nas leituras `crm.demands.read` e
   * `crm.opportunities.read`: a leitura só roda para o contato da conversa que tem, no campo Sim/Não
   * `field_key` (de `contactFields`), o valor `equals`; travas da mesma ferramenta valem juntas.
   * Seguem a trava da leitura do mesmo tipo: `crm.search`, `radar.read` (sem `kind`, as duas),
   * `radar.propose_reactivation` e a atualização (`crm.demands.write` ou
   * `crm.opportunities.write` com `id`); criar continua livre. Fora disso a chamada é recusada com
   * `contact_condition_unmet` e nada é lido. Só o booleano cumpre: campo vazio, apagado ou com texto
   * não cumpre. As ferramentas do operador não têm trava, mas nem o agente nem o operador gravam ou
   * propõem gravar em campo usado numa trava (`condition_field_locked`). Campo que não existe ou não
   * é Sim/Não: 422 `condition_field_invalid` ao salvar o rascunho.
   */
  tool_conditions?: { tool_id: AiLockableToolId | V; field_key: string; equals: boolean }[];
  /** Reading OTHER contacts/conversations is an explicit opt-in (contacts.search, radar.read, crm.search require it to publish). */
  data_access?: { other_contacts?: boolean };
  /** Turn closing (promise declaration/checkpoint) and stage suggestion; each adds a BYOK inference per turn. */
  accountability?: { enabled?: boolean; classification?: boolean };
  media?: {
    images_enabled?: boolean;
    documents_enabled?: boolean;
    video_frames_enabled?: boolean;
  };
  followup?: {
    enabled?: boolean;
    flow_ids?: string[];
    send_window?: AiWindow | null;
    /** Template aprovado que o retorno agendado pelo agente envia com a janela de 24h fechada (só WhatsApp); null = alertar a equipe. */
    return_template?: { template_id: string; variable_map?: Record<string, string> } | null;
  };
  safety?: {
    disclose_ai?: boolean;
    prohibited_claims?: string[];
    escalation_instructions?: string;
    /** Only adds rules above the mandatory platform policy. */
    additional_rules?: string[];
    disclosure_text?: string;
    commercial_limits?: {
      min_price_brl?: number | null;
      max_discount_percent?: number | null;
      max_installments?: number | null;
    };
    guard_sensitivity?: "standard" | "strict" | V;
    semantic_evaluator?: boolean;
  };
  style?: {
    tone?: "professional" | "friendly" | "direct" | V;
    verbosity?: "concise" | "balanced" | "detailed" | V;
    use_emojis?: boolean;
    instructions?: string;
  };
}
/**
 * Configuração do agente como a leitura devolve: versões antigas podem ter um provedor descontinuado, e
 * `idle_close_hours` e `resume_after_team_hours` aceitam outro tempo que a API passe a oferecer numa minor.
 */
export type AiAgentConfigRead = Omit<AiAgentConfig<string & {}>, "provider" | "operator" | "idle_close_hours" | "resume_after_team_hours"> & {
  provider?: AiProvider | (string & {});
  idle_close_hours?: NonNullable<AiAgentConfig["idle_close_hours"]> | (number & {});
  resume_after_team_hours?: NonNullable<AiAgentConfig["resume_after_team_hours"]> | (number & {});
  operator?: Omit<NonNullable<AiAgentConfig<string & {}>["operator"]>, "provider"> & {
    provider?: AiProvider | null | (string & {});
  };
};
export type AiAgentInput = AiScope & {
  name: string;
  description?: string;
  config?: AiAgentConfig;
};
export type AiAgent = {
  id: string;
  customer_id: string;
  name: string;
  description: string;
  operation_mode: "automatic" | "assisted" | (string & {});
  operation_revision: string;
  paused: boolean;
  archived: boolean;
  published_version_id: string | null;
  updated_at: string;
  /** Estado do ciclo de vida. Presente em `ai.agents.list` e `ai.agents.get`. */
  lifecycle?: "draft" | "published" | "active" | "paused" | "archived" | (string & {});
  /** `true` quando o agente está de fato respondendo em pelo menos um canal da versão publicada. Presente em list/get. */
  serving?: boolean;
  /** Como o agente atende no primeiro canal em que responde: vínculo direto ou membro de roteador ativo; `null` quando não atende. */
  serving_via?: "direct" | "router" | null | (string & {});
  /** Primeira conta de canal da versão publicada; `null` sem versão publicada. */
  channel_account_id?: string | null;
  /**
   * Um item por canal da versão publicada; mostra o canal que ficou de fora ao ativar. Canal fora da
   * versão que ainda tem vínculo não entra aqui (o diagnóstico avisa com `channel_outside`). Presente em list/get.
   */
  channels?: AiAgentChannelServing[];
};
/** Situação do agente num canal da versão publicada. */
export type AiAgentChannelServing = {
  channel_account_id: string;
  serving: boolean;
  serving_via: "direct" | "router" | null | (string & {});
};
/** Canal que ficou de fora ao ativar (`ai.agents.operation`): com outro agente, com roteador ativo ou que não é mais do Cliente. */
export type AiAgentSkippedChannel = {
  channel_account_id: string;
  reason: "agent" | "router" | "missing" | (string & {});
};
/**
 * O que a publicação fez com os canais do agente em operação: nada a mudar, religou (com os canais
 * que ficaram de fora) ou não ligou nenhum (a versão continua publicada e `code` explica).
 */
export type AiAgentChannelSync =
  | { status: "unchanged" }
  | { status: "synced"; skipped: AiAgentSkippedChannel[] }
  | { status: "failed"; code: string };
export type AiAgentVersion = {
  id: string;
  agent_id: string;
  number: number;
  revision: string;
  status: "draft" | "published" | (string & {});
  config: AiAgentConfigRead;
  created_at: string;
  published_at: string | null;
  created_by: string | null;
};
export type AiDraftResult = {
  agent_id: string;
  version_id: string;
  revision: string;
};
export type AiUsageTokens = {
  input_tokens?: number;
  output_tokens?: number;
  cache_read_tokens?: number;
  cache_write_tokens?: number;
  reasoning_tokens?: number;
};
export type AiExecution = {
  id: string;
  source: "preview" | "live" | "operator" | "assisted" | (string & {});
  provider: string;
  model: string;
  latency_ms: number | null;
  agent_id: string;
  version_id: string;
  mode: "preview" | "automatic" | "assisted" | (string & {});
  status:
    | "running"
    | "waiting"
    | "completed"
    | "awaiting_approval"
    | "failed"
    | "unknown"
    | "superseded"
    | "rejected"
    | (string & {});
  reply: string | null;
  tool_trace: { call_id: string; name: string; [key: string]: unknown }[];
  usage?: AiUsageTokens | null;
  measurement_status: "measured" | "partial" | "unavailable" | (string & {});
  /** Comentários do Instagram usam comment_ai_*; source continua live. */
  finish_reason: string | null;
  /** Apenas em execuções de comentários; null quando falta preço ou medição. */
  estimated_cost_usd?: number | null;
  error_code: string | null;
  created_at: string;
  completed_at: string | null;
  run_id: string | null;
  conversation_id: string | null;
  operator_execution?: AiExecution;
  /** #498 protection trail without message text or keys; null when there is no record. */
  security?: AiExecutionSecurity | null;
};
export type AiExecutionSecurity = {
  summary: {
    hold: string | null;
    guard: {
      verdict: "pass" | "flagged" | "blocked" | "unavailable" | (string & {});
      level: "none" | "low" | "high" | (string & {});
      layer: "heuristic" | "model" | (string & {});
      codes: string[];
    } | null;
    evaluation: {
      verdict: "pass" | "vetoed" | "unavailable" | (string & {});
      attempts: number;
      codes: string[];
    } | null;
    disclosure_version: number | null;
  } | null;
  events: {
    stage:
      | "input_guard"
      | "before_send"
      | "checkpoint_policy"
      | "approval"
      | "style_adjustments"
      | "urgency_signal"
      | (string & {});
    attempt: number;
    verdict: string;
    layer: string;
    codes: string[];
    /** Only reviewed keys (level, reason, versions, binding summary, …). */
    detail: AiRecord;
    policy_version: number;
    created_at: string;
  }[] | null;
  /** The detailed trace could not be read; never means "no events". */
  events_unavailable: boolean;
};
export type AiSourceKind =
  "text" | "faq" | "document" | "catalog" | "conversation";
export type AiKnowledgeSource = {
  id: string;
  name: string;
  kind: AiSourceKind | (string & {});
  active: boolean;
  revision: string;
  status: "queued" | "indexing" | "ready" | "failed" | (string & {});
  /** Após corrigir insufficient_credit ou budget_exceeded, só reindexe se a falha persistir após as tentativas da fila. */
  last_error: string | null;
  active_version_id: string | null;
  pending_version_id: string | null;
  created_at: string;
  updated_at: string;
};
export type AiKnowledgeChunk = {
  id: string;
  source_id: string;
  version_id: string;
  ordinal: number;
  content: string;
  hash: string;
};
export type AiMemory = {
  enabled: boolean;
  revision: string;
  content: string;
  version_id: string | null;
};
export type AiMemoryEntry = {
  id: string;
  title: string;
  body: string;
  contact_id: string | null;
  source: "manual" | "proposal" | (string & {});
  proposal_id: string | null;
  provenance: AiRecord;
  status: "active" | "pending" | "archived" | (string & {});
  revision: string;
};
export type AiSkillInput = {
  name: string;
  description: string;
  body: string;
  matcher: { any_keywords: string[]; probe_keywords?: string[] };
  active?: boolean;
};
export type AiSkill = {
  id: string;
  name: string;
  description: string;
  active: boolean;
  revision: string;
  version_id: string | null;
};
export type AiRouterConfig = {
  name: string;
  channel_account_id: string;
  /** Na Conta no crédito, omitir na atualização mantém o vínculo se o provedor ainda estiver no catálogo.
   * Se foi descontinuado, limpa modelo e credencial. Sem a marca, informe o vínculo completo. */
  classifier?: AiBindingTarget | { provider: AiEnabledProvider; model: ""; credential_id: "" | null } | null;
  sticky?: boolean;
  min_confidence?: number;
  fallback_agent_id?: string | null;
  members: {
    agent_id: string;
    intent_name: string;
    intent_description: string;
    examples?: string[];
    position?: number;
    /** Agente fixo: escolhido, fica com a conversa até ela ser fechada (padrão false). */
    keep_until_closed?: boolean;
  }[];
};
export type AiRouter = Omit<AiRouterConfig, "classifier"> & {
  /** Na Conta no crédito, pode vir com model vazio e sem credencial própria. */
  classifier: Omit<AiBindingTargetRead, "credential_id"> & { credential_id: string | null };
  id: string;
  revision: string;
  active: boolean;
  archived: boolean;
  channel_owner: { kind: "agent" | "router" | (string & {}); id: string } | null;
  created_at: string;
  updated_at: string;
};
export type AiFlowGraph = {
  nodes: {
    id: string;
    type: string;
    label: string;
    position: { x: number; y: number };
    config: AiRecord;
  }[];
  edges: {
    id: string;
    source: string;
    target: string;
    priority: number;
    condition: AiRecord;
    [key: string]: unknown;
  }[];
};
/** Configuração do fluxo. `V` abre os campos de enum: `never` (o padrão) na entrada, que aceita só os valores conhecidos, e `string & {}` na resposta ({@link AiFlow}). O `kind` do gatilho escolhe o formato e fica fechado. */
export type AiFlowSettings<V extends string = never> = {
  trigger: (
    | { kind: "manual" | "webhook" }
    | { kind: "stage_change"; params: { stage_id: string } }
    | {
        kind: "silence";
        params: { threshold_minutes: number; segments?: string[] };
      }
    | { kind: "case_opened"; params?: Record<string, never> }
    | { kind: "appointment_no_show"; params?: { event_type_ids?: string[] } }
  ) & { cancel_on_reply?: boolean };
  handoff_policy: "pause" | "cancel" | "allow" | V;
  send_start_hour: number;
  send_end_hour: number;
  send_days: number[];
  timezone: string;
  purpose: "utility" | "marketing" | V;
  /**
   * Só em `marketing`. `declared`: quem publica (pessoa ou chave) declara que os contatos do
   * fluxo autorizaram marketing; no envio, contato sem registro ganha `granted` com origem
   * `owner_declaration`. `revoked` sempre bloqueia. Omitido ou `required`: só quem autorizou.
   */
  marketing_consent?: "required" | "declared" | V;
  environment: "live" | "sandbox" | V;
  /** Agent responsible for automatic triggers when several enable the flow; omitted = the only eligible one. */
  trigger_agent_id?: string | null;
};
export type AiFlowInput = AiScope & {
  name: string;
  graph: AiFlowGraph;
  settings: AiFlowSettings;
};
export type AiFlow = AiRecord & {
  id: string;
  name: string;
  revision: string;
  status: "active" | "paused" | "archived" | (string & {});
  graph: AiFlowGraph;
  settings: AiFlowSettings<string & {}>;
};
export type AiEnrollment = AiRecord & {
  id: string;
  revision: string;
  status: string;
  flow_id: string;
  contact_id: string;
  conversation_id: string;
};
export type AiCase = {
  id: string;
  agent_id: string | null;
  conversation_id: string;
  contact_id: string;
  title: string;
  summary: string;
  status: "open" | "waiting" | "resolved" | "closed" | (string & {});
  assigned_user_id: string | null;
  revision: number;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  opened_operator_version: number | null;
  last_human_action: "resolved" | "need_lead_info" | "escalate" | null | (string & {});
  last_human_body: string | null;
  last_human_at: string | null;
  last_human_revision: number | null;
  reply_operator_version: number | null;
  /** #498: subject, explicit blocker, origin and closing outcome (older rows: outro/null/agent). */
  kind?: AiCaseKind | (string & {});
  blocker?: string | null;
  source?: AiCaseSource | (string & {});
  outcome?: "resolved" | "no_action_needed" | "escalated" | "cancelled" | (string & {}) | null;
  last_action_at?: string;
  stale_reminders?: number;
  contact_name?: string | null;
};
export type AiCaseKind =
  "agendamento" | "duvida" | "problema" | "financeiro" | "acesso" | "outro";
export type AiCaseSource = "agent" | "guardrail" | "human" | "operator" | "followup";
export type AiCaseEvent = {
  id: string;
  case_id: string;
  kind: string;
  actor_kind: "agent" | "human" | "api_key" | "system" | "contact" | (string & {});
  actor_user_id: string | null;
  actor_api_key_id: string | null;
  actor_agent_id: string | null;
  body: string | null;
  details: AiRecord;
  created_at: string;
  /** Lay label computed by the server next to the raw kind. */
  label: string;
};
export type AiAlert = {
  id: string;
  agent_id: string | null;
  conversation_id: string | null;
  case_id: string | null;
  title: string;
  detail: string;
  severity: "info" | "warning" | "critical" | (string & {});
  status: "open" | "acknowledged" | "resolved" | (string & {});
  revision: number;
  created_at: string;
  resolved_at: string | null;
  kind?: string;
  reminder_count?: number;
  last_reminded_at?: string | null;
  case_status?: AiCase["status"] | null;
  resolved_by?: string | null;
  resolved_by_api_key?: string | null;
};
/** Alert list rows: cause label, guidance and destinations projected by the server from stored IDs. */
export type AiAlertListItem = AiAlert & {
  kind: string;
  kind_label: string;
  guidance: string;
  links: { href: string; label: string }[];
};
export type AiAlertBulkFilters = {
  kind?: string;
  severity?: Known<AiAlert["severity"]>;
  status?: "open" | "acknowledged";
};
export type AiNoticeField =
  | "case_title"
  | "case_summary"
  | "case_url"
  | "contact_name"
  | "contact_phone"
  | "contact_name_and_phone"
  | "agent_name";
export type AiNoticeSettings = {
  enabled: boolean;
  contact_id: string | null;
  template_id: string | null;
  variable_map: Record<string, AiNoticeField>;
  revision: number;
  consent_confirmed_at: string | null;
  updated_at: string | null;
};
export type AiNoticeJob = {
  id: string;
  case_id: string | null;
  kind: "case" | "test" | (string & {});
  status: "pending" | "claimed" | "sent" | "failed" | "unknown" | "cancelled" | (string & {});
  /** `pending` com motivo: adiado por recusa passageira (`account_locked`, `capacity_unavailable`). `meta_failed`: a Meta aceitou e recusou depois, pelo status da mensagem. */
  last_error: string | null;
  /** O código da Meta quando ela recusou o aviso: na hora (`meta_rejected`) ou depois (`meta_failed`); nos outros casos, `null`. */
  meta_error_code: number | null;
  created_at: string;
  finished_at: string | null;
  external_id: string | null;
  destination_masked?: string | null;
  case_title?: string | null;
  case_status?: string | null;
};
export type AiProposal = {
  id: string;
  agent_id: string;
  execution_id: string;
  base_version_id: string;
  type: "playbook_bullet" | "memory_entry" | (string & {});
  content: string;
  reason: string;
  evidence: string[];
  status: "pending" | "applied" | "rejected" | (string & {});
  revision: number;
  created_at: string;
  decided_at: string | null;
  decision_reason: string | null;
  applied_version_id: string | null;
  memory_entry_id: string | null;
};
/** Customer-supplied transcription rates. Reservations are estimates, not provider token caps. */
export type AiAudioPricing =
  | {
      unit: "tokens";
      input_audio_usd_per_million: number;
      input_text_usd_per_million: number;
      output_text_usd_per_million: number;
      max_input_tokens: number;
      max_output_tokens: number;
    }
  | { unit: "duration"; usd_per_minute: number };
export type AiRateInput = AiScope & {
  provider: AiEnabledProvider;
  model: string;
  input_usd_per_million: number;
  output_usd_per_million: number;
  cache_read_usd_per_million: number;
  cache_write_usd_per_million: number;
  /** Omit to preserve the existing audio price; null explicitly removes it. */
  audio_pricing?: AiAudioPricing | null;
  expected_revision: number;
};
/** Orçamento de IA. `V` abre os campos de enum: `never` (o padrão) na entrada, que aceita só os valores conhecidos, e `string & {}` na resposta ({@link AiBudget}). */
export type AiBudgetInput<V extends string = never> = AiScope & {
  /** Obrigatório. Reenvie o valor lido em budget para mantê-lo ou null para apagar o limite em dólar. */
  monthly_limit_usd: number | null;
  /** Só na Conta no crédito. Omitir mantém o teto em reais, null o remove. */
  monthly_limit_brl?: number | null;
  mode: "off" | "warn" | "block" | V;
  alarm_threshold_pct: number;
  expected_revision: number;
};

export type AiFlowVersion = {
  id: string;
  flow_id: string;
  version: number;
  graph: AiFlowGraph;
  settings: AiFlowSettings<string & {}>;
  created_at: string;
};
export type AiFollowupEffect = {
  id: string;
  node_id: string;
  purpose: "send_message" | "classify" | "plan_timing" | (string & {});
  status: string;
  reply: string | null;
  template_id: string | null;
  template_snapshot: {
    name: string;
    language: string;
    components: unknown;
  } | null;
  classification: string | null;
  timing_plan: AiRecord | null;
  provider: string | null;
  model: string | null;
  measurement_status: string;
  last_error: string | null;
  created_at: string;
  completed_at: string | null;
  dispatch_id: string | null;
  approved_by: string | null;
  approved_by_api_key: string | null;
};
export type AiFollowupEvent = {
  id: string;
  node_id: string | null;
  type: string;
  payload: AiRecord;
  created_at: string;
};
export type AiSkillVersion = {
  id: string;
  skill_id: string;
  revision: string;
  body: string;
  matcher: AiSkillInput["matcher"];
  manifest: {
    path: string;
    size: number;
    sha256: string;
    kind: "reference" | "asset" | (string & {});
  }[];
  created_at: string;
};
export type AiRouterTest = {
  id: string;
  router_id: string;
  revision: string;
  status: "completed" | "failed" | "unknown" | "superseded" | (string & {});
  agent_id: string | null;
  intent_name: string | null;
  confidence: number | null;
  outcome:
    | "classified"
    | "sticky"
    | "reclassified"
    | "fallback"
    | "session"
    | "no_match"
    | "classifier_failed"
    | (string & {});
  error_code: string | null;
  usage?: AiUsageTokens;
  measurement_status: "measured" | "partial" | "unavailable" | (string & {});
  created_at: string;
};
export type AiProviderModel = {
  id: string;
  provider: AiProvider | (string & {});
  capabilities: ("text" | "embedding" | "transcription" | (string & {}))[];
};
export type AiUsageSummary = {
  from: string;
  to: string;
  totals: {
    calls: number;
    input_audio_tokens: number | null;
    input_text_tokens: number | null;
    audio_seconds: number | null;
    input_tokens: number | null;
    output_tokens: number | null;
    estimated_cost_usd: number | null;
    reserved_usd: number | null;
    unmeasured_calls: number;
    failed_calls: number;
    p50_latency_ms: number | null;
    p95_latency_ms: number | null;
  };
  series: {
    usage_day: string;
    calls: number;
    input_audio_tokens: number | null;
    input_text_tokens: number | null;
    audio_seconds: number | null;
    input_tokens: number | null;
    output_tokens: number | null;
    estimated_cost_usd: number | null;
    unmeasured_calls: number;
  }[];
  models: {
    provider: string;
    model: string;
    calls: number;
    input_audio_tokens: number | null;
    input_text_tokens: number | null;
    audio_seconds: number | null;
    estimated_cost_usd: number | null;
    unmeasured_calls: number;
  }[];
  purposes: {
    purpose: string;
    calls: number;
    input_audio_tokens: number | null;
    input_text_tokens: number | null;
    audio_seconds: number | null;
    estimated_cost_usd: number | null;
  }[];
  /** #498: per-agent breakdown and handoff rate (agent_id filter applies; purpose does not). */
  agents?: {
    agent_id: string | null;
    calls: number;
    estimated_cost_usd: number | null;
    unmeasured_calls: number;
  }[];
  handoff?: {
    conversations: number;
    handoffs: number;
    rate: number | null;
    purpose_filter_applied: false;
    agent_filter_applied: boolean;
  };
};
export type AiBudget = Omit<
  AiBudgetInput<string & {}>,
  "customer_id" | "expected_revision" | "monthly_limit_brl"
> & {
  monthly_limit_brl: number | null;
  spent_brl: number | null;
  reserved_brl: number | null;
  revision: number;
  updated_at: string | null;
};
export type AiRate = Omit<
  AiRateInput,
  "customer_id" | "expected_revision" | "audio_pricing" | "provider"
> & {
  /** Tarifas antigas podem ser de um provedor descontinuado. */
  provider: AiProvider | (string & {});
  audio_pricing: AiAudioPricing | null;
  revision: number;
  updated_at: string;
};

export type AiCaseReplyInput = AiScope & {
  id: string;
  expected_revision: number;
  operation_key: string;
  action: "resolved" | "need_lead_info" | "escalate";
  body: string;
};
export type AiCaseReply = {
  case_id: string;
  revision: number;
  status: AiCase["status"];
  queued: boolean;
  queue_reason: string | null;
  run_id: string | null;
  service_stale: boolean;
};
export type AiCaseChat = {
  id: string;
  operation_key: string;
  question: string;
  reply: string | null;
  status: "running" | "completed" | "failed" | "unknown" | (string & {});
  actor_user_id: string | null;
  actor_api_key_id: string | null;
  persona: {
    source: "case_agent" | "customer_default" | (string & {});
    name: string | null;
    reason: "no_agent" | "paused" | "archived" | "unpublished" | null | (string & {});
    agent_id: string | null;
    version_id: string | null;
    binding?: "purpose" | "customer_default" | null | (string & {});
  } | null;
  usage: {
    input_tokens: number | null;
    output_tokens: number | null;
    cache_read_tokens: number | null;
    cache_write_tokens: number | null;
    reasoning_tokens: number | null;
  } | null;
  measurement_status: "measured" | "partial" | "unavailable" | (string & {}) | null;
  provider: string | null;
  model: string | null;
  error_code: string | null;
  created_at: string;
  completed_at: string | null;
};
export type AiCatalogProduct = {
  id: string;
  name: string | { pt: string };
  description?: string;
  price?: string;
  sku?: string;
  permalink?: string;
  variants?: { price?: string; sku?: string }[];
  categories?: { name: string | { pt: string } }[];
};
export type AiKnowledgeImport = AiScope & {
  name: string;
  source_id?: string;
  expected_revision?: string;
} & (
    | { kind: "services" }
    | { kind: "products"; products: AiCatalogProduct[] }
    | {
        kind: "conversation";
        conversation_id: string;
        permission_revision: string;
        preview_hash: string;
        reviewed: true;
      }
  );
export type AiKnowledgeConversation = {
  id: string;
  contact_name: string;
  closed_at: string;
  allowed: boolean;
  revision: string;
  source_id: string | null;
};
export type AiKnowledgePreview = {
  conversation_id: string;
  permission_revision: string;
  preview_hash: string;
  source_fingerprint: string;
  text: string;
  message_count: number;
  redactions: Record<string, number>;
  review_required: boolean;
};
export type AiPlatformSkill = {
  slug: string;
  version_id: string;
  version: number;
  name: string;
  description: string;
  body: string;
  matcher: AiSkillInput["matcher"];
  manifest: {
    path: string;
    size: number;
    sha256: string;
    kind: "reference" | "asset" | (string & {});
  }[];
  source: string;
  installed_skill_id: string | null;
  installed_version_id: string | null;
};

export type AiArtifactUploadInput = AiScope & {
  kind: "knowledge" | "skill" | "file";
  file_name: string;
  mime_type: string;
  byte_size: number;
  sha256: string;
  name?: string;
  /** kind=file: quando o agente deve mandar o arquivo (obrigatório, até 500). */
  description?: string;
  /** kind=file: legenda opcional (até 1.024 caracteres e 1.000 bytes). */
  caption?: string | null;
  /** kind=file: `true` sobe como arquivo achado pelo nome (até 5.000 por cliente, nome único). Não muda depois. */
  lookup?: boolean;
  skill_id?: string;
  expected_revision?: string;
};
/** Arquivo da biblioteca do agente (#1447): foto, vídeo ou PDF que o agente pode mandar na conversa. */
export interface AiAgentFile {
  id: string;
  customer_id: string;
  name: string;
  /** Quando o agente deve mandar (o agente lê). */
  description: string;
  caption: string | null;
  media_type: "image" | "video" | "document" | (string & {});
  mime_type: string;
  file_name: string;
  byte_size: number;
  /** processing enquanto converte; failed com o motivo em last_error. */
  status: "processing" | "ready" | "failed" | (string & {});
  last_error: string | null;
  active: boolean;
  /** Achado pelo nome: fica fora da lista de escolha, e o agente com `file_lookup` o procura pelo nome. */
  lookup: boolean;
  revision: string;
  created_at: string;
  updated_at: string;
}
/** A busca dos arquivos achados pelo nome, como o agente acha: `q` (até 200) e até `limit` (1 a 50, padrão 50). */
export type AiAgentFileLookupQuery = { lookup: true; q: string; limit?: number };
export interface AiAgentFileDetail extends AiAgentFile {
  usages: { agent_id: string; name: string; version_number: number; published: boolean }[];
  /** Link curto para ver o arquivo; null sem armazenamento. Não guarde nem registre. */
  preview_url: string | null;
  preview_expires_at: string | null;
}
export type AiAgentFilePatch = { name?: string; description?: string; caption?: string | null; active?: boolean };
export interface AiPreparedUpload {
  upload_id: string;
  upload_url: string;
  headers: { "Content-Type": string };
  expires_at: string;
}
export interface AiConversationCheckpoint {
  id: string;
  agent_id: string;
  conversation_id: string;
  execution_id: string;
  status:
    | "ready"
    | "flush_started"
    | "flushed"
    | "summary_started"
    | "completed"
    | "failed"
    | "unknown"
    | (string & {});
  input_hash: string;
  summary: null | {
    rolling_summary: string;
    commitments: string[];
    objections: string[];
    personal_data: string[];
    stage: string | null;
    evidence: string[];
  };
  through_message_id: string;
  through_at: string;
  closed_at: string | null;
  message_count: number;
  flushed_entry_ids: string[];
  error_code: string | null;
  created_at: string;
}

/**
 * Chamado com o `upload_id` antes do envio dos bytes, para o app guardar o recibo.
 * Erro lançado aqui é do app: interrompe o upload e chega ao chamador como foi
 * lançado, sem virar `BotoZapError`.
 */
export type AiUploadReceiptCallback = (receipt: {
  upload_id: string;
}) => void | Promise<void>;

/* ───────────── #498 agent parity: contracts mirror the /api/v1/ai routes. ───────────── */

export type AiCommercialEffect =
  | { kind: "none" }
  | { kind: "schedule_follow_up"; at: string }
  | { kind: "move_stage"; stage_id: string }
  | { kind: "create_task"; title: string; due_at: string | null };
export type AiCommercialProposal = {
  id: string;
  opportunity_id: string;
  opportunity_title: string;
  opportunity_status: string;
  stage_id: string | null;
  stage_label: string | null;
  contact_id: string;
  contact_name: string | null;
  /** Optimistic lock echoed in `commercialProposals.decide`. */
  seq: number;
  status: "pending" | "approved" | "dismissed" | "superseded" | (string & {});
  next_action: string;
  rationale: string;
  evidence: string[];
  effect: AiCommercialEffect;
  effect_stage_label: string | null;
  provider: string;
  model: string;
  binding_source: string | null;
  created_at: string;
  decided_at: string | null;
  decided_by: string | null;
  decided_by_label: string | null;
  decided_by_api_key: string | null;
  decision_note: string | null;
  effect_applied: boolean | null;
  effect_result: AiRecord | null;
};
export type AiCommercialJob = {
  id: string;
  opportunity_id: string;
  opportunity_title: string | null;
  reason: "manual" | "automatic" | (string & {});
  status: string;
  last_error: string | null;
  proposal_id: string | null;
  created_at: string;
  finished_at: string | null;
};
export type AiCommercialRequest = {
  job_id: string;
  status: string;
  queued: boolean;
  replayed: boolean;
};
export type AiCommercialDecision = {
  id: string;
  status: "approved" | "dismissed" | (string & {});
  seq: number;
  effect_applied: boolean | null;
  effect_result: AiRecord | null;
  replayed: boolean;
};
export type AiCommercialSettings = {
  enabled: boolean;
  revision: number;
  updated_at: string | null;
};

export type AiGateMode = "open" | "allowlist" | "pre_go_live";
export type AiChannelGate = {
  channel_account_id: string;
  channel_name: string;
  channel: string;
  mode: AiGateMode | (string & {});
  /** "default" = not configured: closed channel (test numbers only, empty list). */
  origin: "default" | "legacy" | "user" | "api" | (string & {});
  test_phone_numbers: string[];
  revision: string;
  opened_at: string | null;
  updated_at: string | null;
  ai_owner: {
    kind: "agent" | "router" | (string & {});
    id: string;
    name: string;
    automatic: boolean;
  } | null;
};
export type AiEligibilitySettings = {
  authorization_ttl_days: number;
  authorize_broadcast_replies: boolean;
  authorize_automation_replies: boolean;
  assignment_blocks_ai: boolean;
  revision: string;
};
export type AiEligibilityOverview = {
  settings: AiEligibilitySettings;
  channels: AiChannelGate[];
};
export type AiContactAuthorization = {
  id: string;
  channel_account_id: string;
  contact_id: string;
  /** null unless the key also has contacts:read. */
  contact_name: string | null;
  /** Full phone with contacts:read; otherwise masked as "••••1234" (or null). */
  contact_phone: string | null;
  kind: "broadcast_reply" | "journey_reply" | "followup_reply" | "manual_resume" | (string & {});
  reason: string;
  source_id: string | null;
  authorized_at: string;
  expires_at: string;
  status: "active" | "expired" | "revoked" | (string & {});
  revoked_at: string | null;
  revoked_reason: string | null;
};

export type AiInferenceOutcome = "ok" | "failed" | "unknown" | "in_progress";
export type AiInferenceOrigin =
  | "purpose"
  | "inherited_proposal"
  | "customer_default"
  | "fallback"
  | "agent_version"
  | "router_config"
  | "unrecorded";
type AiInferenceExplanation = {
  point_label: string;
  origin_explanation: string;
  /** Present when the row has an error code. */
  cause?: string;
  consequence?: string;
  suggested_action?: string;
};
export type AiInference = AiInferenceExplanation & {
  id: string;
  created_at: string;
  completed_at: string | null;
  purpose: string;
  point: string;
  provider: string;
  model: string;
  status: "started" | "completed" | "failed" | "unknown" | (string & {});
  outcome: AiInferenceOutcome | (string & {});
  measurement_status: string;
  error_code: string | null;
  http_status: number | null;
  origin: AiInferenceOrigin | (string & {});
  agent_id: string | null;
  execution_id: string | null;
  latency_ms: number | null;
  input_tokens: number | null;
  output_tokens: number | null;
  estimated_cost_usd: number | null;
  reserved_usd: number | null;
};
export type AiInferenceSummary = {
  failures: (AiInferenceExplanation & {
    code: string;
    point: string;
    origin: AiInferenceOrigin | (string & {});
    calls: number;
    last_at: string;
  })[];
  points: {
    point: string;
    point_label: string;
    calls: number;
    failed: number;
    unknown: number;
    in_progress: number;
    fallback_calls: number;
    estimated_cost_usd: number | null;
    unmeasured_calls: number;
  }[];
};

export type AiKnowledgeHit = AiKnowledgeChunk & {
  source_name: string;
  /** Similaridade vetorial (0–1); `null` quando o trecho veio só da busca textual. */
  similarity: number | null;
  /** Pontuação da fusão híbrida (Reciprocal Rank Fusion, k=60); não é percentual. */
  score: number;
  /** Posição na busca vetorial; `null` quando não apareceu nela. */
  vector_rank: number | null;
  /** Posição na busca textual; `null` quando não apareceu nela. */
  text_rank: number | null;
};
export type AiKnowledgeSearchDiagnostics = {
  hits: AiKnowledgeHit[];
  diagnostics: {
    reason: "ok" | "below_threshold" | "not_indexed" | "inactive" | "no_candidates" | (string & {});
    explanation: string;
    threshold: number;
    best: {
      chunk_id: string;
      source_id: string;
      source_name: string;
      similarity: number;
    } | null;
    sources: {
      id: string;
      name: string;
      active: boolean;
      status: AiKnowledgeSource["status"];
      has_active_version: boolean;
      pending: boolean;
      chunk_count: number | null;
      last_error: string | null;
    }[];
  };
};
export type AiCatalogItems = {
  items: {
    id: string;
    hash: string;
    updated_at: string;
    source_updated_at: string | null;
  }[];
  last_events: {
    event_key: string;
    integration: string;
    created_at: string;
    result: unknown;
  }[];
};
export type AiCatalogSyncInput = AiScope & {
  /** Product source (import kind products). */
  id: string;
  /** Producer event id: retry the same body with the same key. */
  event_key: string;
  integration?: string;
  upserts?: (AiCatalogProduct & { updated_at?: string })[];
  removals?: { id: string; updated_at?: string }[];
};
export type AiCatalogSyncResult = {
  source_id: string;
  revision: string;
  active: boolean;
  status: string;
  changed: number;
  removed: number;
  unchanged: number;
  stale: number;
  missing: number;
  items: number;
  reindex_queued: boolean;
  emptied: boolean;
  reactivated: boolean;
  replayed: boolean;
};
export type AiKnowledgeCitation = {
  chunk_id: string;
  source_id: string;
  source_name: string;
  version_id?: string | null;
  ordinal?: number | null;
  snippet: string;
  score: number;
  query?: string | null;
};
export type AiExecutionCitations = {
  execution_id: string;
  agent_id: string;
  conversation_id: string | null;
  citations: AiKnowledgeCitation[];
  updated_at: string;
};
export type AiAgentCoverage = {
  sources: {
    id: string;
    name: string | null;
    status: AiKnowledgeSource["status"] | null;
    active: boolean;
    ready: boolean;
    issue: "missing" | "inactive" | "not_indexed" | "failed" | "reindexing" | null | (string & {});
  }[];
  skills: {
    id: string;
    name: string | null;
    ready: boolean;
    issue: "missing" | "inactive" | null | (string & {});
  }[];
  embedding_ready: boolean;
  funnel: {
    stages: { id: string; label: string; position: number; allowed: boolean }[];
    allowed_count: number;
    total_count: number;
    can_move: boolean;
    mute: boolean;
    unknown_allowed_ids: string[];
  };
  issues: string[];
};

export type AiMemoryEntryEvent = {
  id: string;
  action: "archived" | "reactivated" | "approved" | "status_changed" | (string & {});
  from_status: string;
  to_status: string;
  entry_revision: string;
  actor_user_id: string | null;
  actor_api_key_id: string | null;
  created_at: string;
};

export type AiNoticeCheck = {
  id: string;
  status: "ok" | "warning" | "error" | (string & {});
  message: string;
};
export type AiNoticeEffect = {
  days: number;
  sampled: number;
  total: number;
  with_notice: { cases: number; answered: number; median_minutes: number | null };
  without_notice: { cases: number; answered: number; median_minutes: number | null };
  median_to_notice_minutes: number | null;
};

export type AiOperatorMetrics = {
  days: number;
  agents: {
    agent_id: string;
    turns: number;
    turns_absent: number;
    turns_with_promises: number;
    turns_not_delivered: number;
    promises: number;
    owned: number;
    owned_by_agent: number;
    owned_by_operator: number;
    owned_by_human: number;
    unowned: number;
    dismissed: number;
    pending: number;
    corrections: number;
    corrections_by_operator: number;
    corrections_by_human: number;
    unowned_reasons: Record<string, number>;
    ownership_rate: number | null;
  }[];
};
export type AiTurnPromise = {
  id: string;
  declaration_id: string;
  agent_id: string;
  conversation_id: string | null;
  contact_id: string | null;
  description: string;
  due_at: string | null;
  due_text: string | null;
  status: "pending" | "owned" | "unowned" | "dismissed" | (string & {});
  owner_kind: string | null;
  owner_source: string | null;
  unowned_reason: string | null;
  corrected_by_kind: string | null;
  correction_note: string | null;
  revision: number;
  created_at: string;
};

export type AiCatalogModel = {
  model: string;
  label: string | null;
  context_tokens: number | null;
  max_output_tokens: number | null;
  /** null = the provider catalog does not report it. */
  tools: boolean | null;
  vision: boolean | null;
  /** Suggestion only; never applied to tariffs automatically. */
  pricing: {
    input_usd_per_million: number;
    output_usd_per_million: number;
    cache_read_usd_per_million: number | null;
    cache_write_usd_per_million: number | null;
    notes: ("request_fee" | "long_context" | "image_input" | "variable" | (string & {}))[];
    /** Absent: reported by the credential's own provider. `"openrouter"`: the provider's own list
     * price read from OpenRouter's public catalog, for providers whose model list has no prices
     * (OpenAI, Anthropic, Google, DeepSeek). */
    source?: "openrouter" | (string & {});
  } | null;
};
export type AiModelCatalogSnapshot = {
  id: string;
  credential_id: string;
  provider: string;
  version: number;
  credential_revision: string;
  model_count: number;
  fetched_at: string;
  models: AiCatalogModel[];
};
export type AiModelCatalogSync = Omit<
  AiModelCatalogSnapshot,
  "credential_revision" | "models"
>;

export type AiSkillNearMiss = {
  id: string;
  skill_id: string;
  skill_name: string;
  skill_revision: string | null;
  probe: string;
  excerpt: string;
  occurrences: number;
  status: "pending" | "accepted" | "ignored" | (string & {});
  revision: string;
  agent_id: string | null;
  conversation_id: string | null;
  accepted_phrase: string | null;
  first_seen_at: string;
  last_seen_at: string;
  decided_at: string | null;
};
export type AiPlatformSkillComposition = {
  slug: string;
  name: string;
  description: string;
  version: number;
  state: "available" | "overridden_by_copy" | "overridden_by_name" | (string & {});
  customer_skill_id: string | null;
  customer_skill_active: boolean | null;
};

export type AiFollowupPromiseStatus =
  | "scheduled"
  | "turn_enqueued"
  | "template_pending"
  | "template_dispatching"
  | "alerted"
  | "completed"
  | "skipped"
  | "failed"
  | "unknown"
  | "cancelled";
/** Promised return: at due_at the responsible agent reopens the conversation. */
export type AiFollowupPromise = {
  id: string;
  contact_id: string;
  conversation_id: string;
  agent_id: string;
  source: "agent" | "human" | "api" | (string & {});
  reason: string;
  promise: string;
  context_snapshot: string | null;
  promised_at: string;
  /** promised_at adjusted to the agent's published service window. */
  due_at: string;
  time_zone: string;
  outside_window: "alert" | "template" | (string & {});
  template_id: string | null;
  status: AiFollowupPromiseStatus | (string & {});
  revision: string;
  fired_at: string | null;
  fired_run_id: string | null;
  alert_id: string | null;
  outcome_reason: string | null;
  last_error: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
  cancelled_by_kind: "user" | "api_key" | "agent" | (string & {}) | null;
  created_by_kind: "user" | "api_key" | "agent" | (string & {});
  origin_run_id: string | null;
  external_id: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};
export type AiFollowupPromiseDetail = AiFollowupPromise & {
  contact: { id: string; name: string | null; phone: string | null };
  agent: { id: string; name: string } | null;
  run: {
    id: string;
    status: string;
    skip_reason: string | null;
    execution_id: string | null;
    execution_status: string | null;
  } | null;
  alert: { id: string; status: string } | null;
};
export type AiFollowupQueueRow = {
  kind: "enrollment" | "promise" | (string & {});
  id: string;
  contact_id: string;
  contact_name: string | null;
  contact_phone: string | null;
  conversation_id: string;
  flow_id: string | null;
  flow_name: string | null;
  agent_id: string | null;
  agent_name: string | null;
  status: string;
  node_id: string | null;
  next_fire_at: string | null;
  reason: string | null;
  updated_at: string;
  created_at: string;
  last_error: string | null;
};
/** Cursor page: pass next_cursor back as cursor; null means the end. */
export type AiFollowupQueuePage = {
  data: AiFollowupQueueRow[];
  next_cursor: string | null;
};
export type AiFollowupQueueFilters = {
  status?: string;
  q?: string;
  contact_id?: string;
  cursor?: string;
  limit?: number;
};

export type AiCapabilitySignal =
  | "only_failures"
  | "failing"
  | "outside_config"
  | "never_used"
  | "recently_enabled"
  | "test_only"
  | "healthy";
export type AiCapabilityUsageList = {
  summary: { uses: number; failures: number; needs_attention: number };
  items: {
    tool: string;
    label: string;
    enabled: boolean;
    signal: AiCapabilitySignal | (string & {});
    recommendation: string;
    total: number;
    failures: number;
    unknown: number;
    test: number;
    last_at: string | null;
  }[];
};
export type AiCapabilityUsage = {
  agent_id: string;
  since: string;
  days: number;
  source: "published" | "draft" | (string & {});
  configured_at: string | null;
  agent: AiCapabilityUsageList;
  operator: AiCapabilityUsageList & { enabled: boolean };
};
/** Situação de um item do diagnóstico; `unknown` = não pôde ser lido (nunca vira `ok`). */
export type AiDiagnosticStatus = "ok" | "warning" | "blocked" | "unknown";
/** Item do diagnóstico do agente (`GET /ai/agents/:id/diagnostic`). */
export type AiDiagnosticCheck = {
  /** Ex.: `configuration`, `eligibility`, `knowledge_tool`, `knowledge_sources`, `audio`, `vision`, `self_tester`, `operation`, `publication`. */
  id: string;
  title: string;
  status: AiDiagnosticStatus | (string & {});
  detail: string;
  /** Item que impede publicar quando não está `ok`. */
  blocking: boolean;
  /** Onde a pessoa corrige no painel: caminho (`/ia/provedores`) ou âncora (`#grupo-…`) da configuração do agente. */
  action: { href: string; label: string } | null;
};
/** Diagnóstico do agente, o mesmo do painel. */
export type AiAgentDiagnostic = {
  agent_id: string;
  version_id: string | null;
  version_number: number | null;
  version_status: string | null;
  /** `false` quando algum item com `blocking: true` não está `ok`: a publicação seria recusada com `diagnostic_blocked`. */
  ready: boolean;
  checks: AiDiagnosticCheck[];
  /** Última prova de geração registrada; esta leitura nunca dispara uma prova. */
  generation_proof: {
    status: "never" | "ok" | "failed" | "unknown" | "running" | "stale" | (string & {});
    at: string | null;
    detail: string;
  };
};
/** Each source reports its own status: an error is never shown as zero. */
export type AiEvolutionSource<T> =
  | { status: "ok"; data: T; error: null }
  | { status: "error"; data: null; error: string };
type AiSearchEvolution = {
  total: number;
  failures: number;
  empty: number;
  with_results: number;
  series: { day: string; total: number; empty: number }[];
  empty_samples: { at: string; query: string | null }[];
  by_name: Record<string, number> | null;
  sources: { ready: number; indexing: number; failed: number; inactive: number } | null;
};
export type AiEvolution = {
  from: string;
  to: string;
  /** O período pedido em `days` ou, sem ele, o padrão da API (hoje, 30). */
  days: 7 | 30 | 90 | (number & {});
  agent_id: string | null;
  sources: {
    learning: AiEvolutionSource<{
      memory: {
        created: number;
        created_manual: number;
        created_from_proposals: number;
        active: number;
        pending: number;
        archived: number;
      };
      proposals: { created: number; applied: number; rejected: number; pending: number };
      skills: { updated: number; installed: number };
      timeline: { at: string; kind: "memory" | "proposal" | "skill" | (string & {}); title: string }[];
      timeline_total: number;
    }>;
    knowledge: AiEvolutionSource<AiSearchEvolution>;
    skills: AiEvolutionSource<AiSearchEvolution>;
    routing: AiEvolutionSource<{
      total: number;
      by_outcome: Record<string, number>;
      by_intent: Record<string, number>;
      failed: number;
      no_match: number;
    }>;
    crm: AiEvolutionSource<{
      opportunities: { created: number; won: number; lost: number; open: number };
      stage_moves: number;
      cases_opened: number;
      inbound_messages: number;
      executions: {
        live: number;
        completed: number;
        failed: number;
        unknown: number;
        preview: number;
      };
    }>;
  };
};
export type AiStyleAdjustmentId = "sem_travessao_longo";
export type AiStyleAdjustment = {
  adjustment: AiStyleAdjustmentId | (string & {});
  enabled: boolean;
  /** Opaque CAS revision; "0" when never saved. */
  revision: string;
  updated_at: string | null;
  updated_by: string | null;
  updated_by_api_key: string | null;
};
