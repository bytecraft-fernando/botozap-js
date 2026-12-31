import type {AnyZodObject,ZodRawShape} from 'zod/v3';
import type {ApiIdentity} from './server.js';
import {toolAnnotations,type ToolPolicy} from './permissions.js';
import {FREE_CUSTOMER_NOTE,FREE_NUMBER_NOTE,FREE_SEND_NOTE} from './free-plan-notes.js';
import {CONSENT_SEND_NOTE} from './consent-notes.js';
import {CLOSED_CONVERSATION_SEND_NOTE,MESSAGE_FIELDS_NOTE,MESSAGE_VERSIONS_NOTE,REPLY_CONVERSATION_NOTE,REPLY_TO_NOTE} from './message-notes.js';
import {conversationResultSchema,customerResultSchema,getMessageResultSchema,getPhoneNumberResultSchema,listConversationsResultSchema,listCustomersResultSchema,listMessagesResultSchema,listPhoneNumbersResultSchema,listTemplatesResultSchema,listUsersResultSchema,sendMessageResultSchema,stageReviewReplyResultSchema,templateResultSchema} from './schemas.js';

export type CatalogProfile = 'assistant' | 'full';
const descriptions: Record<string, [string,string]> = {
  get_channel_account: ['Conta de canal','Consulta a conta de canal autorizada para a app.'],
  get_profile: ['Conta conectada','Consulta a identidade da conta autorizada.'],
  open_botozap: ['Pendências','Abre as pendências da conta para escolher o próximo atendimento.'],
  list_radar: ['Pendências do negócio','Consulta pendências priorizadas de um negócio.'],
  open_review_panel: ['Painel de revisão','Abre negócios e pendências para revisar um atendimento.'],
  stage_review_reply: ['Preparar resposta','Prepara uma resposta com histórico para revisão; não envia.'],
  stage_review_template: ['Preparar template aprovado','Prepara o envio de um template já aprovado; não cria nem envia.'],
  review_template_variables: ['Revisar variáveis','Consulta o template e verifica as variáveis antes do envio.'],
  open_agent_cases: ['A IA precisa de ajuda','Consulta alertas não resolvidos, conversas pausadas e casos, agrupados por conversa.'],
  stage_appointment_booking: ['Escolher horário','Consulta disponibilidade e prepara um agendamento para confirmação.'],
  open_live_conversation: ['Acompanhar conversa','Consulta eventos de uma conversa autorizada desde o cursor, sem enviar mensagens.'],
  list_customers: ['Listar negócios','Lista os negócios autorizados sem abrir outra tela.'],
  get_customer: ['Consultar negócio','Consulta um negócio autorizado pelo UUID.'],
  list_conversations: ['Listar conversas','Lista conversas autorizadas, com filtros de negócio e agente pausado.'],
  get_conversation: ['Consultar conversa','Consulta contato, canal, janela de atendimento e estado de uma conversa.'],
  list_messages: ['Histórico de mensagens','Consulta mensagens de uma conversa, com paginação e filtros.'],
  get_message: ['Consultar mensagem','Consulta o conteúdo e o estado de uma mensagem autorizada.'],
  list_contacts: ['Listar contatos','Lista contatos da conta autorizada.'],
  get_contact: ['Consultar contato','Consulta nome e dados de um contato autorizado.'],
  list_templates: ['Listar templates','Lista templates do número autorizado e seu estado de aprovação.'],
  get_template: ['Consultar template','Consulta conteúdo, componentes e variáveis de um template autorizado.'],
  list_phone_numbers: ['Listar números','Lista os números e canais autorizados para escolher a origem.'],
  get_phone_number: ['Consultar número','Consulta os dados do número autorizado usado pelo atendimento.'],
  list_appointments: ['Listar compromissos','Consulta compromissos autorizados da agenda.'],
  get_appointment: ['Consultar compromisso','Consulta um compromisso autorizado pelo UUID.'],
  get_appointment_availability: ['Consultar horários','Consulta horários disponíveis para um serviço e período.'],
  list_appointment_services: ['Listar serviços','Consulta serviços de agenda disponíveis no negócio.'],
  get_opportunity: ['Consultar oportunidade','Consulta uma oportunidade autorizada do CRM.'],
  get_demand: ['Consultar demanda','Consulta uma demanda autorizada do CRM.'],
  list_opportunity_conversations: ['Conversas da oportunidade','Consulta conversas vinculadas à oportunidade autorizada.'],
  list_demand_conversations: ['Conversas da demanda','Consulta conversas vinculadas à demanda autorizada.'],
  ai_cases_list: ['Listar casos da IA','Consulta casos de atendimento que precisam de intervenção humana.'],
  ai_cases_get: ['Consultar caso da IA','Consulta um caso autorizado para revisar contexto e estado.'],
  ai_alerts_list: ['Listar alertas da IA','Consulta alertas por estado; open e acknowledged ainda precisam de revisão.'],
  send_message: ['Enviar mensagem','Envia conteúdo ao destinatário pelo canal autorizado; exige confirmação do usuário e pode produzir efeito irreversível.'],
  reply_to_conversation: ['Responder conversa','Envia uma resposta na conversa autorizada após confirmação explícita.'],
  prepare_send_intent: ['Preparar intenção de envio','Gera a chave de uma nova intenção de envio, sem enviar; preserve a chave ao conferir resultado incerto.'],
  create_template: ['Criar template','Cria uma definição de template e solicita aprovação ao provedor, com permissão do usuário.'],
  create_appointment: ['Criar compromisso','Cria um compromisso e pode sincronizar calendários externos; exige confirmação.'],
  update_appointment: ['Alterar compromisso','Altera um compromisso existente e pode sincronizar calendários externos; exige confirmação.'],
  control_conversation_agent: ['Pausar ou retomar IA','Altera a automação da conversa; retomar pode gerar resposta ao cliente e exige confirmação explícita.'],
  ai_cases_update: ['Atualizar caso da IA','Altera atribuição e estado de um caso; retomar o agente pode gerar resposta ao cliente e exige confirmação.'],
  ai_alerts_update: ['Atualizar alerta da IA','Reconhece ou resolve um alerta autorizado; altera seu estado e exige intenção explícita.'],
  // Booking reads the owner's display name; this helper is app-only.
  list_users: ['Responsáveis da agenda','Consulta nomes dos responsáveis autorizados para a tela de agendamento.'],
};
export const ASSISTANT_TOOLS = new Set(Object.keys(descriptions));

