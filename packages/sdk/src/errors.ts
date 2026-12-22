/**
 * Detalhes da recusa de um envio. `outcome` e `retry` decidem se repetir é
 * seguro, então o SDK só repassa os valores desta lista: um valor que ele não
 * conhece chega como `undefined`, e se trata como `unknown`.
 */
export type SendFailureDetails = {
  outcome?: "rejected" | "accepted" | "unknown";
  retry?: "backoff" | "after_correction" | "reconcile_first" | "unknown";
  /**
   * Código numérico da Meta quando ela recusou o envio (`error.meta_code`, ex.:
   * 131026), em `messages.send` e afins e em `conversations.requestConsent`.
   * Só vem quando a Meta informou um código inteiro.
   */
  metaCode?: number;
};

/**
 * Toda falha de uma chamada do SDK. Da API, carrega o envelope de erro
 * `{ error: { code, message } }`, o status HTTP e os headers da resposta (úteis
 * num 429 para ler `Retry-After` / `X-RateLimit-*`; nenhum header do request,
 * que carrega a chave, entra aqui). Nas falhas que o próprio SDK cria (rede,
 * cancelamento, validação local, resposta fora do formato), não há headers e
 * `status` é 0, com três exceções: `invalid_credential` (401, credencial
 * malformada, sem ir à API), `conversation_recipient_unavailable` (422,
 * `conversations.reply` numa conversa cujo Contato não tem `wa_id` nem
 * `phone`, sem enviar) e `upload_transport_error` quando o armazenamento recusa o arquivo de
 * um upload da IA (com o status que ele devolveu). Ramifique pelo `code`.
 */
export class BotoZapError extends Error {
  readonly code: string;
  readonly status: number;
  readonly outcome?: SendFailureDetails["outcome"];
  readonly retry?: SendFailureDetails["retry"];
  readonly metaCode?: SendFailureDetails["metaCode"];
  /**
   * Headers da resposta, só quando a API respondeu com erro, inclusive no
   * `http_error`. Ausente nas outras falhas: rede, cancelamento, validação
   * local, resposta fora do formato e recusa do armazenamento num upload.
   */
  readonly headers?: Record<string, string>;

  constructor(
    code: string,
    message: string,
    status: number,
    headers?: Record<string, string>,
    details?: SendFailureDetails,
  ) {
    super(message);
    this.name = "BotoZapError";
    this.code = code;
    this.status = status;
    this.headers = headers;
    this.outcome = details?.outcome;
    this.retry = details?.retry;
    this.metaCode = details?.metaCode;
  }
}

/**
 * Falha local, antes de qualquer requisição: parâmetro que o SDK recusa (por
 * exemplo `sendMedia` sem `link` nem `file_id`). Mesmo `code` da recusa da API
 * para pedido inválido, com `status` 0 porque não houve resposta HTTP.
 * @internal
 */
export function invalidRequest(message: string): BotoZapError {
  return new BotoZapError("invalid_request", message, 0);
}

