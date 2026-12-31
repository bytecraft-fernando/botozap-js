/**
 * Status da mensagem enviada. Aceita valor novo, que a API pode acrescentar.
 * Mensagem de voz ouvida continua `read` (o momento fica em
 * `Message.played_at` e no evento `whatsapp.message.played`).
 */
export type MessageStatus = "sent" | "delivered" | "read" | "failed" | (string & {});

/**
 * Mensagem citada (resposta citando). `message_id` é o UUID interno da citada,
 * `null` quando ela não está no histórico do BotoZap; `external_id` é o id do
 * canal (wamid no WhatsApp, mid no Instagram).
 */
export interface MessageReplyTo {
  message_id: string | null;
  external_id: string;
}

/** Citação pedida no envio: `message_id` aceita o UUID interno ou o wamid/mid da mensagem citada. */
export interface ReplyToParam {
  message_id: string;
}

/**
 * Só os valores conhecidos de um campo de enum: tira o `(string & {})` que deixa
 * a resposta aceitar valor novo. Usado na entrada que reaproveita o tipo de um
 * campo da resposta (`Known<AiCase["status"]>`): a lista fechada pega erro de
 * digitação antes da API. Vale só para enum de string: num enum de número,
 * `Known<HistoryImport["window_days"]>` continua com o `(number & {})`, e a
 * entrada usa o tipo com nome (`HistoryImportWindowDays`).
 */
export type Known<T> = T extends string ? (string extends T ? never : T) : T;

/** Canal de uma mensagem/Conta de canal. Valores novos podem surgir. */
export type MessageChannel = "whatsapp" | "instagram" | "messenger" | (string & {});

/**
 * Retorno de POST /v1/messages. Esta rota responde o objeto DIRETO (sem o
 * envelope `{ data }`), por isso o método `messages.send` devolve `SendResult`
 * cru. Todas as OUTRAS rotas de item vêm embrulhadas em `{ data }` (helper `ok`).
 *
 * No WhatsApp o identificador da Meta é `wamid`. Fora dele (Instagram e Messenger) `wamid`
 * vem `null` e o identificador do canal é `external_id` (o `mid` da Meta),
 * acompanhado de `channel`. Ramifique por `channel`/`external_id`, não pela
 * presença de `wamid`.
 */
export interface SendResult {
  /** UUID interno da Mensagem; `null` quando a gravação best-effort falhou (ou a reação não tem alvo no histórico). */
  id: string | null;
  /** ID da mensagem no WhatsApp; `null` fora do WhatsApp. */
  wamid: string | null;
  /** Identificador da mensagem no canal (o `mid` no Instagram). Ausente em respostas do WhatsApp. */
  external_id?: string | null;
  /** Canal do envio. Ausente em respostas do WhatsApp (o canal implícito). */
  channel?: MessageChannel;
  to: string;
  /** Destinatário efetivamente usado após normalização de telefone/BSUID. */
  sent_to?: string;
  status: MessageStatus;
  /** Presente apenas quando a chave é do ambiente sandbox. */
  sandbox?: boolean;
  /** Avisos não bloqueantes (ex.: consentimento do Contato). */
  warnings?: { code: string; message: string }[];
  /**
   * Tipo do envio. WhatsApp: só em `"reaction"`. Instagram: `"text"` ou o tipo
   * da mídia ou `"interactive"`; ausente em reação.
   */
  type?: "reaction" | "interactive" | "text" | "image" | "video" | "audio" | "document" | (string & {});
  /** Só em reação: alvo e ação (`react`/`unreact`). */
  reaction?: SendReactionResult;
  /** Só quando o envio citou outra mensagem (`reply_to`). */
  reply_to?: { message_id: string; external_id: string };
}

/** Eco de `POST /v1/messages` com `type: "reaction"`. */
export interface SendReactionResult {
  /** WhatsApp: UUID interno da mensagem alvo. Instagram: o `mid` do alvo. */
  message_id: string;
  /** wamid da mensagem alvo (só no WhatsApp). */
  wamid?: string;
  /** `""` quando a reação foi retirada. */
  emoji: string;
  action: "react" | "unreact" | (string & {});
}

/**
 * Opção de resposta (quick reply) de um direct do Instagram. `text` (padrão)
 * exige `title` (até 20 caracteres) e aceita `payload` (até 1000; sem ele volta
 * o próprio título). `user_phone_number`/`user_email` são preenchidos pelo
 * Instagram com o dado de quem tocou: não mande `title` nem `payload`.
 */
export type QuickReply =
  | { content_type?: "text"; title: string; payload?: string }
  | { content_type: "user_phone_number" | "user_email" };

/** Componente de template do WhatsApp (header, body, button…). */
export interface TemplatePayload {
  name: string;
  /** A rota exige o objeto `{ code }` (formato da Cloud API) — string solta é rejeitada. */
  language: { code: string };
  components?: unknown[];
}

