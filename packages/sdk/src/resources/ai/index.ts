import type { Known } from "../../types.js";
import type { BotoZap } from "../../client.js";
import type { OffsetList } from "../../types.js";
import type {
  AiVoice,
  AiVoiceModel,
  AiVoiceSettings,
  AiAgentFile,
  AiAgentFileLookupQuery,
  AiAgentFileDetail,
  AiAgentFilePatch,
  AiUploadReceiptCallback,
  AiArtifactUploadInput,
  AiPreparedUpload,
  AiConversationCheckpoint,
  AiCaseReplyInput,
  AiCaseReply,
  AiCaseChat,
  AiKnowledgeImport,
  AiKnowledgeConversation,
  AiKnowledgePreview,
  AiPlatformSkill,
  AiFlowVersion,
  AiFollowupEffect,
  AiFollowupEvent,
  AiSkillVersion,
  AiRouterTest,
  AiProviderModel,
  AiUsageSummary,
  AiBudget,
  AiRate,
  AiAgent,
  AiAgentChannelSync,
  AiAgentSkippedChannel,
  AiAgentInput,
  AiAgentVersion,
  AiAlert,
  AiBinding,
  AiBindingTarget,
  AiEnabledProvider,
  AiBudgetInput,
  AiCase,
  AiCredential,
  AiDraftResult,
  AiEnrollment,
  AiExecution,
  AiFlow,
  AiFlowInput,
  AiKnowledgeChunk,
  AiKnowledgeSource,
  AiMemory,
  AiMemoryEntry,
  AiNoticeJob,
  AiNoticeSettings,
  AiPage,
  AiProposal,
  AiProvider,
  AiConfigurablePurpose,
  AiRateInput,
  AiRecord,
  AiProviderInfo,
  AiRevision,
  AiRouter,
  AiRouterConfig,
  AiScope,
  AiSkill,
  AiSkillInput,
  AiSourceKind,
  AiAlertBulkFilters,
  AiAlertListItem,
  AiCaseEvent,
  AiCaseKind,
  AiCaseSource,
  AiCommercialProposal,
  AiCommercialJob,
  AiCommercialRequest,
  AiCommercialDecision,
  AiCommercialSettings,
  AiEligibilityOverview,
  AiEligibilitySettings,
  AiChannelGate,
  AiGateMode,
  AiContactAuthorization,
  AiInference,
  AiInferenceOutcome,
  AiInferenceSummary,
  AiKnowledgeHit,
  AiKnowledgeSearchDiagnostics,
  AiCatalogItems,
  AiCatalogSyncInput,
  AiCatalogSyncResult,
  AiExecutionCitations,
  AiAgentCoverage,
  AiMemoryEntryEvent,
  AiNoticeCheck,
  AiNoticeEffect,
  AiOperatorMetrics,
  AiTurnPromise,
  AiModelCatalogSnapshot,
  AiModelCatalogSync,
  AiSkillNearMiss,
  AiPlatformSkillComposition,
  AiPurpose,
  AiToolId,
  AiFollowupPromise,
  AiFollowupPromiseDetail,
  AiFollowupQueuePage,
  AiFollowupQueueFilters,
  AiCapabilityUsage,
  AiAgentDiagnostic,
  AiEvolution,
  AiStyleAdjustment,
  AiStyleAdjustmentId,
} from "./types.js";
import type { OffsetMeta } from "../../types.js";
import { invalidRequest } from "../../errors.js";
import { AiCreditResource } from "./credit.js";
import { assertCreditInput } from "./credit-operations.js";
export * from "./credit.js";
import { assertAudioPricing } from "./audio-pricing.js";
import { uploadArtifact } from "./upload.js";
import { AI_OPERATIONS, type AiOperation } from "./operations.js";
export * from "./types.js";
export * from "./operations.js";

