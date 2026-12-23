/** Ferramentas diversas: logs de API e usuários da conta. */
import { z } from "zod/v3";
import type { ListApiLogsParams, ListMetaHourlyParams, ListTeamEventsParams } from "@botozap/sdk";
import type { OffsetParams } from "@botozap/sdk";
import type { Register } from "../register.js";
import {
  listApiLogsResultSchema,
  listMetaWebhookHourlyResultSchema,
  listTeamEventsResultSchema,
  listFullUsersResultSchema,
} from "../schemas.js";

export function registerMiscTools(register: Register): void {
  register(
    "list_api_logs",
    "Lista os logs de requisições à API pública da conta (auditoria). Paginação por cursor: { data, paging }.",
    {
      // Filtros reais da rota (/v1/api_logs): source, method e status_code.
      source: z.string().optional().describe("Origem do log (ex.: api)."),
      method: z.string().optional().describe("Método HTTP (normalizado p/ maiúsculas)."),
      status_code: z.number().int().optional().describe("Código HTTP exato (inteiro)."),
      limit: z.number().int().positive().optional(),
      after: z.string().optional(),
      before: z.string().optional(),
    },
    listApiLogsResultSchema,
    (client, args) => client.apiLogs.list(args as ListApiLogsParams),
  );

  register(
    "list_meta_webhook_hourly",
    "Lista os avisos que a Meta mandou à conta, contados por hora: o total recebido, os que o BotoZap desistiu de processar (failed, que só entram horas depois) e a conta de cada número ou conta do Instagram. A contagem é refeita aos 5 minutos de cada hora: partial=true marca a hora que ainda não fechou (não leia como queda de tráfego). Hora sem aviso não vem; o sandbox não entra; com muitos canais, a página traz menos horas que o limit e o cursor segue. Da hora mais nova para a mais antiga; paginação por cursor: { data, paging }.",
    {
      channel_account_id: z.string().optional().describe("Uma Conta de canal (o número ou a conta do Instagram)."),
      since: z.string().optional().describe("Início do período (ISO 8601, inclusivo)."),
      until: z.string().optional().describe("Fim do período (ISO 8601, exclusivo)."),
      limit: z.number().int().positive().optional().describe("Horas por página."),
      after: z.string().optional(),
      before: z.string().optional(),
    },
    listMetaWebhookHourlyResultSchema,
    (client, args) => client.apiLogs.metaHourly(args as ListMetaHourlyParams),
  );

  register(
    "list_users",
    "Lista os usuários (membros) da conta. Paginação offset: { data, meta }.",
    {
      page: z.number().int().positive().optional().describe("Página (1-based)."),
      per_page: z.number().int().positive().optional().describe("Itens por página (máx. 100)."),
    },
    listFullUsersResultSchema,
    (client, args) => client.users.list(args as OffsetParams),
  );

  register(
    "list_team_events",
    "Lista o Registro de atividades da equipe: quem fez o quê, quando e de que IP (conversa aberta ou excluída, exportação, canal, webhook, chave de API, plano e exclusão da Conta), do mais novo ao mais antigo. Só Administrador consulta (admin_required para os demais). Filtros: since/until (ISO 8601), actor_id (pessoa ou chave de API), action (por exemplo export.requested), target_type e target_id (por exemplo uma conversa). Paginação por cursor: { data, paging }. Exige scope team:read (só chave de API).",
    {
      since: z.string().optional().describe("A partir desta data (ISO 8601, inclusive)."),
      until: z.string().optional().describe("Antes desta data (ISO 8601, exclusive)."),
      actor_id: z.string().optional().describe("Id da pessoa ou da chave de API que agiu."),
      action: z.string().optional().describe("Código da ação, por exemplo export.requested."),
      target_type: z.string().optional().describe("Tipo do alvo, por exemplo conversation ou webhook."),
      target_id: z.string().optional().describe("Id do alvo, por exemplo o da conversa."),
      limit: z.number().int().positive().optional(),
      after: z.string().optional(),
      before: z.string().optional(),
    },
    listTeamEventsResultSchema,
    (client, args) => client.teamEvents.list(args as ListTeamEventsParams),
  );
}