// ---------------------------------------------------------------------------
// Paginação — dois modelos, espelhando os helpers `okCursor`/`okOffset` da API.
// ---------------------------------------------------------------------------

/** Bloco de paginação por cursor (resposta de `okCursor`). */
export interface CursorPaging {
  cursors: { before: string | null; after: string | null };
  /** Cursor para a próxima página (itens mais antigos); null se não há mais. */
  next: string | null;
  /** Cursor para a página anterior (itens mais novos). */
  previous: string | null;
}

/** Bloco de paginação por offset/página (resposta de `okOffset`). */
export interface OffsetMeta {
  page: number;
  per_page: number;
  total_pages: number;
  total_count: number;
}

/** Lista paginada por cursor: `{ data, paging }`. */
export interface CursorList<T> {
  data: T[];
  paging: CursorPaging;
}

/** Lista paginada por offset/página: `{ data, meta }`. */
export interface OffsetList<T> {
  data: T[];
  meta: OffsetMeta;
}

/** Params de paginação por cursor (`limit`/`after`/`before`). */
export interface CursorParams {
  /** Quantos itens retornar (1..100). */
  limit?: number;
  /** Cursor `paging.next` para avançar (itens mais antigos). */
  after?: string;
  /** Cursor `paging.previous` para voltar (itens mais novos). */
  before?: string;
}

/** Params de paginação por offset/página (`page`/`per_page`). */
export interface OffsetParams {
  page?: number;
  per_page?: number;
}

// ---------------------------------------------------------------------------
// Entidades. Os campos exatos vêm da API; o `id` é sempre o uuid interno.
// ---------------------------------------------------------------------------

/** Slot adicional que o Cliente ocupa (ver `billing.get()`). */
export interface CustomerBusinessSlot {
  slot_id: string;
  /**
   * `true` quando o negócio está pausado porque a fatura do slot venceu há
   * mais de 7 dias. Envios respondem 402 `business_payment_required` até o
   * pagamento.
   */
  paused: boolean;
}

/** Cliente (customer) da sua conta. */
export interface Customer {
  id: string;
  name?: string;
  /**
   * Slot adicional ocupado pelo Cliente; `null` quando ele está no que o plano
   * inclui. Ausente em servidores antigos.
   */
  business_slot?: CustomerBusinessSlot | null;
  /**
   * `true` quando o Cliente passou do teto do plano Free (1 negócio, com canal
   * ou não): continua recebendo, mas não conecta canais e o envio responde 402
   * `free_cap`. Volta sozinho ao assinar ou quando a vaga é liberada (apagar o
   * outro Cliente ou desconectar os canais dele). Vem nas leituras
   * (`list`/`get`); ausente em servidores antigos.
   */
  plan_suspended?: boolean;
  /**
   * Palavras que fazem o contato recusar mensagens (Palavras de saída). Não há
   * lista padrão: só valem as que o Cliente cadastra. `[]` quando não há.
   */
  opt_out_keywords?: string[];
  /** Palavras de volta: o contato que as manda volta a aceitar mensagens. `[]` quando não há. */
  opt_in_keywords?: string[];
  /** Texto que o contato recebe ao recusar. */
  opt_out_confirmation?: string;
  /** Texto que o contato recebe ao voltar a aceitar. */
  opt_in_confirmation?: string;
  [key: string]: unknown;
}

/**
 * Origem da mensagem: `api` (esta API), `app` (Painel ou app WhatsApp Business
 * em coexistência), `history` (histórico importado), `broadcast` (Transmissão).
 * Valores novos podem surgir.
 */
export type MessageSource = "api" | "app" | "history" | "broadcast" | (string & {});

/** Marca de edição gravada em `content.edited`, no WhatsApp e no Instagram. */
export interface MessageEdit {
  /** Quantas vezes a mensagem foi editada. */
  count: number;
  /** Quando foi a última edição (ISO 8601). */
  at: string;
}

/**
 * Versão anterior de uma Mensagem editada: o que ela dizia antes de uma edição.
 * Vem em `versions`, só em `messages.get`.
 */
export interface MessageVersion {
  /** Tipo da Mensagem nesta versão (`text`, `image`...). */
  type: string;
  /** Conteúdo nesta versão, na mesma forma de `content`. */
  content: MessageContent;
  /** Quando esta versão foi substituída pela edição seguinte (ISO 8601). */
  replaced_at: string;
  /** Quem editou: `contact` (o contato) ou `team` (a equipe, no app do WhatsApp Business ou do Instagram). */
  edited_by: "contact" | "team" | (string & {});
}

/**
 * Conteúdo de uma Mensagem. A forma varia por tipo e canal; o SDK só tipa os
 * campos transversais.
 */
export interface MessageContent {
  /** Texto (forma do Instagram); no WhatsApp o texto vem em `text.body`. */
  body?: string;
  /** Presente quando a mensagem foi editada (pelo contato ou pela equipe no app): o conteúdo já é o editado. */
  edited?: MessageEdit;
  /** Private Reply gerada pela IA de comentários do Instagram. */
  source?: string;
  ai_execution_id?: string;
  comment_id?: string;
  [key: string]: unknown;
}

