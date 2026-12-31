import { Command, Option } from "commander";
import type { Conversation } from "@botozap/sdk";
import { YES_FLAG, YES_HELP, collect, confirmDestructive, context, toInt } from "./shared.js";
import { comValores } from "../valores.js";
import {
  printJson,
  printTable,
  printDetail,
  printCursorFooter,
  printLine,
  printSuccess,
} from "../output.js";

const SEND_OUTCOMES = ["sent", "not_sent"] as const;
const CONSENT_PURPOSES = ["marketing", "utility"] as const;

function isSendOutcome(value: string): value is (typeof SEND_OUTCOMES)[number] {
  return (SEND_OUTCOMES as readonly string[]).includes(value);
}

const CHANNEL_LABELS: Record<string, string> = { whatsapp: "WhatsApp", instagram: "Instagram", messenger: "Messenger" };

function sentThrough(channel: Conversation["channel"]): string {
  return CHANNEL_LABELS[channel ?? "whatsapp"] ?? String(channel);
}

function pauseReason(channel: Conversation["channel"], reason: Conversation["agent_paused_reason"]): string {
  switch (reason) {
    case "app_echo":
      if (channel === "whatsapp") return "Motivo: alguém respondeu pelo app do WhatsApp Business.";
      if (channel === "instagram") return "Motivo: alguém respondeu direto pelo Instagram, fora do BotoZap.";
      if (channel === "messenger") return "Motivo: alguém respondeu direto pela Página do Facebook, fora do BotoZap.";
      return "";
    case "panel":
      return "Motivo: uma mensagem foi enviada ou tentada pelo painel ou pela API, ou alguém pausou a IA.";
    case "handoff":
      return "Motivo: a IA passou a conversa para a equipe.";
    default:
      return "";
  }
}

function humanConversation({ agent_paused_reason, ...conversation }: Conversation) {
  const reason = pauseReason(conversation.channel, agent_paused_reason);
  const at = conversation.agent_paused_at;
  return { ...conversation, agent_paused_at: at && reason ? `${at} ${reason}` : at };
}

