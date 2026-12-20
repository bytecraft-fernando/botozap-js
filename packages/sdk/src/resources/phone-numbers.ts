import type { BotoZap } from "../client.js";
import type { CursorList, OffsetList, OffsetParams, PhoneNumber } from "../types.js";

export interface ListPhoneNumbersParams extends OffsetParams {
  customer_id?: string;
}

/** Corpo de `PATCH /v1/phone_numbers/:id`. */
export interface UpdatePhoneNumberParams {
  /**
   * Nome local do Número: até 100 caracteres após aparar, sem quebras de
   * linha nem caracteres de controle. `null` ou `""` limpa.
   */
  label: string | null;
}


/**
 * Categoria do negócio no perfil do WhatsApp (`vertical`, enum da Meta).
 * Valor fora do enum documentado vem como `null` na leitura.
 */
export type WhatsAppBusinessVertical =
  | "AUTO"
  | "ALCOHOL"
  | "BEAUTY"
  | "RESTAURANT"
  | "ONLINE_GAMBLING"
  | "PHYSICAL_GAMBLING"
  | "EDU"
  | "ENTERTAIN"
  | "EVENT_PLAN"
  | "FINANCE"
  | "GOVT"
  | "HOTEL"
  | "NONPROFIT"
  | "OTC_DRUGS"
  | "GROCERY"
  | "HEALTH"
  | "PROF_SERVICES"
  | "RETAIL"
  | "APPAREL"
  | "TRAVEL"
  | "OTHER";

/** Perfil do WhatsApp do número, lido na Meta a cada chamada (`GET …/profile`). */
export interface WhatsAppBusinessProfile {
  /** "Sobre" (1 a 139 caracteres). */
  about: string | null;
  address: string | null;
  description: string | null;
  email: string | null;
  websites: string[];
  vertical: WhatsAppBusinessVertical | null | (string & {});
  /** URL temporária da foto no CDN da Meta. */
  profile_picture_url: string | null;
  /**
   * `false` em coexistência (número também no app WhatsApp Business do
   * celular): a Meta não aceita mudar o perfil pela API; edite pelo app.
   */
  editable: boolean;
}

/**
 * Corpo de `phoneNumbers.updateProfile`. Campo omitido mantém; string vazia
 * limpa (menos `about`, que precisa de 1 a 139 caracteres). Ao menos um campo.
 */
export interface UpdateWhatsAppProfileParams {
  /** "Sobre": 1 a 139 caracteres. */
  about?: string;
  /** Até 256 caracteres. */
  address?: string;
  /** Até 512 caracteres. */
  description?: string;
  /** E-mail válido, até 128 caracteres. */
  email?: string;
  /** Até 2 sites, cada um com `http://` ou `https://` e até 256 caracteres. */
  websites?: string[];
  vertical?: WhatsAppBusinessVertical;
}

/** Foto do perfil para `phoneNumbers.uploadProfilePhoto` (JPG ou PNG, até 4 MB). */
export interface UploadProfilePhotoParams {
  /** Conteúdo da foto. */
  file: Blob;
  /** Nome do arquivo enviado no multipart (padrão: `foto.jpg` ou `foto.png`). */
  file_name?: string;
  /** Tipo da foto quando o `Blob` não traz (`image/jpeg` ou `image/png`). */
  mime_type?: "image/jpeg" | "image/png";
}

/** Comando que o contato vê ao digitar `/` na conversa. */
export interface ConversationalCommand {
  /** Uma palavra, sem espaço nem emoji, até 32 caracteres (a `/` inicial é tirada). */
  command_name: string;
  /** O que o comando faz: até 256 caracteres, sem emoji. */
  command_description: string;
}

/** Perguntas prontas (ice breakers) e comandos do número, lidos na Meta. */
export interface ConversationalAutomation {
  /** Até 4 perguntas de até 80 caracteres, sem emoji. */
  prompts: string[];
  /** Até 30 comandos. */
  commands: ConversationalCommand[];
}

