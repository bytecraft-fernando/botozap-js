/** Campanhas de e-mail do Cliente (`/v1/email_campaigns`, prévia). */
import { z } from "zod/v3";
import type {
  CreateEmailCampaignParams, ListEmailCampaignRecipientsParams, ListEmailCampaignsParams, ScheduleEmailCampaignParams, UpdateEmailCampaignParams,
} from "@botozap/sdk";
import { emptyOperationResult, type Register } from "../register.js";
import { emailCampaignListResultSchema, emailCampaignRecipientsResultSchema, emailCampaignResultSchema, emailCampaignTestResultSchema, emptyOperationResultSchema } from "../schemas.js";

const id = z.string().uuid().describe("ID da campanha (uuid interno, de list_email_campaigns).");
const revision = z.number().int().positive().optional().describe("A revision lida: se a campanha mudou depois, 409 campaign_changed.");
const limit = z.number().int().positive().max(100).optional();

const block = z.discriminatedUnion("type", [
  z.object({ type: z.literal("title"), text: z.string().max(5000) }),
  z.object({ type: z.literal("text"), text: z.string().max(5000) }),
  z.object({
    type: z.literal("image"),
    url: z.string().max(2000).describe("Endereço público de um PNG, JPG ou GIF."),
    alt: z.string().max(300).optional().describe("O que a imagem mostra, para quem não a vê."),
    link: z.string().max(2000).optional(),
  }),
  z.object({ type: z.literal("button"), text: z.string().max(100), url: z.string().max(2000) }),
  z.object({ type: z.literal("divider") }),
]);

const tags = z.array(z.string().min(1).max(40)).max(50);

const content = {
  subject: z.string().max(200).optional().describe("Assunto, numa linha. {{nome}} e {{chave_do_campo}} viram os dados do contato."),
  preheader: z.string().max(200).optional().describe("O texto que aparece depois do assunto na caixa de entrada."),
  blocks: z.array(block).max(40).optional().describe("O conteúdo, em blocos. O rodapé, com a empresa e o link de saída, entra sozinho."),
  button_color: z.string().optional().describe("Cor do botão, como #1f5f4f."),
  audience: z
    .discriminatedUnion("kind", [
      z.object({ kind: z.literal("all"), except_tags: tags.optional() }).strict(),
      z.object({ kind: z.literal("selection"), tags: tags.optional(), contact_ids: z.array(z.string().uuid()).max(500).optional() }).strict(),
      z.object({ kind: z.literal("field"), key: z.string().max(40), values: z.array(z.string().min(1).max(500)).min(1).max(50) }),
    ])
    .optional()
    .describe("Quem recebe: all (com except_tags, menos quem tem uma destas tags), selection (quem tem uma das tags, mais os contact_ids) ou field (os contatos com um destes valores num campo). Só recebe quem tem o aceite de Marketing no e-mail."),
};

function registerReading(register: Register): void {
  register(
    "list_email_campaigns",
    "Lista as campanhas de e-mail, da mais nova para a mais antiga, com os números de cada uma e sem os blocos. O e-mail marketing está em prévia. Retorna { data, paging }.",
    {
      customer_id: z.string().uuid().optional().describe("Filtra por cliente."),
      status: z.enum(["draft", "scheduled", "sending", "paused", "completed", "canceled"]).optional(),
      limit,
      after: z.string().optional(),
      before: z.string().optional(),
    },
    emailCampaignListResultSchema,
    (client, args) => client.emailCampaigns.list(args as ListEmailCampaignsParams),
  );

  register(
    "get_email_campaign",
    "Lê uma campanha de e-mail: conteúdo, revision, audience_count (quem recebe hoje; null depois que o envio começa), results, links com os cliques e sending (o ritmo do cliente: daily_limit, sent_today, slow e held_reason) e quota (os e-mails do mês; available é o que uma campanha nova pode usar). Pausada, pause_reason diz por quê e stopped diz se ela não continua mais. Não medimos aberturas. Retorna { data }.",
    { id },
    emailCampaignResultSchema,
    async (client, args) => ({ data: await client.emailCampaigns.get(String(args.id)) }),
  );

  register(
    "list_email_campaign_recipients",
    "Lista quem recebeu a campanha de e-mail e o que aconteceu com cada e-mail. A lista só anda para a frente (after). Retorna { data, paging }.",
    {
      id,
      filter: z.enum(["all", "delivered", "bounced", "complained", "unsubscribed", "clicked", "problem"]).optional().describe("problem = não saiu. Padrão: all."),
      limit,
      after: z.string().optional(),
    },
    emailCampaignRecipientsResultSchema,
    (client, { id: campaign, ...params }) => client.emailCampaigns.listRecipients(String(campaign), params as ListEmailCampaignRecipientsParams),
  );
}