/** Valida a entrada antes do HTTP. É `async`: a recusa local sai como promessa rejeitada. */
async function request<T>(client: BotoZap, op: AiOperation, raw: object): Promise<T> {
  const input = { ...raw } as Record<string, unknown>;
  if (op.group === "credit") assertCreditInput(op, input);
  if (
    op.group === "usage" &&
    op.name === "saveRate" &&
    input.audio_pricing !== undefined
  )
    assertAudioPricing(input.audio_pricing);
  const path = op.path.replace(/:([a-z_]+)/g, (_, key: string) => {
    const value = input[key];
    if (typeof value !== "string" || !value)
      throw invalidRequest(`Campo obrigatório: ${key}`);
    delete input[key];
    return encodeURIComponent(value);
  });
  if (op.shape === "multipart") {
    const { file, file_name, ...fields } = input;
    if (!(file instanceof Blob) || typeof file_name !== "string")
      throw invalidRequest("Informe file Blob e file_name.");
    const limit = op.group === "skills" ? 5 * 1024 * 1024 : 20 * 1024 * 1024;
    if (!file.size || file.size > limit)
      throw invalidRequest("Arquivo vazio ou excede o limite do upload.");
    return uploadArtifact<T>(client, {
      ...fields,
      file,
      file_name,
      kind: op.group === "skills" ? "skill" : "knowledge",
    });
  }
  if (op.shape === "bodyless") return client.requestItem<T>(op.method, path);
  const opts =
    op.method === "GET"
      ? { query: input as Record<string, string | number | undefined> }
      : { body: input };
  if (op.shape === "empty") return client.request<T>(op.method, path, opts);
  if (op.shape === "offset")
    return client.requestOffsetList<T>(op.method, path, opts);
  return client.requestItem<T>(op.method, path, opts);
}
/** Lookup by name for operations appended after the original index-based table. */
function named(group: string, name: string): AiOperation {
  const op = AI_OPERATIONS.find((o) => o.group === group && o.name === name);
  if (!op) throw new Error(`Operação IA não declarada: ${group}.${name}`);
  return op;
}
export class AiAgentsResource {
  /** @internal Use o recurso que o `BotoZap` já monta, como `client.calendar`. */
  constructor(private readonly client: BotoZap) {}
  /** GET /ai/agents */
  list(input: AiPage): Promise<OffsetList<AiAgent>> {
    return request(this.client, AI_OPERATIONS[0]!, input);
  }
  /** GET /ai/agents/:id */
  get(
    input: AiScope & { id: string },
  ): Promise<{ agent: AiAgent; versions: AiAgentVersion[] }> {
    return request(this.client, AI_OPERATIONS[1]!, input);
  }
  /** POST /ai/agents */
  create(input: AiAgentInput): Promise<AiDraftResult> {
    return request(this.client, AI_OPERATIONS[2]!, input);
  }
  /** PUT /ai/agents/:id */
  saveDraft(
    input: AiAgentInput & { id: string; expected_revision?: string },
  ): Promise<AiDraftResult> {
    return request(this.client, AI_OPERATIONS[3]!, input);
  }
  /** Publica versão e altera próximos atendimentos; confira a versão antes de executar. */
  publish(
    input: AiRevision & { id: string } & { version_id: string },
  ): Promise<{ version_id: string; number: number; channel_sync?: AiAgentChannelSync }> {
    return request(this.client, AI_OPERATIONS[4]!, input);
  }
  /** Restaura versão para edição; não ativa atendimento. */
  restore(
    input: AiScope & { id: string } & {
      version_id: string;
      expected_draft_revision?: string;
    },
  ): Promise<AiDraftResult> {
    return request(this.client, AI_OPERATIONS[5]!, input);
  }
  /** POST /ai/agents/:id/duplicate */
  duplicate(
    input: AiScope & { id: string } & { name: string },
  ): Promise<AiDraftResult> {
    return request(this.client, AI_OPERATIONS[6]!, input);
  }
  /** Ativar automático pode enviar respostas; exige intenção explícita do usuário. */
  operation(
    input: AiRevision & { id: string } & {
      mode: "automatic" | "assisted";
      paused: boolean;
    },
  ): Promise<{
    revision: string;
    paused: boolean;
    mode: "automatic" | "assisted" | (string & {});
    /** Canais que ficaram de fora ao ativar; os outros foram ligados. */
    skipped?: AiAgentSkippedChannel[];
  }> {
    return request(this.client, AI_OPERATIONS[7]!, input);
  }
  /** POST /ai/agents/:id/archive */
  archive(
    input: AiRevision & { id: string } & { archived: boolean },
  ): Promise<{ id: string; revision: string; archived: boolean }> {
    return request(this.client, AI_OPERATIONS[8]!, input);
  }
  /** Teste livre BYOK sem enviar ao WhatsApp; ferramentas simuladas. Preserve operation_key UUID em resultado incerto. */
  preview(
    input: AiScope & { id: string } & {
      version_id: string;
      operation_key: string;
      messages: { role: "user" | "assistant"; content: string }[];
    },
  ): Promise<AiExecution> {
    return request(this.client, AI_OPERATIONS[9]!, input);
  }
  /** Uso real das ferramentas contra a configuração (days 1–90, padrão 30); falha de leitura é 503. */
  capabilityUsage(
    input: AiScope & { id: string; days?: number },
  ): Promise<AiCapabilityUsage> {
    return request(this.client, named("agents", "capabilityUsage"), input);
  }
  /**
   * Diagnóstico do agente, o mesmo do painel (rascunho, ou a versão publicada
   * sem rascunho). Só lê: não faz prova de geração nem chama o provedor.
   * `ready: false` é a regra que recusa a publicação com `diagnostic_blocked`.
   */
  diagnostic(input: AiScope & { id: string }): Promise<AiAgentDiagnostic> {
    return request(this.client, named("agents", "diagnostic"), input);
  }
}
export class AiCredentialsResource {
  /** @internal Use o recurso que o `BotoZap` já monta, como `client.calendar`. */
  constructor(private readonly client: BotoZap) {}
  /** GET /ai/credentials */
  list(input: AiScope): Promise<AiCredential[]> {
    return request(this.client, AI_OPERATIONS[10]!, input);
  }
  /** GET /ai/credentials/:id */
  get(input: AiScope & { id: string }): Promise<AiCredential> {
    return request(this.client, AI_OPERATIONS[11]!, input);
  }
  /** Cria credencial própria no Vault; a resposta nunca contém a chave. Só `AI_CREDENTIAL_PROVIDERS` (openai/anthropic); os demais: 422 `provider_not_enabled`, o mesmo erro de reativar (`update` com `active: true`), trocar a chave, `revalidate` e vincular um provedor descontinuado. */
  create(
    input: AiScope & { provider: AiEnabledProvider; label: string; key: string },
  ): Promise<AiCredential> {
    return request(this.client, AI_OPERATIONS[12]!, input);
  }
  /** Rotação mantém ID; envie key sozinha ou label/active. CAS obrigatório. */
  update(
    input: AiRevision & { id: string } & (
        | { key: string; label?: never; active?: never }
        | { key?: never; label?: string; active?: boolean }
      ),
  ): Promise<AiCredential> {
    return request(this.client, AI_OPERATIONS[13]!, input);
  }
  /** POST /ai/credentials/:id/revalidate */
  revalidate(input: AiRevision & { id: string }): Promise<AiCredential> {
    return request(this.client, AI_OPERATIONS[14]!, input);
  }
  /** DELETE /ai/credentials/:id */
  remove(input: AiRevision & { id: string }): Promise<void> {
    return request(this.client, AI_OPERATIONS[15]!, input);
  }
}
export class AiProvidersResource {
  /** @internal Use o recurso que o `BotoZap` já monta, como `client.calendar`. */
  constructor(private readonly client: BotoZap) {}
  /**
   * GET /ai/providers. A lista `providers` traz só `openai` e `anthropic`;
   * `credentials` e `bindings` podem trazer, desativados, os de provedores
   * antigos. Salvar vínculo ou agente com provedor descontinuado: 422
   * `provider_not_enabled`.
   */
  get(input: AiScope): Promise<{
    providers: AiProviderInfo[];
    purposes: Record<string, string>;
    credentials: AiCredential[];
    bindings: AiBinding[];
    configurable_purposes: (AiConfigurablePurpose | (string & {}))[];
    configuration_sources: Record<
      "agent_turn" | "agent_operator" | "router",
      string
    >;
  }> {
    return request(this.client, AI_OPERATIONS[16]!, input);
  }
  /** PUT /ai/providers */
  saveBinding(
    input: AiScope &
      AiBindingTarget & {
        purpose: AiConfigurablePurpose;
        fallback?: AiBindingTarget | null;
      },
  ): Promise<AiBinding> {
    return request(this.client, AI_OPERATIONS[17]!, input);
  }
  /** DELETE /ai/providers */
  removeBinding(
    input: AiScope & { purpose: AiConfigurablePurpose },
  ): Promise<void> {
    return request(this.client, AI_OPERATIONS[18]!, input);
  }
  /** GET /ai/providers/:provider/models */
  models(
    input: AiScope & { provider: AiEnabledProvider; credential_id: string },
  ): Promise<AiProviderModel[]> {
    return request(this.client, AI_OPERATIONS[19]!, input);
  }
  /** Último snapshot do catálogo por credencial; nunca contém chaves. */
  catalog(input: AiScope): Promise<AiModelCatalogSnapshot[]> {
    return request(this.client, named("providers", "catalog"), input);
  }
  /** Consulta o catálogo com a chave própria na revisão informada. Nunca altera tarifas; 502 provider_* sem alteração. */
  syncCatalog(
    input: AiRevision & { credential_id: string },
  ): Promise<AiModelCatalogSync> {
    return request(this.client, named("providers", "syncCatalog"), input);
  }
}
export class AiExecutionsResource {
  /** @internal Use o recurso que o `BotoZap` já monta, como `client.calendar`. */
  constructor(private readonly client: BotoZap) {}
  /** GET /ai/executions */
  list(
    input: AiPage & { agent_id?: string; status?: Known<AiExecution["status"]> },
  ): Promise<OffsetList<AiExecution>> {
    return request(this.client, AI_OPERATIONS[20]!, input);
  }
  /** GET /ai/executions/:id */
  get(
    input: AiScope & { id: string } & { agent_id: string },
  ): Promise<AiExecution> {
    return request(this.client, AI_OPERATIONS[21]!, input);
  }
  /** Aprova plano imutável e pode enviar resposta; confirme conteúdo com usuário. Operador executa ações sem enviar. Ator é a chave autenticada. */
  decide(
    input: AiScope & { id: string } & {
      agent_id: string;
      decision: "approve" | "reject";
    },
  ): Promise<AiExecution> {
    return request(this.client, AI_OPERATIONS[22]!, input);
  }
}
export class AiKnowledgeResource {
  importSource(input: AiKnowledgeImport): Promise<AiKnowledgeSource> {
    return request(this.client, AI_OPERATIONS[99]!, input);
  }
  conversations(input: AiScope): Promise<AiKnowledgeConversation[]> {
    return request(this.client, AI_OPERATIONS[100]!, input);
  }
  conversationPermission(
    input: AiScope & {
      id: string;
      expected_revision: string;
      allowed: boolean;
    },
  ): Promise<{ conversation_id: string; allowed: boolean; revision: string }> {
    return request(this.client, AI_OPERATIONS[101]!, input);
  }
  conversationPreview(
    input: AiScope & { id: string },
  ): Promise<AiKnowledgePreview> {
    return request(this.client, AI_OPERATIONS[102]!, input);
  }

