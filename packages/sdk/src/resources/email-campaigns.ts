import type { BotoZap } from "../client.js";
import type { CursorList, CursorParams, EmailCampaign, EmailCampaignAudience, EmailCampaignBlock, EmailCampaignRecipient, EmailCampaignSummary } from "../types.js";

export interface ListEmailCampaignsParams extends CursorParams {
  customer_id?: string;
  status?: "draft" | "scheduled" | "sending" | "paused" | "completed" | "canceled";
}

/** O que se escreve na campanha. Na mudança, só o que vier muda. */
export interface EmailCampaignContent {
  /** Até 200 caracteres, numa linha; aceita `{{nome}}` e `{{chave_do_campo}}`. */
  subject?: string;
  /** O texto que aparece depois do assunto na caixa de entrada (até 200 caracteres). */
  preheader?: string;
  /** Até 40 blocos. O rodapé, com a empresa e o link de saída, entra sozinho. */
  blocks?: EmailCampaignBlock[];
  /** Cor do botão, como `#1f5f4f`. */
  button_color?: string;
  /** Quem recebe; sem ele, todos os contatos com o aceite de Marketing no e-mail. */
  audience?: EmailCampaignAudience;
}

export interface CreateEmailCampaignParams extends EmailCampaignContent {
  customer_id: string;
  name: string;
}

export interface UpdateEmailCampaignParams extends EmailCampaignContent {
  name?: string;
  /** A `revision` lida: se outra gravação passou na frente, 409 `campaign_changed`. */
  revision?: number;
}

/**
 * Um horário, ou `start_now: true` para começar agora. Sem nenhum dos dois, 422
 * `missing_scheduled_at`: o horário esquecido não dispara a campanha.
 */
export type ScheduleEmailCampaignParams = {
  /** Só agenda esta versão; se a campanha mudou, 409 `campaign_changed`. */
  revision?: number;
} & (
  | {
      /** ISO 8601 com fuso, como `2026-12-24T09:00:00-03:00`. */
      scheduled_at: string;
      start_now?: never;
    }
  | { start_now: true; scheduled_at?: never }
);

/** A lista de quem recebeu só anda para a frente: não aceita `before`. */
export interface ListEmailCampaignRecipientsParams extends Omit<CursorParams, "before"> {
  /** `problem` são os que não saíram. Padrão: `all`. */
  filter?: "all" | "delivered" | "bounced" | "complained" | "unsubscribed" | "clicked" | "problem";
}

/**
 * Campanhas de e-mail (`/v1/email_campaigns`), em prévia e nos planos pagos. Uma
 * campanha nasce em rascunho e, depois de `schedule`, sai em ondas: 100 pessoas
 * primeiro (50, com `sending.slow`) e o resto depois da conferência de voltas e reclamações.
 */
export class EmailCampaigns {
  /** @internal Use o recurso que o `BotoZap` já monta, como `client.calendar`. */
  constructor(private readonly client: BotoZap) {}

  /** Lista as campanhas, da mais nova para a mais antiga, sem os blocos. */
  list(params: ListEmailCampaignsParams = {}): Promise<CursorList<EmailCampaignSummary>> {
    const { customer_id, status, limit, after, before } = params;
    return this.client.requestCursorList<CursorList<EmailCampaignSummary>>("GET", "/email_campaigns", { query: { customer_id, status, limit, after, before } });
  }

  /** A campanha com o conteúdo, os resultados, os cliques por link e o ritmo do envio. */
  get(id: string): Promise<EmailCampaign> {
    return this.client.requestItem<EmailCampaign>("GET", path(id));
  }

  /** Cria o rascunho. O conteúdo pode vir incompleto: o que falta só recusa ao agendar. */
  create(params: CreateEmailCampaignParams): Promise<EmailCampaign> {
    return this.client.requestItem<EmailCampaign>("POST", "/email_campaigns", { body: params });
  }

  /** Muda o rascunho. Fora dele, 409 `campaign_not_draft`: desfaça o agendamento antes. */
  update(id: string, params: UpdateEmailCampaignParams): Promise<EmailCampaign> {
    return this.client.requestItem<EmailCampaign>("PATCH", path(id), { body: params });
  }

  /** Exclui o rascunho. A campanha que já saiu fica nos resultados. */
  delete(id: string): Promise<void> {
    return this.client.request<void>("DELETE", path(id));
  }

  /** Um rascunho novo, com o mesmo conteúdo e público. */
  duplicate(id: string): Promise<EmailCampaign> {
    return this.client.requestItem<EmailCampaign>("POST", `${path(id)}/duplicate`);
  }

  /** Manda um teste para alguém da equipe da conta (até 20 por hora). Não conta como envio. */
  sendTest(id: string, to: string): Promise<{ to: string }> {
    return this.client.requestItem<{ to: string }>("POST", `${path(id)}/test`, { body: { to } });
  }

  /**
   * Agenda para `scheduled_at` ou, com `start_now: true`, começa agora. Depois de um
   * erro 500, leia a campanha antes de repetir: ela pode já estar agendada. Se o
   * público não cabe no saldo do Cliente (`quota.available`), 409 `email_quota_exceeded`.
   */
  schedule(id: string, params: ScheduleEmailCampaignParams): Promise<EmailCampaign> {
    return this.client.requestItem<EmailCampaign>("POST", `${path(id)}/schedule`, { body: params });
  }

  /** Desfaz o agendamento: a campanha volta a ser rascunho. */
  unschedule(id: string): Promise<EmailCampaign> {
    return this.client.requestItem<EmailCampaign>("POST", `${path(id)}/unschedule`);
  }

  /** Pausa a campanha em envio. O que já saiu não volta. */
  pause(id: string): Promise<EmailCampaign> {
    return this.client.requestItem<EmailCampaign>("POST", `${path(id)}/pause`);
  }

  /** Continua a campanha pausada. A que parou por reclamações, ou pela segunda vez por voltas, não continua: 403 `campaign_stopped`. */
  resume(id: string): Promise<EmailCampaign> {
    return this.client.requestItem<EmailCampaign>("POST", `${path(id)}/resume`);
  }

  /** Encerra a campanha: quem ainda não recebeu não recebe mais. Não dá para desfazer. */
  cancel(id: string): Promise<EmailCampaign> {
    return this.client.requestItem<EmailCampaign>("POST", `${path(id)}/cancel`);
  }

  /** Quem recebeu e o que aconteceu com cada e-mail (cursor, só para a frente). */
  listRecipients(id: string, params: ListEmailCampaignRecipientsParams = {}): Promise<CursorList<EmailCampaignRecipient>> {
    const { filter, limit, after } = params;
    return this.client.requestCursorList<CursorList<EmailCampaignRecipient>>("GET", `${path(id)}/recipients`, { query: { filter, limit, after } });
  }
}

const path = (id: string) => `/email_campaigns/${encodeURIComponent(id)}`;