/**
 * Corpo de `phoneNumbers.updateConversationalAutomation`. Campo omitido mantém
 * o que está na Meta; lista vazia remove. Ao menos um dos dois.
 */
export interface UpdateConversationalAutomationParams {
  prompts?: string[];
  commands?: ConversationalCommand[];
}

/** Formato da imagem do QR code. */
export type QrImageFormat = "PNG" | "SVG";

/** QR code com mensagem pronta e link curto do número. */
export interface WhatsAppQrCode {
  /** Código da Meta (ex.: `4O4YGZEG3RIVE1`). */
  code: string;
  /** Mensagem que já vem escrita ao abrir a conversa (até 140 caracteres). */
  prefilled_message: string;
  /** Link curto `https://wa.me/message/…`. */
  deep_link_url: string;
  /** URL temporária da imagem no CDN da Meta (em `get` e `create`): baixe na hora. */
  qr_image_url?: string;
}

/** Corpo de `phoneNumbers.qrCodes.create`. */
export interface CreateQrCodeParams {
  /** Até 140 caracteres. */
  prefilled_message: string;
  /** `PNG` (padrão) ou `SVG`. */
  image_format?: QrImageFormat;
}

/** Contato bloqueado no número. */
export interface BlockedUser {
  wa_id: string;
  /** Contato da Conta com esse `wa_id`, quando há. */
  contact_id: string | null;
  name: string | null;
}

/** Corpo de `phoneNumbers.blockedUsers.block`: exatamente um dos dois. */
export type BlockUserParams =
  | { contact_id: string; user?: never }
  | { user: string; contact_id?: never };

/** Resposta de `phoneNumbers.blockedUsers.block`. */
export interface BlockUserResult {
  blocked: true;
  wa_id: string | null;
  contact_id: string | null;
}

/** Resposta de `phoneNumbers.blockedUsers.unblock`. */
export interface UnblockUserResult {
  blocked: false;
  wa_id: string | null;
}

/**
 * Estado da importação das conversas antigas do app WhatsApp Business
 * (coexistência). `awaiting_choice`: esperando a escolha; `queued`: janela
 * fixada, o pedido à Meta ainda não saiu; os demais são o desfecho do pedido
 * (`skipped` quando a escolha foi 0 dias).
 */
export type HistoryImportStatus =
  | "awaiting_choice"
  | "queued"
  | "requested"
  | "declined"
  | "failed"
  | "expired"
  | "unconfirmed"
  | "skipped";

/**
 * Inscrição do BotoZap para receber as mensagens do número na Meta:
 * `subscribed` (recebe), `missing` (a Meta parou de mandar) ou `unknown`
 * (a Meta não respondeu).
 */
export type WebhookSubscriptionState = "subscribed" | "missing" | "unknown";

/** Resultado de `resubscribeWebhooks`. */
export interface WebhookSubscription {
  webhook_subscription: WebhookSubscriptionState | (string & {});
}

/**
 * Estado de uma verificação da saúde da conexão. `unknown` quando não há
 * leitura recente: sem leitura nunca vira `healthy`.
 */
export type ConnectionHealthCheckStatus = "healthy" | "warning" | "blocked" | "pending" | "unknown" | "not_applicable";

/** As 14 verificações da saúde da conexão, na ordem em que vêm. */
export type ConnectionHealthCheckCode =
  | "connection"
  | "authorization"
  | "app_permissions"
  | "phone_number_registration"
  | "receiving"
  | "meta_payment_method"
  | "business_initiated"
  | "meta_account"
  | "quality_rating"
  | "messaging_limit"
  | "last_delivery"
  | "templates"
  | "ai_balance"
  | "automations";

/** O que a mensagem atravessa: o contato, o canal (o número), a Meta e o BotoZap. */
export type ConnectionHealthPoint = "contact" | "channel" | "meta" | "botozap";