  /** @internal Use o recurso que o `BotoZap` já monta, como `client.calendar`. */
  constructor(private readonly client: BotoZap) {}
  /** GET /ai/knowledge */
  list(input: AiScope): Promise<AiKnowledgeSource[]> {
    return request(this.client, AI_OPERATIONS[23]!, input);
  }
  /** GET /ai/knowledge/:id */
  get(input: AiScope & { id: string }): Promise<{
    source: AiKnowledgeSource;
    text: string | null;
    file_name: string | null;
    versions: AiRecord[];
    usages: AiRecord[];
  }> {
    return request(this.client, AI_OPERATIONS[24]!, input);
  }
  /** POST /ai/knowledge */
  create(
    input: AiScope & { name: string; kind: AiSourceKind; text: string },
  ): Promise<AiKnowledgeSource> {
    return request(this.client, AI_OPERATIONS[25]!, input);
  }
  /** PATCH /ai/knowledge/:id */
  update(
    input: AiRevision & { id: string } & {
      name?: string;
      active?: boolean;
      text?: string;
    },
  ): Promise<AiKnowledgeSource> {
    return request(this.client, AI_OPERATIONS[26]!, input);
  }
  /** DELETE /ai/knowledge/:id */
  remove(input: AiRevision & { id: string }): Promise<void> {
    return request(this.client, AI_OPERATIONS[27]!, input);
  }
  /** POST /ai/knowledge/:id/reindex */
  reindex(input: AiRevision & { id: string }): Promise<AiKnowledgeSource> {
    return request(this.client, AI_OPERATIONS[28]!, input);
  }
  /** GET /ai/knowledge/:id/chunks */
  chunks(input: AiScope & { id: string }): Promise<AiKnowledgeChunk[]> {
    return request(this.client, AI_OPERATIONS[29]!, input);
  }
  /**
   * Busca nas fontes permitidas com saldo de IA ou chave própria.
   * Em 422 `insufficient_credit` ou `budget_exceeded`, corrija o saldo ou o
   * limite antes de repetir. Em 503 `embedding_unavailable`, aguarde alguns minutos.
   */
  search(
    input: AiScope & {
      source_ids: string[];
      query: string;
      top_k?: number;
      threshold?: number;
    },
  ): Promise<AiKnowledgeHit[]> {
    return request(this.client, AI_OPERATIONS[30]!, input);
  }
  /** Mesmos erros de {@link search}. Inclui motivo, melhor trecho abaixo do limiar e estado das fontes. */
  searchDiagnostics(
    input: AiScope & {
      source_ids: string[];
      query: string;
      top_k?: number;
      threshold?: number;
    },
  ): Promise<AiKnowledgeSearchDiagnostics> {
    return request(this.client, named("knowledge", "searchDiagnostics"), input);
  }
  /** Itens atuais e últimos eventos da sincronização incremental de uma fonte de produtos. */
  catalogItems(input: AiScope & { id: string }): Promise<AiCatalogItems> {
    return request(this.client, named("knowledge", "catalogItems"), input);
  }
  /** Upserts/remoções por item; event_key idempotente (replayed não reaplica). */
  syncCatalog(input: AiCatalogSyncInput): Promise<AiCatalogSyncResult> {
    return request(this.client, named("knowledge", "syncCatalog"), input);
  }
  /** Fontes citadas nas respostas da IA (uso interno). Exatamente um filtro. */
  citations(
    input: AiScope &
      (
        | { execution_id: string; conversation_id?: never }
        | { conversation_id: string; execution_id?: never }
      ),
  ): Promise<AiExecutionCitations[]> {
    return request(this.client, named("knowledge", "citations"), input);
  }
  /** Prontidão das fontes, skills e etapas escolhidas para um agente; não altera nada. */
  coverage(
    input: AiScope & {
      knowledge_source_ids?: string[];
      skill_ids?: string[];
      allowed_stage_ids?: string[];
      tool_ids?: (AiToolId | (string & {}))[];
    },
  ): Promise<AiAgentCoverage> {
    return request(this.client, named("knowledge", "coverage"), input);
  }
  /** Upload de documento de até 20 MiB para indexação BYOK (direto ao armazenamento). */
  upload(
    input: AiScope & {
      name: string;
      file: Blob;
      file_name: string;
      onUploadPrepared?: AiUploadReceiptCallback;
    },
  ): Promise<AiKnowledgeSource> {
    return request(this.client, AI_OPERATIONS[31]!, input);
  }
}
export class AiMemoryResource {
  checkpoints(
    input: AiScope & { agent_id?: string; conversation_id?: string },
  ): Promise<AiConversationCheckpoint[]> {
    return request(this.client, AI_OPERATIONS[105]!, input);
  }

  /** @internal Use o recurso que o `BotoZap` já monta, como `client.calendar`. */
  constructor(private readonly client: BotoZap) {}
  /** GET /ai/memory */
  get(input: AiScope): Promise<AiMemory> {
    return request(this.client, AI_OPERATIONS[32]!, input);
  }
  /** Publica nova memória de negócio versionada. */
  publish(input: AiRevision & { content: string }): Promise<AiMemory> {
    return request(this.client, AI_OPERATIONS[33]!, input);
  }
  /** PATCH /ai/memory */
  setEnabled(input: AiRevision & { enabled: boolean }): Promise<AiMemory> {
    return request(this.client, AI_OPERATIONS[34]!, input);
  }
  /** GET /ai/memory/versions */
  versions(
    input: AiScope,
  ): Promise<
    { id: string; revision: string; content: string; created_at: string }[]
  > {
    return request(this.client, AI_OPERATIONS[35]!, input);
  }
  /** GET /ai/memory/entries */
  entries(
    input: AiScope & {
      status?: "active" | "pending" | "archived";
      contact_id?: string;
    },
  ): Promise<AiMemoryEntry[]> {
    return request(this.client, AI_OPERATIONS[36]!, input);
  }
  /** POST /ai/memory/entries */
  createEntry(
    input: AiScope & { title: string; body: string; contact_id?: string },
  ): Promise<AiMemoryEntry> {
    return request(this.client, AI_OPERATIONS[37]!, input);
  }
  /** PATCH /ai/memory/entries/:id */
  updateEntry(
    input: AiRevision & { id: string } & { title: string; body: string },
  ): Promise<AiMemoryEntry> {
    return request(this.client, AI_OPERATIONS[38]!, input);
  }
  /** DELETE /ai/memory/entries/:id */
  archiveEntry(input: AiRevision & { id: string }): Promise<AiMemoryEntry> {
    return request(this.client, AI_OPERATIONS[39]!, input);
  }
  /** Aprova memória pendente após revisão explícita; ator é chave autenticada de owner/admin atual. */
  approveEntry(input: AiRevision & { id: string }): Promise<AiMemoryEntry> {
    return request(this.client, AI_OPERATIONS[40]!, input);
  }
  /** Devolve memória arquivada ao contexto; é nova aprovação de owner/admin. */
  reactivateEntry(input: AiRevision & { id: string }): Promise<AiMemoryEntry> {
    return request(this.client, named("memory", "reactivateEntry"), input);
  }
  /** Auditoria das transições da entrada (até 50, mais recentes primeiro). */
  entryEvents(input: AiScope & { id: string }): Promise<AiMemoryEntryEvent[]> {
    return request(this.client, named("memory", "entryEvents"), input);
  }
}
export class AiSkillsResource {
  catalog(input: AiScope): Promise<AiPlatformSkill[]> {
    return request(this.client, AI_OPERATIONS[103]!, input);
  }
  install(
    input: AiScope & { slug: string; version_id: string },
  ): Promise<AiSkill> {
    return request(this.client, AI_OPERATIONS[104]!, input);
  }

