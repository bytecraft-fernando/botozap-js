/** Pacotes de e-mails do Cliente (`/v1/customers/{id}/email_packs`, prévia). É dinheiro: só chave de API. */
import { z } from "zod/v3";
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
    "Gera a cobrança Pix de um pacote de 10 mil e-mails para um cliente (hoje R$ 29; o valor cobrado vem em amount_cents), sem movimentar dinheiro: alguém precisa pagar o código. Confirme o valor e o cliente com quem pediu antes de chamar. Um pacote por vez: em 30 minutos, repetir devolve a mesma compra (mesmo id), e o próximo só se gera depois de este ser pago. Em 503 provider_error ou sem resposta, repita dentro dos 30 minutos; list_email_packs vazia não prova que não houve compra. pix null quer dizer já pago, esperando a confirmação: os e-mails entram sozinhos. Na primeira cobrança da conta, mande cpf_cnpj e email de quem paga (422 invalid_document e invalid_email). Outras recusas: 403 plan_restricted (Free), email_not_enabled (fora da prévia) e email_sending_held; 409 purchase_unavailable; 429 rate_limited (5 pedidos em 10 minutos na conta inteira). Pede billing:write. Retorna { data } e o QR como imagem.",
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
    "Mostra o código do Pix de um pacote de e-mails de novo; pix é null quando já foi pago ou a compra fechou. Divide com check_email_pack o limite de 5 perguntas em 10 minutos. Pede billing:read. Retorna { data } e o QR como imagem.",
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