/** Onde uma pista ou verificação para: num ponto ou entre dois. */
export type ConnectionHealthLocation =
  | { point: ConnectionHealthPoint | (string & {}) }
  | { between: Array<ConnectionHealthPoint | (string & {})> };

/** Uma verificação da saúde da conexão; textos em português, iguais aos do painel. */
export interface ConnectionHealthCheck {
  code: ConnectionHealthCheckCode | (string & {});
  /** `connection`, `sending` ou `usage`. */
  group: "connection" | "sending" | "usage" | (string & {});
  status: ConnectionHealthCheckStatus | (string & {});
  severity: "info" | "warning" | "critical" | (string & {});
  title: string;
  /** O resultado curto, como "Pendente desde 03/12". */
  result: string;
  description: string | null;
  impact: string | null;
  /** Por exemplo `resolve_in_meta`, `reconnect`, `top_up` ou `recheck`; null sem ação. */
  recommended_action: string | null;
  /** Só link oficial (Meta ou o próprio painel). */
  action_url: string | null;
  last_checked_at: string | null;
  last_error_at: string | null;
  evidence_source: string;
  /** `receive`, `reply`, `start_conversations`, `ai_agent` ou `automations`. */
  affected_features: string[];
  can_retry: boolean;
  resolved_at: string | null;
  location: ConnectionHealthLocation | null;
}

/** Uma das três pistas do caminho da mensagem. */
export interface ConnectionHealthPath {
  id: "receive" | "reply" | "start_conversations" | (string & {});
  /** `inbound` vai do contato ao BotoZap; `outbound`, do BotoZap ao contato. */
  direction: "inbound" | "outbound" | (string & {});
  state: "working" | "stopped" | "warning" | "unverified" | (string & {});
  location: ConnectionHealthLocation | null;
  label: string;
  /** O motivo curto, como "PAGAMENTO PENDENTE"; null quando funciona. */
  reason: string | null;
}

/** Um botão da situação em destaque. `recheck` é a própria consulta de saúde. */
export interface ConnectionHealthAction {
  type: "open_url" | "recheck" | "reconnect" | "follow_steps" | (string & {});
  label: string;
  url: string | null;
  recommended_action: string;
}

/** O problema em destaque do número (ou "tudo funcionando"). */
export interface ConnectionHealthSituation {
  type: string;
  check: ConnectionHealthCheckCode | (string & {}) | null;
  title: string;
  summary: string;
  description: string;
  steps: string[];
  who_acts: string | null;
  note: string | null;
  actions: ConnectionHealthAction[];
}

/**
 * Quem cobra o quê, separados: a Meta, a assinatura do BotoZap (só com o escopo
 * `billing:read`) e o saldo da IA (só com `agents:read`).
 */
export interface ConnectionHealthBilling {
  payer: "botozap_subscription" | "meta" | "ai_balance" | (string & {});
  title: string;
  description: string;
  state: string;
  tone: "ok" | "attention" | "unknown" | (string & {});
  url: string;
}

/** O diagnóstico da saúde da conexão, o mesmo do quadro do Início do painel. */
export interface ConnectionHealthDiagnosis {
  status: "healthy" | "warning" | "blocked" | "unknown" | (string & {});
  situation: ConnectionHealthSituation;
  paths: ConnectionHealthPath[];
  checks: ConnectionHealthCheck[];
  billing: ConnectionHealthBilling[];
}

/** Resposta de `health`. */
export interface PhoneNumberHealth {
  status: string;
  timestamp: string;
  error?: string;
  checks?: Record<string, string>;
  /**
   * Com a saúde da conexão ligada no servidor: o diagnóstico do Início, lido
   * depois da conferência ao vivo. `null` quando a leitura falhou (o que não
   * quer dizer que está tudo bem); ausente quando o servidor não traz, ou o
   * número está fora de operação.
   */
  diagnosis?: ConnectionHealthDiagnosis | null;
  [key: string]: unknown;
}

/**
 * Janela de conversas antigas a importar, em dias (0 = não importar). É a lista
 * conhecida, a que `setHistoryImport` aceita; na resposta, a janela também
 * aceita um número novo que a API passe a oferecer.
 */