  /** @internal Use o recurso que o `BotoZap` já monta, como `client.calendar`. */
  constructor(private readonly client: BotoZap) {}
  /** GET /ai/skills */
  list(input: AiScope): Promise<AiSkill[]> {
    return request(this.client, AI_OPERATIONS[41]!, input);
  }
  /** GET /ai/skills/:id */
  get(input: AiScope & { id: string }): Promise<{
    skill: AiSkill;
    versions: AiSkillVersion[];
    usages: AiRecord[];
  }> {
    return request(this.client, AI_OPERATIONS[42]!, input);
  }
  /** POST /ai/skills */
  create(input: AiScope & AiSkillInput): Promise<AiSkill> {
    return request(this.client, AI_OPERATIONS[43]!, input);
  }
  /** PATCH /ai/skills/:id */
  update(input: AiRevision & { id: string } & AiSkillInput): Promise<AiSkill> {
    return request(this.client, AI_OPERATIONS[44]!, input);
  }
  /** DELETE /ai/skills/:id */
  remove(input: AiRevision & { id: string }): Promise<void> {
    return request(this.client, AI_OPERATIONS[45]!, input);
  }
  /** GET /ai/skills/:id/versions */
  versions(input: AiScope & { id: string }): Promise<AiSkillVersion[]> {
    return request(this.client, AI_OPERATIONS[46]!, input);
  }
  /** GET /ai/skills/:id/references */
  reference(
    input: AiScope & { id: string } & { version_id: string; path: string },
  ): Promise<{ content: string }> {
    return request(this.client, AI_OPERATIONS[47]!, input);
  }
  /** Importa pacote ZIP até 5 MiB; substituir exige id e expected_revision juntos. */
  importZip(
    input: AiScope & {
      id?: string;
      expected_revision?: string;
      file: Blob;
      file_name: string;
      onUploadPrepared?: AiUploadReceiptCallback;
    },
  ): Promise<AiSkill> {
    return request(this.client, AI_OPERATIONS[48]!, input);
  }
  /** Quase acionamentos por palavra de sondagem, para curadoria humana. */
  nearMisses(
    input: AiScope & { status?: Known<AiSkillNearMiss["status"]>; skill_id?: string },
  ): Promise<AiSkillNearMiss[]> {
    return request(this.client, named("skills", "nearMisses"), input);
  }
  /** accept cria nova versão da skill (CAS em skill_revision); ignore encerra. */
  decideNearMiss(
    input: AiRevision & { id: string } & (
        | { decision: "accept"; phrase: string; skill_revision: string }
        | { decision: "ignore"; phrase?: never; skill_revision?: never }
      ),
  ): Promise<{ near_miss: AiSkillNearMiss; skill: AiSkill | null }> {
    return request(this.client, named("skills", "decideNearMiss"), input);
  }
  /** Skills da plataforma e se o Cliente as substitui. */
  composition(input: AiScope): Promise<AiPlatformSkillComposition[]> {
    return request(this.client, named("skills", "composition"), input);
  }
}
export class AiFollowupFlowsResource {
  /** @internal Use o recurso que o `BotoZap` já monta, como `client.calendar`. */
  constructor(private readonly client: BotoZap) {}
  /** GET /ai/followup-flows */
  list(input: AiScope): Promise<AiFlow[]> {
    return request(this.client, AI_OPERATIONS[49]!, input);
  }
  /** GET /ai/followup-flows/:id */
  get(input: AiScope & { id: string }): Promise<AiFlow> {
    return request(this.client, AI_OPERATIONS[50]!, input);
  }
  /** POST /ai/followup-flows */
  create(input: AiFlowInput): Promise<AiFlow> {
    return request(this.client, AI_OPERATIONS[51]!, input);
  }
  /** PUT /ai/followup-flows/:id */
  update(
    input: AiFlowInput & { id: string; expected_revision: string },
  ): Promise<AiFlow> {
    return request(this.client, AI_OPERATIONS[52]!, input);
  }
  /** PATCH /ai/followup-flows/:id */
  control(
    input: AiRevision & { id: string } & {
      status: "active" | "paused" | "archived";
    },
  ): Promise<AiFlow> {
    return request(this.client, AI_OPERATIONS[53]!, input);
  }
  /** Publica grafo validado; mensagens futuras respeitam consentimento, janelas e aprovação assistida. */
  publish(input: AiRevision & { id: string }): Promise<AiFlow> {
    return request(this.client, AI_OPERATIONS[54]!, input);
  }
  /** GET /ai/followup-flows/:id/versions */
  versions(input: AiScope & { id: string }): Promise<AiFlowVersion[]> {
    return request(this.client, AI_OPERATIONS[55]!, input);
  }
  /** Restaura e publica uma nova versão atomicamente; confirme substituição do rascunho. */
  rollback(
    input: AiRevision & { id: string } & { version_id: string },
  ): Promise<AiFlow> {
    return request(this.client, AI_OPERATIONS[56]!, input);
  }
  /** GET /ai/followup-flows/from-model */
  models(input: Record<string, never> = {}): Promise<AiRecord[]> {
    return request(this.client, AI_OPERATIONS[57]!, input);
  }
  /** POST /ai/followup-flows/from-model */
  installModel(
    input: AiScope & { model_id: string; name?: string; stage_id?: string },
  ): Promise<AiFlow> {
    return request(this.client, AI_OPERATIONS[58]!, input);
  }
}
export class AiFollowupsResource {
  /** @internal Use o recurso que o `BotoZap` já monta, como `client.calendar`. */
  constructor(private readonly client: BotoZap) {}
  /** GET /ai/followups/enrollments */
  list(
    input: AiScope & {
      flow_id?: string;
      contact_id?: string;
      status?: string;
      limit?: number;
    },
  ): Promise<AiEnrollment[]> {
    return request(this.client, AI_OPERATIONS[59]!, input);
  }
  /** GET /ai/followups/enrollments/:id */
  get(input: AiScope & { id: string }): Promise<{
    enrollment: AiEnrollment;
    events: AiFollowupEvent[];
    effects: AiFollowupEffect[];
  }> {
    return request(this.client, AI_OPERATIONS[60]!, input);
  }
  /** Inicia acompanhamento que pode enviar mensagens; preserve operation_key UUID. */
  enroll(
    input: AiScope & {
      flow_id: string;
      contact_id: string;
      conversation_id: string;
      operation_key: string;
      agent_id?: string;
      appointment_id?: string;
    },
  ): Promise<AiEnrollment> {
    return request(this.client, AI_OPERATIONS[61]!, input);
  }
  /** POST /ai/followups/enrollments/:id/control */
  control(
    input: AiRevision & { id: string } & {
      action: "pause" | "resume" | "postpone" | "skip" | "cancel";
      due_at?: string;
      branch_id?: string;
      note?: string;
    },
  ): Promise<AiEnrollment> {
    return request(this.client, AI_OPERATIONS[62]!, input);
  }
  /** Aprova/rejeita mensagem imutável após revisão. Não aceita texto substituto nem actor_id. */
  decideEffect(
    input: AiScope & { id: string } & { approve: boolean },
  ): Promise<AiRecord> {
    return request(this.client, AI_OPERATIONS[63]!, input);
  }
  /** Concilia resultado incerto com evidência. Sem dispatch só cancelled; sent exige wamid. Nunca reenvia unknown. */
  resolveEffect(
    input: AiScope & { id: string } & {
      outcome: "sent" | "rejected" | "cancelled";
      note: string;
      wamid?: string;
    },
  ): Promise<{ resolved: true }> {
    return request(this.client, AI_OPERATIONS[64]!, input);
  }
  /** Fila unificada (inscrições e retornos avulsos) por cursor. */
  queue(
    input: AiScope &
      AiFollowupQueueFilters & {
        kind?: "enrollment" | "promise";
        flow_id?: string;
      },
  ): Promise<AiFollowupQueuePage> {
    return request(this.client, named("followups", "queue"), input);
  }
  /** Retornos avulsos por cursor. */
  promises(
    input: AiScope & AiFollowupQueueFilters,
  ): Promise<AiFollowupQueuePage> {
    return request(this.client, named("followups", "promises"), input);
  }
  /** Marca retorno que reabre a conversa pelo agente; preserve operation_key UUID para repetir. */
  schedulePromise(
    input: AiScope & {
      contact_id: string;
      conversation_id: string;
      agent_id: string;
      operation_key: string;
      reason: string;
      promise: string;
      context_snapshot?: string;
      promised_at: string;
      outside_window?: "alert" | "template";
      template_id?: string;
      template_variables?: Record<string, string>;
    },
  ): Promise<AiFollowupPromise> {
    return request(this.client, named("followups", "schedulePromise"), input);
  }
  getPromise(input: AiScope & { id: string }): Promise<AiFollowupPromiseDetail> {
    return request(this.client, named("followups", "getPromise"), input);
  }
  /** Desmarca retorno não disparado; 409 quando já disparado ou cancelado. */
  cancelPromise(
    input: AiScope & { id: string; reason?: string },
  ): Promise<AiFollowupPromise> {
    return request(this.client, named("followups", "cancelPromise"), input);
  }
  /** Concilia template com resultado incerto; nunca reenvia. */
  resolvePromise(
    input: AiScope & {
      id: string;
      outcome: "sent" | "rejected";
      note: string;
      wamid?: string;
    },
  ): Promise<{ ok: boolean; status?: string; code?: string }> {
    return request(this.client, named("followups", "resolvePromise"), input);
  }
}
export class AiRoutersResource {
  /** @internal Use o recurso que o `BotoZap` já monta, como `client.calendar`. */
  constructor(private readonly client: BotoZap) {}
  /** GET /ai/routers */
  list(input: AiScope): Promise<AiRouter[]> {
    return request(this.client, AI_OPERATIONS[65]!, input);
  }
  /** GET /ai/routers/:id */
  get(input: AiScope & { id: string }): Promise<AiRouter> {
    return request(this.client, AI_OPERATIONS[66]!, input);
  }
  /** POST /ai/routers */
  create(input: AiScope & { config: AiRouterConfig }): Promise<AiRouter> {
    return request(this.client, AI_OPERATIONS[67]!, input);
  }
  /** Edição de roteador ativo aplica imediatamente e invalida classificações da revisão anterior. */
  update(
    input: AiRevision & { id: string } & { config: AiRouterConfig },
  ): Promise<AiRouter> {
    return request(this.client, AI_OPERATIONS[68]!, input);
  }
  /** Desativa e arquiva preservando histórico; não ativa outro responsável. */
  archive(input: AiRevision & { id: string }): Promise<{ archived: true }> {
    return request(this.client, AI_OPERATIONS[69]!, input);
  }
  /** Tomar canal exige confirmação explícita, replace_current e CAS expected_owner_agent_id; não substitui outro roteador. */
  operation(
    input: AiRevision & { id: string } & {
      active: boolean;
      replace_current?: boolean;
      expected_owner_agent_id?: string | null;
    },
  ): Promise<AiRouter> {
    return request(this.client, AI_OPERATIONS[70]!, input);
  }
  /** Classifica sem encaminhar nem enviar. Preserve o UUID da tentativa. */
  test(
    input: AiScope & { id: string } & {
      text: string;
      request_key: string;
      sticky_agent_id?: string | null;
      sticky_intent?: string | null;
      /** Última mensagem enviada ao contato, que o classificador lê como contexto. */
      last_sent_message?: string | null;
    },
  ): Promise<AiRouterTest> {
    return request(this.client, AI_OPERATIONS[71]!, input);
  }
  /** Ativa membro sem criar vínculo direto com canal. */
  activateMember(
    input: AiScope & {
      id: string;
      agent_id: string;
      mode: "automatic" | "assisted";
      /** Revisão atual do agente membro (a API recusa `expected_revision` aqui). */
      expected_agent_revision: string;
    },
  ): Promise<AiRecord> {
    return request(this.client, AI_OPERATIONS[72]!, input);
  }
}
export class AiCasesResource {
  reply(input: AiCaseReplyInput): Promise<AiCaseReply> {
    return request(this.client, AI_OPERATIONS[96]!, input);
  }
  consult(
    input: AiScope & { id: string; operation_key: string; question: string },
  ): Promise<AiCaseChat> {
    return request(this.client, AI_OPERATIONS[97]!, input);
  }
  chatHistory(input: AiPage & { id: string }): Promise<OffsetList<AiCaseChat>> {
    return request(this.client, AI_OPERATIONS[98]!, input);
  }

