import type { Known } from "../types.js";
import type { BotoZap } from "../client.js";
import type { OffsetList, OffsetParams } from "../types.js";
export type CrmMetadata = Record<string, string | number | boolean | null>;
export interface CrmFields {
  title: string;
  owner_user_id?: string | null;
  next_step?: string | null;
  next_step_at?: string | null;
  notes?: string | null;
  metadata?: CrmMetadata;
}
/** Campos da oportunidade. `V` abre os campos de enum: `never` (o padrão) na entrada, que aceita só os valores conhecidos, e `string & {}` na resposta ({@link Opportunity}). */
export interface OpportunityFields<V extends string = never> extends CrmFields {
  stage_id?: string | null;
  status?: "open" | "won" | "lost" | V;
  value_cents?: number;
  currency?: string;
  outcome_reason?: string | null;
}
/** Campos da demanda. `V` abre os campos de enum: `never` (o padrão) na entrada, que aceita só os valores conhecidos, e `string & {}` na resposta ({@link Demand}). */
export interface DemandFields<V extends string = never> extends CrmFields {
  opportunity_id?: string | null;
  status?: "open" | "in_progress" | "waiting_customer" | "resolved" | "closed" | V;
  due_at?: string | null;
  outcome?:
    | "resolved"
    | "converted"
    | "not_applicable"
    | "customer_cancelled"
    | "lost"
    | "no_response"
    | V
    | null;
}
export type CreateOpportunity = OpportunityFields & {
  customer_id: string;
  contact_id: string;
};
export type CreateDemand = DemandFields & {
  customer_id: string;
  contact_id: string;
};
export type CrmRecord<F> = Required<F> & {
  id: string;
  account_id: string;
  customer_id: string;
  contact_id: string;
  version: number;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
  last_activity_at: string;
};
export type Opportunity = CrmRecord<OpportunityFields<string & {}>> & {
  stage_entered_at: string;
};
export type Demand = CrmRecord<DemandFields<string & {}>>;
export interface CrmQuery extends OffsetParams {
  customer_id: string;
  contact_id?: string;
  owner_user_id?: string | "unassigned";
  stage_id?: string | "none";
  status?: string;
  q?: string;
}
export interface CrmActivity {
  id: string;
  event_type: string;
  actor_user_id: string | null;
  before_data: Record<string, unknown> | null;
  after_data: Record<string, unknown>;
  created_at: string;
}
export interface CrmConversation {
  conversation_id: string;
  [key: string]: unknown;
}
/** Uma linha da importação: os campos de criar, com o contato pelo telefone ou pelo `contact_id`. */
export type CrmImportRow<F extends CrmFields> = F &
  ({ phone: string; contact_id?: never } | { contact_id: string; phone?: never });
