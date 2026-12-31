/** Ferramentas de contatos (end users do WhatsApp): CRUD. */
import { z } from "zod/v3";
import type { ListContactsParams, CreateContactParams, RecordConsentParams } from "@botozap/sdk";
import { emptyOperationResult, type Register } from "../register.js";
import {
  contactConsentsResultSchema,
  contactResultSchema,
  createdContactResultSchema,
  emptyOperationResultSchema,
  listContactsResultSchema,
  recordConsentResultSchema,
} from "../schemas.js";

/** Limites finais (20 × 40) são validados pelo servidor após aparar e remover repetidas. */
const tagList = z.array(z.string().max(200)).max(200);

/** O servidor apara e valida 1–200 caracteres; null ou "" não grava nome. */
const displayName = z
  .string()
  .nullable()
  .describe(
    "Nome que a empresa dá ao Contato (1–200 caracteres). null ou \"\" limpa. Independe de profile_name, que vem do canal.",
  );

export function registerContactTools(register: Register): void {
  register(
    "list_contacts",
    "Lista contatos da conta (paginação por cursor: { data, paging }). Filtros opcionais por cliente, presença de cliente, busca parcial em nome/wa_id e janela de criação.",
    {
      ig_follows_business: z.boolean().optional().describe("Filtra seguidores do Instagram; apenas valores conhecidos, null fica fora."),
      customer_id: z.string().optional().describe("Filtra pelos números do cliente (derivado)."),
      has_customer: z
        .boolean()
        .optional()
        .describe("Nesta base todo contato tem cliente: false → vazio, true → no-op."),
      profile_name_contains: z.string().optional().describe("Busca parcial (ilike) no nome de perfil."),
      wa_id_contains: z.string().optional().describe("Busca parcial (ilike) no wa_id."),
      created_after: z.string().optional().describe("Criados em ou após esta data (ISO 8601)."),
      created_before: z.string().optional().describe("Criados em ou antes desta data (ISO 8601)."),
      limit: z.number().int().positive().optional(),
      after: z.string().optional(),
      before: z.string().optional(),
    },
    listContactsResultSchema,
    (client, args) => client.contacts.list(args as ListContactsParams),
  );

  register(
    "get_contact",
    "Busca um contato pelo UUID interno ou pela identidade WhatsApp (wa_id/telefone E.164). Prefira o UUID interno para selecionar um registro exato; uma identidade pode corresponder a mais de um registro. Retorna { data }.",
    { id: z.string().describe("UUID interno do contato ou wa_id/telefone E.164.") },
    contactResultSchema,
    async (client, args) => ({ data: await client.contacts.get(String(args.id)) }),
  );

  register(
    "create_contact",
    "Cria um contato. O contato é sempre atado a um número e único por (número, wa_id). `wa_id` (BSUID ou E.164) é a chave canônica. Informe `phone_number_id` (ID Meta) ou `customer_id` para resolver o número. Para um contato de e-mail (prévia; planos pagos), informe `email` no lugar de `wa_id`: ele nasce no domínio de e-mail ativo do Cliente e só recebe campanha com o aceite de Marketing no canal email (`consents`, com `evidence`). Só declare aceite que a pessoa de fato deu. Recriar um contato que já recusou mensagens devolve 201 com `warnings` (consent_opted_out por canal e finalidade): ele nasce como Recusou e o aceite pedido não vale. Retorna { data } com `warnings` quando houver.",
    {
      wa_id: z.string().optional().describe("Identidade canônica: BSUID (BR.1A2B...) ou dígitos E.164. Obrigatório sem `email`; com os dois, `email` é ignorado."),
      email: z.string().optional().describe("Endereço do contato de e-mail, no lugar de wa_id."),
      channel_account_id: z.string().optional().describe("Conta de canal do contato, como alternativa a phone_number_id; com email, a do domínio de e-mail."),
      consents: z
        .array(z.object({
          channel: z.enum(["whatsapp", "instagram", "messenger", "email"]).describe("O canal do contato."),
          purpose: z.enum(["marketing", "utility"]),
          state: z.enum(["granted", "revoked"]),
          evidence: z.string().max(500).optional().describe("Onde e quando a pessoa aceitou; obrigatória no granted de email."),
        }))
        .optional()
        .describe("Consentimentos iniciais, gravados junto com o contato."),
      phone_number_id: z.string().optional().describe("phone_number_id (Meta) ao qual atar."),
      customer_id: z.string().optional().describe("Cliente cujo número (ou domínio de e-mail) será usado."),
      profile_name: z.string().optional(),
      display_name: displayName.optional(),
      phone: z.string().optional(),
      user_id: z.string().optional().describe("BSUID do usuário."),
      username: z.string().optional(),
      parent_user_id: z.string().optional(),
      tags: tagList.optional().describe(
        "Até 20 tags de 1–40 caracteres; repetidas (sem diferenciar maiúsculas) são removidas.",
      ),
    },
    createdContactResultSchema,
    async (client, args) => ({
      data: await client.contacts.create(args as unknown as CreateContactParams),
    }),
  );

  register(
    "update_contact",
    "Atualiza um contato selecionado pelo UUID interno ou pela identidade WhatsApp (wa_id/telefone E.164; prefira o UUID para selecionar um registro exato). Campos editáveis: profile_name, display_name, username e tags. `display_name: null` limpa o nome dado pela empresa. `tags` substitui a lista inteira; `add_tags`/`remove_tags` alteram a lista atual. Não combine `tags` com `add_tags`/`remove_tags`. Retorna { data }.",
    {
      id: z.string().describe("UUID interno do contato ou wa_id/telefone E.164."),
      profile_name: z.string().optional(),
      display_name: displayName.optional(),
      username: z.string().optional(),
      tags: tagList.optional().describe("Substitui todas as tags (até 20 × 40 caracteres)."),
      add_tags: tagList.optional().describe("Acrescenta tags à lista atual."),
      remove_tags: tagList.optional().describe("Remove tags da lista atual (sem diferenciar maiúsculas)."),
    },
    contactResultSchema,
    async (client, args) => {
      const { id, ...body } = args;
      return { data: await client.contacts.update(String(id), body) };
    },
  );

  register(
    "delete_contact",
    "Apaga o contato e os dados relacionados em cascata, incluindo conversas, mensagens/eventos, registros de CRM, compromissos e consentimentos, e apaga a mídia dele. A recusa não se perde: se o contato recusou mensagens, ela fica guardada como código cifrado (hash) na lista de recusa da Conta e vale se ele voltar, que nasce como Recusou. Ação destrutiva e irreversível. Selecione pelo UUID interno ou identidade WhatsApp (wa_id/telefone E.164); prefira o UUID para evitar atingir um registro ambíguo.",
    { id: z.string().describe("UUID interno do contato ou wa_id/telefone E.164.") },
    emptyOperationResultSchema,
    async (client, args) => {
      // A rota responde 204 (sem corpo); preservamos o retorno `null` do MCP
      // legado (JSON.stringify(null) === "null").
      await client.contacts.delete(String(args.id));
      return emptyOperationResult();
    },
  );

  register(
    "list_contact_consents",
    "Consentimentos de um contato: `current` (o vigente por canal e finalidade) e `history` (todos, do mais novo ao mais antigo). Cada registro traz channel, purpose (marketing ou utility), state (granted ou revoked) e origin (manual, import, api, keyword = Palavra de saída, conversation_button = botão do pedido de consentimento, contact_keyword = Palavra de volta, template_button = botão de saída do template, meta_opt_out = recusa informada pela Meta, owner_declaration = declaração do dono no follow-up de Marketing). Retorna { data }.",
    { id: z.string().describe("UUID interno do contato.") },
    contactConsentsResultSchema,
    async (client, args) => ({ data: await client.contacts.listConsents(String(args.id)) }),
  );

  register(
    "record_contact_consent",
    "Registra um consentimento do contato (origem api), por canal e finalidade. Para registrar a recusa use state='revoked'. Só registre o que o contato de fato declarou. Sobre uma recusa do próprio contato responde consent_opted_out (409) e nada é gravado: só ele volta a aceitar (no WhatsApp e no Instagram, pelo botão do pedido de consentimento, ver request_consent, ou pela Palavra de volta). Exige scope contacts:write. Retorna { data } com o registro.",
    {
      id: z.string().describe("UUID interno do contato."),
      channel: z.enum(["whatsapp", "instagram", "messenger", "email"]).describe("Canal do consentimento: o do contato."),
      purpose: z.enum(["marketing", "utility"]).describe("Finalidade: marketing (promoções) ou utility (avisos e serviço)."),
      state: z.enum(["granted", "revoked"]).describe("granted = aceitou; revoked = recusou."),
      evidence: z.string().max(500).optional().describe("Evidência em texto livre (até 500 caracteres). Obrigatória no granted do canal email."),
    },
    recordConsentResultSchema,
    async (client, args) => {
      const { id, ...body } = args;
      return { data: await client.contacts.recordConsent(String(id), body as unknown as RecordConsentParams) };
    },
  );
}