export interface Message {
  id: string;
  /** Canal da Mensagem (`whatsapp` ou `instagram`). */
  channel?: MessageChannel;
  /** Identificador no canal: `wamid` no WhatsApp, `mid` no Instagram. */
  external_id?: string | null;
  /** Conteúdo; `content.edited` aparece quando o contato editou a mensagem. */
  content?: MessageContent;
  /** Quando o remetente apagou a mensagem; `null` quando não apagada. */
  revoked_at?: string | null;
  /**
   * Só em `messages.get`: o que a mensagem dizia antes de cada edição, da mais
   * antiga à mais nova; vazia quando nunca foi editada. Com `content.edited.count`
   * maior que o tamanho da lista, as versões mais antigas não ficaram guardadas.
   */
  versions?: MessageVersion[];
  /** Origem da mensagem (ver `MessageSource`). */
  source?: MessageSource;
  /** Chegada à BotoZap (ISO 8601); chave de `sort=created_at`. */
  created_at?: string;
  /** Data real da mensagem no canal; `null` quando desconhecida. Chave de `sort=event_at`. */
  event_at?: string | null;
  /** Mensagem citada por esta (resposta citando); `null` quando não cita. */
  reply_to?: MessageReplyTo | null;
  /**
   * Mensagem de voz enviada (`voice: true`): quando o contato ouviu pela
   * primeira vez. O status continua `read`.
   */
  played_at?: string | null;
  /** Áudio recebido: transcrição que a IA já fez; resposta em áudio do agente: o texto que ele falou. `null` quando não há. */
  transcription?: string | null;
  [key: string]: unknown;
}

export interface Broadcast {
  id: string;
  [key: string]: unknown;
}

export interface BroadcastRecipient {
  id: string;
  [key: string]: unknown;
}

export interface Contact {
  /** Perfil Instagram, somente leitura; null quando desconhecido. */
  readonly ig_follows_business?: boolean | null;
  readonly ig_followed_by_business?: boolean | null;
  readonly ig_follower_count?: number | null;
  readonly ig_verified?: boolean | null;
  readonly ig_follow_checked_at?: string | null;
  id: string;
  wa_id?: string;
  /** Nome do perfil no canal; a ingestão o sobrescreve a cada inbound. */
  profile_name?: string | null;
  /**
   * Nome que a empresa dá ao Contato (1–200 caracteres). Só a API o grava;
   * `null` quando não definido. Não substitui `profile_name`.
   */
  display_name?: string | null;
  /** Contact tags (stored in metadata.tags); returned by servers with #498. */
  tags?: string[];
  /**
   * Só na resposta de `contacts.create` (201): avisos por canal e finalidade
   * sobre os Consentimentos iniciais. Ausente quando não há aviso.
   */
  warnings?: ContactWarning[];
  [key: string]: unknown;
}

/** Canal de um Consentimento. */
export type ConsentChannel = "whatsapp" | "instagram" | "messenger" | "email";

/** Finalidade de um Consentimento: `marketing` (promoções) ou `utility` (avisos e serviço). */
export type ConsentPurpose = "marketing" | "utility";

/** Estado de um Consentimento: `granted` (aceitou) ou `revoked` (recusou). */
export type ConsentState = "granted" | "revoked";

/**
 * Como o Consentimento foi registrado. `manual` (painel), `import` (planilha),
 * `api` (esta API, inclusive `consent_basis` no envio), `keyword` (Palavra de
 * saída), `conversation_button` (botão do pedido de consentimento na conversa),
 * `contact_keyword` (o próprio contato mandou uma Palavra de volta cadastrada
 * pelo Cliente), `template_button` (o contato tocou num botão de saída marcado
 * no template), `meta_opt_out` (a Meta informou a recusa, erro 131050) e
 * `owner_declaration` (aceite gravado no envio de um follow-up de Marketing com a
 * declaração do dono). Valores novos podem surgir.
 */
export type ConsentOrigin =
  | "manual"
  | "import"
  | "api"
  | "keyword"
  | "conversation_button"
  | "contact_keyword"
  | "template_button"
  | "meta_opt_out"
  | "owner_declaration"
  | (string & {});

/** Um registro de Consentimento do Contato (por canal e finalidade). */
export interface Consent {
  id: string;
  channel: ConsentChannel | (string & {});
  purpose: ConsentPurpose | (string & {});
  state: ConsentState | (string & {});
  origin: ConsentOrigin;
  /** Quem registrou, quando foi uma pessoa; `null` na API e nas origens automáticas. */
  recorded_by: string | null;
  /** Texto livre de evidência (até 500 caracteres); `""` quando não há. */
  evidence: string;
  /** ISO 8601. */
  created_at: string;
}

/** Resposta de `GET /v1/contacts/{id}/consents`. */
export interface ContactConsents {
  /** O registro vigente por canal e finalidade. */
  current: Consent[];
  /** Todos os registros, do mais novo ao mais antigo. */
  history: Consent[];
}

