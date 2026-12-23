/** Ferramentas de templates de mensagem. */
import { z } from "zod/v3";
import type { CreateTemplateParams, ListTemplatesParams } from "@botozap/sdk";
import type { Register } from "../register.js";
import {
  fullTemplateResultSchema,
  listFullTemplatesResultSchema,
  templateSyncResultSchema,
  deletedTemplateResultSchema,
} from "../schemas.js";

export function registerTemplateTools(register: Register): void {
  register(
    "list_templates",
    "Lista templates da conta (paginação offset: { data, meta }). Filtros opcionais por status, categoria e conexão WABA.",
    {
      status: z.string().optional().describe("Filtra por status (ex.: APPROVED, PENDING)."),
      category: z.string().optional().describe("Filtra por categoria (case-insensitive)."),
      waba_connection_id: z.string().optional(),
      phone_number_id: z.string().optional().describe("Resolve a conexão do número (Meta)."),
      page: z.number().int().positive().optional().describe("Página (1-based)."),
      per_page: z.number().int().positive().optional().describe("Itens por página (máx. 100)."),
    },
    listFullTemplatesResultSchema,
    (client, args) => client.templates.list(args as ListTemplatesParams),
  );

  register(
    "get_template",
    "Busca um template pelo id (uuid interno). Retorna { data }.",
    { id: z.string().describe("ID do template (uuid interno).") },
    fullTemplateResultSchema,
    async (client, args) => ({ data: await client.templates.get(String(args.id)) }),
  );

  register(
    "create_template",
    "Cria um template e o submete à Meta. Informe name, language, category e components (array no formato da Cloud API). Aponte a conexão via waba_connection_id OU phone_number_id. Retorna { data }.",
    {
      name: z.string().describe("Nome do template (snake_case)."),
      language: z.string().describe("Código de idioma (ex.: pt_BR)."),
      category: z.string().describe("Categoria (MARKETING|UTILITY|AUTHENTICATION)."),
      components: z
        .array(z.record(z.string(), z.unknown()))
        .describe("Componentes do template (header/body/footer/buttons)."),
      waba_connection_id: z.string().optional(),
      phone_number_id: z.string().optional().describe("Resolve a conexão do número (Meta)."),
    },
    fullTemplateResultSchema,
    async (client, args) => ({
      data: await client.templates.create(args as unknown as CreateTemplateParams),
    }),
  );

  register(
    "update_template",
    "Duas mudanças, como no painel. (1) Com components (e category opcional), edita o template e o devolve à análise da Meta: o status volta a PENDING e ele não serve para envios até a Meta aprovar de novo; nome e idioma não mudam; em análise responde 409 template_in_review; sem id da Meta, 409 template_not_synced (rode sync_templates); sem opt_out_buttons, a marcação de saída atual continua. Recusas da Meta ao editar: autorização recusada (erro 190) ou ausente responde 409 reconnect_required. No erro 100/33 ou 404, o BotoZap confere se ainda lê a conta do WhatsApp: sem acesso, 409 reconnect_required; com acesso ou sem resposta, 404 not_found, com a mensagem de que a Meta não encontra mais o template. A ferramenta tem outros 409 e 404: decida pelo code e pela mensagem. No 409 reconnect_required, peça para, em Configurações › Canais, clicar em Reconectar (ou Conectar de novo) na linha do número; no 404 not_found que diz que a Meta não encontra mais o template, rode sync_templates, que tira o template daqui se ele saiu da Meta ou responde 409 reconnect_required se o número perdeu o acesso. Outra recusa da Meta responde 502 meta_error; quando a Meta informa o código do erro, ele vem no texto da mensagem, só para leitura. Pergunte a quem opera antes de editar um template em uso. (2) Só com opt_out_buttons (textos dos botões; [] limpa), marca quais botões de resposta rápida são de saída: o toque grava a recusa da finalidade do template; anotação do BotoZap, não altera o template na Meta. Texto que não é botão de resposta rápida do template responde invalid_request. Exige scope templates:write. Retorna { data }.",
    {
      id: z.string().describe("ID do template (uuid interno)."),
      components: z
        .array(z.record(z.string(), z.unknown()))
        .optional()
        .describe("Componentes novos (header/body/footer/buttons), formato da criação: edita e reenvia à Meta."),
      category: z.string().optional().describe("Categoria nova (MARKETING|UTILITY|AUTHENTICATION), junto com components."),
      opt_out_buttons: z
        .array(z.string())
        .max(10)
        .optional()
        .describe("Textos dos botões de resposta rápida que são de saída (até 10); [] limpa a marcação."),
    },
    fullTemplateResultSchema,
    async (client, args) => ({
      data: await client.templates.update(String(args.id), {
        ...(args.components ? { components: args.components as unknown[] } : {}),
        ...(args.category ? { category: String(args.category) } : {}),
        ...(args.opt_out_buttons ? { opt_out_buttons: args.opt_out_buttons as string[] } : {}),
      }),
    }),
  );

  register(
    "delete_template",
    "Exclui o template na Meta e no BotoZap, como o Excluir do painel. Não dá para desfazer: envios e réguas que usam o template param de funcionar. Com o id da Meta apaga só aquela versão de idioma; sem ele, a Meta apaga todas as do mesmo nome. Confirme com quem opera antes. Quando a Meta recusa, nada é apagado aqui: autorização recusada (erro 190) ou ausente responde 409 reconnect_required. No erro 100/33 ou 404, o BotoZap confere se ainda lê a conta do WhatsApp: sem acesso ou sem resposta, 409 reconnect_required; com acesso, 404 not_found, com a mensagem de que a Meta não encontra mais o template, porque ele já saiu de lá. A ferramenta tem outros 409 e 404: decida pelo code e pela mensagem. No 409 reconnect_required, peça para, em Configurações › Canais, clicar em Reconectar (ou Conectar de novo) na linha do número; no 404 not_found que diz que a Meta não encontra mais o template, rode sync_templates para tirá-lo daqui também. Outra recusa da Meta responde 502 meta_error; quando a Meta informa o código do erro, ele vem no texto da mensagem, só para leitura. Só chave de produção. Exige scope templates:write. Retorna { data: { id, deleted } }.",
    { id: z.string().describe("ID do template (uuid interno).") },
    deletedTemplateResultSchema,
    async (client, args) => ({ data: await client.templates.delete(String(args.id)) }),
  );

  register(
    "sync_templates",
    "O Sincronizar da tela de Templates: traz da Meta status, categoria, conteúdo e rejection_reason dos templates das conexões ativas (ou só de um Cliente, com customer_id), importa os criados direto no WhatsApp Manager e tira daqui os excluídos lá. Use quando um status parecer parado (ex.: PENDING muito depois do normal): avisos de status da Meta podem se perder, e a listagem traz o estado real. Devolve connections, synced, removed, skipped_without_token (conexões sem autorização, reconecte o número) e automations_outdated. Autorização recusada pela Meta (erro 190), ou conta do WhatsApp que a Meta não deixa mais o app ler ou não acha (100/33 ou 404, como depois de desligar a conta no painel da Meta), responde 409 reconnect_required: peça para, em Configurações › Canais, clicar em Reconectar (ou Conectar de novo) na linha do número e sincronizar de novo. Outra falha da Meta responde 502 meta_error: tente de novo em instantes. Sem número conectado (na conta ou no Cliente), 422 no_phone: peça para reconectar o número em Canais antes de sincronizar de novo; customer_id que não é da conta responde 422 invalid_customer. Exige scope templates:write. Retorna { data }.",
    { customer_id: z.string().uuid().optional().describe("Só as conexões deste Cliente (uuid).") },
    templateSyncResultSchema,
    async (client, args) => ({
      data: await client.templates.sync(args.customer_id ? { customer_id: String(args.customer_id) } : {}),
    }),
  );
}
