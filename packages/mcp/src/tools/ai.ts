import { z, type ZodTypeAny } from "zod/v3";
import {
  AI_CONFIGURABLE_PURPOSES,
  AI_CREDENTIAL_PROVIDERS,
  AI_PURPOSES,
  AI_VOICE_MODELS,
} from "@botozap/sdk";
import { AI_TOOL_OPERATIONS, aiOperationName, aiToolName, warnAiCatalog, type AiOperation } from "../ai-operations.js";
import type { Register } from "../register.js";
import { creditFields, topupPixOutput, topupPixResult } from "./ai-credit.js";
import { emptyOperationResult } from "../register.js";
const uuid = z.string().uuid(),
  revision = z.string().regex(/^\d+$/),
  text = z.string(),
  // O MCP recusa provedores fora do catálogo antes de chamar a API.
  provider = z.enum(AI_CREDENTIAL_PROVIDERS),
  purpose = z.enum(AI_PURPOSES),
  binding = z
    .object({ provider, model: text.min(1).max(200), credential_id: uuid })
    .strict(),
  window = z
    .object({
      start: text.regex(/^([01]\d|2[0-3]):[0-5]\d$/),
      end: text.regex(/^([01]\d|2[0-3]):[0-5]\d$/),
      weekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7),
    })
    .strict();