function registerDraft(register: Register): void {
  register(
    "create_email_campaign",
    "Cria o rascunho de uma campanha de e-mail; nada é enviado. O conteúdo pode vir incompleto: o que falta só recusa ao agendar. Recusas: 422 invalid_request, com o campo; 403 plan_restricted (Free) e email_not_enabled (fora da prévia; assinar não libera). Retorna { data }.",
    { customer_id: z.string().uuid().describe("ID do cliente (uuid interno)."), name: z.string().trim().min(1).max(120), ...content },
    emailCampaignResultSchema,
    async (client, args) => ({ data: await client.emailCampaigns.create(args as unknown as CreateEmailCampaignParams) }),
  );

  register(
    "update_email_campaign",
    "Muda o rascunho de uma campanha de e-mail: só os campos que vierem; blocks substitui todos os blocos. Fora do rascunho, 409 campaign_not_draft (desfaça o agendamento com control_email_campaign). Retorna { data }.",
    { id, name: z.string().trim().min(1).max(120).optional(), ...content, revision },
    emailCampaignResultSchema,
    async (client, { id: campaign, ...params }) => ({ data: await client.emailCampaigns.update(String(campaign), params as UpdateEmailCampaignParams) }),
  );

  register(
    "duplicate_email_campaign",
    "Cria um rascunho novo com o mesmo conteúdo e público de uma campanha de e-mail. Retorna { data }.",
    { id },
    emailCampaignResultSchema,
    async (client, args) => ({ data: await client.emailCampaigns.duplicate(String(args.id)) }),
  );

  register(
    "delete_email_campaign",
    "Exclui o rascunho de uma campanha de e-mail. A agendada ou a que já saiu responde 409 campaign_not_draft.",
    { id },
    emptyOperationResultSchema,
    async (client, args) => {
      await client.emailCampaigns.delete(String(args.id));
      return emptyOperationResult();
    },
  );
}

function registerSending(register: Register): void {
  register(
    "test_email_campaign",
    "Manda um teste da campanha de e-mail para alguém da equipe da conta (outro endereço: 422 test_recipient_not_in_team). Não conta como envio. Até 20 por hora. Retorna { data }.",
    { id, to: z.string().trim().min(3).max(254).describe("E-mail de quem é da equipe da conta.") },
    emailCampaignTestResultSchema,
    async (client, args) => ({ data: await client.emailCampaigns.sendTest(String(args.id), String(args.to)) }),
  );

  register(
    "schedule_email_campaign",
    "Envia a campanha de e-mail a pessoas de verdade: agenda para scheduled_at ou começa já com when = now. Confirme o conteúdo, o público (audience_count) e a hora com quem pediu antes de chamar. Sai em ondas: 100 pessoas primeiro (50, com sending.slow), o resto depois da conferência de voltas e reclamações. Recusas: 422 campaign_incomplete (com o que falta), empty_audience, invalid_scheduled_at e not_future; 409 email_domain_not_active, campaign_changed e email_quota_exceeded (o público não cabe no saldo do cliente: menos gente, outro mês ou create_email_pack); 403 email_sending_held, plan_restricted e email_not_enabled. Retorna { data }.",
    {
      id,
      when: z.enum(["now", "scheduled"]).describe("now começa já; scheduled pede scheduled_at."),
      scheduled_at: z.string().optional().describe("ISO 8601 com fuso, como 2026-12-24T09:00:00-03:00."),
      revision,
    },
    emailCampaignResultSchema,
    async (client, args) => {
      if ((args.when === "scheduled") !== (args.scheduled_at !== undefined)) throw new Error("Com when = scheduled, informe scheduled_at; com when = now, não informe.");
      const quando = args.when === "now" ? { start_now: true } : { scheduled_at: args.scheduled_at };
      const params = { ...quando, revision: args.revision } as ScheduleEmailCampaignParams;
      return { data: await client.emailCampaigns.schedule(String(args.id), params) };
    },
  );

  register(
    "control_email_campaign",
    "Controla uma campanha de e-mail: unschedule (desfaz o agendamento e volta a ser rascunho), pause, resume (volta a enviar) ou cancel (encerra: quem ainda não recebeu não recebe mais, sem volta). Fora de hora, 409 wrong_campaign_status; a que parou por reclamações, ou pela segunda vez por voltas, não continua, 403 campaign_stopped; sem saldo de e-mails, resume responde 409 email_quota_exceeded. Retorna { data }.",
    { id, action: z.enum(["unschedule", "pause", "resume", "cancel"]) },
    emailCampaignResultSchema,
    async (client, args) => ({ data: await client.emailCampaigns[args.action as "unschedule" | "pause" | "resume" | "cancel"](String(args.id)) }),
  );
}

export function registerEmailCampaignTools(register: Register): void {
  registerReading(register);
  registerDraft(register);
  registerSending(register);
}