/** O GET de um número segue o ambiente da chave, como a lista (botozap#847). */
const NUMBER_ENVIRONMENT_NOTE =
  "Cada chave só acha os números do próprio ambiente: a chave sandbox, o número do sandbox; a de produção, os números reais. Número do outro ambiente responde 404 not_found, como um que não existe.";

const AGENT_PAUSE_NOTE =
  "agent_paused_at indica quando a IA pausou. Em agent_paused_reason, app_echo indica que alguém respondeu fora do BotoZap, " +
  "pelo app do WhatsApp Business (channel=whatsapp) direto pelo Instagram (channel=instagram) ou pela Página do Facebook (channel=messenger). " +
  "panel indica que uma mensagem foi enviada ou tentada pelo painel ou pela API, ou alguém pausou a IA. " +
  "handoff indica que a IA passou a conversa para a equipe. null indica conversa sem pausa ou pausa antiga sem motivo gravado. " +
  "Trate valor desconhecido como null, sem motivo.";

/**
 * Acréscimos de descrição só do catálogo completo (chave de API e OAuth `full`)
 * em tools que também estão no perfil assistant: a definição revisada do app
 * do ChatGPT fica igual. Tools só do catálogo completo levam o texto direto.
 */
const fullCatalogNotes: Record<string,string> = {
  list_conversations: AGENT_PAUSE_NOTE,
  get_conversation: AGENT_PAUSE_NOTE,
  update_conversation: AGENT_PAUSE_NOTE,
  list_customers: FREE_CUSTOMER_NOTE,
  get_customer: FREE_CUSTOMER_NOTE,
  list_phone_numbers: FREE_NUMBER_NOTE,
  get_phone_number: `${NUMBER_ENVIRONMENT_NOTE} ${FREE_NUMBER_NOTE}`,
  send_message: `${FREE_SEND_NOTE} ${CONSENT_SEND_NOTE} ${REPLY_TO_NOTE} ${CLOSED_CONVERSATION_SEND_NOTE}`,
  reply_to_conversation: `${FREE_SEND_NOTE} ${REPLY_CONVERSATION_NOTE} ${CLOSED_CONVERSATION_SEND_NOTE}`,
  list_messages: MESSAGE_FIELDS_NOTE,
  get_message: `${MESSAGE_FIELDS_NOTE} ${MESSAGE_VERSIONS_NOTE}`,
};
export function fullCatalogDescription(name: string, original: string): string {
  const note=fullCatalogNotes[name];
  return note?`${original} ${note}`:original;
}

