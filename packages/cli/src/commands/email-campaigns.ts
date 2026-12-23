import { Command } from "commander";
import type { BotoZap, CreateEmailCampaignParams, EmailCampaign, ListEmailCampaignRecipientsParams, UpdateEmailCampaignParams } from "@botozap/sdk";
import { readInput } from "./attendance.js";
import { YES_FLAG, YES_HELP, confirmDestructive, context, toInt } from "./shared.js";
import { printCursorFooter, printDetail, printJson, printLine, printSuccess, printTable } from "../output.js";

function printCampaign(c: EmailCampaign): void {
  printDetail({
    id: c.id,
    customer_id: c.customer_id,
    name: c.name,
    subject: c.subject,
    status: c.status,
    revision: c.revision,
    scheduled_at: c.scheduled_at,
    pause_reason: c.pause_reason,
    audience_count: c.audience_count,
    blocks: c.blocks.length,
    sent: `${c.results.sent} de ${c.results.total}`,
    delivered: c.results.delivered,
    bounced: c.results.bounced,
    complained: c.results.complained,
    unsubscribed: c.results.unsubscribed,
    clicked: c.results.clicked,
    sent_today: `${c.sending.sent_today} de ${c.sending.daily_limit}`,
    emails_available: c.quota?.available,
  });
  if (c.sending.held_reason) printLine("O envio de e-mail deste cliente está parado. Fale com o suporte.");
}

type Action = { name: string; description: string; done: string; run: (client: BotoZap, id: string) => Promise<EmailCampaign> };

const ACTIONS: Action[] = [
  { name: "duplicate", description: "Cria um rascunho com o mesmo conteúdo e público", done: "Rascunho criado.", run: (c, id) => c.emailCampaigns.duplicate(id) },
  { name: "unschedule", description: "Desfaz o agendamento: a campanha volta a ser rascunho", done: "Agendamento desfeito.", run: (c, id) => c.emailCampaigns.unschedule(id) },
  { name: "pause", description: "Pausa a campanha em envio", done: "Campanha pausada.", run: (c, id) => c.emailCampaigns.pause(id) },
  { name: "resume", description: "Continua a campanha pausada", done: "Campanha de volta ao envio.", run: (c, id) => c.emailCampaigns.resume(id) },
];

function registerDraft(campaigns: Command): void {
  campaigns
    .command("list")
    .description("Lista as campanhas, da mais nova para a mais antiga (paginação por cursor)")
    .option("--customer <id>", "filtra por cliente")
    .option("--status <status>", "filtra por status (draft|scheduled|sending|paused|completed|canceled)")
    .option("--limit <n>", "quantidade por página")
    .option("--after <cursor>", "cursor da próxima página")
    .option("--before <cursor>", "cursor da página anterior")
    .action(async (opts, cmd: Command) => {
      const { client, format } = context(cmd);
      const res = await client.emailCampaigns.list({ customer_id: opts.customer, status: opts.status, limit: toInt(opts.limit), after: opts.after, before: opts.before });
      if (format === "json") return printJson(res);
      printTable(res.data.map((c) => ({ ...c, sent: c.results.sent })), [
        { header: "ID", key: "id", max: 36 },
        { header: "NOME", key: "name" },
        { header: "STATUS", key: "status" },
        { header: "ENVIADOS", key: "sent" },
        { header: "CRIADA", key: "created_at" },
      ]);
      printCursorFooter(res.paging);
    });

  campaigns
    .command("get <id>")
    .description("Mostra a campanha, os resultados e o ritmo do envio (o conteúdo inteiro sai com -o json)")
    .action(async (id: string, _opts, cmd: Command) => {
      const { client, format } = context(cmd);
      const data = await client.emailCampaigns.get(id);
      if (format === "json") return printJson(data);
      printCampaign(data);
    });

  campaigns
    .command("create")
    .description("Cria o rascunho de uma campanha")
    .requiredOption("--customer <id>", "id do cliente (obrigatório)")
    .requiredOption("--name <nome>", "nome da campanha (obrigatório)")
    .option("--input-file <path>", "arquivo JSON com subject, preheader, blocks, button_color e audience")
    .action(async (opts, cmd: Command) => {
      const content = await readInput(opts.inputFile);
      const { client, format } = context(cmd);
      const data = await client.emailCampaigns.create({ ...content, customer_id: opts.customer, name: opts.name } as CreateEmailCampaignParams);
      if (format === "json") return printJson(data);
      printLine("Rascunho criado.");
      printCampaign(data);
    });

  campaigns
    .command("update <id>")
    .description("Muda o rascunho: só os campos que estão no arquivo")
    .requiredOption("--input-file <path>", "arquivo JSON com os campos e, se quiser, a revision lida (obrigatório)")
    .action(async (id: string, opts, cmd: Command) => {
      const content = await readInput(opts.inputFile);
      const { client, format } = context(cmd);
      const data = await client.emailCampaigns.update(id, content as UpdateEmailCampaignParams);
      if (format === "json") return printJson(data);
      printLine("Campanha atualizada.");
      printCampaign(data);
    });

  campaigns
    .command("delete <id>")
    .description("Exclui o rascunho")
    .option(YES_FLAG, YES_HELP)
    .action(async (id: string, opts, cmd: Command) => {
      const { client, format } = context(cmd);
      await confirmDestructive(`Isto exclui o rascunho ${id}.`, opts.yes as boolean | undefined);
      await client.emailCampaigns.delete(id);
      if (format === "json") return printSuccess("deleted");
      printLine("Rascunho excluído.");
    });
}