export type HistoryImportWindowDays = 0 | 30 | 180;

/** Importação das conversas antigas do número (`GET|PUT …/history-import`). */
export interface HistoryImport {
  /** UUID interno do número. */
  phone_id: string;
  status: HistoryImportStatus | (string & {});
  /** Janela fixada; `null` enquanto ninguém escolheu. */
  window_days: HistoryImportWindowDays | (number & {}) | null;
  /** `customer` (escolhida por alguém) ou `default` (aplicada sozinha); `null` sem janela. */
  window_source: "customer" | "default" | null | (string & {});
  window_set_at: string | null;
  /** A escolha ainda é aceita (`status` = `awaiting_choice` e dentro do prazo). */
  can_choose: boolean;
  /** Janela aplicada se ninguém escolher (hoje, 30). */
  default_window_days: HistoryImportWindowDays | (number & {});
  /** Quando a janela padrão é aplicada sem escolha (20 h depois da conexão). */
  default_at: string;
  /** Fim do prazo da Meta para pedir o histórico (24 h depois da conexão). */
  deadline_at: string;
  /** Quando o número foi conectado. */
  onboarded_at: string;
}

/** Corpo de `phoneNumbers.setHistoryImport`. */
export interface SetHistoryImportParams {
  /** 0 (não importar), 30 ou 180 dias. */
  window_days: HistoryImportWindowDays;
}

/**
 * QR codes com mensagem pronta e link curto do número
 * (`/v1/phone_numbers/{id}/qr-codes`). `{id}` aceita o UUID interno ou o
 * `phone_number_id` da Meta. Lido e gravado direto na Meta.
 */
export class PhoneNumberQrCodes {
  /** @internal Use o recurso que o `BotoZap` já monta, como `client.calendar`. */
  constructor(private readonly client: BotoZap) {}

  /** Lista os QR codes do número (sem a imagem; use `get`). Scope `numbers:read`. */
  list(id: string): Promise<WhatsAppQrCode[]> {
    return this.client.requestItem<WhatsAppQrCode[]>("GET", `/phone_numbers/${enc(id)}/qr-codes`);
  }

  /**
   * Cria um QR code com mensagem pronta (até 140 caracteres) e devolve
   * `qr_image_url` (201). NÃO é idempotente: em 504 `meta_unconfirmed`, liste
   * antes de criar de novo para não duplicar. Scope `numbers:write`.
   */
  create(id: string, params: CreateQrCodeParams): Promise<WhatsAppQrCode> {
    return this.client.requestItem<WhatsAppQrCode>("POST", `/phone_numbers/${enc(id)}/qr-codes`, {
      body: params,
    });
  }

  /**
   * Um QR code com `qr_image_url` no formato pedido (`PNG` padrão, ou `SVG`).
   * A URL é temporária, do CDN da Meta: baixe na hora. Scope `numbers:read`.
   */
  get(id: string, code: string, params: { image_format?: QrImageFormat } = {}): Promise<WhatsAppQrCode> {
    return this.client.requestItem<WhatsAppQrCode>(
      "GET",
      `/phone_numbers/${enc(id)}/qr-codes/${enc(code)}`,
      { query: { image_format: params.image_format } },
    );
  }

  /** Troca a mensagem pronta; código, link e imagem continuam os mesmos. Scope `numbers:write`. */
  update(id: string, code: string, params: { prefilled_message: string }): Promise<WhatsAppQrCode> {
    return this.client.requestItem<WhatsAppQrCode>(
      "PATCH",
      `/phone_numbers/${enc(id)}/qr-codes/${enc(code)}`,
      { body: { prefilled_message: params.prefilled_message } },
    );
  }

