import type { BotoZap } from "../client.js";
import type {
  Customer,
  OffsetList,
  OffsetParams,
  SetupLink,
} from "../types.js";

export interface CreateCustomerParams {
  name: string;
  /** Referência do cliente no seu sistema (único por conta). */
  external_customer_id?: string;
  [key: string]: unknown;
}

/**
 * Campos editáveis de um cliente (`PATCH /v1/customers/:id`). Lista enviada
 * substitui a anterior (`[]` limpa); campo ausente fica como está.
 */
export interface UpdateCustomerParams {
  name?: string;
  external_customer_id?: string;
  /**
   * Palavras de saída: o contato que as manda recusa mensagens (origem
   * `keyword`). Não existe lista padrão. Até 40 palavras de até 40 caracteres,
   * sem repetir entre saída e volta.
   */
  opt_out_keywords?: string[];
  /**
   * Palavras de volta: o contato que as manda volta a aceitar (origem
   * `contact_keyword`). Mesmos limites de `opt_out_keywords`.
   */
  opt_in_keywords?: string[];
  /** Texto enviado ao contato quando ele recusa (até 500 caracteres, não vazio). */
  opt_out_confirmation?: string;
  /** Texto enviado ao contato quando ele volta a aceitar (até 500 caracteres, não vazio). */
  opt_in_confirmation?: string;
}

/**
 * `theme_config` no formato da Kapso. Só `primary_color` (`#RRGGBB`) é
 * aplicada; as outras chaves do formato (`background_color` e afins) são
 * aceitas e ignoradas, e não voltam na resposta. O objeto substitui o tema
 * inteiro: sem `primary_color` (ou com `null`), o link fica com as cores
 * padrão, inclusive no update. Cor fora de `#RRGGBB` responde
 * `422 invalid_theme_config`.
 */
export interface SetupLinkThemeConfig {
  primary_color?: string | null;
  [key: string]: unknown;
}

/**
 * Corpo de `POST /v1/customers/:id/setup_links`.
 *
 * Redirecionamentos: acontecem na página de conexão, só em estado final do
 * link. Conexão concluída leva a `success_redirect_url` com
 * `?setup_link_id=<id>&status=completed` (confirme o número em
 * `phoneNumbers.list`: uma conexão concluída ainda pode ter pendência de
 * registro). Link esgotado sem concluir leva a `failure_redirect_url` com
 * `status=failed`. Num erro em que dá para tentar de novo, o Cliente pode
 * escolher voltar: vai para `failure_redirect_url` com `status=cancelled` e o
 * link continua válido. A query string que a sua URL já tiver é preservada e o
 * token do link nunca é enviado. Link expirado ou revogado mostra a página de
 * erro, sem redirecionar.
 *
 * Cada link conecta um canal só (`channel`). No do Instagram, o Cliente
 * confirma que a conta é profissional e que as mensagens estão liberadas e
 * entra com o Instagram; sucesso vai para `success_redirect_url` com
 * `status=completed` e, numa falha, a página oferece voltar para
 * `failure_redirect_url` com `status=cancelled`.
 */
export interface CreateSetupLinkParams {
  /**
   * Canal que o link conecta: "whatsapp" (padrão) ou "instagram". Outro valor
   * responde `422 invalid_channel`. O link do Instagram volta com
   * `allowed_connection_types: []` e `url` em `/instagram/setup/<token>`.
   */
  channel?: "whatsapp" | "instagram";
  /**
   * Só WhatsApp. Tipos de conexão liberados: "dedicated" e/ou "coexistence"
   * (padrão "dedicated"). Uma lista sem nenhum tipo válido responde
   * `422 invalid_connection_types`; tipos desconhecidos ao lado de válidos são
   * ignorados. Com `channel: "instagram"`, enviar a lista responde
   * `422 invalid_connection_types`.
   */
  allowed_connection_types?: string[];
  /**
   * Aceito por compatibilidade e ignorado: a página do link é sempre em
   * português (o link volta com `language: null`).
   */
  language?: string;
  /**
   * Destino depois de concluir (`status=completed`). Precisa ser `https://`,
   * sem usuário/senha e com até 2048 caracteres; senão a API responde
   * `422 invalid_redirect_url`.
   */
  success_redirect_url?: string;
  /**
   * Destino quando o link se esgota sem concluir (`status=failed`) ou quando o
   * Cliente escolhe voltar num erro recuperável (`status=cancelled`; o link
   * segue válido). Mesmas regras de `success_redirect_url`.
   */
  failure_redirect_url?: string;
  /**
   * Cor de marca da página do link, por exemplo `{ primary_color: "#0A66C2" }`.
   * Omitido ou `null`: cores padrão. Veja {@link SetupLinkThemeConfig}.
   */
  theme_config?: SetupLinkThemeConfig | null;
}