export function registerConversations(program: Command): void {
  const conv = program
    .command("conversations")
    .description("Listar e gerenciar conversas");

  conv
    .command("list")
    .description("Lista conversas (paginação por cursor)")
    .addOption(new Option("--follows-business <bool>", "filtra seguidores do Instagram (valores conhecidos)").choices(["true", "false"]))
    .option("--phone-number-id <id>", "filtra por número")
    .option("--status <status>", "active | ended")
    .option("--phone-number <e164>", "filtra pelo número do contato")
    .option("--channel <canal>", "whatsapp | instagram | messenger")
    .option("--channel-account-id <uuid>", "filtra por Conta de canal (Número, Conta do Instagram ou Página)")
    .option("--limit <n>", "quantidade por página")
    .option("--after <cursor>", "cursor da próxima página")
    .option("--before <cursor>", "cursor da página anterior")
    .action(async (opts, cmd: Command) => {
      const { client, format } = context(cmd);
      const res = await client.conversations.list({
        ig_follows_business: opts.followsBusiness === undefined ? undefined : opts.followsBusiness === "true",
        phone_number_id: opts.phoneNumberId,
        status: opts.status,
        phone_number: opts.phoneNumber,
        channel: opts.channel,
        channel_account_id: opts.channelAccountId,
        limit: toInt(opts.limit),
        after: opts.after,
        before: opts.before,
      });
      if (format === "json") return printJson(res);
      printTable(res.data.map(humanConversation), [
        { header: "ID", key: "id", max: 36 },
        { header: "CANAL", key: "channel" },
        { header: "CONTATO", key: "contact.name" },
        { header: "TELEFONE", key: "contact.phone" },
        { header: "STATUS", key: "status" },
        { header: "ORIGEM", key: "entry_point" },
        { header: "ÚLTIMA MSG", key: "last_message_at" },
        { header: "IA PAUSADA DESDE", key: "agent_paused_at", max: 140 },
      ]);
      printCursorFooter(res.paging);
    });

  conv
    .command("get <id>")
    .description("Detalha uma conversa")
    .action(async (id: string, _opts, cmd: Command) => {
      const { client, format } = context(cmd);
      const data = await client.conversations.get(id);
      if (format === "json") return printJson(data);
      printDetail(humanConversation(data));
    });

  conv
    .command("update <id>")
    .description("Encerra ou reabre uma conversa, como Fechar e Reabrir no painel")
    .requiredOption("--status <status>", "ended encerra; active reabre")
    .action(async (id: string, opts, cmd: Command) => {
      const { client, format } = context(cmd);
      const data = await client.conversations.update(id, {
        status: opts.status,
      });
      if (format === "json") return printJson(data);
      printLine("Conversa atualizada.");
      printDetail(humanConversation(data));
    });

  conv
    .command("typing <id>")
    .description(
      "Mostra \"digitando…\" ao contato enquanto a resposta é preparada (como o atendente no painel). " +
        "Vai na última mensagem recebida, que fica como lida; some quando a resposta sai ou em ~25 s. " +
        "Repetir em menos de 20 s não chama a Meta de novo. Enquanto você chama, o agente de IA da conversa espera " +
        "(até ~45 s depois da última chamada, no máximo 5 min). Só com mensagem recebida (409 no_inbound_message) " +
        "e janela de 24h aberta (outside_window no WhatsApp, window_closed no Instagram e no Messenger). Scope messages:send",
    )
    .action(async (id: string, _opts, cmd: Command) => {
      const { client, format } = context(cmd);
      const data = await client.conversations.typing(id);
      if (format === "json") return printJson(data);
      printLine(
        data.repeated
          ? "\"Digitando…\" já estava valendo (chamada repetida em menos de 20 s; a Meta não foi chamada de novo)."
          : `"Digitando…" enviado pelo ${sentThrough(data.channel)}.`,
      );
      printDetail(data as unknown as Record<string, unknown>);
    });

  conv
    .command("read <id>")
    .description(
      "Marca a conversa como lida, como abrir no painel: grava last_read_at e a última mensagem recebida fica " +
        "como lida para o contato (tiques azuis no WhatsApp, \"visto\" no Instagram e no Messenger), uma vez por mensagem e por " +
        "melhor esforço. Scope conversations:write; aceita chave sandbox",
    )
    .action(async (id: string, _opts, cmd: Command) => {
      const { client, format } = context(cmd);
      const data = await client.conversations.markRead(id);
      if (format === "json") return printJson(data);
      printLine("Conversa marcada como lida.");
      printDetail(data as unknown as Record<string, unknown>);
    });

  conv
    .command("pending-sends <id>")
    .description(
      "Envios manuais da conversa que a Meta não confirmou (timeout ou erro de rede), como o aviso na conversa " +
        "no painel. Scope conversations:read",
    )
    .action(async (id: string, _opts, cmd: Command) => {
      const { client, format } = context(cmd);
      const data = await client.conversations.listPendingSends(id);
      if (format === "json") return printJson(data);
      if (data.length === 0) return printLine("Nenhum envio sem confirmação nesta conversa.");
      for (const send of data) printDetail(send as unknown as Record<string, unknown>);
    });

  conv
    .command("mark-send <id> <sendId>")
    .description(
      "Diz se o envio sem confirmação chegou ao contato, como Saiu e Não saiu no painel: --outcome sent põe a " +
        "mensagem no histórico; not_sent libera para enviar de novo. Nada é reenviado. Scope messages:send",
    )
    .addOption(comValores(new Option("--outcome <outcome>", "sent (saiu) ou not_sent (não saiu)").makeOptionMandatory(), SEND_OUTCOMES))
    .action(async (id: string, sendId: string, opts: { outcome: string }, cmd: Command) => {
      if (!isSendOutcome(opts.outcome)) throw new Error("--outcome deve ser sent ou not_sent.");
      const { client, format } = context(cmd);
      const data = await client.conversations.markPendingSend(id, sendId, opts.outcome);
      if (format === "json") return printJson(data);
      printLine(data.status === "sent" ? "Envio marcado como saiu." : "Envio marcado como não saiu.");
    });

  conv
    .command("request-consent <id>")
    .description(
      "Envia o pedido de consentimento na conversa (botões no WhatsApp, respostas rápidas no Instagram e no Messenger). " +
        "Só com a janela de 24h aberta (outside_window no WhatsApp, window_closed no Instagram e no Messenger). " +
        "Sai também para quem recusou marketing. Não repita um pedido de resultado incerto sem conferir a conversa",
    )
    .addOption(comValores(
      new Option("--purpose <finalidade>", "marketing | utility (repetível; padrão: marketing)").argParser(collect),
      CONSENT_PURPOSES,
    ))
    .option("--body <texto>", "texto do pedido (até 1024 caracteres; padrão: texto do BotoZap)")
    .action(async (id: string, opts, cmd: Command) => {
      const { client, format } = context(cmd);
      const purposes = opts.purpose as string[] | undefined;
      for (const purpose of purposes ?? []) {
        if (!(CONSENT_PURPOSES as readonly string[]).includes(purpose)) {
          throw new Error("--purpose deve ser marketing ou utility.");
        }
      }
      const data = await client.conversations.requestConsent(id, {
        ...(purposes ? { purposes: purposes as ("marketing" | "utility")[] } : {}),
        ...(opts.body !== undefined ? { body: opts.body } : {}),
      });
      if (format === "json") return printJson(data);
      printLine(`Pedido de consentimento enviado pelo ${sentThrough(data.channel)}.`);
      printDetail(data as unknown as Record<string, unknown>);
      for (const warning of data.warnings ?? []) {
        printLine(`Aviso [${warning.code}]: ${warning.message}`);
      }
    });

  conv
    .command("delete <id>")
    .description(
      "Exclui a conversa SEM VOLTA: mensagens, notas, atribuições, vínculos com CRM e o que a IA guardou dela, " +
        "e apaga a mídia. O contato fica, com a recusa e o consentimento. Só Administrador",
    )
    .option(YES_FLAG, YES_HELP)
    .action(async (id: string, opts, cmd: Command) => {
      const { client, format } = context(cmd);
      await confirmDestructive(
        `Isto exclui a conversa ${id} e as mensagens dela para sempre.`,
        opts.yes as boolean | undefined,
      );
      await client.conversations.delete(id);
      if (format === "json") return printSuccess("deleted");
      printLine("Conversa excluída.");
    });
}