  /**
   * Apaga o QR code na Meta, SEM VOLTA: quem escanear o código impresso ou
   * abrir o link passa a ver "expirado". Responde 204. No acesso por OAuth, só
   * Administrador. Scope `numbers:write`.
   */
  delete(id: string, code: string): Promise<void> {
    return this.client.request<void>("DELETE", `/phone_numbers/${enc(id)}/qr-codes/${enc(code)}`);
  }
}

/** Contatos bloqueados no número (`/v1/phone_numbers/{id}/blocked-users`), direto na Meta. */
export class PhoneNumberBlockedUsers {
  /** @internal Use o recurso que o `BotoZap` já monta, como `client.calendar`. */
  constructor(private readonly client: BotoZap) {}

  /**
   * Bloqueados do número, 100 por página. A próxima página vem em
   * `paging.cursors.after` (passe em `after`); `null` quando acabou. Quando o
   * `wa_id` é de um contato da Conta, vêm `contact_id` e `name`. Scope
   * `numbers:read`.
   */
  list(id: string, params: { after?: string } = {}): Promise<CursorList<BlockedUser>> {
    return this.client.requestCursorList<CursorList<BlockedUser>>(
      "GET",
      `/phone_numbers/${enc(id)}/blocked-users`,
      { query: { after: params.after } },
    );
  }

  /**
   * Bloqueia um contato no número, por `contact_id` (contato da Conta neste
   * número) ou `user` (telefone com DDI). Contato bloqueado não manda mensagem
   * nem liga, e o número não envia nada para ele. Regra da Meta: só quem
   * escreveu nas últimas 24 h (senão 422 `block_window_closed`). Outros:
   * `cannot_block_self`, `blocklist_full` (409), `contact_other_number`,
   * `channel_not_supported` (contato do Instagram). Scope `numbers:write`.
   */
  block(id: string, params: BlockUserParams): Promise<BlockUserResult> {
    return this.client.requestItem<BlockUserResult>("POST", `/phone_numbers/${enc(id)}/blocked-users`, {
      body: params,
    });
  }

  /**
   * Desbloqueia pelo `wa_id` da lista (ou telefone com DDI). Para bloquear de
   * novo, o contato precisa ter escrito nas últimas 24 h. Scope `numbers:write`.
   */
  unblock(id: string, user: string): Promise<UnblockUserResult> {
    return this.client.requestItem<UnblockUserResult>(
      "DELETE",
      `/phone_numbers/${enc(id)}/blocked-users/${enc(user)}`,
    );
  }
}

export interface SyncPhoneNumbersParams {
  /** Só as conexões deste Cliente; sem ele, todas as conexões ativas da conta. */
  customer_id?: string;
}

/**
 * Conexão que não sincronizou em `phoneNumbers.sync()`, com o motivo.
 * `code`: `reconnect_required` (reconecte os números daquela conexão em
 * Configurações › Canais, ou mande ao Cliente um link de setup com
 * `customers.createSetupLink` e `allowed_connection_types` só no modo da
 * conexão, `dedicated` ou `coexistence`, como faz o Reconectar do painel) ou
 * `meta_error` (a Meta falhou: sincronize de novo depois). Um código que o SDK
 * ainda não conhece pode chegar: trate como falha genérica e mostre `message`.
 */
export interface PhoneNumberSyncFailure {
  /** A conexão que falhou: o mesmo `waba_connection_id` de `phoneNumbers.list`. */
  waba_connection_id: string;
  /** O Cliente da conexão: o mesmo `customer_id` de `phoneNumbers.list`. */
  customer_id: string;
  code: "reconnect_required" | "meta_error" | (string & {});
  /** O motivo e o que fazer, em português, para mostrar a quem opera. */
  message: string;
}

/** Resultado de `phoneNumbers.sync()`. */
export interface PhoneNumberSyncResult {
  /** Conexões ativas do WhatsApp percorridas. */
  connections: number;
  /** Conexões que a Meta respondeu. */
  synced: number;
  /** Conexões que não sincronizaram: o mesmo que `failures.length`. */
  failed: number;
  /** Números atualizados com o que a Meta devolveu. */
  updated: number;
  /**
   * Uma linha por conexão que não sincronizou, da mais antiga para a mais
   * nova; vazia quando todas sincronizaram.
   */
  failures: PhoneNumberSyncFailure[];
}

