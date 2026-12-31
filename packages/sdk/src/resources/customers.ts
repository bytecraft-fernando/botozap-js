import type { BotoZap } from "../client.js";
import type {
  Customer,
  EmailDomain,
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
 * `failure_redirect_url` com `status=cancelled`. No do Messenger, quem administra
 * a Página do Facebook entra com o Facebook e marca só a Página do Cliente, com
 * os mesmos destinos.
 */
export interface CreateSetupLinkParams {
  /**
   * Canal que o link conecta: "whatsapp" (padrão), "instagram" ou
   * "messenger". Outro valor
   * responde `422 invalid_channel`. Os do Instagram e do Messenger
   * voltam com `allowed_connection_types: []` e `url` em
   * `/instagram/setup/<token>` e `/messenger/setup/<token>`.
   */
  channel?: "whatsapp" | "instagram" | "messenger";
  /**
   * Só WhatsApp. Tipos de conexão liberados: "dedicated" e/ou "coexistence"
   * (padrão "dedicated"). Uma lista sem nenhum tipo válido responde
   * `422 invalid_connection_types`; tipos desconhecidos ao lado de válidos são
   * ignorados. Nos outros canais, enviar a lista responde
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

/** Corpo de `POST /v1/customers/:id/email_domain`. */
export interface ConnectEmailDomainParams {
  /** O domínio do site do Cliente, como `loja.com.br` (sem `www.` nem `https://`). */
  domain: string;
  /**
   * O que vem antes do @ no remetente, como `novidades`: letras, números, ponto,
   * hífen, sublinhado e `+`, até 64 caracteres. Vai em minúsculas.
   */
  from_local_part: string;
  /** O nome que o contato vê como remetente (até 80 caracteres). */
  from_name: string;
  /** O e-mail que recebe as respostas (até 254 caracteres). */
  reply_to: string;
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
   * O domínio de e-mail do Cliente, com o remetente e os registros a colocar no
   * DNS. Sem domínio, lança `BotoZapError` com `code: "email_domain_not_found"`
   * (404). Escopo `numbers:read`.
   */
  getEmailDomain(customerId: string): Promise<EmailDomain> {
    return this.client.requestItem<EmailDomain>("GET", `/customers/${enc(customerId)}/email_domain`);
  }

  /**
   * Conecta o domínio do site do Cliente com o remetente e devolve os
   * `dns_records` a colocar no DNS. A conferência roda sozinha por 3 dias, ou na
   * hora por {@link Customers.checkEmailDomain}. O mesmo domínio de novo troca
   * só o remetente. Recusas (`BotoZapError`, pelo `code`):
   *
   * - 422: `free_mailbox_domain` (caixa gratuita, como `gmail.com`),
   *   `platform_domain`, `invalid_domain` e `invalid_request` (remetente fora do
   *   formato);
   * - 409: `domain_taken` (em outra conta), `domain_in_other_customer`,
   *   `customer_has_domain` (desconecte antes) e `domain_busy` (desconectado há
   *   pouco);
   * - 403: `plan_restricted` no Free e `email_not_enabled` na Conta fora da
   *   prévia (assinar não libera);
   * - 429: `too_many_connections` (10 por hora), com `Retry-After` em `headers`.
   *
   * Pelo acesso OAuth, só pelo painel (`forbidden_oauth_action`): conectar
   * muda o e-mail que recebe as respostas. Escopo `numbers:write`.
   */
  connectEmailDomain(customerId: string, params: ConnectEmailDomainParams): Promise<EmailDomain> {
    return this.client.requestItem<EmailDomain>("POST", `/customers/${enc(customerId)}/email_domain`, {
      body: params,
    });
  }

  /**
   * Confere o DNS agora, como o botão do painel, e devolve o domínio depois da
   * conferência (`status` vira `active` quando os registros estão no lugar). Uma
   * conferência a cada 10 segundos: antes, 429 `checked_recently`; mais de 10 em
   * um minuto, 429 `too_many_checks` (os dois com `Retry-After` em `headers`).
   * DNS mudo: 503 `dns_unanswered`; envio fora do ar: 503 `check_unavailable`;
   * tente de novo em alguns minutos. Como ao conectar, 403 `plan_restricted` no
   * Free e `email_not_enabled` fora da prévia. Escopo `numbers:write`.
   */
  checkEmailDomain(customerId: string): Promise<EmailDomain> {
    return this.client.requestItem<EmailDomain>("POST", `/customers/${enc(customerId)}/email_domain/check`);
  }

  /**
   * Desconecta o domínio de e-mail do Cliente: as campanhas deixam de sair dele.
   * Responde 204 (sem corpo). Pelo acesso OAuth, só pelo painel. Escopo
   * `numbers:write`.
   */
  disconnectEmailDomain(customerId: string): Promise<void> {
    return this.client.request<void>("DELETE", `/customers/${enc(customerId)}/email_domain`);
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