  /** @internal Use o recurso que o `BotoZap` já monta, como `client.calendar`. */
  constructor(private readonly client: BotoZap) {}
  /** GET /ai/cases */
  list(
    input: AiPage & {
      status?: Known<AiCase["status"]>;
      kind?: AiCaseKind;
      source?: AiCaseSource;
    },
  ): Promise<OffsetList<AiCase>> {
    return request(this.client, AI_OPERATIONS[73]!, input);
  }
  /** Linha do tempo tipada, da mais antiga para a mais recente. */
  events(input: AiPage & { id: string }): Promise<OffsetList<AiCaseEvent>> {
    return request(this.client, named("cases", "events"), input);
  }
  /** GET /ai/cases/:id */
  get(input: AiScope & { id: string }): Promise<AiCase> {
    return request(this.client, AI_OPERATIONS[74]!, input);
  }
  /** GET /ai/cases/:id/messages */
  messages(input: AiPage & { id: string }): Promise<
    OffsetList<{
      id: string;
      author_user_id: string | null;
      author_agent_id: string | null;
      body: string;
      created_at: string;
    }>
  > {
    return request(this.client, AI_OPERATIONS[75]!, input);
  }
  /** Atualiza caso; resume_agent pode retomar automação e exige intenção explícita. */
  update(
    input: AiScope & { id: string } & {
      expected_revision: number;
      status?: Known<AiCase["status"]>;
      assigned_user_id?: string | null;
      message?: string;
      resume_agent?: boolean;
    },
  ): Promise<AiCase> {
    return request(this.client, AI_OPERATIONS[76]!, input);
  }
}
export class AiAlertsResource {
  /** @internal Use o recurso que o `BotoZap` já monta, como `client.calendar`. */
  constructor(private readonly client: BotoZap) {}
  /** GET /ai/alerts */
  list(
    input: AiPage & {
      status?: Known<AiAlert["status"]>;
      kind?: string;
      severity?: Known<AiAlert["severity"]>;
    },
  ): Promise<OffsetList<AiAlertListItem>> {
    return request(this.client, AI_OPERATIONS[77]!, input);
  }
  /** Resolve em lote apenas alertas criados até created_before (até 500 por chamada). */
  resolveBulk(
    input: AiScope & { created_before: string; filters?: AiAlertBulkFilters },
  ): Promise<{ resolved_count: number; remaining: number }> {
    return request(this.client, named("alerts", "resolveBulk"), input);
  }
  /** PATCH /ai/alerts/:id */
  update(
    input: AiScope & { id: string } & {
      expected_revision: number;
      status: Known<AiAlert["status"]>;
    },
  ): Promise<AiAlert> {
    return request(this.client, AI_OPERATIONS[78]!, input);
  }
}
export class AiNoticesResource {
  /** @internal Use o recurso que o `BotoZap` já monta, como `client.calendar`. */
  constructor(private readonly client: BotoZap) {}
  /** GET /ai/notices */
  get(input: AiScope): Promise<AiNoticeSettings> {
    return request(this.client, AI_OPERATIONS[79]!, input);
  }
  /** PATCH /ai/notices */
  update(
    input: AiScope &
      Omit<
        AiNoticeSettings,
        "revision" | "consent_confirmed_at" | "updated_at"
      > & { consent_confirmed: boolean; expected_revision: number },
  ): Promise<AiNoticeSettings> {
    return request(this.client, AI_OPERATIONS[80]!, input);
  }
  /** GET /ai/notices/options */
  options(input: AiScope): Promise<AiRecord> {
    return request(this.client, AI_OPERATIONS[81]!, input);
  }
  /** GET /ai/notices/jobs */
  jobs(input: AiPage): Promise<OffsetList<AiNoticeJob>> {
    return request(this.client, AI_OPERATIONS[82]!, input);
  }
  /** Envia template real ao destinatário autorizado. Exige confirmação explícita e confirm_send:true. */
  test(
    input: AiScope & { operation_key: string; confirm_send: true },
  ): Promise<{ id: string }> {
    return request(this.client, AI_OPERATIONS[83]!, input);
  }
  /** Reenfileira apenas falha confirmada; unknown não admite retry. */
  retry(input: AiScope & { id: string }): Promise<{ queued: true }> {
    return request(this.client, AI_OPERATIONS[84]!, input);
  }
  /** Checagens de destino, canal, conexão e template; não envia mensagem. */
  diagnostics(input: AiScope): Promise<AiNoticeCheck[]> {
    return request(this.client, named("notices", "diagnostics"), input);
  }
  /** Efeito dos avisos no tempo de resposta (days 1–90, padrão 30). */
  effect(input: AiScope & { days?: number }): Promise<AiNoticeEffect> {
    return request(this.client, named("notices", "effect"), input);
  }
}
export class AiProposalsResource {
  /** @internal Use o recurso que o `BotoZap` já monta, como `client.calendar`. */
  constructor(private readonly client: BotoZap) {}
  /** GET /ai/proposals */
  list(
    input: AiPage & { agent_id?: string; status?: Known<AiProposal["status"]> },
  ): Promise<OffsetList<AiProposal>> {
    return request(this.client, AI_OPERATIONS[85]!, input);
  }
  /** Aplicar playbook publica NOVA versão atomicamente; memória entra na base. Revise conteúdo e evidência, obtenha confirmação antes de aplicar. */
  decide(
    input: AiScope & { id: string } & {
      expected_revision: number;
      decision: "apply" | "reject";
      reason?: string;
    },
  ): Promise<AiProposal> {
    return request(this.client, AI_OPERATIONS[86]!, input);
  }
  /** Analisa execuções via BYOK e gera propostas pendentes, sem aprovação automática. */
  analyze(
    input: AiScope & { agent_id: string; limit?: number },
  ): Promise<AiRecord> {
    return request(this.client, AI_OPERATIONS[87]!, input);
  }
  /** GET /ai/proposals/settings */
  settings(input: AiScope): Promise<{ enabled: boolean; revision: number }> {
    return request(this.client, AI_OPERATIONS[88]!, input);
  }
  /** PATCH /ai/proposals/settings */
  saveSettings(
    input: AiScope & { enabled: boolean; expected_revision: number },
  ): Promise<{ enabled: boolean; revision: number }> {
    return request(this.client, AI_OPERATIONS[89]!, input);
  }
}
export class AiUsageResource {
  /** @internal Use o recurso que o `BotoZap` já monta, como `client.calendar`. */
  constructor(private readonly client: BotoZap) {}
  /** Medições e estimativas de consumo. Para o teto do Cliente, use budget. */
  get(
    input: AiScope & {
      from?: string;
      to?: string;
      agent_id?: string;
      purpose?: AiPurpose;
    },
  ): Promise<AiRecord> {
    return request(this.client, AI_OPERATIONS[90]!, input);
  }
  /** GET /ai/usage/budget */
  budget(input: AiScope): Promise<AiBudget> {
    return request(this.client, AI_OPERATIONS[91]!, input);
  }
  /** PATCH /ai/usage/budget. Para ler os gastos e as reservas, use budget. */
  saveBudget(input: AiBudgetInput): Promise<Omit<AiBudget, "spent_brl" | "reserved_brl">> {
    return request(this.client, AI_OPERATIONS[92]!, input);
  }
  /** GET /ai/usage/rates */
  rates(input: AiScope): Promise<AiRate[]> {
    return request(this.client, AI_OPERATIONS[93]!, input);
  }
  /** PUT /ai/usage/rates */
  saveRate(input: AiRateInput): Promise<AiRate> {
    return request(this.client, AI_OPERATIONS[94]!, input);
  }
  /** Aplica tarifa própria a medições sem preço; não gera cobrança BotoZap. Exige confirmação. */
  reprice(
    input: AiScope & {
      provider: AiEnabledProvider;
      model: string;
      expected_revision: number;
      confirm: true;
    },
  ): Promise<{ updated: number }> {
    return request(this.client, AI_OPERATIONS[95]!, input);
  }
}
export class AiUploadsResource {
  /** @internal Use o recurso que o `BotoZap` já monta, como `client.calendar`. */
  constructor(private readonly client: BotoZap) {}
  prepare(input: AiArtifactUploadInput): Promise<AiPreparedUpload> {
    return request(this.client, AI_OPERATIONS[106]!, input);
  }
  complete(
    input: AiScope & { id: string },
  ): Promise<AiKnowledgeSource | AiSkill | AiAgentFile> {
    return request(this.client, AI_OPERATIONS[107]!, input);
  }
}
export class AiCommercialProposalsResource {
  /** @internal Use o recurso que o `BotoZap` já monta, como `client.calendar`. */
  constructor(private readonly client: BotoZap) {}
  /** Propostas de próxima ação; status decided reúne approved e dismissed. */
  list(
    input: AiPage & {
      status?: Known<AiCommercialProposal["status"] | "decided">;
      opportunity_id?: string;
    },
  ): Promise<OffsetList<AiCommercialProposal>> {
    return request(this.client, named("commercialProposals", "list"), input);
  }
  /** Enfileira geração BYOK; reuse request_key ao repetir. Não altera o CRM. */
  request(
    input: AiScope & { opportunity_id: string; request_key: string },
  ): Promise<AiCommercialRequest> {
    return request(this.client, named("commercialProposals", "request"), input);
  }
  /** approve aplica o efeito no CRM; seq é o lock (409 proposal_changed). Repetição devolve replayed. */
  decide(
    input: AiScope & {
      id: string;
      decision: "approve" | "dismiss";
      seq: number;
      note?: string;
      apply_effect?: boolean;
    },
  ): Promise<AiCommercialDecision> {
    return request(this.client, named("commercialProposals", "decide"), input);
  }
  /** Últimas 50 gerações. */
  jobs(input: AiScope): Promise<AiCommercialJob[]> {
    return request(this.client, named("commercialProposals", "jobs"), input);
  }
  settings(input: AiScope): Promise<AiCommercialSettings> {
    return request(this.client, named("commercialProposals", "settings"), input);
  }
  saveSettings(
    input: AiScope & { enabled: boolean; expected_revision: number },
  ): Promise<AiCommercialSettings & { updated_at: string }> {
    return request(
      this.client,
      named("commercialProposals", "saveSettings"),
      input,
    );
  }
}
export class AiEligibilityResource {
  /** @internal Use o recurso que o `BotoZap` já monta, como `client.calendar`. */
  constructor(private readonly client: BotoZap) {}
  /** Configurações e gate de cada canal. */
  get(input: AiScope): Promise<AiEligibilityOverview> {
    return request(this.client, named("eligibility", "get"), input);
  }
  /** assignment_blocks_ai omitido preserva; false reduz a proteção. */
  saveSettings(
    input: AiRevision & {
      authorization_ttl_days: number;
      authorize_broadcast_replies: boolean;
      authorize_automation_replies: boolean;
      assignment_blocks_ai?: boolean;
    },
  ): Promise<AiEligibilitySettings> {
    return request(this.client, named("eligibility", "saveSettings"), input);
  }
  channel(input: AiScope & { id: string }): Promise<AiChannelGate> {
    return request(this.client, named("eligibility", "channel"), input);
  }
  /** Substitui modo e lista inteira (CAS). Abrir para todos exige confirm_open_to_all: true após confirmação do usuário. */
  saveChannel(
    input: AiRevision & {
      id: string;
      mode: AiGateMode;
      test_phone_numbers: string[];
      confirm_open_to_all?: boolean;
    },
  ): Promise<AiChannelGate> {
    return request(this.client, named("eligibility", "saveChannel"), input);
  }
  authorizations(
    input: AiScope & {
      channel_account_id?: string;
      status?: "active" | "all";
      limit?: number;
    },
  ): Promise<AiContactAuthorization[]> {
    return request(this.client, named("eligibility", "authorizations"), input);
  }
  /** Revoga já; resposta ainda não admitida para envio não sai. */
  revokeAuthorization(input: AiScope & { id: string }): Promise<void> {
    return request(
      this.client,
      named("eligibility", "revokeAuthorization"),
      input,
    );
  }
}
export class AiInferencesResource {
  /** @internal Use o recurso que o `BotoZap` já monta, como `client.calendar`. */
  constructor(private readonly client: BotoZap) {}
  /** Chamadas de modelo do ledger BYOK; meta.summary agrega falhas e pontos do período. */
  list(
    input: AiPage & {
      from?: string;
      to?: string;
      purpose?: AiPurpose;
      point?: string;
      outcome?: AiInferenceOutcome;
      agent_id?: string;
    },
  ): Promise<{
    data: AiInference[];
    meta: OffsetMeta & { summary: AiInferenceSummary };
  }> {
    return request(this.client, named("inferences", "list"), input);
  }
}
export class AiOperatorResource {
  /** @internal Use o recurso que o `BotoZap` já monta, como `client.calendar`. */
  constructor(private readonly client: BotoZap) {}
  /** Promessas por agente (days 1–90, padrão 30). */
  metrics(
    input: AiScope & { agent_id?: string; days?: number },
  ): Promise<AiOperatorMetrics> {
    return request(this.client, named("operator", "metrics"), input);
  }
  /** Somente leitura; correções são feitas por uma pessoa no painel. */
  promises(
    input: AiScope & {
      agent_id?: string;
      status?: Known<AiTurnPromise["status"]>;
      limit?: number;
    },
  ): Promise<AiTurnPromise[]> {
    return request(this.client, named("operator", "promises"), input);
  }
}
export class AiEvolutionResource {
  /** @internal Use o recurso que o `BotoZap` já monta, como `client.calendar`. */
  constructor(private readonly client: BotoZap) {}
  /** Cada fonte volta com status próprio; falha nunca vira zero. */
  get(
    input: AiScope & { days?: 7 | 30 | 90; agent_id?: string },
  ): Promise<AiEvolution> {
    return request(this.client, named("evolution", "get"), input);
  }
}
export class AiStyleAdjustmentsResource {
  /** @internal Use o recurso que o `BotoZap` já monta, como `client.calendar`. */
  constructor(private readonly client: BotoZap) {}
  list(input: AiScope): Promise<{ adjustments: AiStyleAdjustment[] }> {
    return request(this.client, named("styleAdjustments", "list"), input);
  }
  /** CAS por item: expected_revision é a revisão lida ("0" quando nunca salvo). */
  save(
    input: AiRevision & { adjustment: AiStyleAdjustmentId; enabled: boolean },
  ): Promise<AiStyleAdjustment> {
    return request(this.client, named("styleAdjustments", "save"), input);
  }
}
/** Biblioteca de fotos, vídeos e PDFs que o agente manda na conversa (#1447). */
export class AiFilesResource {
  /** @internal Use o recurso que o `BotoZap` já monta, como `client.calendar`. */
  constructor(private readonly client: BotoZap) {}
  /** GET /ai/files — os escolhidos um a um; com `lookup: true` e `q`, a busca nos achados pelo nome, como o agente acha. */
  list(input: AiScope | (AiScope & AiAgentFileLookupQuery)): Promise<AiAgentFile[]> {
    return request(this.client, named("files", "list"), input);
  }
  /** GET /ai/files/:id — com quem usa e o link curto de prévia. */
  get(input: AiScope & { id: string }): Promise<AiAgentFileDetail> {
    return request(this.client, named("files", "get"), input);
  }
  /** PATCH /ai/files/:id — vale na hora para os agentes publicados que usam o arquivo. */
  update(input: AiRevision & { id: string } & AiAgentFilePatch): Promise<AiAgentFile> {
    return request(this.client, named("files", "update"), input);
  }
  /** DELETE /ai/files/:id — 409 in_use se o arquivo está numa versão publicada. */
  remove(input: AiRevision & { id: string }): Promise<void> {
    return request(this.client, named("files", "remove"), input);
  }
  /**
   * Sobe foto (JPG/PNG), vídeo (MP4/MOV) ou PDF de até 25 MiB pelo upload direto (prepare, PUT na URL
   * assinada, complete). Repetir com os mesmos bytes e dados reaproveita o envio. Vídeo do iPhone e foto
   * grande voltam `processing` e ficam `ready` depois da conversão. Com `lookup: true`, sobe como arquivo achado
   * pelo nome (até 5.000 por cliente; nome repetido recusa com 409 `file_name_taken`).
   */
  async upload(input: AiScope & { file: Blob; file_name: string; name: string; description: string; caption?: string | null; lookup?: boolean; onUploadPrepared?: AiUploadReceiptCallback }): Promise<AiAgentFile> {
    if (!(input.file instanceof Blob) || !input.file.size || input.file.size > 25 * 1024 * 1024) throw invalidRequest("Arquivo vazio ou maior que 25 MiB.");
    return uploadArtifact<AiAgentFile>(this.client, { ...input, kind: "file" });
  }
}
/**
 * A voz das respostas (#2101): a chave da conta ElevenLabs do Cliente, o modelo e a última validação.
 * A ElevenLabs cobra o uso direto na conta dela. A chave nunca volta; gravar e remover não passam pelo OAuth.
 */
