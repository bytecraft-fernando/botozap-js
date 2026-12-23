import { createRequire } from "node:module";
import { Command, Option } from "commander";
import { OUTPUT_FORMATS, parseFormat } from "./output.js";
import { comValores } from "./valores.js";
import { registerContactConfiguration } from "./commands/contact-configuration.js";
import { registerCalendar } from "./commands/calendar.js";
import { registerAi } from "./commands/ai.js";
import { registerAgenda } from "./commands/agenda.js";
import { registerAttendance } from "./commands/attendance.js";
import { registerMessages } from "./commands/messages.js";
import { registerConversations } from "./commands/conversations.js";
import { registerContacts } from "./commands/contacts.js";
import { registerMedia } from "./commands/media.js";
import { registerCustomers } from "./commands/customers.js";
import { registerSetupLinks } from "./commands/setup-links.js";
import { registerEmailDomain } from "./commands/email-domain.js";
import { registerEmailCampaigns } from "./commands/email-campaigns.js";
import { registerEmailPacks } from "./commands/email-packs.js";
import { registerNumbers } from "./commands/numbers.js";
import { registerChannelAccounts } from "./commands/channel-accounts.js";
import { registerTemplates } from "./commands/templates.js";
import { registerWebhooks } from "./commands/webhooks.js";
import { registerDeliveries } from "./commands/deliveries.js";
import { registerLogs } from "./commands/logs.js";
import { registerUsers } from "./commands/users.js";
import { registerUsage } from "./commands/usage.js";
import { registerBilling } from "./commands/billing.js";
import { registerExports } from "./commands/exports.js";
import { registerTeamEvents } from "./commands/team-events.js";
import { registerConfig } from "./commands/config.js";
import { registerStatus } from "./commands/status.js";
import { registerLogin } from "./commands/login.js";

const { version: VERSION } = createRequire(import.meta.url)("../package.json") as {
  version: string;
};

/**
 * Opções globais (`--api-key`, `--api-url`, `-o/--output`), as mesmas no
 * programa e nos testes.
 */
export function addGlobalOptions(program: Command): Command {
  return program
    .option(
      "--api-key <chave>",
      "API key (sobrepõe env e config; prefira BOTOZAP_API_KEY ou `botozap login` — argv fica no histórico do shell)",
    )
    .option("--api-url <url>", "URL base da API (sobrepõe env e config)")
    .addOption(comValores(
      new Option("-o, --output <formato>", "formato de saída: human | json")
        .argParser(parseFormat)
        .default("human"),
      OUTPUT_FORMATS,
    ));
}

/**
 * Monta o programa inteiro: nome, versão, opções globais e todos os comandos.
 * Fica fora do `index.ts` (que roda `main()` no import) para os testes
 * percorrerem a mesma árvore do binário.
 */
export function createProgram(): Command {
  const program = new Command()
    .name("botozap")
    .description("CLI dev-first do BotoZap — WhatsApp Cloud API multi-tenant.")
    .version(VERSION, "-v, --version", "mostra a versão")
    .showHelpAfterError("(use --help para ver as opções)");
  addGlobalOptions(program);

  // Recursos
  registerAttendance(program);
  registerAgenda(program);
  registerAi(program);
  registerCalendar(program);
  registerContactConfiguration(program);
  registerMessages(program);
  registerConversations(program);
  registerContacts(program);
  registerMedia(program);
  registerCustomers(program);
  registerSetupLinks(program);
  registerEmailDomain(program);
  registerEmailCampaigns(program);
  registerEmailPacks(program);
  registerNumbers(program);
  registerChannelAccounts(program);
  registerTemplates(program);
  registerWebhooks(program);
  registerDeliveries(program);
  registerLogs(program);
  registerUsers(program);
  registerUsage(program);
  registerBilling(program);
  registerExports(program);
  registerTeamEvents(program);

  // Sessão / utilidades
  registerLogin(program);
  registerConfig(program);
  registerStatus(program);

  return program;
}
