import { Command } from "commander";
import type { BotoZap, EmailPack, EmailPackPix } from "@botozap/sdk";
import { context } from "./shared.js";
import { printDetail, printJson, printTable } from "../output.js";

/** O QR em base64 só é útil no JSON. */
function printPack({ pix, ...pack }: EmailPack & Partial<Pick<EmailPackPix, "pix">>): void {
  printDetail({ ...pack, ...(pix && { "Pix copia e cola": pix.payload }) });
}

type OfPack = { name: string; description: string; run: (client: BotoZap, id: string) => Promise<EmailPack> };

const OF_PACK: OfPack[] = [
  { name: "get", description: "Mostra como está a compra", run: (c, id) => c.emailPacks.get(id) },
  { name: "pix", description: "Mostra o código do Pix de novo", run: (c, id) => c.emailPacks.getPix(id) },
  { name: "check", description: "Pergunta agora se o Pix foi pago", run: (c, id) => c.emailPacks.check(id) },
];

export function registerEmailPacks(program: Command): void {
  const packs = program.command("email-packs").description("Pacotes de e-mails de um cliente, por Pix (prévia)");

  packs
    .command("list")
    .description("Lista os Pix que ainda podem ser pagos")
    .requiredOption("--customer <id>", "id do cliente (obrigatório)")
    .action(async (opts, cmd: Command) => {
      const { client, format } = context(cmd);
      const data = await client.emailPacks.list(opts.customer);
      if (format === "json") return printJson(data);
      printTable(data as unknown as Record<string, unknown>[], [
        { header: "ID", key: "id", max: 36 },
        { header: "E-MAILS", key: "emails" },
        { header: "CENTAVOS", key: "amount_cents" },
        { header: "ESTADO", key: "status" },
        { header: "VENCE EM", key: "expires_at" },
      ]);
    });

  packs
    .command("create")
    .description("Gera o Pix de um pacote de 10 mil e-mails (hoje R$ 29) para o cliente")
    .requiredOption("--customer <id>", "id do cliente (obrigatório)")
    .option("--cpf-cnpj <documento>", "de quem paga; só na primeira cobrança da conta")
    .option("--email <email>", "de quem paga; só na primeira cobrança da conta")
    .action(async (opts, cmd: Command) => {
      const { client, format } = context(cmd);
      const data = await client.emailPacks.create(opts.customer, { cpf_cnpj: opts.cpfCnpj, email: opts.email });
      if (format === "json") return printJson(data);
      printPack(data);
    });

  for (const { name, description, run } of OF_PACK) {
    packs
      .command(`${name} <id>`)
      .description(description)
      .action(async (id: string, _opts, cmd: Command) => {
        const { client, format } = context(cmd);
        const data = await run(client, id);
        if (format === "json") return printJson(data);
        printPack(data);
      });
  }
}