export class AiVoiceResource {
  /** @internal Use o recurso que o `BotoZap` já monta, como `client.ai.voice`. */
  constructor(private readonly client: BotoZap) {}
  /** GET /ai/voice — `null` quando nunca configurada. */
  get(input: AiScope): Promise<AiVoiceSettings | null> {
    return request(this.client, named("voice", "get"), input);
  }
  /** PUT /ai/voice — grava ou troca a chave e valida na hora; confira `validation_status`. */
  saveKey(input: AiScope & { key: string }): Promise<AiVoiceSettings> {
    return request(this.client, named("voice", "saveKey"), input);
  }
  /** PATCH /ai/voice — troca o modelo da voz. */
  setModel(input: AiScope & { model: AiVoiceModel }): Promise<AiVoiceSettings> {
    return request(this.client, named("voice", "setModel"), input);
  }
  /** POST /ai/voice/revalidate — valida de novo a chave guardada. */
  revalidate(input: AiScope): Promise<AiVoiceSettings> {
    return request(this.client, named("voice", "revalidate"), input);
  }
  /** DELETE /ai/voice — apaga a configuração e a chave guardada. */
  remove(input: AiScope): Promise<void> {
    return request(this.client, named("voice", "remove"), input);
  }
  /** GET /ai/voice/voices — as vozes da conta ElevenLabs do Cliente. */
  voices(input: AiScope): Promise<AiVoice[]> {
    return request(this.client, named("voice", "voices"), input);
  }
}
export class Ai {
  readonly credit: AiCreditResource;
  readonly uploads: AiUploadsResource;
  readonly voice: AiVoiceResource;
  readonly files: AiFilesResource;
  readonly agents: AiAgentsResource;
  readonly credentials: AiCredentialsResource;
  readonly providers: AiProvidersResource;
  readonly executions: AiExecutionsResource;
  readonly knowledge: AiKnowledgeResource;
  readonly memory: AiMemoryResource;
  readonly skills: AiSkillsResource;
  readonly followupFlows: AiFollowupFlowsResource;
  readonly followups: AiFollowupsResource;
  readonly routers: AiRoutersResource;
  readonly cases: AiCasesResource;
  readonly alerts: AiAlertsResource;
  readonly notices: AiNoticesResource;
  readonly proposals: AiProposalsResource;
  readonly usage: AiUsageResource;
  readonly commercialProposals: AiCommercialProposalsResource;
  readonly eligibility: AiEligibilityResource;
  readonly inferences: AiInferencesResource;
  readonly operator: AiOperatorResource;
  readonly evolution: AiEvolutionResource;
  readonly styleAdjustments: AiStyleAdjustmentsResource;
  /** @internal Use o recurso que o `BotoZap` já monta, como `client.calendar`. */
  constructor(private readonly client: BotoZap) {
    this.credit = new AiCreditResource(client);
    this.uploads = new AiUploadsResource(client);
    this.voice = new AiVoiceResource(client);
    this.files = new AiFilesResource(client);
    this.agents = new AiAgentsResource(client);
    this.credentials = new AiCredentialsResource(client);
    this.providers = new AiProvidersResource(client);
    this.executions = new AiExecutionsResource(client);
    this.knowledge = new AiKnowledgeResource(client);
    this.memory = new AiMemoryResource(client);
    this.skills = new AiSkillsResource(client);
    this.followupFlows = new AiFollowupFlowsResource(client);
    this.followups = new AiFollowupsResource(client);
    this.routers = new AiRoutersResource(client);
    this.cases = new AiCasesResource(client);
    this.alerts = new AiAlertsResource(client);
    this.notices = new AiNoticesResource(client);
    this.proposals = new AiProposalsResource(client);
    this.usage = new AiUsageResource(client);
    this.commercialProposals = new AiCommercialProposalsResource(client);
    this.eligibility = new AiEligibilityResource(client);
    this.inferences = new AiInferencesResource(client);
    this.operator = new AiOperatorResource(client);
    this.evolution = new AiEvolutionResource(client);
    this.styleAdjustments = new AiStyleAdjustmentsResource(client);
  }
  /** Executes only a declared operation. Prefer typed module methods in application code. */
  async invoke(
    group: string,
    name: string,
    input: Record<string, unknown>,
  ): Promise<unknown> {
    const op = AI_OPERATIONS.find((o) => o.group === group && o.name === name);
    if (!op) throw invalidRequest(`Operação IA desconhecida: ${group}.${name}.`);
    return request(this.client, op, input);
  }
}

