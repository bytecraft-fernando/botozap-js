/** Ferramentas de webhooks (assinaturas de eventos de saída) e entregas. */
import { z } from "zod/v3";
import type {
  CreateWebhookParams,
  CursorParams,
  ListWebhookDeliveriesParams,
} from "@botozap/sdk";
import { emptyOperationResult, type Register } from "../register.js";
import {
  emptyOperationResultSchema,
  listWebhookDeliveriesResultSchema,
  listWebhooksResultSchema,
  webhookCreationResultSchema,
  webhookDeliveryReplayResultSchema,
  webhookResultSchema,
  webhookTestResultSchema,
} from "../schemas.js";

export function registerWebhookTools(register: Register): void {
  register(
    "list_webhooks",
    "Lista os endpoints de webhook da conta (paginação por cursor: { data, paging }).",
    {
      limit: z.number().int().positive().optional(),
      after: z.string().optional(),
      before: z.string().optional(),
    },
    listWebhooksResultSchema,
    (client, args) => client.webhooks.list(args as CursorParams),
  );

  register(
    "get_webhook",
    "Busca um webhook pelo id (uuid interno). Retorna { data }.",
    { id: z.string().describe("ID do webhook (uuid interno).") },
    webhookResultSchema,
    async (client, args) => ({ data: await client.webhooks.get(String(args.id)) }),
  );

  register(
    "create_webhook",
    "Cria um endpoint de webhook. `url` precisa ser https. `events` é a lista de categorias assinadas (messages, statuses, crm, account, app_messages; ao menos uma). `app_messages` é opt-in: eventos whatsapp.message.echo/edited/revoked do app WhatsApp Business em coexistência; só chega a quem a assina. `account` inclui whatsapp.phone_number.connected. `customer_id` opcional limita as entregas a um Cliente da conta. `channel_account_ids` opcional limita os eventos a esses canais (ids de list_channel_accounts); omitido = todos os canais. `headers.Authorization` é opcional (ex.: Bearer …) e nunca é devolvido. A resposta inclui o segredo HMAC em `data.secret` uma única vez: armazene-o com segurança; ele não volta a ser exibido. Retorna { data }.",
    {
      url: z.string().describe("URL https do endpoint."),
      events: z.array(z.string()).describe("Categorias assinadas: messages, statuses, crm, account, app_messages (opt-in)."),
      active: z.boolean().optional().describe("Ativo (default true)."),
      headers: z
        .object({
          Authorization: z
            .string()
            .min(1)
            .max(1024)
            .describe(
              "Valor completo do header Authorization (ex.: Bearer <secret>). Persistido no Vault; nunca devolvido.",
            ),
        })
        .strict()
        .optional()
        .describe("Somente Authorization é aceito."),
      customer_id: z
        .string()
        .optional()
        .describe(
          "UUID de um Cliente da conta: limita as entregas a ele. Omitido = entregas de toda a conta.",
        ),
      channel_account_ids: z
        .array(z.string())
        .min(1)
        .max(100)
        .optional()
        .describe(
          "Ids de contas de canal (list_channel_accounts) cujos eventos o endpoint recebe. Omitido = todos os canais.",
        ),
    },
    webhookCreationResultSchema,
    async (client, args) => {
      const params: CreateWebhookParams = {
        url: String(args.url),
        events: args.events as string[],
        active: typeof args.active === "boolean" ? args.active : undefined,
        headers: args.headers as CreateWebhookParams["headers"],
        customer_id: typeof args.customer_id === "string" ? args.customer_id : undefined,
        channel_account_ids: Array.isArray(args.channel_account_ids)
          ? (args.channel_account_ids as string[])
          : undefined,
      };
      return { data: await client.webhooks.create(params) };
    },
  );

  register(
    "update_webhook",
    "Atualiza um webhook (url, events, active, customer_id, channel_account_ids, headers.Authorization). customer_id null remove o filtro de Cliente. channel_account_ids substitui os canais; null volta a todos os canais. Authorization null remove o header; o valor nunca é devolvido. Retorna { data }.",
    {
      id: z.string().describe("ID do webhook (uuid interno)."),
      url: z.string().optional(),
      events: z.array(z.string()).optional(),
      active: z.boolean().optional(),
      headers: z
        .object({
          Authorization: z
            .string()
            .min(1)
            .max(1024)
            .nullable()
            .describe(
              "String para criar/substituir; null para remover. O valor nunca é devolvido.",
            ),
        })
        .strict()
        .optional()
        .describe("Somente Authorization é aceito. Omitir não altera o header."),
      customer_id: z
        .string()
        .nullable()
        .optional()
        .describe(
          "UUID de um Cliente da conta para limitar as entregas; null remove o filtro. Omitir não altera.",
        ),
      channel_account_ids: z
        .array(z.string())
        .min(1)
        .max(100)
        .nullable()
        .optional()
        .describe(
          "Ids de contas de canal (list_channel_accounts) que passam a ser os únicos com eventos; null volta a todos os canais. Omitir não altera.",
        ),
    },
    webhookResultSchema,
    async (client, args) => {
      const { id, ...body } = args;
      return { data: await client.webhooks.update(String(id), body) };
    },
  );

  register(
    "delete_webhook",
    "Exclui um webhook pelo id (uuid interno).",
    { id: z.string().describe("ID do webhook (uuid interno).") },
    emptyOperationResultSchema,
    async (client, args) => {
      await client.webhooks.delete(String(args.id));
      return emptyOperationResult();
    },
  );

  register(
    "test_webhook",
    "Verifica o endpoint enviando um evento de teste assinado por uma requisição HTTP real. Em sucesso, registra a entrega e ativa o webhook; a resposta informa o status HTTP recebido. Retorna { data }.",
    { id: z.string().describe("ID do webhook (uuid interno).") },
    webhookTestResultSchema,
    async (client, args) => ({ data: await client.webhooks.test(String(args.id)) }),
  );

  register(
    "list_webhook_deliveries",
    "Lista as entregas de webhook (tentativas de POST aos endpoints), com status e resposta. Paginação por cursor: { data, paging }.",
    {
      webhook_id: z.string().optional().describe("Filtra por endpoint (alias de endpoint_id na rota)."),
      status: z.string().optional().describe("Filtra por status da entrega (pending|success|failed|exhausted|limited; limited = cortada pelo limite de repasse do Free, sem retry)."),
      event_type: z.string().optional().describe("Filtra pelo tipo de evento da entrega."),
      channel_account_id: z.string().optional().describe("Filtra pelo canal da entrega (uuid do canal); \"none\" lista as entregas sem canal (teste, eventos da WABA)."),
      limit: z.number().int().positive().optional(),
      after: z.string().optional(),
      before: z.string().optional(),
    },
    listWebhookDeliveriesResultSchema,
    (client, args) => client.webhookDeliveries.list(args as ListWebhookDeliveriesParams),
  );

  register(
    "replay_webhook_delivery",
    "Reenvia uma entrega de webhook esgotada (exhausted) ou cortada pelo limite de repasse do Free (limited), como o botão Reenviar do painel: a entrega volta para a fila (status pending) e o evento é enviado de novo ao endpoint com a mesma X-Idempotency-Key. Repetir não duplica: a entrega que não está exhausted nem limited responde 409 delivery_not_replayable, com o status atual na mensagem. Outras recusas: 404 not_found (entrega não existe nesta conta), 409 forward_limit_reached (entrega limited e o limite de repasse do mês acabou) e 429 replay_rate_limited (muitos reenvios seguidos). Exige scope webhooks:write. Retorna { data }.",
    { id: z.string().describe("ID da entrega (uuid interno, de list_webhook_deliveries).") },
    webhookDeliveryReplayResultSchema,
    async (client, args) => ({ data: await client.webhookDeliveries.replay(String(args.id)) }),
  );
}