/** Números conectados de cada cliente. */
export class PhoneNumbers {
  /** QR codes com mensagem pronta e link curto `wa.me/message`. */
  readonly qrCodes: PhoneNumberQrCodes;
  /** Contatos bloqueados no número. */
  readonly blockedUsers: PhoneNumberBlockedUsers;

  /** @internal Use o recurso que o `BotoZap` já monta, como `client.calendar`. */
  constructor(private readonly client: BotoZap) {
    this.qrCodes = new PhoneNumberQrCodes(client);
    this.blockedUsers = new PhoneNumberBlockedUsers(client);
  }

  /** Lista os números da conta (paginação por offset/página). */
  list(params: ListPhoneNumbersParams = {}): Promise<OffsetList<PhoneNumber>> {
    return this.client.requestOffsetList<OffsetList<PhoneNumber>>(
      "GET",
      "/phone_numbers",
      {
        query: {
          page: params.page,
          per_page: params.per_page,
          customer_id: params.customer_id,
        },
      },
    );
  }

  /**
   * Um número da conta pelo UUID interno ou pelo `phone_number_id` da Meta.
   * Cada chave só acha os números do próprio ambiente: a chave sandbox, o
   * número do sandbox; a de produção, os números reais. O do outro ambiente
   * responde 404 `not_found`, como um que não existe. Scope `numbers:read`.
   */
  get(id: string): Promise<PhoneNumber> {
    return this.client.requestItem<PhoneNumber>(
      "GET",
      `/phone_numbers/${enc(id)}`,
    );
  }

  /**
   * O Sincronizar da tela de Canais: em cada conexão ativa (ou de um Cliente),
   * traz da Meta o número exibido, o nome verificado e `quality_rating`, aplica
   * o nome de exibição aprovado nos números que o BotoZap registrou (a
   * coexistência fica de fora), tira o bloqueio de pagamento que a Meta já
   * liberou e confere o token e a inscrição do app. Quando só parte das
   * conexões falha, a resposta continua de sucesso, e `failures` diz quais
   * falharam e por quê: reconecte as que vierem com `code`
   * `reconnect_required`. Quando nenhuma conexão sincroniza, a resposta é 409
   * `reconnect_required` se todas falharam por acesso (sem autorização
   * guardada, autorização recusada pela Meta, erro 190, ou conta do WhatsApp
   * que ela não deixa mais o app ler ou não acha, erro 100/33 ou 404):
   * reconecte o número em Configurações › Canais e sincronize de novo. Se
   * alguma falhou por outro erro da Meta, 502 `meta_error`: tente de novo em
   * instantes. Sem número conectado (na conta ou no Cliente), 422 `no_phone`;
   * `customer_id` que não é da conta, 422 `invalid_customer`. O limite é o do
   * botão de Canais, somado a ele: 5 por minuto por conta (429
   * `rate_limited`). Scope `numbers:write`.
   */
  sync(params: SyncPhoneNumbersParams = {}): Promise<PhoneNumberSyncResult> {
    return this.client.requestItem<PhoneNumberSyncResult>("POST", "/phone_numbers/sync", { body: params });
  }

  /**
   * Atualiza o nome local (`label`) do Número. É o único campo editável:
   * identidade e dados sincronizados da Meta (`display_phone_number`,
   * `verified_name`, `quality_rating`) não mudam por aqui. `{id}` aceita o
   * UUID interno ou o `phone_number_id` da Meta. Com a chave de produção, o
   * número do sandbox responde 404 `not_found`; a chave sandbox recebe 403
   * `sandbox_forbidden`.
   */
  update(id: string, params: UpdatePhoneNumberParams): Promise<PhoneNumber> {
    return this.client.requestItem<PhoneNumber>(
      "PATCH",
      `/phone_numbers/${enc(id)}`,
      { body: { label: params.label } },
    );
  }