/** O corpo de `import`: até 500 linhas de um Cliente. */
export interface CrmImport<F extends CrmFields> {
  customer_id: string;
  /**
   * Campo personalizado que identifica cada registro: a linha com o mesmo valor, no mesmo
   * contato, atualiza o registro em vez de criar outro ("123" e 123 são o mesmo valor).
   */
  key_field?: string;
  /** Campos que ainda não existem, criados como Texto. Pede também contacts:write e a chave de produção. */
  new_fields?: { key: string; label: string }[];
  rows: CrmImportRow<F>[];
}
/** O que `import` fez, linha a linha (a linha conta a partir de 1, na ordem de `rows`). */
export interface CrmImportResult {
  created: number;
  updated: number;
  refused: {
    line: number;
    code:
      | "invalid_row"
      | "contact_not_found"
      | "contact_ambiguous"
      | "key_missing"
      | "key_repeated"
      | "duplicate_key"
      | "invalid_record"
      | (string & {});
    message: string;
  }[];
  records: { line: number; id: string; outcome: "created" | "updated" | (string & {}) }[];
}
export class CrmResource<F extends CrmFields, R> {
  /** @internal Use o recurso que o `BotoZap` já monta, como `client.calendar`. */
  constructor(
    private readonly client: BotoZap,
    private readonly path: "/opportunities" | "/demands",
  ) {}
  list(params: CrmQuery): Promise<OffsetList<R>> {
    return this.client.requestOffsetList("GET", this.path, {
      query: { ...params },
    });
  }
  get(id: string): Promise<R> {
    return this.client.requestItem(
      "GET",
      `${this.path}/${encodeURIComponent(id)}`,
    );
  }
  create(input: F & { customer_id: string; contact_id: string }): Promise<R> {
    return this.client.requestItem("POST", this.path, { body: input });
  }
  /**
   * Cria ou atualiza até 500 registros numa chamada (`POST /v1/{opportunities,demands}/import`),
   * cada um ligado ao contato do Cliente achado pelo telefone ou pelo `contact_id`. A recusa vem
   * por linha em `refused`, sem desfazer as outras; só o corpo inteiro inválido lança erro.
   */
  import(input: CrmImport<F>): Promise<CrmImportResult> {
    return this.client.requestItem("POST", `${this.path}/import`, { body: input });
  }
  update(
    id: string,
    input: Partial<F> & { expected_version: number },
  ): Promise<R> {
    return this.client.requestItem(
      "PATCH",
      `${this.path}/${encodeURIComponent(id)}`,
      { body: input },
    );
  }
  activities(
    id: string,
    params: Pick<OffsetParams, "page"> = {},
  ): Promise<OffsetList<CrmActivity>> {
    return this.client.requestOffsetList(
      "GET",
      `${this.path}/${encodeURIComponent(id)}/activities`,
      { query: { ...params } },
    );
  }
  conversations(
    id: string,
    params: Pick<OffsetParams, "page"> = {},
  ): Promise<OffsetList<CrmConversation>> {
    return this.client.requestOffsetList(
      "GET",
      `${this.path}/${encodeURIComponent(id)}/conversations`,
      { query: { ...params } },
    );
  }
  linkConversation(
    id: string,
    conversationId: string,
  ): Promise<{ conversation_id: string; linked: boolean }> {
    return this.client.requestItem(
      "POST",
      `${this.path}/${encodeURIComponent(id)}/conversations`,
      { body: { conversation_id: conversationId } },
    );
  }
  unlinkConversation(
    id: string,
    conversationId: string,
  ): Promise<{ conversation_id: string; linked: boolean }> {
    return this.client.requestItem(
      "DELETE",
      `${this.path}/${encodeURIComponent(id)}/conversations`,
      { body: { conversation_id: conversationId } },
    );
  }
}
export interface RadarEntry {
  id: string;
  entity_type: "opportunity" | "demand" | "return" | "appointment" | (string & {});
  title: string;
  customer_id: string;
  contact_id: string;
  conversation_id: string | null;
  owner_user_id: string | null;
  stage_id: string | null;
  next_step: string | null;
  next_step_at: string | null;
  last_activity_at: string | null;
  bucket: "critical" | "at_risk" | "scheduled" | (string & {});
  reasons: string[];
  automation_due_at: string | null;
  automation_error: string | null;
  automation_run_id: string | null;
  automation_status: string | null;
}
export interface StageRuleInput {
  customer_id: string;
  expected_version: number;
  cold_hours: number;
  critical_hours: number;
  require_owner: boolean;
  require_next_step: boolean;
}
export interface StageRule extends Omit<StageRuleInput, "expected_version"> {
  /** Presente em `stageRules` (GET); a resposta de `configureStageRule` não o inclui. */
  account_id?: string;
  stage_id: string;
  version: number;
  updated_at: string;
}
export interface RadarQuery extends OffsetParams {
  customer_id: string;
  bucket?: Known<RadarEntry["bucket"]>;
  entity_type?: Known<RadarEntry["entity_type"]>;
  owner_user_id?: string | "unassigned";
  reason?:
    | "unassigned"
    | "missing_next_step"
    | "overdue"
    | "stalled_stage"
    | "inactive"
    | "automation_failed"
    | "automation_overdue"
    | "automation_paused"
    | "automation_stopped"
    | "confirmation_pending"
    | "appointment_outcome_missing"
    | "calendar_conflict"
    | "calendar_sync_failed";
}
export type RadarPage = OffsetList<RadarEntry> & {
  meta: { counts: Record<RadarEntry["bucket"], number> };
};
export class Radar {
  /** @internal Use o recurso que o `BotoZap` já monta, como `client.calendar`. */
  constructor(private readonly client: BotoZap) {}
  list(params: RadarQuery): Promise<RadarPage> {
    return this.client.requestOffsetList("GET", "/radar", {
      query: { ...params },
    });
  }
  stageRules(customerId: string): Promise<StageRule[]> {
    return this.client.requestItem("GET", "/radar/stage-rules", {
      query: { customer_id: customerId },
    });
  }
  configureStageRule(
    stageId: string,
    input: StageRuleInput,
  ): Promise<StageRule> {
    return this.client.requestItem(
      "PUT",
      `/radar/stage-rules/${encodeURIComponent(stageId)}`,
      { body: input },
    );
  }
}