/**
 * Códigos de erro conhecidos da API (não exaustivo; valores novos podem surgir).
 * Envio (POST /v1/messages): `invalid_reaction`, `missing_reaction_target`,
 * `reaction_target_not_found`, `reaction_target_invalid`,
 * `reaction_target_expired`, `unsupported_type`, `free_form_limit_reached`
 * (429, limite 1:1 do Free). Plano: `plan_restricted` e `feature_unavailable`
 * (403 ou 422, conforme a rota; as rotas de cada um e a exceção da Regra de
 * comentário com `live: true` estão em {@link isPlanError}),
 * `free_number_cap` (402, setup além do teto de Números do Free
 * ou envio por um Número suspenso no Free), `free_cap` (402, criar o 2º Cliente
 * no Free ou enviar por um Cliente suspenso no Free). Consentimento:
 * `consent_opted_out` (409, registrar aceite sobre uma recusa do contato; nada é
 * gravado), `consent_revoked` (422, envio de template de marketing a quem
 * recusou, também quando a recusa foi por outro número da Conta; `consent_basis`
 * não desfaz); só o próprio contato volta a aceitar. Pedido de consentimento
 * (`conversations.requestConsent`): `outside_window` (WhatsApp) e `window_closed`
 * (Instagram) com a janela de 24h fechada, `channel_not_supported`. IA:
 * `provider_not_enabled` (422, provedor descontinuado: o catálogo aceita só
 * `openai` e `anthropic`; vale na credencial nova, ao ativar ou trocar a chave,
 * revalidar, nos vínculos de provedor e ao salvar agente com provedor
 * descontinuado). Busca no conhecimento e diagnóstico: `insufficient_credit`
 * (422, saldo disponível insuficiente) e `budget_exceeded` (422, a operação
 * excederia o limite mensal do Cliente, inclusive com chave própria) exigem correção. Em 503
 * `embedding_unavailable` ou `unavailable`, aguarde antes de repetir.
 * Conexão: `not_connected` (409, número desconectado ou sem
 * token no envio, na mídia, no pedido de consentimento, em transmissão e ao criar template). Acesso:
 * `ip_not_allowed` (403, chave com lista de IPs autorizados e chamada de outro
 * IP), `admin_required` (403, registro de atividades só para Administrador),
 * `gone` (410, rota removida; nenhuma ação é necessária, como as de
 * data-use da IA). Cobrança:
 * `business_payment_required` (402 no envio: o negócio está pausado porque a
 * fatura do slot venceu há mais de 7 dias; pague e envie de novo),
 * `plan_required` (402, comprar slot no Free ou teste), `slot_limit` (402, já há
 * 2 slots com fatura em aberto), `billing_customer_required` (402, conta sem
 * cadastro de cobrança), `slot_in_use` (409, cancelar slot ocupado).
 * "Digitando…" (`conversations.typing`): `no_inbound_message` (409, a conversa
 * não tem mensagem recebida do contato), `meta_error` (422/502, recusa ou falha
 * da Meta; a resposta pode ser enviada normalmente). Configurações do número
 * (`phoneNumbers.getProfile` e afins): `connection_inactive` e
 * `reconnect_required` (409), `coexistence_not_supported`
 * (409, mudar o perfil de número em coexistência), `meta_rate_limited` (429),
 * `meta_permission_denied` (403), `meta_invalid_parameter` (422),
 * `meta_unavailable` (504, leitura), `meta_unconfirmed` (504, escrita sem
 * confirmação: confira antes de repetir), `saved_unread` (502, gravado na Meta
 * e não relido), `invalid_picture` (422); bloqueio: `block_window_closed` (422,
 * só quem escreveu nas últimas 24 h), `cannot_block_self` (422),
 * `blocklist_full` (409), `contact_other_number` (422). Resposta citando
 * (`reply_to`): `reply_target_not_found` (422, a citada não está nesta
 * conversa), `reply_target_unavailable` (422, reação, apagada ou envio que não
 * saiu). Mensagem de voz (`voice: true`): `invalid_voice` (422, link que não é
 * .ogg/Opus), `unsupported_voice` (422, Instagram). Conversas antigas
 * (`phoneNumbers.getHistoryImport`/`setHistoryImport`):
 * `history_import_not_available` (404, número sem importação),
 * `history_import_locked` (409, a escolha já foi feita ou o prazo acabou).
 * Nas configurações do número, nas conversas antigas, na saúde
 * (`phoneNumbers.health`), no rótulo e na remoção (`phoneNumbers.update` e
 * `delete`), o número do sandbox responde `not_found` (404) à chave de
 * produção, e a chave sandbox recebe `sandbox_forbidden` (403).
 * Template: `sandbox_not_supported` (422, editar template no sandbox); em
 * `templates.sync`, `templates.delete` e `templates.update` com `components`,
 * `reconnect_required` (409, a Meta recusou a autorização ou não deixa mais
 * ler a conta: reconecte o número) e `meta_error` (502, outra falha da Meta);
 * no `delete` e no `update`, `not_found` (404) também quando a Meta não acha
 * mais o template (veja cada método). Sincronizar números
 * (`phoneNumbers.sync`), quando nenhuma conexão sincroniza:
 * `reconnect_required` (409, todas falharam por acesso) ou `meta_error` (502,
 * alguma por outro erro da Meta). Recusa da Meta no envio e no pedido de
 * consentimento: `meta_error`, com o código da Meta em
 * {@link BotoZapError.metaCode} quando houver. Reenvio de entrega
 * (`webhookDeliveries.replay`): `delivery_not_replayable` (409, a
 * entrega não está `exhausted` nem `limited`), `forward_limit_reached` (409,
 * entrega `limited` e o limite de repasse do mês acabou),
 * `replay_rate_limited` (429, muitos reenvios seguidos).
 *
 * Do próprio SDK, com `status` 0 salvo onde se diz outro: `network_error`
 * (falha de rede, também no meio da leitura da resposta), `timeout` (o
 * `signal` do chamador venceu o prazo, como `AbortSignal.timeout`; pode
 * repetir), `aborted` (o `signal` do chamador cancelou por outro motivo; não
 * repita), `malformed_response` (resposta fora do formato que o método espera),
 * `http_error` (resposta de erro sem o envelope `{ error }`, com o status
 * HTTP), `invalid_request` (parâmetro recusado antes de chamar a API; da API,
 * vem com o status HTTP), `invalid_credential` (status 401, sem ir à API: a
 * chave ou o token com espaço ou com vírgula, ou o token vazio que o provider de
 * `accessToken` devolve), `access_token_error` (o provider de `accessToken`
 * falhou), `invalid_upload_url` e `upload_transport_error` (upload direto da IA;
 * com o status do armazenamento quando ele recusa o arquivo). O
 * `conversations.reply` também falha sem enviar, com
 * `conversation_recipient_unavailable` (422), quando o Contato da conversa não
 * tem `wa_id` (o telefone, o BSUID ou, no Instagram, o IGSID) nem `phone`.
 */