/** A versão lida. Ilegível recusa: ignorada, sairia a versão que outra pessoa acabou de mudar. */
function toRevision(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  if (!/^[1-9]\d*$/.test(value)) throw new Error("--revision é um número inteiro, como 3.");
  return Number(value);
}

function registerSending(campaigns: Command): void {
  campaigns
    .command("test <id>")
    .description("Manda um teste para alguém da equipe da conta (até 20 por hora)")
    .requiredOption("--to <email>", "e-mail de quem é da equipe (obrigatório)")
    .action(async (id: string, opts, cmd: Command) => {
      const { client, format } = context(cmd);
      const data = await client.emailCampaigns.sendTest(id, opts.to);
      if (format === "json") return printJson(data);
      printLine(`Teste enviado para ${data.to}.`);
    });

  campaigns
    .command("schedule <id>")
    .description("Agenda o envio ou, com --now, começa agora")
    .option("--at <data>", "data e hora com fuso, como 2026-12-24T09:00:00-03:00")
    .option("--now", "começa agora")
    .option("--revision <n>", "só agenda esta versão da campanha")
    .action(async (id: string, opts, cmd: Command) => {
      if (Boolean(opts.at) === Boolean(opts.now)) throw new Error("Informe --at <data> ou --now.");
      const revision = toRevision(opts.revision);
      const { client, format } = context(cmd);
      const data = await client.emailCampaigns.schedule(id, opts.now ? { start_now: true, revision } : { scheduled_at: String(opts.at), revision });
      if (format === "json") return printJson(data);
      printLine(opts.now ? "Campanha a caminho: ela sai em ondas, e as primeiras pessoas recebem antes do resto." : "Campanha agendada.");
      printCampaign(data);
    });

  for (const action of ACTIONS) {
    campaigns
      .command(`${action.name} <id>`)
      .description(action.description)
      .action(async (id: string, _opts, cmd: Command) => {
        const { client, format } = context(cmd);
        const data = await action.run(client, id);
        if (format === "json") return printJson(data);
        printLine(action.done);
        printCampaign(data);
      });
  }

  campaigns
    .command("cancel <id>")
    .description("Encerra a campanha: quem ainda não recebeu não recebe mais")
    .option(YES_FLAG, YES_HELP)
    .action(async (id: string, opts, cmd: Command) => {
      const { client, format } = context(cmd);
      await confirmDestructive(`Isto encerra a campanha ${id}, e quem ainda não recebeu não recebe mais.`, opts.yes as boolean | undefined);
      const data = await client.emailCampaigns.cancel(id);
      if (format === "json") return printJson(data);
      printLine("Campanha encerrada.");
      printCampaign(data);
    });

  campaigns
    .command("recipients <id>")
    .description("Lista quem recebeu e o que aconteceu com cada e-mail")
    .option("--filter <filtro>", "all|delivered|bounced|complained|unsubscribed|clicked|problem (problem = não saiu)")
    .option("--limit <n>", "quantidade por página")
    .option("--after <cursor>", "cursor da próxima página")
    .action(async (id: string, opts, cmd: Command) => {
      const { client, format } = context(cmd);
      const res = await client.emailCampaigns.listRecipients(id, { filter: opts.filter as ListEmailCampaignRecipientsParams["filter"], limit: toInt(opts.limit), after: opts.after });
      if (format === "json") return printJson(res);
      printTable(res.data as unknown as Record<string, unknown>[], [
        { header: "E-MAIL", key: "email" },
        { header: "NOME", key: "name" },
        { header: "STATUS", key: "status" },
        { header: "ENTREGUE", key: "delivered_at" },
        { header: "VOLTOU", key: "bounced_at" },
        { header: "CLICOU", key: "clicked_at" },
        { header: "SAIU", key: "unsubscribed_at" },
      ]);
      printCursorFooter(res.paging);
    });
}

export function registerEmailCampaigns(program: Command): void {
  const campaigns = program.command("email-campaigns").description("Campanhas de e-mail de um cliente (prévia)");
  registerDraft(campaigns);
  registerSending(campaigns);
}