/**
 * Aviso de `POST /v1/contacts` sobre um Consentimento inicial que não valeu.
 * `consent_opted_out`: o contato já recusou (o aceite pedido não foi gravado e
 * ele nasce como Recusou). `consent_unconfirmed`: o contato foi criado, mas não
 * foi possível confirmar o consentimento vigente; consulte `contacts.listConsents`.
 */
export interface ContactWarning {
  code: "consent_opted_out" | "consent_unconfirmed" | (string & {});
  message: string;
  channel: ConsentChannel | (string & {});
  purpose: ConsentPurpose | (string & {});
}

/** Resposta de `conversations.requestConsent` (201). */
export interface ConsentRequestResult {
  /** UUID interno da mensagem; `null` quando a gravação falhou (veja `warnings`). */
  id: string | null;
  /** ID da mensagem no WhatsApp; `null` no Instagram. */
  wamid: string | null;
  conversation_id: string;
  contact_id: string;
  /** Canal do envio. */
  channel: ConsentChannel | (string & {});
  type: "interactive" | (string & {});
  status: "sent" | (string & {});
  /** Destinatário efetivamente usado. */
  sent_to: string;
  /** Finalidades pedidas. */
  purposes: (ConsentPurpose | (string & {}))[];
  /** Texto enviado. */
  body: string;
  /** `send_unrecorded`: a Meta aceitou e o registro falhou; não reenvie. */
  warnings?: { code: string; message: string }[];
}

/** Origem da Conversa: anúncio Click-to-WhatsApp, orgânica ou desconhecida (`null`). */
export type ConversationEntryPoint = "ctwa" | "organic";

/**
 * Último clique em anúncio Click-to-WhatsApp que trouxe o Contato. Só os
 * campos de atribuição; o texto completo do anúncio fica na mensagem.
 */
export interface ConversationReferral {
  /** ID do anúncio ou post na Meta. */
  source_id: string | null;
  source_url: string | null;
  headline: string | null;
  /** Click ID do anúncio (atribuição/conversões). */
  ctwa_clid: string | null;
  /** Quando o BotoZap recebeu o clique (ISO 8601). */
  received_at: string | null;
}

/** Bloco `channel_account` embutido em Conversas, Contatos e Mensagens. */
export interface ChannelAccountRef {
  /** UUID interno da Conta de canal (serve de `from` no envio). */
  id: string;
  channel: MessageChannel;
  /** Telefone formatado no WhatsApp, @username no Instagram, nome da Página no Messenger; pode ser nulo. */
  display: string | null;
}

export interface Conversation {
  id: string;
  /** Pausa do agente aguardando humano (ISO 8601); null quando não pausado. */
  agent_paused_at?: string | null;
  /**
   * `app_echo` indica resposta pelo app do WhatsApp Business ou pelo Instagram,
   * conforme `channel`. `panel` indica envio ou tentativa pelo painel ou pela API,
   * ou pausa manual. Em `handoff`, a IA passou a conversa para a equipe.
   * Sem pausa ou sem motivo registrado, vem `null`. Trate valor novo como `null`.
   */
  agent_paused_reason: "app_echo" | "panel" | "handoff" | (string & {}) | null;
  /** Canal da Conversa (`whatsapp`, `instagram` ou `messenger`). */
  channel?: MessageChannel;
  /** Conta de canal por onde a Conversa acontece (Número, Conta do Instagram ou Página do Facebook). */
  channel_account?: ChannelAccountRef | null;
  /** UUID interno do Número da própria Conversa; `null` fora do WhatsApp. */
  phone_number_id?: string | null;
  contact?: {
    /** Identidade canônica do Contato: telefone ou BSUID no WhatsApp, IGSID no Instagram, PSID no Messenger. */
    wa_id?: string | null;
    phone?: string | null;
    [key: string]: unknown;
  };
  /** `"ctwa"` (anúncio), `"organic"` ou `null` quando desconhecida. */
  entry_point?: ConversationEntryPoint | null | (string & {});
  /** Último referral de anúncio; `null` se a Conversa nunca veio de anúncio. */
  referral?: ConversationReferral | null;
  /**
   * Fim da janela grátis do Free Entry Point informado pela Meta no status de
   * um envio (ISO 8601); `null` fora dela.
   */
  fep_expires_at?: string | null;
  /**
   * ESTIMATIVA do prazo para responder e abrir a janela grátis (último clique
   * + 24h); `null` sem clique recente. Não altera a regra da janela de 24h.
   */
  fep_reply_by?: string | null;
  /** Última mensagem da Conversa (inclui `source` e `revoked_at`); `null` sem mensagens. */
  last_message?: (Partial<Message> & { source?: MessageSource }) | null;
  [key: string]: unknown;
}

export interface Assignment {
  id: string;
  [key: string]: unknown;
}

