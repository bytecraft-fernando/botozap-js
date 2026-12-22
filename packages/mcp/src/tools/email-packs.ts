/** Pacotes de e-mails do Cliente (`/v1/customers/{id}/email_packs`, prévia). É dinheiro: só chave de API. */
import { z } from "zod";
import type { CreateEmailPackParams } from "@botozap/sdk";
import type { Register } from "../register.js";
import { emailPackListResultSchema, emailPackPixResultSchema, emailPackResultSchema } from "../schemas.js";
import { creditFields, pixResult } from "./ai-credit.js";

const customer_id = z.string().uuid().describe("ID do cliente (uuid interno).");
const id = z.string().uuid().describe("ID da compra (de create_email_pack ou list_email_packs).");

export function registerEmailPackTools(register: Register): void {
  register(
    "list_email_packs",
    "Lista os Pix de pacote de e-mails que o cliente ainda pode pagar. O e-mail marketing está em prévia. Pede billing:read. Retorna { data }.",
    { customer_id },
    emailPackListResultSchema,
    async (client, args) => ({ data: await client.emailPacks.list(String(args.customer_id)) }),
  );

  register(
    "create_email_pack",
    "Gera a cobrança Pix de um pacote de 10 mil e-mails para um cliente, sem movimentar dinheiro: alguém precisa pagar o código. Confirme a compra e o cliente com quem pediu antes de chamar. O pedido repetido em 30 minutos devolve o mesmo Pix; depois de paga, repetir gera outra cobrança. Se a resposta não chegar, leia list_email_packs antes de repetir. Os e-mails entram sozinhos quando o banco confirma. Na primeira cobrança da conta, mande cpf_cnpj e email de quem paga (422 invalid_document e invalid_email). Recusas: 403 plan_restricted (Free), email_not_enabled (fora da prévia) e email_sending_held. Pede billing:write. Retorna { data } e o QR como imagem.",
    { customer_id, cpf_cnpj: creditFields.payerDocument.optional(), email: creditFields.payerEmail.optional() },
    emailPackPixResultSchema,
    async (client, { customer_id: customer, ...payer }) => pixResult(await client.emailPacks.create(String(customer), payer as CreateEmailPackParams)),
  );

  register(
    "get_email_pack",
    "Lê uma compra de pacote de e-mails: open (esperando o pagamento), paid, expired, refunded ou failed. Pede billing:read. Retorna { data }.",
    { id },
    emailPackResultSchema,
    async (client, args) => ({ data: await client.emailPacks.get(String(args.id)) }),
  );

  register(
    "get_email_pack_pix",
    "Mostra o código do Pix de um pacote de e-mails de novo; pix é null quando já foi pago ou a compra fechou. Pede billing:read. Retorna { data } e o QR como imagem.",
    { id },
    emailPackPixResultSchema,
    async (client, args) => pixResult(await client.emailPacks.getPix(String(args.id))),
  );

  register(
    "check_email_pack",
    "Pergunta agora se o Pix de um pacote de e-mails foi pago. Só quando quem pagou não quer esperar: os e-mails entram sozinhos. 429 rate_limited e 503 provider_error querem dizer que não deu para saber, e não que falta pagar. Pede billing:write. Retorna { data }.",
    { id },
    emailPackResultSchema,
    async (client, args) => ({ data: await client.emailPacks.check(String(args.id)) }),
  );
}