/**
 * Saídas congeladas do perfil assistant. O catálogo completo publica campos
 * novos (`plan_suspended`, `opt_out_buttons`) e aceita valor novo nas listas
 * conhecidas (status, direção, papel); no perfil assistant o schema e a
 * projeção validada seguem os mesmos da revisão.
 */
const assistantOutputs: Record<string,AnyZodObject> = {
  list_customers: listCustomersResultSchema,
  get_customer: customerResultSchema,
  list_phone_numbers: listPhoneNumbersResultSchema,
  get_phone_number: getPhoneNumberResultSchema,
  list_templates: listTemplatesResultSchema,
  get_template: templateResultSchema,
  create_template: templateResultSchema,
  send_message: sendMessageResultSchema,
  reply_to_conversation: sendMessageResultSchema,
  list_messages: listMessagesResultSchema,
  get_message: getMessageResultSchema,
  list_conversations: listConversationsResultSchema,
  get_conversation: conversationResultSchema,
  list_users: listUsersResultSchema,
  stage_review_reply: stageReviewReplyResultSchema,
};
export function assistantOutputSchema(name: string, original: AnyZodObject): AnyZodObject {
  return assistantOutputs[name]??original;
}

/**
 * Entradas congeladas do perfil assistant: campos novos do catálogo completo
 * que o app revisado não anuncia nem repassa (`reply_to` de out/2026).
 */
const assistantOmittedInputs: Record<string,readonly string[]> = {
  send_message: ['reply_to'],
  reply_to_conversation: ['reply_to_message_id'],
};
export function assistantInputShape(name: string, shape: ZodRawShape): ZodRawShape {
  const omitted=assistantOmittedInputs[name];
  if(!omitted)return shape;
  return Object.fromEntries(Object.entries(shape).filter(([key])=>!omitted.includes(key)));
}
/** Tira dos argumentos os campos que o perfil assistant não publica. */
export function assistantArgs(name: string, args: Record<string,unknown>): Record<string,unknown> {
  const omitted=assistantOmittedInputs[name];
  if(!omitted)return args;
  return Object.fromEntries(Object.entries(args).filter(([key])=>!omitted.includes(key)));
}

export function parseClientProfiles(value: string | undefined): ReadonlyMap<string,CatalogProfile> {
  const profiles=new Map<string,CatalogProfile>();
  for(const entry of (value??'').split(',').map(v=>v.trim()).filter(Boolean)) {
    const [id,profile,...extra]=entry.split(':').map(v=>v.trim());
    if(extra.length || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id!) || !['assistant','full'].includes(profile!) || profiles.has(id!.toLowerCase()))throw new Error('BOTOZAP_MCP_OAUTH_CLIENT_PROFILES inválido: use UUID:assistant ou UUID:full sem duplicatas.');
    profiles.set(id!.toLowerCase(),profile as CatalogProfile);
  }
  return profiles;
}
export function catalogProfile(identity: ApiIdentity, profiles: ReadonlyMap<string,CatalogProfile>): CatalogProfile {
  return identity.auth_type==='oauth' ? profiles.get(identity.client_id?.toLowerCase()??'')??'assistant' : 'full';
}
export function catalogAllows(name: string, identity: ApiIdentity, profiles: ReadonlyMap<string,CatalogProfile>): boolean {
  return catalogProfile(identity,profiles)==='full' || ASSISTANT_TOOLS.has(name);
}
export function assistantDescriptor(name: string, original: string, policy: ToolPolicy) {
  const copy=descriptions[name];
  return {
    ...(copy?{title:copy[0]}:{}),
    description:copy?`${copy[1]} ${original}`:original,
    annotations:toolAnnotations(policy),
  };
}