/** Grupo de `client.ai` que tem métodos: `"agents"`, `"cases"`, `"knowledge"`… */
export type AiResourceName = {
  [K in keyof Ai]: Ai[K] extends (...args: never) => unknown ? never : K;
}[keyof Ai];

/** Método do grupo `G` de `client.ai`: `AiMethodName<"agents">` inclui `"get"` e `"publish"`. */
export type AiMethodName<G extends AiResourceName> = {
  [K in keyof Ai[G]]: Ai[G][K] extends (...args: never) => unknown ? K : never;
}[keyof Ai[G]];

/**
 * Entrada de `client.ai[G][M]`. Muitos métodos de IA declaram a entrada por
 * extenso (`AiScope & { id: string }`); este tipo dá nome a ela:
 * `AiInput<"agents", "get">` é a entrada de `client.ai.agents.get`.
 */
export type AiInput<G extends AiResourceName, M extends AiMethodName<G>> =
  Ai[G][M & keyof Ai[G]] extends (input: infer I) => unknown ? I : never;

/** Resultado de `client.ai[G][M]`, sem a `Promise`: `AiOutput<"agents", "get">`. */
export type AiOutput<G extends AiResourceName, M extends AiMethodName<G>> =
  Ai[G][M & keyof Ai[G]] extends (...args: never) => Promise<infer O> ? O : never;