export type BotoZapErrorCode =
  | "network_error"
  | "timeout"
  | "aborted"
  | "malformed_response"
  | "http_error"
  | "invalid_credential"
  | "access_token_error"
  | "invalid_upload_url"
  | "upload_transport_error"
  | "invalid_request"
  | "unsupported_type"
  | "invalid_reaction"
  | "missing_reaction_target"
  | "reaction_target_not_found"
  | "reaction_target_invalid"
  | "reaction_target_expired"
  | "free_form_limit_reached"
  | "quota_exceeded"
  | "plan_restricted"
  | "free_number_cap"
  | "free_cap"
  | "feature_unavailable"
  | "provider_not_enabled"
  | "insufficient_credit"
  | "budget_exceeded"
  | "embedding_unavailable"
  | "consent_opted_out"
  | "consent_revoked"
  | "outside_window"
  | "window_closed"
  | "channel_not_supported"
  | "not_connected"
  | "ip_not_allowed"
  | "admin_required"
  | "gone"
  | "business_payment_required"
  | "plan_required"
  | "slot_limit"
  | "slot_in_use"
  | "billing_customer_required"
  | "sandbox_forbidden"
  | "forbidden_scope"
  | "forbidden_oauth_action"
  | "account_deletion_in_progress"
  | "invalid_json"
  | "invalid"
  | "invalid_pack"
  | "invalid_document"
  | "invalid_email"
  | "credit_not_enabled"
  | "not_found"
  | "rate_limited"
  | "provider_error"
  | "billing_not_configured"
  | "unavailable"
  | "no_inbound_message"
  | "meta_error"
  | "sandbox_not_supported"
  | "connection_inactive"
  | "reconnect_required"
  | "coexistence_not_supported"
  | "meta_rate_limited"
  | "meta_permission_denied"
  | "meta_invalid_parameter"
  | "meta_unavailable"
  | "meta_unconfirmed"
  | "saved_unread"
  | "invalid_picture"
  | "block_window_closed"
  | "cannot_block_self"
  | "blocklist_full"
  | "contact_other_number"
  | "reply_target_not_found"
  | "reply_target_unavailable"
  | "invalid_voice"
  | "unsupported_voice"
  | "history_import_not_available"
  | "history_import_locked"
  | "delivery_not_replayable"
  | "forward_limit_reached"
  | "replay_rate_limited"
  | (string & {});

/** Códigos que indicam limite ou restrição do plano contratado (veja {@link isPlanError}). */
export const PLAN_ERROR_CODES = [
  "plan_restricted",
  "free_form_limit_reached",
  "free_number_cap",
  "free_cap",
  "feature_unavailable",
] as const;

/**
 * True quando o erro é recusa por plano: assinar resolve, repetir não. Decide
 * pelo `code`, em qualquer status, porque o status sozinho não diz que é plano:
 * 403 também é falta de escopo (`forbidden_scope`), e 422 também é campo
 * inválido. Reconhece:
 *
 * - `plan_restricted`, com 403 nas escritas de IA, Agenda, Calendário,
 *   Jornadas e execuções de jornada, Regras de mensagem do Direct, Perguntas e
 *   menu, automação do número, IA dos comentários e domínio de e-mail
 *   (`customers.connectEmailDomain` e `checkEmailDomain`) e campanhas de e-mail
 *   (`emailCampaigns` e `emailPacks.create`), ou com 422 no funil (`contactStages` e
 *   `contacts.update` com `stage_id`), nas Regras de comentário e nas
 *   transmissões;
 * - `feature_unavailable`, com 403 em todo o CRM (`opportunities`, `demands`) e
 *   no Radar, leituras incluídas, ou com 422 nas propostas comerciais da IA
 *   (`request` e `decide`) numa Conta que tem os agentes de IA e não tem o CRM;
 * - `free_form_limit_reached` (429, limite de respostas 1:1 do Free);
 * - `free_number_cap` e `free_cap` (402, teto de números e de Clientes do Free).
 *
 * Um caso usa o mesmo código e não é plano: a Regra de comentário com
 * `live: true` responde 422 `feature_unavailable` enquanto as lives estão em
 * liberação, em qualquer plano. Ali `isPlanError` é `true`, mas assinar não
 * resolve: escolha um post. Em `createCommentRule` e `updateCommentRule` com
 * `live: true`, trate `feature_unavailable` antes do `isPlanError`. A rota de
 * cada recusa está na
 * [Referência da API](https://botozap.com.br/docs/referencia#recurso-fora-do-plano).
 *
 * Esta e as outras funções `is*` estreitam para `BotoZapError` com aquele `code`:
 * depois de um `instanceof BotoZapError`, o ramo falso continua `BotoZapError`.
 */