const tool = z.enum([
  "contacts.read",
  "contacts.update",
  "conversations.read",
  "conversations.note",
  "crm.opportunities.read",
  "crm.opportunities.write",
  "crm.demands.read",
  "crm.demands.write",
  "crm.stages.read",
  "crm.stages.write",
  "agenda.availability",
  "agenda.propose",
  "agenda.appointments.read",
  "agenda.appointments.reschedule",
  "agenda.appointments.cancel",
  "knowledge.search",
  "memory.read",
  "memory.propose",
  "skills.read",
  "followups.enroll",
  "followups.pause",
  "followups.cancel",
  "cases.open",
  "cases.update",
  "followups.schedule",
  "followups.list",
  "handoff",
  "alerts.create",
  "contacts.search",
  "contacts.get",
  "contacts.propose_update",
  "conversations.list",
  "conversations.get",
  "conversations.history",
  "conversations.assign",
  "team.members.read",
  "inbox.queue.read",
  "tags.read",
  "tags.manage",
  "saved_replies.read",
  "saved_replies.render",
  "automations.read",
  "automations.runs.read",
  "radar.read",
  "radar.propose_reactivation",
  "catalog.products.search",
  "privacy.consent.read",
  "knowledge.sources.read",
  "proposals.read",
  "cases.read",
  "crm.search",
  "agenda.schedule.read",
  "agenda.appointments.confirm",
  "cases.note",
  "cases.close",
  "conversations.reply_options",
  "conversations.attach_files",
]);
const toolLimit = tool.options.length;
const agentConfig = z
  .object({
    system_prompt: text.max(20000).optional(),
    provider: provider.optional(),
    model: text.max(200).optional(),
    credential_id: uuid.nullable().optional(),
    channel_account_id: uuid.nullable().optional(),
    channel_account_ids: z
      .array(uuid)
      .max(10)
      .refine((ids) => new Set(ids).size === ids.length, "Remova canais repetidos.")
      .optional()
      .describe("Canais em que o mesmo agente atende (WhatsApp e Instagram do Cliente), sem repetir. O servidor grava o primeiro em channel_account_id; se você mandar channel_account_id junto, ele tem de ser o primeiro da lista."),
    tool_ids: z.array(tool).max(toolLimit).optional(),
    operator: z
      .object({
        enabled: z.boolean().optional(),
        provider: provider.nullable().optional(),
        model: text.nullable().optional(),
        credential_id: uuid.nullable().optional(),
        tool_ids: z.array(tool).max(toolLimit).optional(),
      })
      .strict()
      .optional(),
    trigger: z
      .object({
        keywords: z.array(text).max(40).optional(),
        match: z.enum(["any", "all"]).optional(),
        ignore_groups: z.literal(true).optional(),
        ignore_self: z.literal(true).optional(),
      })
      .strict()
      .optional(),
    time_zone: text.optional(),
    business_hours: window.nullable().optional(),
    extra_business_hours: z
      .array(window)
      .max(20)
      .optional()
      .describe("Outros horários de atendimento, além de business_hours (obrigatório quando há outros): o agente atende quando qualquer um está aberto, como manhã e tarde ou outro horário no fim de semana. Fora de todos, vale outside_hours."),
    outside_hours: z.enum(["respond", "wait", "handoff"]).optional(),
    max_steps: z.number().int().min(1).max(25).optional(),
    token_budget: z.number().int().min(1000).max(500000).optional(),
    estimated_cost_limit_usd: z
      .number()
      .positive()
      .max(100)
      .nullable()
      .optional(),
    history_message_window: z.number().int().min(0).max(200).optional(),
    history_token_window: z.number().int().min(0).max(50000).optional(),
    handoff_keywords: z.array(text).max(30).optional(),
    handoff_enabled: z.boolean().optional(),
    cases_enabled: z.boolean().optional(),
    split_messages: z.boolean().optional(),
    split_max_chars: z.number().int().min(80).max(4000).optional(),
    crm_scopes: z
      .array(z.enum(["contacts", "opportunities", "demands"]))
      .max(3)
      .optional(),
    allowed_stage_ids: z.array(uuid).max(100).optional(),
    knowledge_source_ids: z.array(uuid).max(100).optional(),
    skill_ids: z.array(uuid).max(100).optional(),
    // Arquivos da biblioteca que o agente pode mandar (#1447), com conversations.attach_files em tool_ids.
    file_ids: z.array(uuid).max(40).optional(),
    // Procura os arquivos achados pelo nome (lookup no upload) que o contato pede pelo nome, com o mesmo attach_files.
    file_lookup: z.boolean().optional(),
    idle_close_hours: z
      .union([z.literal(1), z.literal(2), z.literal(4), z.literal(8), z.literal(12), z.literal(24), z.literal(48), z.literal(72)])
      .optional()
      .describe("Fechar a conversa parada (botozap#2438): horas sem o contato escrever até fechar na Inbox a conversa que este agente respondeu por último, como o Fechar da Inbox. Não fecha com a IA pausada, resposta esperando aprovação, caso aberto, régua, retorno combinado ou envio saindo. Sem a chave, nada fecha sozinho."),
    resume_after_team_hours: z
      .union([z.literal(1), z.literal(2), z.literal(4), z.literal(8), z.literal(12), z.literal(24), z.literal(48), z.literal(72)])
      .optional()
      .describe("A IA volta sozinha depois da equipe: horas sem a equipe responder até a IA deste agente voltar na conversa pausada por uma resposta da equipe (painel, API ou celular) ou pelo Pausar IA. A transferência espera a equipe responder. Não volta com envio saindo ou incerto e não autoriza o contato no modo Contatos autorizados. Sem a chave, a IA só volta com Devolver à IA."),
    voice_reply: z
      .object({
        mode: z.enum(["off", "when_audio", "always"]),
        voice_id: z.string().regex(/^[A-Za-z0-9]{1,64}$/).nullable().optional(),
        voice_name: text.max(100).nullable().optional(),
      })
      .strict()
      .optional()
      .describe("Resposta em áudio no WhatsApp com uma voz da ElevenLabs do Cliente (#2101): when_audio quando a última mensagem do contato é áudio, always em toda resposta. voice_id vem de ai_voice_voices; voice_name é só para mostrar. Precisa da chave em ai_voice_save_key. Ligado sem voice_id, o rascunho salva, mas a publicação pede a voz. O que se copia (link, telefone, código) sai por escrito."),
    platform_skills: z.enum(["none", "all"]).optional(),
    memory_enabled: z.boolean().optional(),
    tool_conditions: z
      .array(
        z
          .object({
            tool_id: z.enum(["crm.demands.read", "crm.opportunities.read"]),
            field_key: z.string().regex(/^(?!__proto__$)[a-z0-9_]{1,40}$/),
            equals: z.boolean(),
          })
          .strict(),
      )
      .max(30)
      .optional()
      .describe(
        "Trava por campo do contato, só em crm.demands.read e crm.opportunities.read: a leitura só roda para o contato da conversa que tem, no campo Sim/Não field_key (list_contact_fields, type boolean), o valor equals; travas da mesma ferramenta valem juntas. Seguem a trava da leitura do mesmo tipo: crm.search, radar.read (sem kind, as duas), radar.propose_reactivation e crm.demands.write ou crm.opportunities.write com id (atualização); criar continua livre. Fora disso a chamada é recusada com contact_condition_unmet e nada é lido. Só o booleano cumpre (campo com texto não cumpre). As ferramentas do operador não têm trava, mas nem o agente nem o operador gravam ou propõem gravar em campo usado numa trava (condition_field_locked). Campo que não existe ou não é Sim/Não: condition_field_invalid.",
      ),
    data_access: z
      .object({ other_contacts: z.boolean().optional() })
      .strict()
      .optional(),
    accountability: z
      .object({
        enabled: z.boolean().optional(),
        classification: z.boolean().optional(),
      })
      .strict()
      .optional(),
    media: z
      .object({
        images_enabled: z.boolean().optional(),
        documents_enabled: z.boolean().optional(),
        video_frames_enabled: z.boolean().optional(),
      })
      .strict()
      .optional(),
    followup: z
      .object({
        enabled: z.boolean().optional(),
        flow_ids: z.array(uuid).max(100).optional(),
        send_window: window.nullable().optional(),
        return_template: z
          .object({
            template_id: uuid,
            variable_map: z.record(z.string(), z.string().min(1).max(2000)).optional(),
          })
          .strict()
          .nullable()
          .optional()
          .describe(
            "Template aprovado que o retorno agendado pelo agente envia com a janela de 24h fechada (só WhatsApp); null = alertar a equipe.",
          ),
      })
      .strict()
      .optional(),
    safety: z
      .object({
        disclose_ai: z.boolean().optional(),
        prohibited_claims: z.array(text).max(50).optional(),
        escalation_instructions: text.max(4000).optional(),
        additional_rules: z.array(text.min(1).max(500)).max(30).optional(),
        disclosure_text: text.max(300).optional(),
        commercial_limits: z
          .object({
            min_price_brl: z.number().min(0).max(1000000000).nullable().optional(),
            max_discount_percent: z.number().min(0).max(100).nullable().optional(),
            max_installments: z.number().int().min(1).max(120).nullable().optional(),
          })
          .strict()
          .optional(),
        guard_sensitivity: z.enum(["standard", "strict"]).optional(),
        semantic_evaluator: z.boolean().optional(),
      })
      .strict()
      .optional(),
    style: z
      .object({
        tone: z.enum(["professional", "friendly", "direct"]).optional(),
        verbosity: z.enum(["concise", "balanced", "detailed"]).optional(),
        use_emojis: z.boolean().optional(),
        instructions: text.max(4000).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
const routerConfig = z
  .object({
    name: text.min(1).max(80),
    channel_account_id: uuid,
    classifier: z.union([
      binding.extend({ model: text.trim().min(1).max(200) }),
      z.object({ provider, model: z.literal(""), credential_id: z.literal("").nullable() }).strict(),
    ]).nullish(),
    sticky: z.boolean().optional(),
    min_confidence: z.number().min(0).max(1).optional(),
    fallback_agent_id: uuid.nullable().optional(),
    members: z
      .array(
        z
          .object({
            agent_id: uuid,
            intent_name: text.min(1).max(80),
            intent_description: text.min(1).max(2000),
            examples: z.array(text).max(20).optional(),
            position: z.number().int().nonnegative().optional(),
            /** Agente fixo: escolhido, fica com a conversa até ela ser fechada. */
            keep_until_closed: z.boolean().optional(),
          })
          .strict(),
      )
      .min(1)
      .max(30),
  })
  .strict();
const alertKind = z.string().regex(/^[a-z][a-z0-9_]{1,47}$/);
/** Same product contract as knowledge import (catalog kind products). */
const catalogProduct = z
  .object({
    id: z.string().min(1).max(100),
    name: z.union([
      z.string().min(1).max(300),
      z.object({ pt: z.string().min(1).max(300) }).strict(),
    ]),
    description: z.string().max(10000).optional(),
    price: z
      .string()
      .regex(/^\d{1,12}(?:[.,]\d{1,2})?$/)
      .optional(),
    sku: z.string().max(150).optional(),
    permalink: z.string().url().max(2000).optional(),
    variants: z
      .array(
        z
          .object({
            price: z.string().optional(),
            sku: z.string().optional(),
          })
          .strict(),
      )
      .max(100)
      .optional(),
    categories: z
      .array(
        z
          .object({
            name: z.union([
              z.string(),
              z.object({ pt: z.string() }).strict(),
            ]),
          })
          .strict(),
      )
      .max(30)
      .optional(),
  })
  .strict();
const schemas: Record<string, ZodTypeAny> = {
  ...creditFields,
  uuid,
  revision,
  provider,
  purpose,
  configurablePurpose: z.enum(
    AI_CONFIGURABLE_PURPOSES as unknown as [string, ...string[]],
  ),
  agentConfig,
  revisionZero: z.string().regex(/^(0|[1-9]\d{0,18})$/),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  caseBody: z.string().trim().min(1).max(4000),
  caseQuestion: z.string().trim().min(3).max(1000),
  catalogProducts: z.array(catalogProduct).min(1).max(1000),
  catalogUpserts: z
    .array(catalogProduct.extend({ updated_at: text.datetime({ offset: true }).optional() }))
    .max(1000),
  catalogRemovals: z
    .array(
      z
        .object({
          id: z.string().trim().min(1).max(100),
          updated_at: text.datetime({ offset: true }).optional(),
        })
        .strict(),
    )
    .max(1000),
  eventKey: z.string().trim().min(1).max(200),
  integration: z.string().regex(/^[a-z][a-z0-9_]{1,39}$/),
  requestKey: z.string().regex(/^[A-Za-z0-9_.:-]{1,200}$/),
  testPhones: z.array(z.string().max(40)).max(200),
  alertKind,
  alertBulkFilters: z
    .object({
      kind: alertKind.optional(),
      severity: z.enum(["info", "warning", "critical"]).optional(),
      status: z.enum(["open", "acknowledged"]).optional(),
    })
    .strict(),
  inferencePoint: z.string().regex(/^[a-z_]{1,64}$/),
  uuidList: z.array(uuid).max(100),
  evolutionDays: z.union([z.literal(7), z.literal(30), z.literal(90)]),
  styleAdjustment: z.enum(["sem_travessao_longo"]),
  voiceModel: z.enum(AI_VOICE_MODELS),
  queueStatus: z.string().regex(/^[a-z_]{1,40}$/),
  queueSearch: z.string().trim().max(100),
  queueCursor: z.string().max(400),
  templateVariables: z.record(z.string().min(1).max(2000)),
  toolIdList: z.array(z.string().max(80)).max(100),
  routerConfig,
  string: text,
  number: z.number().finite(),
  boolean: z.boolean(),
  true: z.literal(true),
  nullableUuid: uuid.nullable(),
  nullableString: text.nullable(),
  nullableNumber: z.number().finite().nullable(),
  monthlyLimitBrl: z.number().positive().max(1_000_000_000).refine((n) => Number(n.toFixed(2)) === n).nullable(),
  audioPricing: z
    .discriminatedUnion("unit", [
      z
        .object({
          unit: z.literal("tokens"),
          input_audio_usd_per_million: z.number().finite().min(0).max(100000),
          input_text_usd_per_million: z.number().finite().min(0).max(100000),
          output_text_usd_per_million: z.number().finite().min(0).max(100000),
          max_input_tokens: z.number().int().min(1).max(100000000),
          max_output_tokens: z.number().int().min(1).max(100000000),
        })
        .strict(),
      z
        .object({
          unit: z.literal("duration"),
          usd_per_minute: z.number().finite().min(0).max(100000),
        })
        .strict(),
    ])
    .nullable(),
  datetime: text.datetime({ offset: true }),
  secret: text.min(8).max(4096),
  evidence: text.trim().min(10).max(2000),
  uuids: z.array(uuid).min(1).max(100),
  binding: binding.nullable(),
  messages: z
    .array(
      z
        .object({
          role: z.enum(["user", "assistant"]),
          content: text.min(1).max(20000),
        })
        .strict(),
    )
    .min(1)
    .max(200),
  matcher: z
    .object({
      any_keywords: z.array(text.min(1).max(120)).min(1).max(50),
      probe_keywords: z.array(text.min(1).max(120)).max(50).optional(),
    })
    .strict(),
  noticeMap: z.record(
    text.regex(/^(body|header|button):\d+$/),
    z.enum([
      "case_title",
      "case_summary",
      "case_url",
      "contact_name",
      "contact_phone",
      "contact_name_and_phone",
      "agent_name",
    ]),
  ),
  graph: z
    .object({
      nodes: z.array(
        z
          .object({
            id: text,
            type: text,
            label: text,
            position: z.object({ x: z.number(), y: z.number() }),
            config: z.record(z.unknown()),
          })
          .strict(),
      ),
      edges: z.array(
        z
          .object({
            id: text,
            source: text,
            target: text,
            priority: z.number(),
            condition: z.record(z.unknown()),
          })
          .passthrough(),
      ),
    })
    .strict(),
  flowSettings: z
    .object({
      trigger: z
        .object({
          kind: z.enum([
            "manual",
            "webhook",
            "stage_change",
            "silence",
            "case_opened",
            "appointment_no_show",
          ]),
          params: z.record(z.unknown()).optional(),
          cancel_on_reply: z.boolean().optional(),
        })
        .strict(),
      handoff_policy: z.enum(["pause", "cancel", "allow"]),
      send_start_hour: z.number(),
      send_end_hour: z.number(),
      send_days: z.array(z.number()),
      timezone: text,
      purpose: z.enum(["utility", "marketing"]),
      marketing_consent: z
        .enum(["required", "declared"])
        .optional()
        .describe(
          "Só em marketing. declared: quem publica declara que os contatos do fluxo autorizaram marketing; no envio, quem não tem registro ganha granted com origem owner_declaration. revoked sempre bloqueia.",
        ),
      environment: z.enum(["live", "sandbox"]),
      trigger_agent_id: uuid.nullable().optional(),
    })
    .strict(),
};
/** Schema de um tipo de campo das operações de IA, ou `undefined` se o MCP não o conhece. */
function fieldSchema(type: string): ZodTypeAny | undefined {
  if (Object.hasOwn(schemas, type)) return schemas[type];
  return type.includes("|") ? z.enum(type.split("|") as [string, ...string[]]) : undefined;
}

/** Paginação: schema fixo, qualquer que seja o tipo que o SDK declara. */
const paginationSchemas: Record<string, ZodTypeAny> = {
  page: z.number().int().positive(),
  per_page: z.number().int().min(1).max(100),
};

/**
 * Se o MCP monta o argumento pelo tipo que o SDK declara. Não monta no `file`,
 * que vira `file_base64`, nem na paginação, que tem schema fixo.
 */
export function aiFieldUsesType(field: string): boolean {
  return field !== "file" && !Object.hasOwn(paginationSchemas, field);
}

/** Campo de tipo que esta versão do MCP não conhece. */
export type UnknownAiField = { field: string; type: string; optional: boolean };

/**
 * Entrada da ferramenta de uma operação de IA. Um campo de tipo que o MCP não
 * conhece (de um SDK mais novo) sai da entrada se for opcional. Se for
 * obrigatório, a ferramenta não tem como ser chamada, e `input` volta `null`.
 */
export function aiToolInput(op: AiOperation): { input: Record<string, ZodTypeAny> | null; unknown: UnknownAiField[] } {
  const input: Record<string, ZodTypeAny> = {};
  const unknown: UnknownAiField[] = [];
  for (const [name, f] of Object.entries(op.fields)) {
    if (name === "file") continue;
    const schema = aiFieldUsesType(name) ? fieldSchema(f.type) : paginationSchemas[name];
    if (!schema) {
      unknown.push({ field: name, type: f.type, optional: f.optional });
      continue;
    }
    input[name] = f.optional ? schema.optional() : schema;
  }
  if (op.shape === "multipart")
    input.file_base64 = z
      .string()
      .min(1)
      .max(op.group === "skills" ? 7 * 1024 * 1024 : 28 * 1024 * 1024)
      .describe(
        "Conteúdo base64 do arquivo autorizado; nunca um caminho do servidor MCP.",
      );
  return { input: unknown.some((f) => !f.optional) ? null : input, unknown };
}

/**
 * Efeito que a descrição da operação no SDK não conta e que o modelo precisa saber
 * antes de chamar a ferramenta. Fica aqui, e não no `AI_OPERATIONS`, porque o SDK
 * instalado pode ser de outra versão da faixa.
 */
const AI_TOOL_EFFECT_NOTES: Readonly<Record<string, string>> = {
  "memory.createEntry":
    "A entrada nasce ativa, sem aprovação nem publicação, e vale na hora se a memória estiver ligada. Sem contact_id, entra nas instruções do agente em todos os atendimentos do Cliente. Com contact_id, entra só nas conversas desse contato, como dado do contato, e não nas instruções. Crie só a pedido de quem opera.",
};

/** Descrição da ferramenta de uma operação de IA: rota, escopo, o que faz e paginação. */
function aiToolDescription(op: AiOperation, scope: string): string {
  const what = [op.description, AI_TOOL_EFFECT_NOTES[aiOperationName(op)]].filter(Boolean).join(" ") ||
    `Operação ${op.name} sobre recursos do grupo ${op.group}.`;
  if (op.group === "credit") {
    const access = scope.startsWith("billing:") ? "Só chave live, sem OAuth." : "Chave live ou OAuth de membro autorizado.";
    return `${op.method} ${op.path}. ${scope}. ${access} ${what}`;
  }
  const paging = "page" in op.fields
    ? "Paginação por offset: page começa em 1; per_page aceita até 100 quando disponível. Use meta para acompanhar total_count/total_pages."
    : "";
  return `${op.method} ${op.path}. ${scope}; chave live. ${what} Use customer_id do cliente autorizado; não confunda com account_id. ${paging}`;
}

/** As ferramentas de IA desta versão, com os avisos do que ficou de fora (uma vez por processo). */
const AI_TOOLS = AI_TOOL_OPERATIONS.flatMap(({ op }) => {
  const { input, unknown } = aiToolInput(op);
  for (const f of unknown) {
    const consequence = f.optional ? "o campo sai da entrada da ferramenta" : "a ferramenta fica de fora";
    warnAiCatalog(`o campo ${f.field} de ${aiOperationName(op)} tem um tipo (${f.type}) que esta versão do MCP não conhece; ${consequence}.`);
  }
  return input ? [{ op, input }] : [];
});

export function registerAiTools(register: Register) {
  register(
    "control_conversation_agent",
    "Pausa/retoma agente na conversa. agents:write; retomar pode gerar resposta automática e exige intenção do usuário.",
    { conversation_id: uuid, action: z.enum(["pause", "resume"]) },
    z.object({
      data: z.object({ conversation_id: uuid, paused: z.boolean() }),
    }),
    async (client, args) => ({
      data: await client.conversations.controlAgent(
        String(args.conversation_id),
        args.action as "pause" | "resume",
      ),
    }),
  );
  for (const { op, input } of AI_TOOLS) {
    const scope =
      op.scope ?? (op.method === "GET" ? "agents:read" : "agents:write");
    const pix = op.group === "credit" && (op.name === "createTopup" || op.name === "getTopupPix");
    const output =
      op.shape === "offset"
        ? z.object({
            data: z.array(z.unknown()),
            // Passthrough keeps route extras such as inferences meta.summary.
            meta: z
              .object({
                page: z.number(),
                per_page: z.number(),
                total_count: z.number(),
                total_pages: z.number(),
              })
              .passthrough(),
          })
        : op.shape === "empty"
          ? z.object({ success: z.literal(true) })
          : z.object({ data: z.unknown() });
    register(
      aiToolName(op),
      aiToolDescription(op, scope),
      input,
      pix ? topupPixOutput : output,
      async (client, args) => {
        const raw = { ...args };
        if (op.shape === "multipart") {
          const base64 = String(raw.file_base64);
          if (
            !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(
              base64,
            )
          )
            throw new Error("Base64 inválido.");
          const bytes = Buffer.from(base64, "base64");
          const limit =
            op.group === "skills" ? 5 * 1024 * 1024 : 20 * 1024 * 1024;
          if (!bytes.length || bytes.length > limit)
            throw new Error("Arquivo vazio ou excede o limite.");
          raw.file = new Blob([bytes], {
            type:
              op.group === "skills"
                ? "application/zip"
                : /\.pdf$/i.test(String(raw.file_name))
                  ? "application/pdf"
                  : "application/octet-stream",
          });
          delete raw.file_base64;
        }
        const value = await client.ai.invoke(op.group, op.name, raw);
        if (pix) return topupPixResult(value);
        return op.shape === "empty"
          ? emptyOperationResult()
          : op.shape === "offset"
            ? value
            : { data: value };
      },
    );
  }
  // Upload de arquivo do agente (#1447): fora de AI_OPERATIONS porque sobe pelo mesmo POST /ai/uploads
  // (prepare, PUT na URL assinada, complete), que o SDK faz em ai.files.upload.
  register(
    "ai_files_upload",
    "POST /ai/uploads (kind=file) + PUT + complete. agents:write; chave live. Sobe foto (JPG/PNG), vídeo (MP4/MOV) ou PDF de até 25 MiB para a biblioteca do agente, com name (até 80), description (quando o agente deve mandar, até 500) e caption opcional. Vídeo do iPhone e foto grande voltam processing e ficam ready depois da conversão. Repetir com os mesmos bytes e dados reaproveita o envio. lookup=true sobe como arquivo achado pelo nome (até 5.000 por cliente, nome único: 409 file_name_taken), que o agente com file_lookup procura pelo nome, como \"lote 313\". Use customer_id do cliente autorizado; não confunda com account_id.",
    {
      customer_id: schemas.uuid!,
      file_name: z.string().min(1).max(200).describe("Nome do arquivo com a extensão (.jpg, .jpeg, .png, .mp4, .mov ou .pdf), que define o tipo."),
      file_base64: z.string().min(1).max(35 * 1024 * 1024).describe("Conteúdo base64 do arquivo autorizado; nunca um caminho do servidor MCP."),
      name: z.string().min(1).max(80),
      description: z.string().min(1).max(500),
      caption: z.string().max(1024).optional(),
      lookup: z.boolean().optional().describe("true: arquivo achado pelo nome. Não muda depois do upload."),
    },
    z.object({ data: z.unknown() }),
    async (client, args) => {
      const base64 = String(args.file_base64);
      if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(base64)) throw new Error("Base64 inválido.");
      const bytes = Buffer.from(base64, "base64");
      return {
        data: await client.ai.files.upload({
          customer_id: String(args.customer_id), file: new Blob([bytes]), file_name: String(args.file_name),
          name: String(args.name), description: String(args.description), caption: args.caption === undefined ? undefined : String(args.caption),
          lookup: args.lookup === true,
        }),
      };
    },
  );

}