/**
 * Estado de entrega de um canal com falha. `paused` para só esse canal (na 15ª
 * falha seguida); os outros canais do Endpoint seguem recebendo.
 */
export type WebhookChannelHealthStatus = "degraded" | "paused" | (string & {});

/** Saúde de entrega por canal (`Webhook.channels_health`): só canais com falha. */
export interface WebhookChannelHealth {
  /** Conta de canal (`channel_account.id`); `null` = eventos sem canal. */
  channel_account_id: string | null;
  health_status: WebhookChannelHealthStatus;
  failure_streak: number;
  next_attempt_at: string | null;
  paused_at: string | null;
  last_success_at: string | null;
  last_failure_at: string | null;
  last_response_code: number | null;
}

export interface Webhook {
  id: string;
  /** Cliente cujas entregas o endpoint recebe; `null` = todos os da Conta. */
  customer_id?: string | null;
  /**
   * Canais cujos eventos o Endpoint recebe (ids de `channelAccounts.list`, os
   * mesmos de `channel_account.id` nos payloads). `null` = todos os canais.
   * Vazio quando os canais marcados foram excluídos: o Endpoint não recebe
   * eventos até ser reconfigurado.
   */
  channel_account_ids?: string[] | null;
  /**
   * Saúde por canal, só dos canais com falha (vazio = tudo saudável). A espera,
   * as falhas seguidas e a pausa contam por canal. `health_status` e
   * `failure_streak` do Endpoint resumem o pior canal: `paused` só quando todos
   * os canais com falha estão pausados.
   */
  channels_health?: WebhookChannelHealth[];
  url: string;
  events?: (WebhookCategory | (string & {}))[];
  active?: boolean;
  /** True quando o endpoint tem Authorization no Vault. O valor nunca é devolvido. */
  has_authorization?: boolean;
  /** Segredo HMAC; presente somente na resposta de criação. */
  secret?: string;
  [key: string]: unknown;
}

export interface PhoneNumber {
  id: string;
  /** Nome local do Número no BotoZap (até 100 caracteres); `null` se não definido. */
  label?: string | null;
  /**
   * `true` quando o Número não envia pelo teto do plano Free (1 número), ou
   * porque o Cliente dele está suspenso: continua recebendo, mas o envio
   * responde 402 `free_number_cap` (ou `free_cap`, pelo Cliente). Volta sozinho
   * ao assinar ou ao desconectar o outro número. Ausente em servidores antigos.
   */
  plan_suspended?: boolean;
  [key: string]: unknown;
}

export interface User {
  id: string;
  [key: string]: unknown;
}

/**
 * Os avisos que a Meta mandou à Conta numa hora (`GET /v1/api_logs/meta_hourly`): o total, os que o
 * BotoZap não conseguiu processar e a conta de cada número ou conta do Instagram.
 */
export interface MetaWebhookHour {
  /** O começo da hora (ISO 8601). */
  hour: string;
  received: number;
  /** Os que o BotoZap desistiu de processar; só entram horas depois. */
  failed: number;
  /** A hora ainda não fechou: a contagem é refeita aos 5 minutos de cada hora. */
  partial: boolean;
  channels: { channel_account_id: string; received: number; failed: number }[];
}

export interface ApiLog {
  id: string;
  /** Id da chamada: o mesmo `x-request-id` da resposta. Nulo nos registros antigos e nos avisos da Meta. */
  request_id?: string | null;
  [key: string]: unknown;
}

/**
 * Status de uma entrega de webhook. `limited`: recebida cortada pelo limite de
 * repasse do plano Free; não será tentada.
 */
export type WebhookDeliveryStatus =
  | "pending"
  | "success"
  | "failed"
  | "exhausted"
  | "limited";

export interface WebhookDelivery {
  id: string;
  status?: WebhookDeliveryStatus | (string & {});
  [key: string]: unknown;
}

/**
 * Categorias aceitas em `webhooks.create({ events })`. `app_messages` é opt-in
 * (coexistência: `whatsapp.message.echo`, `.edited`, `.revoked`) e só chega a
 * Endpoints que a assinaram explicitamente; `events` vazio não a recebe.
 * `account` inclui `whatsapp.phone_number.connected`.
 */
export const WEBHOOK_CATEGORIES = [
  "messages",
  "statuses",
  "crm",
  "account",
  "app_messages",
] as const;
export type WebhookCategory = (typeof WEBHOOK_CATEGORIES)[number];

