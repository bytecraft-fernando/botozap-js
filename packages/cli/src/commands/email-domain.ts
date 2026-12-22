import { Command } from "commander";
import type { EmailDomain } from "@botozap/sdk";
import { YES_FLAG, YES_HELP, confirmDestructive, context } from "./shared.js";
import { printDetail, printJson, printLine, printSuccess, printTable } from "../output.js";

/** Nome e valor vão inteiros: quem copia da tela cola no DNS, e o pedaço cortado não prova nada. */
const INTEIRO = 512;

/** O domínio, o remetente e os registros a colocar no DNS, cada um com o que a última conferência achou. */
function printEmailDomain(data: EmailDomain): void {
  printDetail({
    id: data.id,
    domain: data.domain,
    status: data.status,
    sender: `${data.sender.name} <${data.sender.address}>`,
    reply_to: data.sender.reply_to,
    check_until: data.check_until,
    last_checked_at: data.last_checked_at,
    verified_at: data.verified_at,
  });
  printLine("");
  printTable(data.dns_records as unknown as Record<string, unknown>[], [
    { header: "REGISTRO", key: "key" },
    { header: "TIPO", key: "type" },
    { header: "NOME", key: "name", max: INTEIRO },
    { header: "VALOR", key: "value", max: INTEIRO },
    { header: "PRIORIDADE", key: "priority", format: (v) => (v === null || v === undefined ? "" : String(v)) },
    { header: "ACHADO", key: "found", format: (v) => (v === true ? "sim" : "não") },
  ]);
}

export function registerEmailDomain(program: Command): void {
  const emailDomain = program
    .command("email-domain")
    .description("Domínio de e-mail de um cliente, de onde saem as campanhas (prévia)");

  emailDomain
    .command("get")
    .description("Mostra o domínio, o remetente e os registros a colocar no DNS")
    .requiredOption("--customer <id>", "id do cliente (obrigatório)")
    .action(async (opts, cmd: Command) => {
      const { client, format } = context(cmd);
      const data = await client.customers.getEmailDomain(opts.customer);
      if (format === "json") return printJson(data);
      printEmailDomain(data);
    });

  emailDomain
    .command("connect")
    .description("Conecta o domínio do site do cliente com o remetente (o mesmo domínio de novo troca só o remetente)")
    .requiredOption("--customer <id>", "id do cliente (obrigatório)")
    .requiredOption("--domain <domínio>", "domínio do site, como loja.com.br (obrigatório)")
    .requiredOption("--from-local-part <parte>", "o que vem antes do @ no remetente, como novidades (obrigatório)")
    .requiredOption("--from-name <nome>", "nome que o contato vê (obrigatório)")
    .requiredOption("--reply-to <email>", "e-mail que recebe as respostas (obrigatório)")
    .action(async (opts, cmd: Command) => {
      const { client, format } = context(cmd);
      const data = await client.customers.connectEmailDomain(opts.customer, {
        domain: opts.domain,
        from_local_part: opts.fromLocalPart,
        from_name: opts.fromName,
        reply_to: opts.replyTo,
      });
      if (format === "json") return printJson(data);
      printLine("Domínio conectado. Coloque os registros abaixo no DNS e confira com `botozap email-domain check`.");
      printEmailDomain(data);
    });

  emailDomain
    .command("check")
    .description("Confere o DNS agora, como o botão do painel (uma vez a cada 10 segundos)")
    .requiredOption("--customer <id>", "id do cliente (obrigatório)")
    .action(async (opts, cmd: Command) => {
      const { client, format } = context(cmd);
      const data = await client.customers.checkEmailDomain(opts.customer);
      if (format === "json") return printJson(data);
      printLine(
        data.status === "active"
          ? "Domínio pronto para enviar."
          : data.dns_records.every((r) => r.found)
            ? "Os registros estão no DNS; falta o envio confirmar o domínio."
            : "Ainda faltam registros no DNS.",
      );
      printEmailDomain(data);
    });

  emailDomain
    .command("disconnect")
    .description("Desconecta o domínio: as campanhas deixam de sair dele")
    .requiredOption("--customer <id>", "id do cliente (obrigatório)")
    .option(YES_FLAG, YES_HELP)
    .action(async (opts, cmd: Command) => {
      const { client, format } = context(cmd);
      await confirmDestructive(
        `Isto desconecta o domínio de e-mail do cliente ${opts.customer}; para voltar, conecte e confira os registros de novo.`,
        opts.yes as boolean | undefined,
      );
      await client.customers.disconnectEmailDomain(opts.customer);
      if (format === "json") return printSuccess("disconnected");
      printLine("Domínio desconectado.");
    });
}
