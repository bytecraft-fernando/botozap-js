/** Domínio de e-mail do Cliente, de onde saem as campanhas (`/v1/customers/:id/email_domain`, prévia). */
import { z } from "zod/v3";
import { emptyOperationResult, type Register } from "../register.js";
import { emailDomainResultSchema, emptyOperationResultSchema } from "../schemas.js";

const customerId = z.string().uuid().describe("ID do cliente (uuid interno).");

export function registerEmailDomainTools(register: Register): void {
  register(
    "get_email_domain",
    "Lê o domínio de e-mail do cliente, de onde saem as campanhas: status (pending até o DNS ter os registros, active pronto para enviar, error quando a assinatura sumiu), o remetente e os dns_records a colocar no DNS, cada um com found (o que a última conferência achou). As 3 assinaturas (dkim1 a dkim3) já vêm ao conectar; se o envio não respondeu na hora, aparecem depois da primeira conferência. Sem domínio, 404 email_domain_not_found. O e-mail marketing está em prévia. Retorna { data }.",
    { customer_id: customerId },
    emailDomainResultSchema,
    async (client, args) => ({ data: await client.customers.getEmailDomain(String(args.customer_id)) }),
  );

  register(
    "connect_email_domain",
    "Conecta o domínio do site do cliente (domain, como loja.com.br) com o remetente: from_local_part (antes do @), from_name e reply_to. Devolve os dns_records a colocar no DNS; a conferência roda sozinha por 3 dias, ou na hora com check_email_domain. O mesmo domínio de novo troca só o remetente. Recusas: 422 free_mailbox_domain (caixa gratuita, como gmail.com), platform_domain, invalid_domain e invalid_request; 409 domain_taken (em outra conta), domain_in_other_customer, customer_has_domain (desconecte antes) e domain_busy; 403 plan_restricted (Free) e email_not_enabled (fora da prévia; assinar não libera); 429 too_many_connections (10 por hora). Retorna { data }.",
    {
      customer_id: customerId,
      domain: z.string().trim().min(1).max(300).describe("Domínio do site, como loja.com.br (sem www. nem https://)."),
      from_local_part: z
        .string()
        .trim()
        .min(1)
        .max(64)
        .describe("O que vem antes do @ no remetente, como novidades: letras, números, ponto, hífen, sublinhado e +."),
      from_name: z.string().trim().min(1).max(80).describe("Nome que o contato vê (até 80 caracteres, sem < > \" @ ou \\)."),
      reply_to: z.string().trim().min(3).max(254).describe("E-mail que recebe as respostas."),
    },
    emailDomainResultSchema,
    async (client, args) => {
      const { customer_id, domain, from_local_part, from_name, reply_to } = args;
      return {
        data: await client.customers.connectEmailDomain(String(customer_id), {
          domain: String(domain),
          from_local_part: String(from_local_part),
          from_name: String(from_name),
          reply_to: String(reply_to),
        }),
      };
    },
  );

  register(
    "check_email_domain",
    "Confere o DNS do domínio de e-mail do cliente agora, como o botão do painel, e devolve o domínio depois da conferência (status vira active quando os registros estão no lugar). Uma conferência a cada 10 segundos: antes, 429 checked_recently; mais de 10 em um minuto, 429 too_many_checks. DNS mudo: 503 dns_unanswered; envio fora do ar: 503 check_unavailable; tente de novo em alguns minutos. No Free, 403 plan_restricted; fora da prévia, 403 email_not_enabled (assinar não libera). Retorna { data }.",
    { customer_id: customerId },
    emailDomainResultSchema,
    async (client, args) => ({ data: await client.customers.checkEmailDomain(String(args.customer_id)) }),
  );

  register(
    "disconnect_email_domain",
    "Desconecta o domínio de e-mail do cliente: as campanhas deixam de sair dele. Para voltar, conecte e confira os registros de novo.",
    { customer_id: customerId },
    emptyOperationResultSchema,
    async (client, args) => {
      await client.customers.disconnectEmailDomain(String(args.customer_id));
      return emptyOperationResult();
    },
  );
}