/** Evento autoritativo do stream durável da Conta e ambiente autenticados. */
export interface BotoZapEvent {
  id: string;
  /** Cursor crescente por Conta e ambiente, serializado como string. Cada Evento fica 90 dias no stream. */
  cursor: string;
  /**
   * Tipo do Evento (ex.: `whatsapp.message.received`,
   * `instagram.message.received`). No WhatsApp, a edição e a remoção feitas
   * pelo contato chegam como `whatsapp.message.contact_edited` (o conteúdo
   * novo em `data.edit.content`, o anterior em `data.edit.previous_content`
   * quando a BotoZap já tinha a mensagem) e `whatsapp.message.contact_revoked`
   * (`data.message.revoked_at`, sem o conteúdo apagado). No Instagram, `instagram.message.edited`
   * traz o texto novo em `data.edit` e o conteúdo atualizado (com
   * `content.edited`) em `data.message`; `instagram.message.revoked` traz
   * `data.message.revoked_at`, sem o conteúdo apagado.
   * `instagram.message_rule.failed` registra uma falha de automação e pode
   * ter `message_id: null` (referral sem mensagem). Status de envio do
   * WhatsApp: `whatsapp.message.sent`, `.delivered`, `.read`, `.failed` e
   * `.played` (o contato ouviu uma mensagem de voz enviada com `voice: true`;
   * a mensagem fica com status `read` e `played_at` preenchido). Valores novos
   * podem surgir.
   */
  type: string;
  /**
   * WAMID da mensagem do WhatsApp que originou o Evento. `null` fora do
   * WhatsApp (ex.: Instagram) ou em Eventos sem mensagem; use `external_id`
   * para o identificador genérico do canal.
   */
  message_id: string | null;
  /**
   * Identificador da mensagem no canal de origem: o `wamid` no WhatsApp, o
   * `mid` no Instagram e no Messenger. Pode ser `null` em Eventos sem mensagem.
   */
  external_id: string | null;
  /** UUID interno da Mensagem; pode ser null em status de Broadcast. */
  message_resource_id: string | null;
  occurred_at: string;
  created_at: string;
  data: Record<string, unknown>;
}

/** Automação confirmada no evento instagram.comment.replied. */
export interface InstagramCommentAiAutomation {
  kind: "instagram_comment_ai" | (string & {});
  execution_id: string;
  comment_id: string;
}

export type InstagramCommentAiRepliedEvent = BotoZapEvent & {
  type: "instagram.comment.replied";
  data: {
    channel: "instagram" | (string & {});
    channel_account: ChannelAccountRef;
    external_id: string;
    comment: { id: string; reply_id: string; text: string; timestamp: string };
    automation: InstagramCommentAiAutomation;
    [key: string]: unknown;
  };
};

/** Paginação crescente do stream; `cursor` é seguro para o próximo `after`. */
export interface EventPaging {
  cursor: string;
  next: string | null;
  has_more: boolean;
}

export interface EventList {
  data: BotoZapEvent[];
  paging: EventPaging;
}

/**
 * Retorno de POST /v1/media. A rota responde `{ ingest_id, target, resource }`:
 * `target.kind` diz o pipeline usado (`meta_media` traz `media_id` usável em
 * mensagens; `meta_resumable_asset` traz `handle` reutilizável em templates).
 */
export interface MediaUploadResult {
  ingest_id: string;
  target: {
    kind: "meta_media" | "meta_resumable_asset" | (string & {});
    /** Presente em `kind: "meta_media"` — id usável no envio de mensagens. */
    media_id?: string;
    /** Presente em `kind: "meta_resumable_asset"` — handle reutilizável. */
    handle?: string;
    [key: string]: unknown;
  };
  resource: {
    filename: string;
    mime_type: string;
    size_bytes: number;
    sha256: string;
    source_url: string;
    [key: string]: unknown;
  };
}

/**
 * Retorno de GET /v1/media/:id — metadados de uma mídia RECEBIDA (inbound) já
 * espelhada, mais a `download_url` (URL assinada, efêmera) para baixar o binário.
 * O `id` é o `media_id` da Cloud API (não um uuid interno).
 *
 * `mime_type`/`file_size`/`sha256` podem vir `null` (a Meta nem sempre informa
 * todos). Se a mídia AINDA está sendo espelhada, a rota responde 202 e o SDK
 * lança `BotoZapError` com `code: "media_not_ready"` (ver `media.get`) — nesse
 * caso este objeto nunca é devolvido.
 */
export interface MediaAsset {
  /** media_id da Cloud API. */
  id: string;
  mime_type: string | null;
  /** Tamanho em bytes. */
  file_size: number | null;
  sha256: string | null;
  /** URL assinada para baixar o binário. Válida até `expires_at`. */
  download_url: string;
  /** ISO 8601 — quando a `download_url` deixa de valer. */
  expires_at: string;
}

/**
 * Cor de marca da página do link de setup, como a API devolve: só
 * `primary_color`, em `#rrggbb` minúsculo.
 */
export interface SetupLinkTheme {
  primary_color: string;
}

/** Um registro a colocar no DNS do domínio de e-mail (veja {@link EmailDomain}). */
export interface EmailDomainDnsRecord {
  /**
   * Qual registro é: as 3 assinaturas (`dkim1` a `dkim3`, que já vêm ao
   * conectar; se o envio não respondeu na hora, depois da primeira
   * conferência), o `mx` e o `spf` do endereço de retorno, o `dmarc` e a prova
   * de posse (`proof`).
   */
  key: "dkim1" | "dkim2" | "dkim3" | "mx" | "spf" | "dmarc" | "proof" | (string & {});
  type: "CNAME" | "MX" | "TXT" | (string & {});
  /** O nome completo, com o domínio (o painel de DNS pode pedir só a parte antes dele). */
  name: string;
  value: string;
  /** Só no `MX`; `null` nos outros. */
  priority: number | null;
  /** Se a última conferência achou o registro no DNS. */
  found: boolean;
}