export function isPlanError(
  error: unknown,
): error is BotoZapError & { readonly code: (typeof PLAN_ERROR_CODES)[number] } {
  return (
    error instanceof BotoZapError &&
    (PLAN_ERROR_CODES as readonly string[]).includes(error.code)
  );
}

/**
 * True quando o envio foi recusado porque o negócio está pausado: a fatura do
 * slot venceu há mais de 7 dias. Pagar a fatura libera na hora; repetir antes
 * disso não adianta. Não é recusa de plano ({@link isPlanError} é `false`).
 */
export function isBusinessPaymentRequired(
  error: unknown,
): error is BotoZapError & { readonly code: "business_payment_required" } {
  return error instanceof BotoZapError && error.code === "business_payment_required";
}

/**
 * True quando a API recusou por causa do teto de 1 negócio (Cliente) do plano
 * Free (402 `free_cap`): criar o 2º Cliente (`customers.create`) ou enviar por
 * um Cliente suspenso. O Cliente suspenso (`plan_suspended: true`) continua
 * recebendo, mas não conecta canais nem envia. Libera na hora ao assinar; no
 * Free, apagar o outro Cliente (ou, no envio, desconectar os canais dele)
 * libera a vaga. Repetir antes disso não adianta. É recusa de plano
 * ({@link isPlanError} é `true`).
 */
export function isFreeCap(error: unknown): error is BotoZapError & { readonly code: "free_cap" } {
  return error instanceof BotoZapError && error.code === "free_cap";
}

/**
 * True quando a API recusou por causa do teto de 1 número do plano Free (402
 * `free_number_cap`): enviar por um Número suspenso ou conectar outro número
 * no setup. O Número suspenso (`plan_suspended: true`) continua recebendo, mas
 * não envia. Libera na hora ao assinar ou ao desconectar o outro número;
 * repetir antes disso não adianta. É recusa de plano ({@link isPlanError} é
 * `true`).
 */
export function isFreeNumberCap(
  error: unknown,
): error is BotoZapError & { readonly code: "free_number_cap" } {
  return error instanceof BotoZapError && error.code === "free_number_cap";
}

/**
 * True quando a API recusou registrar um aceite porque o contato recusou
 * mensagens (409 `consent_opted_out`, em `contacts.recordConsent`). Nada foi
 * gravado e repetir não adianta: só o próprio contato volta a aceitar (botão do
 * pedido de consentimento ou Palavra de volta cadastrada pelo Cliente).
 */
export function isConsentOptedOut(
  error: unknown,
): error is BotoZapError & { readonly code: "consent_opted_out" } {
  return error instanceof BotoZapError && error.code === "consent_opted_out";
}

/**
 * True quando o envio de um template de marketing foi recusado porque o
 * contato recusou marketing (422 `consent_revoked`), sem enviar. Vale também
 * para quem recusou por outro número da mesma Conta. `consent_basis` não desfaz
 * a recusa; só o contato volta a aceitar.
 */
export function isConsentRevoked(
  error: unknown,
): error is BotoZapError & { readonly code: "consent_revoked" } {
  return error instanceof BotoZapError && error.code === "consent_revoked";
}

/**
 * True quando a API recusou porque o número está desconectado ou sem token de
 * acesso (409 `not_connected`): envio, mídia, pedido de consentimento, transmissão ou template.
 * Reconecte o número em Canais; repetir antes disso não adianta.
 */
export function isNotConnected(
  error: unknown,
): error is BotoZapError & { readonly code: "not_connected" } {
  return error instanceof BotoZapError && error.code === "not_connected";
}
