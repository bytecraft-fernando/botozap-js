import type { BotoZap } from "../../client.js";
import type { CREDIT_OPERATIONS } from "./credit-operations.js";

export type AiCreditPack = "20" | "50" | "100";
export type AiCreditDirection = "all" | "in" | "out";

export type AiCreditReplies = { kind: "about"; count: number } | { kind: "few" };

export interface AiCreditOverview {
  enabled: boolean;
  state: "credit" | "empty" | "own" | (string & {});
  wallet: {
    courtesy_brl: number;
    paid_brl: number;
    reserved_brl: number;
    available_brl: number;
    balance_brl: number;
    updated_at: string;
  } | null;
  month: {
    from: string;
    spent_brl: number;
    absorbed_brl: number;
    per_day_brl: number;
    lasts_days: number | null;
    customers: {
      customer_id: string;
      name: string | null;
      spent_brl: number;
      absorbed_brl: number;
      limit_brl: number | null;
      limit_usd: number | null;
      limit_mode: "off" | "warn" | "block" | (string & {});
      alarm_pct: number | null;
    }[];
  } | null;
  estimate: {
    quality: "standard" | (string & {});
    reply_cost_brl: number;
    source: "history" | "reference" | (string & {});
    replies: AiCreditReplies | null;
    minimum_brl: number | null;
  } | null;
  packs: {
    pack: AiCreditPack | (string & {});
    amount_cents: number;
    recommended: boolean;
    replies: AiCreditReplies | null;
  }[];
  exchange: { usd_brl: number; quote_date: string } | null;
  prices: {
    provider: string;
    model: string;
    kind: "text" | "embedding" | "transcription" | (string & {});
    unit: "token" | "minute" | (string & {});
    input_brl_per_million: number | null;
    cache_read_brl_per_million: number | null;
    cache_write_brl_per_million: number | null;
    output_brl_per_million: number | null;
    brl_per_minute: number | null;
    effective_from: string;
  }[];
}

export type AiCreditEntriesInput = {
  /** AAAA-MM, de 2000-01 a 2999-12. Padrão do servidor é o mês atual em Brasília. */
  month?: string;
  customer_id?: string;
  type?: AiCreditDirection;
};

export interface AiCreditEntry {
  day: string;
  at: string;
  kind: "debit" | "topup" | "courtesy" | "refund" | "reversal" | (string & {});
  customer_id: string | null;
  customer_name: string | null;
  agent_id: string | null;
  agent_name: string | null;
  origin: "reply" | "test" | "followup" | "comment" | "other" | (string & {}) | null;
  unmeasured: boolean;
  amount_brl: number;
  absorbed_brl: number;
  uses: number | null;
  calls: number | null;
  reverses: "topup" | "courtesy" | "debit" | (string & {}) | null;
  depth: number | null;
}

export interface AiCreditEntries {
  month: string;
  customer_id: string | null;
  type: AiCreditDirection | (string & {});
  truncated: boolean;
  entries: AiCreditEntry[];
}

/** CPF/CNPJ e e-mail de quem paga só valem na primeira cobrança pelo Asaas. */
export type AiCreditTopupInput = {
  pack: AiCreditPack;
  cpf_cnpj?: string;
  email?: string;
};

export interface AiCreditTopup {
  id: string;
  amount_cents: number;
  status: "open" | "paid" | "expired" | "refunded" | "failed" | (string & {});
  expires_at: string;
}

export interface AiCreditTopupDetail extends AiCreditTopup {
  balance_brl: number | null;
}

export interface AiCreditTopupPix extends AiCreditTopup {
  pix: { payload: string; encoded_image: string } | null;
}

export class AiCreditResource {
  /** @internal Use client.ai.credit. */
  constructor(private readonly client: BotoZap) {}

  private call<T>(name: typeof CREDIT_OPERATIONS[number]["name"], input: Record<string, unknown> = {}) {
    return this.client.ai.invoke("credit", name, input) as Promise<T>;
  }

  /** Saldo da Conta, inclusive o guardado na chave própria. */
  get(): Promise<AiCreditOverview> {
    return this.call("get");
  }

  /** Até 500 linhas, das mais recentes às mais antigas. */
  entries(input: AiCreditEntriesInput = {}): Promise<AiCreditEntries> {
    return this.call("entries", input);
  }

  /** Pix ainda pagáveis. As operações de recarga exigem chave de API. */
  listTopups(): Promise<AiCreditTopup[]> {
    return this.call("listTopups");
  }

  /**
   * Sem repetição automática. Só reaproveita uma recarga da mesma Conta e valor
   * criada há menos de 30 minutos e ainda em preparação, envio, pendente ou
   * com resultado incerto. Após o pagamento, repetir pode gerar outra cobrança.
   * Em 429, 502 ou queda de rede, consulte getTopup pelo ID, listTopups ou
   * entries antes de criar de novo. Em 429, respeite o Retry-After.
   */
  createTopup(input: AiCreditTopupInput): Promise<AiCreditTopupPix> {
    return this.call("createTopup", input);
  }

  getTopup(input: { id: string }): Promise<AiCreditTopupDetail> {
    return this.call("getTopup", input);
  }

  getTopupPix(input: { id: string }): Promise<AiCreditTopupPix> {
    return this.call("getTopupPix", input);
  }

  /** Confere no Asaas e credita o Pix já recebido. */
  checkTopup(input: { id: string }): Promise<AiCreditTopupDetail> {
    return this.call("checkTopup", input);
  }
}