/**
 * O domínio de e-mail do Cliente, de onde saem as campanhas
 * (`/v1/customers/:id/email_domain`). O e-mail marketing está em prévia.
 */
export interface EmailDomain {
  id: string;
  customer_id: string;
  /** O domínio do site, como `loja.com.br`. */
  domain: string;
  /**
   * `pending` até o DNS ter os registros, `active` pronto para enviar, `error`
   * quando a assinatura sumiu do DNS.
   */
  status: "pending" | "active" | "error" | (string & {});
  sender: {
    /** O endereço completo do remetente: `local_part@domain`. */
    address: string;
    local_part: string;
    /** O nome que o contato vê. */
    name: string;
    /** O e-mail que recebe as respostas. */
    reply_to: string;
  };
  dns_records: EmailDomainDnsRecord[];
  /** Até quando a conferência automática roda (3 dias depois de conectar). */
  check_until: string;
  last_checked_at: string | null;
  verified_at: string | null;
}

/** Um bloco do e-mail de uma campanha. A imagem é um PNG, JPG ou GIF num endereço público. */
export type EmailCampaignBlock =
  | { type: "title"; text: string }
  | { type: "text"; text: string }
  | { type: "image"; url: string; alt?: string; link?: string }
  | { type: "button"; text: string; url: string }
  | { type: "divider" };

/**
 * Quem recebe, sempre entre os que deram o aceite: todos (menos quem tem uma das `except_tags`), os que têm um destes
 * valores num campo do contato, ou quem tem uma das `tags` mais os contatos de `contact_ids` (até 500), sem repetir.
 */
export type EmailCampaignAudience =
  | { kind: "all"; except_tags?: string[] }
  | { kind: "field"; key: string; values: string[] }
  | { kind: "selection"; tags?: string[]; contact_ids?: string[] };

/** Os números de uma campanha. Não medimos aberturas. */
export interface EmailCampaignNumbers {
  sent: number;
  delivered: number;
  bounced: number;
  complained: number;
  unsubscribed: number;
  clicked: number;
}

/** Uma campanha de e-mail na lista, sem os blocos (`/v1/email_campaigns`). */
export interface EmailCampaignSummary {
  id: string;
  customer_id: string;
  name: string;
  subject: string;
  preheader: string;
  button_color: string;
  audience: EmailCampaignAudience;
  status: "draft" | "scheduled" | "sending" | "paused" | "completed" | "canceled" | (string & {});
  /** Muda a cada gravação do rascunho; serve para não passar por cima de outra pessoa. */
  revision: number;
  scheduled_at: string | null;
  started_at: string | null;
  finished_at: string | null;
  paused_at: string | null;
  /** Por que pausou: `manual`, `bounce` (voltas), `complaint` (reclamações), `domain`, `tenant` (o provedor parou o domínio), `plan` ou `content`. */
  pause_reason: "manual" | "bounce" | "complaint" | "domain" | "tenant" | "plan" | "content" | "quota" | (string & {}) | null;
  /** Parou de vez: não continua mais. */
  stopped: boolean;
  /** Quando sai a próxima onda. */
  next_wave_at: string | null;
  created_at: string;
  updated_at: string;
  results: EmailCampaignNumbers;
}

/** A campanha inteira, com o conteúdo, os cliques e o ritmo do envio. */
export interface EmailCampaign extends Omit<EmailCampaignSummary, "results"> {
  blocks: EmailCampaignBlock[];
  /** Quem recebe hoje; `null` depois que o envio começa. */
  audience_count: number | null;
  results: EmailCampaignNumbers & {
    /** As voltas de endereço que não existe. */
    bounced_permanent: number;
    total: number;
    pending: number;
    failed: number;
    skipped: number;
    unknown: number;
  };
  links: { label: string; url: string; clicks: number }[];
  /** O ritmo do Cliente, somando todas as campanhas dele. */
  sending: {
    daily_limit: number;
    sent_today: number;
    /** De 50 em 50, nos 30 dias depois de uma pausa por voltas. */
    slow: boolean;
    /** O BotoZap parou o envio do Cliente (`bounce`, `complaint` ou `support`); só o suporte libera. */
    held_reason: string | null;
  };
  /** Os e-mails do Cliente no mês do calendário de São Paulo, somando todas as campanhas dele. */
  quota: {
    monthly_limit: number;
    sent_this_month: number;
    included_left: number;
    /** O que resta dos pacotes comprados (`emailPacks`); usado depois dos incluídos, não vence. */
    pack_balance: number;
    /** O que uma campanha nova pode usar neste mês, já sem o que as outras seguram. Acima disso, agendar responde 409 `email_quota_exceeded`. */
    available: number;
  };
}