/** Corpo de `PATCH /v1/customers/:id/setup_links/:linkId`. */
export interface UpdateSetupLinkParams {
  /** "active" | "expired" | "revoked" (a rota rejeita outros valores). */
  status?: string;
  /** Nova expiração (ISO 8601). */
  expires_at?: string;
  /**
   * Troca a cor de marca da página do link. O objeto substitui o tema inteiro:
   * `null`, `{}` ou um objeto sem `primary_color` voltam às cores padrão. Para
   * só mudar o status ou a validade, não envie `theme_config`.
   */
  theme_config?: SetupLinkThemeConfig | null;
}

function enc(id: string): string {
  return encodeURIComponent(id);
}

/**
 * Endpoints de cliente (`/v1/customers`) e seus links de setup
 * (`/v1/customers/:id/setup_links`).
 */
export class Customers {
  /** @internal Use o recurso que o `BotoZap` já monta, como `client.calendar`. */
  constructor(private readonly client: BotoZap) {}

  /** Lista os clientes da conta (paginação por offset/página). */
  list(params: OffsetParams = {}): Promise<OffsetList<Customer>> {
    return this.client.requestOffsetList<OffsetList<Customer>>("GET", "/customers", {
      query: { page: params.page, per_page: params.per_page },
    });
  }

  /** Busca um cliente pelo id. */
  get(id: string): Promise<Customer> {
    return this.client.requestItem<Customer>("GET", `/customers/${enc(id)}`);
  }

  /**
   * Cria um cliente. No plano Free, que permite 1 Cliente (com canal ou não), o
   * segundo responde 402 `free_cap` (veja `isFreeCap`).
   */
  create(params: CreateCustomerParams): Promise<Customer> {
    return this.client.requestItem<Customer>("POST", "/customers", {
      body: params,
    });
  }

  /**
   * Atualiza `name` / `external_customer_id` de um cliente e as Palavras de saída
   * e de volta com os textos de confirmação. Palavra repetida entre saída e volta
   * responde 422 `invalid_request`.
   */
  update(id: string, params: UpdateCustomerParams): Promise<Customer> {
    return this.client.requestItem<Customer>("PATCH", `/customers/${enc(id)}`, {
      body: params,
    });
  }

  /** Exclui um cliente. Responde 204 (sem corpo). */
  delete(id: string): Promise<void> {
    return this.client.request<void>("DELETE", `/customers/${enc(id)}`);
  }

  /** Lista os links de setup de um cliente (paginação por offset/página). */
  listSetupLinks(
    customerId: string,
    params: OffsetParams = {},
  ): Promise<OffsetList<SetupLink>> {
    return this.client.requestOffsetList<OffsetList<SetupLink>>(
      "GET",
      `/customers/${enc(customerId)}/setup_links`,
      { query: { page: params.page, per_page: params.per_page } },
    );
  }

  /**
   * Cria um link de setup sob um cliente (expira em 30 dias). Envie a `url`
   * devolvida ao Cliente; veja em {@link CreateSetupLinkParams} como funcionam
   * os redirecionamentos. URL de redirecionamento inválida lança
   * `BotoZapError` com `code: "invalid_redirect_url"` (422); canal inválido,
   * `code: "invalid_channel"` (422); cor inválida em `theme_config`,
   * `code: "invalid_theme_config"` (422).
   */
  createSetupLink(
    customerId: string,
    params: CreateSetupLinkParams = {},
  ): Promise<SetupLink> {
    return this.client.requestItem<SetupLink>(
      "POST",
      `/customers/${enc(customerId)}/setup_links`,
      { body: params },
    );
  }

  /**
   * Atualiza o status, a expiração ou a cor da página de um link de setup (veja
   * {@link UpdateSetupLinkParams}). Cor inválida lança `BotoZapError` com
   * `code: "invalid_theme_config"` (422).
   */
  updateSetupLink(
    customerId: string,
    linkId: string,
    params: UpdateSetupLinkParams,
  ): Promise<SetupLink> {
    return this.client.requestItem<SetupLink>(
      "PATCH",
      `/customers/${enc(customerId)}/setup_links/${enc(linkId)}`,
      { body: params },
    );
  }
}