  /**
   * Remove um número. Responde 204 (sem corpo). Com a chave de produção, o
   * número do sandbox responde 404 `not_found`; a chave sandbox recebe 403
   * `sandbox_forbidden`.
   */
  delete(id: string): Promise<void> {
    return this.client.request<void>("DELETE", `/phone_numbers/${enc(id)}`);
  }

  /**
   * Perfil do WhatsApp do número, lido na Meta: Sobre, descrição, endereço,
   * e-mail, sites, categoria e foto. `editable: false` em coexistência.
   * Recusas comuns às configurações do número: `connection_inactive`,
   * `reconnect_required` (409), `meta_rate_limited` (429),
   * `meta_permission_denied` (403), `meta_unavailable` (504) e `meta_error`
   * (502). O número do sandbox responde `not_found` (404), e a chave sandbox
   * recebe `sandbox_forbidden` (403). Scope `numbers:read`.
   */
  getProfile(id: string): Promise<WhatsAppBusinessProfile> {
    return this.client.requestItem<WhatsAppBusinessProfile>("GET", `/phone_numbers/${enc(id)}/profile`);
  }

  /**
   * Muda campos do perfil na Meta e devolve o perfil relido. É o contato
   * público do negócio: mude só a pedido de quem opera. Coexistência responde
   * 409 `coexistence_not_supported`. Pelo acesso OAuth (apps conectados), a
   * API responde 403: só painel e chave de API mudam o perfil. Em 502
   * `saved_unread` a Meta recebeu e a releitura falhou: confira com
   * `getProfile` antes de repetir. Scope `numbers:write`.
   */
  updateProfile(id: string, params: UpdateWhatsAppProfileParams): Promise<WhatsAppBusinessProfile> {
    return this.client.requestItem<WhatsAppBusinessProfile>("PATCH", `/phone_numbers/${enc(id)}/profile`, {
      body: params,
    });
  }

  /**
   * Troca a foto do perfil (`multipart/form-data`, campo `file`; JPG ou PNG
   * até 4 MB) e devolve o perfil relido. Mesmas regras de `updateProfile`
   * (coexistência 409, OAuth 403). Recusas da foto: `invalid_picture` (422),
   * `too_large` (413), `missing_file` (422). Scope `numbers:write`.
   */
  uploadProfilePhoto(id: string, params: UploadProfilePhotoParams): Promise<WhatsAppBusinessProfile> {
    const type = params.mime_type ?? params.file.type;
    const file = params.mime_type && params.file.type !== params.mime_type
      ? new Blob([params.file], { type: params.mime_type })
      : params.file;
    const form = new FormData();
    form.append("file", file, params.file_name ?? (type === "image/png" ? "foto.png" : "foto.jpg"));
    return this.client.requestItem<WhatsAppBusinessProfile>("POST", `/phone_numbers/${enc(id)}/profile/photo`, {
      body: form,
    });
  }

  /**
   * Perguntas prontas (`prompts`, ice breakers) e comandos (`commands`) do
   * número, lidos na Meta. Scope `numbers:read`.
   */
  getConversationalAutomation(id: string): Promise<ConversationalAutomation> {
    return this.client.requestItem<ConversationalAutomation>(
      "GET",
      `/phone_numbers/${enc(id)}/conversational-automation`,
    );
  }

  /**
   * Grava perguntas prontas e/ou comandos na Meta e devolve o que ficou. Campo
   * omitido mantém; lista vazia remove. Gravar conteúdo exige plano com
   * automações (403 `plan_restricted`); só remover é livre. Tocar numa
   * pergunta ou mandar um comando chega como mensagem de texto comum. Scope
   * `numbers:write`.
   */
  updateConversationalAutomation(
    id: string,
    params: UpdateConversationalAutomationParams,
  ): Promise<ConversationalAutomation> {
    return this.client.requestItem<ConversationalAutomation>(
      "PATCH",
      `/phone_numbers/${enc(id)}/conversational-automation`,
      { body: params },
    );
  }