/** A compra de um pacote de e-mails. */
export interface EmailPack {
  id: string;
  /** `null` quando o Cliente foi excluído depois. */
  customer_id: string | null;
  emails: number;
  amount_cents: number;
  status: "open" | "paid" | "expired" | "refunded" | "failed" | (string & {});
  /** O Pix vale 24 horas. */
  expires_at: string;
}

export interface EmailPackPix extends EmailPack {
  /** `payload` é o copia e cola; `encoded_image`, o QR em PNG base64. */
  pix: { payload: string; encoded_image: string } | null;
}

/** Uma pessoa da campanha e o que aconteceu com o e-mail dela. */
export interface EmailCampaignRecipient {
  id: string;
  /** `null` quando o contato foi apagado depois. */
  contact_id: string | null;
  email: string | null;
  name: string | null;
  status: string;
  /** Por que não saiu, quando não saiu. */
  detail: string | null;
  sent_at: string | null;
  delivered_at: string | null;
  clicked_at: string | null;
  bounced_at: string | null;
  bounce_type: "permanent" | "transient" | (string & {}) | null;
  complained_at: string | null;
  unsubscribed_at: string | null;
  /** O motivo que a pessoa escolheu ao sair, quando escolheu. */
  unsubscribe_reason: string | null;
}

/**
 * Link de setup de um cliente (Embedded Signup no WhatsApp, login do Instagram
 * no Instagram, janela do Facebook no Messenger). Shape do contrato
 * (ver `/v1/customers/:id/setup_links`): a `url` embute o token opaco; o token
 * cru nunca é exposto separadamente.
 */
export interface SetupLink {
  id: string;
  /** Canal que o link conecta (cada link conecta um canal só). */
  channel: "whatsapp" | "instagram" | "messenger" | (string & {});
  status: string;
  /**
   * Andamento da conexão. Apesar do nome, vale para todos os canais: num link do
   * Instagram ou do Messenger passa a `completed` quando a conta ou a Página
   * conecta.
   */
  whatsapp_setup_status: string;
  /** `/whatsapp/setup/<token>`, `/instagram/setup/<token>` ou `/messenger/setup/<token>`, conforme o canal. */
  url: string;
  /** Modos do WhatsApp; sempre `[]` em links do Instagram e do Messenger. */
  allowed_connection_types: string[];
  /**
   * Legado: `null` em links novos. A página do link é sempre em português,
   * qualquer que seja o valor.
   */
  language: string | null;
  /**
   * Destino depois de concluir; recebe `setup_link_id` e `status=completed`
   * (a query string da URL é preservada, o token nunca é enviado).
   */
  success_redirect_url: string | null;
  /**
   * Destino com `status=failed` (link esgotado) ou `status=cancelled` (o
   * Cliente voltou num erro recuperável; o link segue válido), mais
   * `setup_link_id`.
   */
  failure_redirect_url: string | null;
  /**
   * Cor de marca da página do link (WhatsApp e Instagram), ou `null` para as
   * cores padrão. A página usa a cor nos botões, links e destaques, nos temas
   * claro e escuro, e ajusta a luminosidade só o necessário para o texto ficar
   * legível (contraste AA do WCAG).
   */
  theme_config: SetupLinkTheme | null;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
  /**
   * O que acontece na cobrança quando o Cliente conectar (conferência só de
   * leitura). `null` quando não deu para conferir agora; ausente em servidores
   * antigos.
   */
  connection_billing?: ConnectionBilling | null;
  [key: string]: unknown;
}

/**
 * Resultado previsto da conexão: `included` (entra no que o plano inclui),
 * `occupies_slot` (usa um slot vazio), `creates_slot` (compra um slot novo de
 * R$ 47/mês) ou `refused` (a conexão será recusada; veja `reason`).
 */
export type ConnectionBillingOutcome =
  | "included"
  | "occupies_slot"
  | "creates_slot"
  | "refused"
  | (string & {});

/**
 * Por que a conexão será recusada: `free_cap` (Free ou teste: assine o plano),
 * `slot_limit` (já há 2 slots com fatura em aberto: pague uma),
 * `billing_customer_required` (conta sem cadastro de cobrança: fale com o
 * suporte) ou `capacity_required` (compre um slot antes de conectar).
 */
export type ConnectionBillingRefusal =
  | "free_cap"
  | "slot_limit"
  | "billing_customer_required"
  | "capacity_required"
  | (string & {});

/** Cobrança prevista para a conexão de um link de setup. */
export interface ConnectionBilling {
  outcome: ConnectionBillingOutcome;
  /** 4700 em `creates_slot`; `null` nos demais. */
  amount_cents: number | null;
  /** Preenchido só em `refused`. */
  reason: ConnectionBillingRefusal | null;
  /** Texto em português para mostrar ao usuário. */
  message: string;
}