  /** Remove todas as perguntas prontas e comandos do número (livre em qualquer plano). Scope `numbers:write`. */
  clearConversationalAutomation(id: string): Promise<ConversationalAutomation> {
    return this.client.requestItem<ConversationalAutomation>(
      "DELETE",
      `/phone_numbers/${enc(id)}/conversational-automation`,
    );
  }

  /**
   * Quanto das conversas antigas do app WhatsApp Business o número importa
   * (coexistência): estado, janela escolhida e até quando dá para escolher.
   * Número sem importação (não está em coexistência, ou foi conectado antes
   * deste recurso) responde 404 `history_import_not_available`. Scope `numbers:read`.
   */
  getHistoryImport(id: string): Promise<HistoryImport> {
    return this.client.requestItem<HistoryImport>("GET", `/phone_numbers/${enc(id)}/history-import`);
  }

  /**
   * Escolhe quanto importar: `window_days` 0 (nada), 30 ou 180. Vale uma vez
   * por conexão, enquanto `can_choose`; repetir a mesma escolha devolve 200,
   * outra escolha depois responde 409 `history_import_locked`. Sem escolha,
   * o último mês vale 20 h depois da conexão. Scope `numbers:write`.
   */
  setHistoryImport(id: string, params: SetHistoryImportParams): Promise<HistoryImport> {
    return this.client.requestItem<HistoryImport>("PUT", `/phone_numbers/${enc(id)}/history-import`, {
      body: { window_days: params.window_days },
    });
  }

  /**
   * Prontidão do número. Com a conexão ativa, confere ao vivo o token
   * (`checks.token_validity`) e se a Meta manda as mensagens para o BotoZap
   * (`checks.webhook_subscription`). Com o token aceito e a forma de pagamento
   * da conta travada na Meta (bloqueio `meta_payment_method`, mesmo que outro
   * motivo venha antes em `readiness`), confere também se a Meta já liberou e,
   * se liberou, tira o bloqueio na hora (`checks.meta_payment_method`:
   * `cleared`, `blocked` ou `unknown`, quando não deu para conferir agora).
   * Com a saúde da conexão ligada no servidor, traz também `diagnosis`: o
   * diagnóstico do quadro do Início (situação em destaque, as três pistas, as
   * verificações e quem cobra o quê), lido depois da conferência. A assinatura
   * do BotoZap só vem com `billing:read`, e o saldo da IA (verificação e
   * cobrança) só com `agents:read`. `diagnosis` vem `null` quando não dá para
   * dizer agora: a leitura falhou, a Meta não respondeu ou o acesso do número
   * não está guardado (o topo da resposta diz qual).
   * Com a chave de produção, o número do sandbox responde 404 `not_found`; a
   * chave sandbox recebe 403 `sandbox_forbidden`. Scope `numbers:read`.
   */
  health(id: string): Promise<PhoneNumberHealth> {
    return this.client.requestItem<PhoneNumberHealth>(
      "GET",
      `/phone_numbers/${enc(id)}/health`,
    );
  }

  /**
   * Inscreve o BotoZap de novo para receber as mensagens do número, com a
   * autorização já guardada, sem refazer a conexão. Resolve a prontidão
   * `webhooks_lost` quando o app saiu da conta do WhatsApp. Se a conta mudou de
   * portfólio na Meta, devolve `missing`, e autorização recusada pela Meta
   * responde 409 `reconnect_required`: nos dois casos, só o link de setup
   * resolve. `unknown` = a Meta não confirmou agora; confira com `health` em
   * instantes. Scope `numbers:write`.
   */
  resubscribeWebhooks(id: string): Promise<WebhookSubscription> {
    return this.client.requestItem<WebhookSubscription>("POST", `/phone_numbers/${enc(id)}/webhook-subscription`);
  }
}

function enc(id: string): string {
  return encodeURIComponent(id);
}
