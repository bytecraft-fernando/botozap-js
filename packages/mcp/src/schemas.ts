/** Schemas de saída compartilhados pelas tools MCP estruturadas. */
import { z, type AnyZodObject } from "zod/v3";
import type {
  AccountExport,
  ApiLog,
  MetaWebhookHour,
  Billing,
  Consent,
  ConsentRequestResult,
  ContactConsents,
  TeamEvent,
  BusinessSlot,
  ConnectionBilling,
  ConnectionHealthCheck,
  ConnectionHealthDiagnosis,
  Contact,
  Conversation,
  CursorPaging,
  Customer,
  Message,
  MediaUploadResult,
  MetaCostReport,
  OffsetMeta,
  PhoneNumber,
  PhoneNumberSyncResult,
  SendResult,
  SetupLink,
  EmailCampaign,
  EmailCampaignRecipient,
  EmailCampaignSummary,
  EmailDomain,
  EmailPack,
  Template,
  User,
  Webhook,
  WebhookChannelHealth,
  WebhookDelivery,
  WebhookDeliveryReplay,
} from "@botozap/sdk";

/** UUID interno persistido pelo BotoZap (não é um identificador da Meta). */
export const internalUuidSchema = z
  .string()
  .uuid()
  .describe("UUID interno do recurso no BotoZap.");

/** UUID interno de um Número no BotoZap. */
export const internalPhoneNumberIdSchema = internalUuidSchema.describe(
  "UUID interno do Número no BotoZap; use nas tools get_phone_number e phone_number_health.",
);

/** Identificador do Número atribuído pela Graph API da Meta. */
export const metaPhoneNumberIdSchema = z.string().describe(
  "ID Meta do Número (phone_number_id); use em send_message.from.",
);

declare const newValue: unique symbol;
declare const newNumber: unique symbol;

/**
 * Valor fora da lista conhecida, só no tipo. Um literal escrito no código não
 * cabe nele, e é isso que faz o `satisfies` com {@link OpenEnums} recusar um
 * valor conhecido que o SDK não tem.
 */
export type NewValue = string & { readonly [newValue]: true };
/** Número fora da lista conhecida, só no tipo (veja {@link NewValue}). */
export type NewNumber = number & { readonly [newNumber]: true };

/**
 * Campo de lista conhecida numa resposta da API (status, tipo, origem e afins).
 * A API pode mandar um valor novo a qualquer momento ("Valores novos nas
 * respostas", na política de compatibilidade): o schema anuncia os valores
 * conhecidos e aceita qualquer outro texto, e a ferramenta repassa o valor em
 * vez de responder com erro. As entradas seguem com `z.enum`, porque o que a
 * API aceita é uma lista fechada.
 *
 * No tipo, o texto fora da lista é {@link NewValue}: o `satisfies` contra
 * `OpenEnums<tipo do SDK>` confere que cada valor conhecido existe no SDK.
 */
export function openEnum<const T extends readonly [string, ...string[]]>(values: T) {
  return z.union([z.enum(values), z.string()]) as unknown as z.ZodType<T[number] | NewValue>;
}

/** Como {@link openEnum}, para uma lista conhecida de inteiros. */
export function openIntEnum<const T extends readonly [number, number, ...number[]]>(values: T) {
  const known = values.map((value) => z.literal(value)) as unknown as [z.ZodLiteral<T[number]>, z.ZodLiteral<T[number]>];
  return z.union([z.union(known), z.number().int()]) as unknown as z.ZodType<T[number] | NewNumber>;
}

/** Literal ou valores de `z.enum` no campo `type` de uma variante. */
function variantTypes(type: z.ZodTypeAny): readonly string[] {
  if (type instanceof z.ZodLiteral && typeof type.value === "string") return [type.value];
  if (type instanceof z.ZodEnum) return type.options as readonly string[];
  return [];
}

/**
 * União por `type` numa resposta da API: cada tipo conhecido com os seus
 * campos, e um tipo novo só com `type` (os campos dele ficam de fora, como todo
 * campo fora do schema). Um tipo conhecido fora do formato continua recusado.
 */
export function openTypeUnion<const T extends readonly [AnyZodObject, ...AnyZodObject[]]>(
  variants: T,
): z.ZodUnion<[T[number], NewTypeVariant]> {
  const known = variants.flatMap((variant) => variantTypes(variant.shape.type));
  const newType: NewTypeVariant = z.object({
    type: z.string().refine((type) => !known.includes(type), "tipo conhecido fora do formato"),
  });
  // O compilador não aceita o variádico `[...T, novo]` como "ao menos dois";
  // o tipo declarado é o mesmo: qualquer variante conhecida ou o tipo novo.
  return z.union([...variants, newType] as unknown as [T[number], NewTypeVariant]);
}

type NewTypeVariant = z.ZodObject<{ type: z.ZodEffects<z.ZodString> }>;

/**
 * Tipo do SDK com as listas conhecidas abertas, como a saída do MCP aceita
 * (veja {@link openEnum}): `"a" | "b"` vira `"a" | "b" | NewValue`, e `0 | 30`,
 * `0 | 30 | NewNumber`. Se o SDK já abriu a lista (`"a" | (string & {})`), só
 * os literais contam. Um campo `string` sem lista segue `string`. Assim o
 * `satisfies` aceita valor novo e recusa um valor conhecido que o SDK não tem,
 * como `openEnum(["actve"])`.
 */
export type OpenEnums<T> =
  | ([KnownStrings<T>] extends [never] ? Extract<T, string> : KnownStrings<T> | NewValue)
  | ([KnownNumbers<T>] extends [never] ? Extract<T, number> : KnownNumbers<T> | NewNumber)
  | OpenRest<Exclude<T, string | number>>;

/** Os literais de texto de uma união, sem `string` nem `string & {}`. */
type KnownStrings<T> = T extends string ? (string extends T ? never : T) : never;
/** Os literais numéricos de uma união, sem `number` nem `number & {}`. */
type KnownNumbers<T> = T extends number ? (number extends T ? never : T) : never;
type OpenRest<T> = T extends readonly (infer Item)[]
  ? OpenEnums<Item>[]
  : T extends object
    ? { [Key in keyof T]: OpenEnums<T[Key]> }
    : T;

// Conferências do próprio tipo: valor novo cabe, valor digitado errado não,
// com o SDK de lista fechada e com o de lista aberta.
type Accepts<Out extends OpenEnums<Sdk>, Sdk> = [Out, Sdk];
type ClosedStatus = "active" | "ended";
type OpenStatus = ClosedStatus | (string & {});
type OpenEnumsChecks = [
  Accepts<"active" | NewValue, ClosedStatus>,
  Accepts<"active" | NewValue, OpenStatus>,
  Accepts<{ status: "ended" | NewValue; name: string }, { status: ClosedStatus; name: string }>,
  Accepts<0 | 30 | NewNumber, 0 | 30 | 180>,
  // @ts-expect-error "actve" não está na lista do SDK
  Accepts<"actve" | NewValue, ClosedStatus>,
  // @ts-expect-error "actve" não está na lista do SDK, mesmo com ela aberta
  Accepts<"actve" | NewValue, OpenStatus>,
  // @ts-expect-error o campo com lista precisa de openEnum, não de z.string()
  Accepts<string, ClosedStatus>,
  // @ts-expect-error 18 não está na lista do SDK
  Accepts<18 | NewNumber, 0 | 30 | 180>,
];

const SEND_OUTCOMES = ["rejected", "accepted", "unknown"] as const;
const SEND_RETRIES = ["backoff", "after_correction", "reconcile_first", "unknown"] as const;

/** Valor de `outcome` que o erro revisado (perfil assistant) anuncia. */
export function isReviewedOutcome(value: string): boolean {
  return (SEND_OUTCOMES as readonly string[]).includes(value);
}

/** Valor de `retry` que o erro revisado (perfil assistant) anuncia. */
export function isReviewedRetry(value: string): boolean {
  return (SEND_RETRIES as readonly string[]).includes(value);
}

export const structuredErrorSchema = z
  .object({
    outcome: z.enum(SEND_OUTCOMES).optional(),
    retry: z.enum(SEND_RETRIES).optional(),
    code: z.string().describe("Código estável do erro da API BotoZap."),
    message: z.string().describe("Mensagem segura e acionável do erro."),
    status: z
      .number()
      .int()
      .nonnegative()
      .describe("Status HTTP; 0 quando não houve resposta HTTP."),
  })
  .strict()
  .describe("Erro estruturado sem credenciais, tokens ou headers de request.");

/**
 * Erro do catálogo completo: o revisado com `outcome` e `retry` abertos, mais
 * `meta_code`. O perfil assistant (app revisado do ChatGPT) segue anunciando
 * `structuredErrorSchema`; lá o código da Meta vai só no texto.
 */
export const fullStructuredErrorSchema = structuredErrorSchema.extend({
  outcome: openEnum(SEND_OUTCOMES).optional(),
  retry: openEnum(SEND_RETRIES).optional(),
  meta_code: z
    .number()
    .int()
    .optional()
    .describe("Código numérico da Meta quando ela recusou o envio (ex.: 131026)."),
});

export type StructuredError = {
  error: z.infer<typeof fullStructuredErrorSchema>;
};

export function structuredError(
  code: string,
  message: string,
  status: number,
  details: Pick<StructuredError["error"], "outcome" | "retry" | "meta_code"> = {},
): StructuredError {
  return { error: { code, message, status, ...details } };
}

/**
 * O SDK MCP 1.29 só anuncia schemas ZodObject na raiz e o Client dessa versão
 * também valida structuredContent presente em resultados isError. Portanto a
 * forma anunciada mantém os campos de sucesso opcionais e acrescenta o erro;
 * o schema forte de sucesso continua sendo validado pelo register antes da
 * resposta. Isso evita ZodUnion/ZodEffects na raiz (que virariam schema vazio).
 * O padrão é o erro revisado; o catálogo completo passa `fullStructuredErrorSchema`.
 */
export function compatibleOutputSchema(
  successSchema: AnyZodObject,
  errorSchema: AnyZodObject = structuredErrorSchema,
): AnyZodObject {
  return successSchema.partial().extend({
    error: errorSchema.optional(),
  });
}

type JsonPrimitive = string | number | boolean | null;
type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

export const jsonValueSchema: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.null(),
    z.array(jsonValueSchema),
    z.record(z.string(), jsonValueSchema),
  ]),
);

export const cursorPagingSchema = z
  .object({
    cursors: z.object({
      before: z.string().nullable(),
      after: z.string().nullable(),
    }),
    next: z.string().nullable(),
    previous: z.string().nullable(),
  })
  .strip() satisfies z.ZodType<CursorPaging>;

export const offsetMetaSchema = z
  .object({
    page: z.number().int().positive(),
    per_page: z.number().int().positive(),
    total_pages: z.number().int().nonnegative(),
    total_count: z.number().int().nonnegative(),
  })
  .strip() satisfies z.ZodType<OffsetMeta>;

export function itemResultSchemaFor<Item extends z.ZodTypeAny>(itemSchema: Item) {
  return z.object({ data: itemSchema }).strip();
}

function cursorListResultSchemaFor<Item extends z.ZodTypeAny>(itemSchema: Item) {
  return z
    .object({ data: z.array(itemSchema), paging: cursorPagingSchema })
    .strip();
}

function offsetListResultSchemaFor<Item extends z.ZodTypeAny>(itemSchema: Item) {
  return z
    .object({ data: z.array(itemSchema), meta: offsetMetaSchema })
    .strip();
}

const reactionShape = {
  message_id: z.string().describe("WhatsApp: UUID interno do alvo. Instagram: mid do alvo."),
  wamid: z.string().optional(),
  emoji: z.string(),
};
const REACTION_ACTIONS = ["react", "unreact"] as const;
const REACTION_DESCRIPTION = "Só em type='reaction': alvo e ação.";
const SEND_CHANNEL_DESCRIPTION = "Canal do envio; ausente no WhatsApp.";
const SEND_TYPE_DESCRIPTION = "WhatsApp: só em reação. Instagram: text, interactive ou o tipo da mídia.";
const SEND_STATUS_DESCRIPTION = "Status inicial do envio.";

export const sendMessageResultSchema = z
  .object({
    id: internalUuidSchema
      .nullable()
      .describe("UUID interno da Mensagem; null se a persistência best-effort falhou."),
    wamid: z
      .string()
      .nullable()
      .describe("ID da Mensagem atribuído pelo WhatsApp/Meta; null fora do WhatsApp (use external_id)."),
    external_id: z
      .string()
      .nullable()
      .optional()
      .describe("Identificador da Mensagem no canal (o mid no Instagram)."),
    channel: z.string().optional().describe(SEND_CHANNEL_DESCRIPTION),
    to: z.string().describe("Destinatário solicitado pelo cliente."),
    sent_to: z
      .string()
      .optional()
      .describe("Destinatário efetivamente usado após normalização de identidade."),
    status: z.string().describe(SEND_STATUS_DESCRIPTION),
    sandbox: z.boolean().optional(),
    warnings: z.array(z.object({ code: z.string(), message: z.string() }).strip()).optional(),
    type: z.string().optional().describe(SEND_TYPE_DESCRIPTION),
    reaction: z
      .object({ ...reactionShape, action: z.enum(REACTION_ACTIONS) })
      .strip()
      .optional()
      .describe(REACTION_DESCRIPTION),
  })
  .strip() satisfies z.ZodType<SendResult>;

/**
 * Recibo de envio no catálogo completo: acrescenta `reply_to` (resposta
 * citando) e anuncia os valores conhecidos de `channel`, `status`, `type` e
 * da ação de reação, aceitando valor novo. O perfil assistant segue com
 * {@link sendMessageResultSchema} (ver `catalog-profile.ts`).
 */
export const fullSendMessageResultSchema = sendMessageResultSchema
  .extend({
    channel: openEnum(["whatsapp", "instagram", "messenger"]).optional().describe(SEND_CHANNEL_DESCRIPTION),
    status: openEnum(["sent", "delivered", "read", "failed"]).describe(SEND_STATUS_DESCRIPTION),
    type: openEnum(["reaction", "interactive", "text", "image", "video", "audio", "document"]).optional().describe(SEND_TYPE_DESCRIPTION),
    reaction: z
      .object({ ...reactionShape, action: openEnum(REACTION_ACTIONS) })
      .strip()
      .optional()
      .describe(REACTION_DESCRIPTION),
    reply_to: z
      .object({
        message_id: internalUuidSchema.describe("UUID interno da mensagem citada."),
        external_id: z.string().describe("wamid (WhatsApp) ou mid (Instagram) da mensagem citada."),
      })
      .strip()
      .optional()
      .describe("Só quando o envio citou outra mensagem (reply_to)."),
  })
  .strip() satisfies z.ZodType<OpenEnums<SendResult>>;

/** Public multi-channel identity, additive on older API versions. */
const channelShape = {
  channel: z.string().optional(),
  channel_account: z.object({
    id: internalUuidSchema,
    channel: z.string(),
    display: z.string().nullable(),
  }).strip().nullable().optional(),
};

const MESSAGE_DIRECTIONS = ["inbound", "outbound"] as const;

export const messageSchema = z
  .object({
    ...channelShape,
    external_id: z.string().nullable().optional(),
    id: internalUuidSchema.describe("UUID interno da Mensagem no BotoZap."),
    wamid: z.string().nullable().describe("ID da Mensagem na Meta, quando disponível."),
    conversation_id: internalUuidSchema.nullable(),
    phone_number_id: internalPhoneNumberIdSchema.nullable(),
    contact_id: internalUuidSchema.nullable(),
    direction: z.enum(MESSAGE_DIRECTIONS),
    type: z.string().describe("Tipo da Mensagem: text, image, template etc."),
    status: z.string(),
    source: z.string(),
    content: jsonValueSchema,
    context: jsonValueSchema.nullable(),
    error: jsonValueSchema.nullable(),
    has_media: z.boolean(),
    revoked_at: z.string().nullable(),
    event_at: z.string().nullable(),
    wa_timestamp: z.string().nullable(),
    created_at: z.string(),
  })
  .strip() satisfies z.ZodType<Omit<Message, "phone_number_id"> & {phone_number_id: string | null}>;

export const listMessagesResultSchema = cursorListResultSchemaFor(messageSchema);

export const getMessageResultSchema = itemResultSchemaFor(messageSchema);

/**
 * Mensagem no catálogo completo: acrescenta a citada (`reply_to`), a voz
 * ouvida (`played_at`) e a transcrição do áudio recebido (`transcription`), e
 * aceita direção nova. O perfil assistant segue com {@link messageSchema}.
 */
export const fullMessageSchema = messageSchema
  .extend({
    direction: openEnum(MESSAGE_DIRECTIONS),
    reply_to: z
      .object({
        message_id: internalUuidSchema.nullable().describe("UUID interno da citada; null quando ela não está no histórico do BotoZap."),
        external_id: z.string().describe("wamid (WhatsApp) ou mid (Instagram) da citada."),
      })
      .strip()
      .nullable()
      .optional()
      .describe("Mensagem citada por esta (resposta citando); null quando não cita."),
    played_at: z
      .string()
      .nullable()
      .optional()
      .describe("Mensagem de voz enviada: quando o contato ouviu pela primeira vez (o status continua read)."),
    transcription: z
      .string()
      .nullable()
      .optional()
      .describe("Áudio recebido: transcrição que a IA já fez; resposta em áudio do agente: o texto que ele falou; null quando não há."),
  })
  .strip() satisfies z.ZodType<OpenEnums<Omit<Message, "phone_number_id"> & {phone_number_id: string | null}>>;

export const listFullMessagesResultSchema = cursorListResultSchemaFor(fullMessageSchema);

/** Versão anterior de uma mensagem editada (`versions` de get_message). */
const messageVersionSchema = z
  .object({
    type: z.string(),
    content: jsonValueSchema,
    replaced_at: z.string().describe("Quando esta versão foi substituída pela edição seguinte."),
    edited_by: z.string().describe("contact (o contato) ou team (a equipe, no app do WhatsApp Business ou do Instagram)."),
  })
  .strip();

export const getFullMessageResultSchema = itemResultSchemaFor(
  fullMessageSchema.extend({
    versions: z
      .array(messageVersionSchema)
      .optional()
      .describe("O que a mensagem dizia antes de cada edição, da mais antiga à mais nova; vazia quando nunca foi editada."),
  }),
);

export const instagramConnectionResultSchema = itemResultSchemaFor(z.object({
  status: z.string(), username: z.string().nullable(), subscribed_at: z.string().nullable(),
  token_expires_at: z.string().nullable(), revoked_reason: z.string().nullable(), health: z.string(),
  subscribed_fields: z.array(z.string()),
  diagnostic: z.object({ code: z.string(), message: z.string(), next_step: z.string(), help_url: z.string() }).strip(),
}).strip());
export const messageRuleQrResultSchema = itemResultSchemaFor(z.object({ ref_link: z.string().nullable() }).strip());

export const contactSchema = z
  .object({
    ...channelShape,
    external_id: z.string().optional(),
    ig_follows_business: z.boolean().nullable().optional(),
    ig_followed_by_business: z.boolean().nullable().optional(),
    ig_follower_count: z.number().nullable().optional(),
    ig_verified: z.boolean().nullable().optional(),
    ig_follow_checked_at: z.string().nullable().optional(),
    profile_picture_url: z.string().nullable().optional(),
    id: internalUuidSchema.describe("UUID interno do Contato no BotoZap."),
    wa_id: z.string().describe("Identidade canônica do Contato: telefone ou BSUID."),
    profile_name: z.string().nullable(),
    display_name: z
      .string()
      .nullable()
      .optional()
      .describe("Nome que a empresa dá ao Contato; null quando não definido. Não vem do canal."),
    phone: z.string().nullable(),
    user_id: z.string().nullable(),
    username: z.string().nullable(),
    parent_user_id: z.string().nullable(),
    phone_number_id: internalPhoneNumberIdSchema.nullable(),
    last_seen_at: z.string().nullable(),
    created_at: z.string(),
    notes: z.string().nullable(),
    metadata: jsonValueSchema.nullable(),
    tags: z
      .array(z.string())
      .optional()
      .describe("Tags do contato (servidores com #498 sempre devolvem a lista)."),
    stage: z
      .object({
        id: internalUuidSchema,
        key: z.string(),
        label: z.string(),
      })
      .nullable(),
  })
  .strip() satisfies z.ZodType<Omit<Contact, "phone_number_id"> & {phone_number_id: string | null}>;

export const listContactsResultSchema = cursorListResultSchemaFor(contactSchema);

export const contactResultSchema = itemResultSchemaFor(contactSchema);

const consentChannel = openEnum(["whatsapp", "instagram", "messenger", "email"]);
const consentPurpose = openEnum(["marketing", "utility"]);

/** Aviso de create_contact sobre um Consentimento inicial que não valeu. */
export const contactWarningSchema = z
  .object({
    code: z
      .string()
      .describe("consent_opted_out (o contato já recusou; o aceite pedido não foi gravado) ou consent_unconfirmed (não deu para confirmar o consentimento vigente)."),
    message: z.string(),
    channel: consentChannel,
    purpose: consentPurpose,
  })
  .strip();

/** Contato recém-criado: o 201 pode trazer `warnings`. Só no catálogo completo. */
export const createdContactResultSchema = itemResultSchemaFor(
  contactSchema.extend({
    warnings: z
      .array(contactWarningSchema)
      .optional()
      .describe("Avisos por canal e finalidade sobre os consentimentos iniciais; ausente quando não há."),
  }),
);

export const consentSchema = z
  .object({
    id: internalUuidSchema,
    channel: consentChannel,
    purpose: consentPurpose,
    state: openEnum(["granted", "revoked"]).describe("granted = aceitou; revoked = recusou."),
    origin: openEnum(["manual", "import", "api", "keyword", "conversation_button", "contact_keyword", "template_button", "meta_opt_out", "owner_declaration"])
      .describe("manual, import, api, keyword (Palavra de saída), conversation_button, contact_keyword (Palavra de volta), template_button (botão de saída do template), meta_opt_out (recusa informada pela Meta) ou owner_declaration (declaração do dono no follow-up de Marketing)."),
    recorded_by: z.string().nullable(),
    evidence: z.string(),
    created_at: z.string(),
  })
  .strip() satisfies z.ZodType<OpenEnums<Consent>>;

export const contactConsentsResultSchema = itemResultSchemaFor(
  z
    .object({
      current: z.array(consentSchema).describe("O registro vigente por canal e finalidade."),
      history: z.array(consentSchema).describe("Todos os registros, do mais novo ao mais antigo."),
    })
    .strip() satisfies z.ZodType<OpenEnums<ContactConsents>>,
);

export const recordConsentResultSchema = itemResultSchemaFor(consentSchema);

export const consentRequestResultSchema = itemResultSchemaFor(
  z
    .object({
      id: internalUuidSchema.nullable().describe("UUID interno da mensagem; null se a gravação falhou (veja warnings)."),
      wamid: z.string().nullable().describe("ID da mensagem na Meta; null no Instagram."),
      conversation_id: internalUuidSchema,
      contact_id: internalUuidSchema,
      channel: consentChannel.describe("Canal do envio."),
      type: openEnum(["interactive"]),
      status: openEnum(["sent"]),
      sent_to: z.string(),
      purposes: z.array(consentPurpose),
      body: z.string().describe("Texto enviado."),
      warnings: z
        .array(z.object({ code: z.string(), message: z.string() }).strip())
        .optional()
        .describe("send_unrecorded = a Meta aceitou e o registro falhou: NÃO reenvie."),
    })
    .strip() satisfies z.ZodType<OpenEnums<ConsentRequestResult>>,
);

/** Resultado MCP explícito para APIs que concluíram com HTTP 204. */
export const conversationTypingResultSchema = itemResultSchemaFor(
  z
    .object({
      conversation_id: internalUuidSchema,
      channel: z.string().describe("Canal da conversa (whatsapp ou instagram)."),
      typing: z.literal(true),
      repeated: z.boolean().describe("true quando repetiu outra chamada de menos de 20 s: a Meta não foi chamada de novo."),
    })
    .strip(),
);

export const pendingSendsResultSchema = itemResultSchemaFor(
  z.array(
    z
      .object({
        id: internalUuidSchema,
        status: openEnum(["unconfirmed"]).describe("Sem confirmação da Meta há mais de uns 5 minutos."),
        kind: z.string().nullable(),
        preview: z.string().nullable().describe("Corpo, legenda ou nome do template enviado, quando há."),
        created_at: z.string().describe("Quando o envio saiu (ISO 8601)."),
      })
      .strip(),
  ),
);

export const pendingSendMarkResultSchema = itemResultSchemaFor(
  z.object({ id: internalUuidSchema, status: openEnum(["sent", "not_sent"]) }).strip(),
);

export const conversationReadResultSchema = itemResultSchemaFor(
  z
    .object({
      conversation_id: internalUuidSchema,
      last_read_at: z.string().describe("Momento da leitura gravado (ISO 8601)."),
    })
    .strip(),
);

export const emptyOperationResultSchema = z
  .object({ success: z.literal(true) })
  .strict();

const LAST_MESSAGE_FIELDS = {
  id: true, wamid: true, direction: true, type: true, status: true,
  content: true, event_at: true, wa_timestamp: true, created_at: true,
} as const;
const CONVERSATION_STATUSES = ["active", "ended"] as const;
const ENTRY_POINTS = ["ctwa", "organic"] as const;
const ENTRY_POINT_DESCRIPTION = "Origem: ctwa (anúncio Click-to-WhatsApp), organic ou null (desconhecida).";

export const conversationSchema = z
  .object({
    ...channelShape,
    closed_at: z.string().nullable().optional(),
    last_message: messageSchema.pick(LAST_MESSAGE_FIELDS).nullable().optional(),
    id: internalUuidSchema.describe("UUID interno da Conversa no BotoZap."),
    phone_number_id: internalPhoneNumberIdSchema.nullable(),
    phone_number_meta_id: metaPhoneNumberIdSchema.nullable(),
    display_phone_number: z.string().nullable(),
    contact_id: internalUuidSchema,
    contact: z
      .object({
        name: z.string(),
        phone: z.string().nullable(),
        username: z.string().nullable(),
        wa_id: z
          .string()
          .nullable()
          .optional()
          .describe("Identidade canônica do Contato: telefone ou BSUID."),
      })
      .strip(),
    agent_paused_at: z.string().nullable().optional(),
    status: z.enum(CONVERSATION_STATUSES),
    window_expires_at: z.string().nullable(),
    entry_point: z
      .enum(ENTRY_POINTS)
      .nullable()
      .optional()
      .describe(ENTRY_POINT_DESCRIPTION),
    referral: z
      .object({
        source_id: z.string().nullable(),
        source_url: z.string().nullable(),
        headline: z.string().nullable(),
        ctwa_clid: z.string().nullable(),
        received_at: z.string().nullable(),
      })
      .strip()
      .nullable()
      .optional()
      .describe("Último clique em anúncio Click-to-WhatsApp; null se a Conversa nunca veio de anúncio."),
    fep_expires_at: z
      .string()
      .nullable()
      .optional()
      .describe("Fim da janela grátis do Free Entry Point informado pela Meta; null fora dela."),
    fep_reply_by: z
      .string()
      .nullable()
      .optional()
      .describe("Estimativa (último clique + 24h) do prazo para responder e abrir a janela grátis."),
    last_message_at: z.string().nullable(),
    last_read_at: z.string().nullable(),
    created_at: z.string(),
  })
  .strip() satisfies z.ZodType<Omit<Conversation, "phone_number_id"> & {phone_number_id: string | null}>;

export const listConversationsResultSchema =
  cursorListResultSchemaFor(conversationSchema);

export const conversationResultSchema = itemResultSchemaFor(conversationSchema);

/**
 * Conversa no catálogo completo: inclui o motivo da pausa e aceita valores
 * novos. O perfil assistant segue com {@link conversationSchema}.
 */
export const fullConversationSchema = conversationSchema
  .extend({
    agent_paused_reason: openEnum(["app_echo", "panel", "handoff"])
      .nullable()
      .optional()
      .describe("Motivo da pausa da IA. Trate valor desconhecido como null, sem motivo registrado."),
    last_message: fullMessageSchema
      .pick(LAST_MESSAGE_FIELDS)
      .extend({ revoked_at: z.string().nullable().optional().describe("Quando a última mensagem foi apagada para todos; null se não foi.") })
      .nullable()
      .optional(),
    status: openEnum(CONVERSATION_STATUSES),
    entry_point: openEnum(ENTRY_POINTS).nullable().optional().describe(ENTRY_POINT_DESCRIPTION),
  })
  .strip() satisfies z.ZodType<OpenEnums<Omit<Conversation, "phone_number_id"> & {phone_number_id: string | null}>>;

export const listFullConversationsResultSchema = cursorListResultSchemaFor(fullConversationSchema);

export const fullConversationResultSchema = itemResultSchemaFor(fullConversationSchema);

/** Rascunho do painel de revisão (`stage_review_reply`), montado pelo MCP. */
function stageReviewReplyResultSchemaFor(conversation: AnyZodObject) {
  return z.object({
    customer_id: z.string().uuid(),
    conversation,
    draft: z.object({ text: z.string(), idempotency_key: z.string().uuid() }).strict(),
  }).strict();
}

/** `stage_review_reply` do perfil assistant (revisado). */
export const stageReviewReplyResultSchema = stageReviewReplyResultSchemaFor(conversationSchema);

/** `stage_review_reply` do catálogo completo: a conversa aceita valor novo. */
export const fullStageReviewReplyResultSchema = stageReviewReplyResultSchemaFor(fullConversationSchema);

export const customerSchema = z
  .object({
    is_self: z.boolean().optional(),
    id: internalUuidSchema.describe("UUID interno do Cliente no BotoZap."),
    name: z.string(),
    external_customer_id: z.string().nullable(),
    created_at: z.string(),
    updated_at: z.string(),
  })
  .strip() satisfies z.ZodType<Customer>;

export const listCustomersResultSchema = offsetListResultSchemaFor(customerSchema);

export const customerResultSchema = itemResultSchemaFor(customerSchema);

/**
 * Cliente no catálogo completo: acrescenta `plan_suspended`. O perfil
 * assistant segue com {@link customerSchema} (ver `catalog-profile.ts`).
 */
export const fullCustomerSchema = customerSchema
  .extend({
    opt_out_keywords: z
      .array(z.string())
      .optional()
      .describe("Palavras de saída: o contato que as manda recusa mensagens. Não há lista padrão; só valem as cadastradas."),
    opt_in_keywords: z
      .array(z.string())
      .optional()
      .describe("Palavras de volta: o contato que as manda volta a aceitar mensagens."),
    opt_out_confirmation: z.string().optional().describe("Texto enviado ao contato que recusa."),
    opt_in_confirmation: z.string().optional().describe("Texto enviado ao contato que volta a aceitar."),
    plan_suspended: z
      .boolean()
      .optional()
      .describe(
        "true = o Cliente passou do teto do plano Free (1 negócio): continua recebendo, mas não conecta canais e o envio responde 402 free_cap. Volta ao assinar ou ao liberar a vaga (apagar o outro Cliente ou desconectar os canais dele).",
      ),
  })
  .strip() satisfies z.ZodType<Customer>;

export const listFullCustomersResultSchema = offsetListResultSchemaFor(fullCustomerSchema);

export const fullCustomerResultSchema = itemResultSchemaFor(fullCustomerSchema);

export const connectionBillingSchema = z
  .object({
    outcome: openEnum(["included", "occupies_slot", "creates_slot", "refused"])
      .describe("included = entra no que o plano inclui; occupies_slot = usa um slot vazio; creates_slot = compra um slot de R$ 47/mês; refused = a conexão será recusada."),
    amount_cents: z.number().int().nullable().describe("4700 em creates_slot; null nos demais."),
    reason: openEnum(["free_cap", "slot_limit", "billing_customer_required", "capacity_required"])
      .nullable()
      .describe("Só em refused: free_cap = assine o plano; slot_limit = pague uma fatura em aberto; billing_customer_required = fale com o suporte; capacity_required = compre um slot antes."),
    message: z.string().describe("Texto em português para mostrar ao usuário."),
  })
  .strip() satisfies z.ZodType<OpenEnums<ConnectionBilling>>;

export const setupLinkSchema = z
  .object({
    id: internalUuidSchema.describe("UUID interno do Setup Link no BotoZap."),
    channel: openEnum(["whatsapp", "instagram", "messenger"])
      .describe("Canal que o link conecta (um canal por link)."),
    status: openEnum(["active", "expired", "revoked"]),
    whatsapp_setup_status: openEnum(["pending", "in_progress", "completed", "failed"])
      .describe(
        "Andamento da conexão; apesar do nome, vale para todos os canais (no Instagram e no Messenger, completed quando a conta ou a Página conecta).",
      ),
    url: z
      .string()
      .describe(
        "URL pública com token opaco embutido (/whatsapp/setup/<token>, /instagram/setup/<token> ou /messenger/setup/<token>).",
      ),
    allowed_connection_types: z
      .array(openEnum(["dedicated", "coexistence"]))
      .describe("Modos do WhatsApp; sempre [] em links do Instagram e do Messenger."),
    language: z
      .string()
      .nullable()
      .describe(
        "Legado: null em links novos. A página do link é sempre em português, qualquer que seja o valor.",
      ),
    success_redirect_url: z
      .string()
      .nullable()
      .describe("Destino ao concluir (recebe setup_link_id e status=completed)."),
    failure_redirect_url: z
      .string()
      .nullable()
      .describe(
        "Destino com status=failed (link esgotado) ou status=cancelled (cliente voltou; link segue válido), mais setup_link_id.",
      ),
    theme_config: z
      .object({ primary_color: z.string() })
      .nullable()
      .describe(
        "Cor de marca da página do link ({ primary_color: '#rrggbb' }) ou null para as cores padrão.",
      ),
    expires_at: z.string().nullable(),
    created_at: z.string(),
    updated_at: z.string(),
    connection_billing: connectionBillingSchema
      .nullable()
      .optional()
      .describe("O que acontece na cobrança quando o Cliente conectar; null quando não deu para conferir agora."),
  })
  .strip() satisfies z.ZodType<OpenEnums<SetupLink>>;

export const listSetupLinksResultSchema = offsetListResultSchemaFor(setupLinkSchema);

export const setupLinkResultSchema = itemResultSchemaFor(setupLinkSchema);

export const emailDomainSchema = z
  .object({
    id: internalUuidSchema.describe("UUID interno da conexão do domínio."),
    customer_id: internalUuidSchema,
    domain: z.string().describe("Domínio do site do Cliente, como loja.com.br."),
    status: openEnum(["pending", "active", "error"])
      .describe("pending até o DNS ter os registros; active pronto para enviar; error quando a assinatura sumiu do DNS."),
    sender: z
      .object({
        address: z.string().describe("Endereço completo do remetente (local_part@domain)."),
        local_part: z.string(),
        name: z.string().describe("Nome que o contato vê."),
        reply_to: z.string().describe("E-mail que recebe as respostas."),
      })
      .strip(),
    dns_records: z
      .array(
        z
          .object({
            key: openEnum(["dkim1", "dkim2", "dkim3", "mx", "spf", "dmarc", "proof"])
              .describe("dkim1 a dkim3 (assinaturas; já vêm ao conectar, ou depois da primeira conferência se o envio não respondeu na hora), mx e spf (retorno), dmarc e proof (prova de posse)."),
            type: openEnum(["CNAME", "MX", "TXT"]),
            name: z.string().describe("Nome completo, com o domínio."),
            value: z.string(),
            priority: z.number().nullable().describe("Só no MX; null nos outros."),
            found: z.boolean().describe("Se a última conferência achou o registro no DNS."),
          })
          .strip(),
      )
      .describe("Registros a colocar no DNS do domínio."),
    check_until: z.string().describe("Até quando a conferência automática roda (3 dias depois de conectar)."),
    last_checked_at: z.string().nullable(),
    verified_at: z.string().nullable(),
  })
  .strip() satisfies z.ZodType<OpenEnums<EmailDomain>>;

export const emailDomainResultSchema = itemResultSchemaFor(emailDomainSchema);

const instante = z.string().nullable();
const contagem = z.number().int().nonnegative();
const emailCampaignNumbers = { sent: contagem, delivered: contagem, bounced: contagem, complained: contagem, unsubscribed: contagem, clicked: contagem };

// O público e os blocos variam pelo `kind` e pelo `type`: um formato só, aberto, aceita o que a API acrescentar.
const emailCampaignBase = {
  id: internalUuidSchema.describe("UUID interno da campanha."),
  customer_id: internalUuidSchema,
  name: z.string(),
  subject: z.string(),
  preheader: z.string(),
  button_color: z.string(),
  audience: z
    .object({
      kind: openEnum(["all", "field", "selection"]), key: z.string().optional(), values: z.array(z.string()).optional(),
      except_tags: z.array(z.string()).optional(), tags: z.array(z.string()).optional(), contact_ids: z.array(z.string()).optional(),
    })
    .strip()
    .describe("Quem recebe: all (menos quem tem uma das except_tags), field com a chave (key) e os valores do campo do contato, ou selection com as tags e os contatos escolhidos."),
  status: openEnum(["draft", "scheduled", "sending", "paused", "completed", "canceled"]),
  revision: z.number().int().describe("Muda a cada gravação do rascunho."),
  scheduled_at: instante,
  started_at: instante,
  finished_at: instante,
  paused_at: instante,
  pause_reason: openEnum(["manual", "bounce", "complaint", "domain", "tenant", "plan", "content", "quota"]).nullable()
    .describe("Por que pausou: bounce (voltas), complaint (reclamações), tenant (o provedor parou o domínio), quota (acabaram os e-mails do cliente)."),
  stopped: z.boolean().describe("Parou de vez: não continua mais."),
  next_wave_at: instante.describe("Quando sai a próxima onda."),
  created_at: z.string(),
  updated_at: z.string(),
};

export const emailCampaignSummarySchema = z
  .object({ ...emailCampaignBase, results: z.object(emailCampaignNumbers).strip() })
  .strip() satisfies z.ZodType<OpenEnums<Omit<EmailCampaignSummary, "audience">>>;

export const emailCampaignSchema = z
  .object({
    ...emailCampaignBase,
    blocks: z.array(
      z
        .object({
          type: openEnum(["title", "text", "image", "button", "divider"]),
          text: z.string().optional(),
          url: z.string().optional(),
          alt: z.string().optional(),
          link: z.string().optional(),
        })
        .strip(),
    ),
    audience_count: contagem.nullable().describe("Quem recebe hoje; null depois que o envio começa."),
    results: z
      .object({ ...emailCampaignNumbers, bounced_permanent: contagem, total: contagem, pending: contagem, failed: contagem, skipped: contagem, unknown: contagem })
      .strip(),
    links: z.array(z.object({ label: z.string(), url: z.string(), clicks: contagem }).strip()),
    sending: z
      .object({
        daily_limit: contagem,
        sent_today: contagem,
        slow: z.boolean().describe("De 50 em 50, depois de uma pausa por voltas."),
        held_reason: z.string().nullable().describe("O BotoZap parou o envio do cliente; só o suporte libera."),
      })
      .strip(),
    quota: z
      .object({
        monthly_limit: contagem,
        sent_this_month: contagem,
        included_left: contagem,
        pack_balance: contagem.describe("O que resta dos pacotes comprados; usado depois dos incluídos."),
        available: contagem.describe("O que uma campanha nova pode usar neste mês, já sem o que as outras seguram; zero não para a que já está agendada."),
      })
      .strip(),
  })
  .strip() satisfies z.ZodType<OpenEnums<Omit<EmailCampaign, "audience" | "blocks">>>;

export const emailCampaignRecipientSchema = z
  .object({
    id: internalUuidSchema,
    contact_id: internalUuidSchema.nullable(),
    email: z.string().nullable(),
    name: z.string().nullable(),
    status: z.string(),
    detail: z.string().nullable().describe("Por que não saiu, quando não saiu."),
    sent_at: instante,
    delivered_at: instante,
    clicked_at: instante,
    bounced_at: instante,
    bounce_type: openEnum(["permanent", "transient"]).nullable(),
    complained_at: instante,
    unsubscribed_at: instante,
    unsubscribe_reason: z.string().nullable(),
  })
  .strip() satisfies z.ZodType<OpenEnums<EmailCampaignRecipient>>;

const emailPackSchema = z
  .object({
    id: internalUuidSchema,
    customer_id: internalUuidSchema.nullable(),
    emails: contagem,
    amount_cents: contagem,
    status: openEnum(["open", "paid", "expired", "refunded", "failed"]),
    expires_at: z.string(),
  })
  .strip() satisfies z.ZodType<OpenEnums<EmailPack>>;

export const emailPackResultSchema = itemResultSchemaFor(emailPackSchema);
export const emailPackListResultSchema = itemResultSchemaFor(z.array(emailPackSchema));
export const emailPackPixResultSchema = itemResultSchemaFor(emailPackSchema.extend({ pix: z.object({ payload: z.string() }).strip().nullable() }));

export const emailCampaignResultSchema = itemResultSchemaFor(emailCampaignSchema);
export const emailCampaignListResultSchema = cursorListResultSchemaFor(emailCampaignSummarySchema);
export const emailCampaignRecipientsResultSchema = cursorListResultSchemaFor(emailCampaignRecipientSchema);
export const emailCampaignTestResultSchema = itemResultSchemaFor(z.object({ to: z.string() }).strip());

export const mediaUploadSchema = z
  .object({
    ingest_id: internalUuidSchema,
    target: z
      .object({
        kind: z.string(),
        media_id: z.string().optional(),
        handle: z.string().optional(),
      })
      .passthrough(),
    resource: z
      .object({
        filename: z.string(),
        mime_type: z.string(),
        size_bytes: z.number().int().nonnegative(),
        sha256: z.string(),
        source_url: z.string(),
      })
      .passthrough(),
  })
  .strip() satisfies z.ZodType<MediaUploadResult>;

export const mediaUploadResultSchema = itemResultSchemaFor(mediaUploadSchema);

export const apiLogSchema = z
  .object({
    meta_error_code: z.number().nullable().optional(),
    send_outcome: z.string().nullable().optional(),
    phone_number_id: internalUuidSchema.nullable().optional(),
    environment: openEnum(["live", "sandbox"]).nullable().optional(),
    id: internalUuidSchema,
    source: z.string(),
    method: z.string(),
    path: z.string(),
    status_code: z.number().int().nullable(),
    error_code: z.string().nullable(),
    api_key_id: internalUuidSchema.nullable(),
    duration_ms: z.number().int().nonnegative().nullable(),
    request_id: z.string().nullable().optional(),
    created_at: z.string(),
  })
  .strip() satisfies z.ZodType<OpenEnums<ApiLog>>;

export const listApiLogsResultSchema = cursorListResultSchemaFor(apiLogSchema);

const metaHourCountSchema = z.object({
  received: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
});

export const metaWebhookHourSchema = metaHourCountSchema
  .extend({
    hour: z.string(),
    partial: z.boolean(),
    channels: z.array(metaHourCountSchema.extend({ channel_account_id: internalUuidSchema }).strip()),
  })
  .strip() satisfies z.ZodType<MetaWebhookHour>;

export const listMetaWebhookHourlyResultSchema = cursorListResultSchemaFor(metaWebhookHourSchema);

const USER_ROLES = ["owner", "admin", "member"] as const;

export const userSchema = z
  .object({
    id: internalUuidSchema,
    user_id: internalUuidSchema,
    email: z.string().nullable(),
    name: z.string().nullable(),
    role: z.enum(USER_ROLES),
  })
  .strip() satisfies z.ZodType<User>;

export const listUsersResultSchema = offsetListResultSchemaFor(userSchema);

/** Membro no catálogo completo: aceita papel novo. O perfil assistant segue com {@link userSchema}. */
export const fullUserSchema = userSchema
  .extend({ role: openEnum(USER_ROLES) })
  .strip() satisfies z.ZodType<OpenEnums<User>>;

export const listFullUsersResultSchema = offsetListResultSchemaFor(fullUserSchema);

export const webhookChannelHealthSchema = z
  .object({
    channel_account_id: internalUuidSchema
      .nullable()
      .describe("Conta de canal com falha; null = eventos sem canal."),
    health_status: z.string().describe("degraded | paused (pausa só este canal)."),
    failure_streak: z.number().int().nonnegative(),
    next_attempt_at: z.string().nullable(),
    paused_at: z.string().nullable(),
    last_success_at: z.string().nullable(),
    last_failure_at: z.string().nullable(),
    last_response_code: z.number().int().nullable(),
  })
  .strip() satisfies z.ZodType<WebhookChannelHealth>;

export const webhookSchema = z
  .object({
    id: internalUuidSchema.describe("UUID interno do Endpoint no BotoZap."),
    customer_id: internalUuidSchema
      .nullable()
      .optional()
      .describe("Cliente cujas entregas o endpoint recebe; null = toda a conta."),
    channel_account_ids: z
      .array(internalUuidSchema)
      .nullable()
      .optional()
      .describe(
        "Canais cujos eventos o endpoint recebe; null = todos. Vazio = canais marcados foram excluídos e o endpoint não recebe eventos.",
      ),
    channels_health: z
      .array(webhookChannelHealthSchema)
      .optional()
      .describe(
        "Saúde por canal, só dos canais com falha (vazio = saudável). health_status/failure_streak do endpoint resumem o pior canal.",
      ),
    url: z.string(),
    events: z.array(z.string()),
    active: z.boolean(),
    has_authorization: z
      .boolean()
      .optional()
      .describe(
        "True quando o endpoint tem header Authorization configurado. O valor nunca é devolvido.",
      ),
    health_status: z.string().optional(),
    failure_streak: z.number().int().nonnegative().optional(),
    verified_at: z.string().nullable().optional(),
    last_success_at: z.string().nullable().optional(),
    last_failure_at: z.string().nullable().optional(),
    last_response_code: z.number().int().nullable().optional(),
    next_attempt_at: z.string().nullable().optional(),
    paused_at: z.string().nullable().optional(),
    created_at: z.string(),
    updated_at: z.string(),
  })
  .strip() satisfies z.ZodType<Webhook>;

export const listWebhooksResultSchema = cursorListResultSchemaFor(webhookSchema);

export const webhookResultSchema = itemResultSchemaFor(webhookSchema);

/** Only creation discloses the signing secret, once, for endpoint setup. */
export const webhookCreationResultSchema = itemResultSchemaFor(webhookSchema.extend({
  secret: z.string().optional().describe("Segredo HMAC devolvido uma única vez na criação."),
}));

export const webhookTestResultSchema = z
  .object({
    data: z.object({
      success: z.boolean(),
      response_code: z.number().int().nullable().optional(),
      health_status: z.string().optional(),
      active: z.boolean().optional(),
    }).strip(),
  })
  .strip();

export const webhookDeliverySchema = z
  .object({
    customer_id: internalUuidSchema.nullable().optional(),
    id: internalUuidSchema,
    endpoint_id: internalUuidSchema,
    channel_account_id: internalUuidSchema.nullable().optional(),
    event_type: z.string(),
    status: openEnum(["pending", "success", "failed", "exhausted", "limited"]),
    response_code: z.number().int().nullable(),
    attempts: z.number().int().nonnegative(),
    last_attempt_at: z.string().nullable(),
    next_retry_at: z.string().nullable(),
    created_at: z.string(),
  })
  .strip() satisfies z.ZodType<OpenEnums<WebhookDelivery>>;

export const listWebhookDeliveriesResultSchema =
  cursorListResultSchemaFor(webhookDeliverySchema);

export const webhookDeliveryReplayResultSchema = itemResultSchemaFor(
  z
    .object({
      id: internalUuidSchema,
      status: openEnum(["pending"]).describe("A entrega voltou para a fila."),
      replayed: z.literal(true),
    })
    .strip() satisfies z.ZodType<OpenEnums<WebhookDeliveryReplay>>,
);

export const phoneNumberSchema = z
  .object({
    id: internalPhoneNumberIdSchema,
    phone_number_id: metaPhoneNumberIdSchema,
    display_phone_number: z.string().nullable(),
    verified_name: z.string().nullable(),
    label: z
      .string()
      .nullable()
      .optional()
      .describe("Nome local do Número no BotoZap; null quando não definido."),
    quality_rating: z.string(),
    type: z.string().nullable(),
    waba_connection_id: internalUuidSchema,
    customer_id: internalUuidSchema.nullable(),
    waba_id: z.string().nullable(),
    connection_status: z.string().nullable(),
    token_status: z.string().nullable(),
    created_at: z.string(),
  })
  .strip() satisfies z.ZodType<PhoneNumber>;

export const listPhoneNumbersResultSchema =
  offsetListResultSchemaFor(phoneNumberSchema);

export const getPhoneNumberResultSchema = itemResultSchemaFor(phoneNumberSchema);

/**
 * Número no catálogo completo: acrescenta `plan_suspended`. O perfil assistant
 * segue com {@link phoneNumberSchema} (ver `catalog-profile.ts`).
 */
export const fullPhoneNumberSchema = phoneNumberSchema
  .extend({
    plan_suspended: z
      .boolean()
      .optional()
      .describe(
        "true = o Número (ou o Cliente dele) passou do teto do plano Free (1 número, 1 negócio): continua recebendo, mas o envio responde 402 free_number_cap (ou free_cap, pelo Cliente). Volta ao assinar ou ao desconectar o outro número.",
      ),
  })
  .strip() satisfies z.ZodType<PhoneNumber>;

export const listFullPhoneNumbersResultSchema = offsetListResultSchemaFor(fullPhoneNumberSchema);

export const getFullPhoneNumberResultSchema = itemResultSchemaFor(fullPhoneNumberSchema);

const CONNECTION_HEALTH_POINTS = ["contact", "channel", "meta", "botozap"] as const;
const CONNECTION_HEALTH_CHECK_CODES = [
  "connection", "authorization", "app_permissions", "phone_number_registration", "receiving", "meta_payment_method",
  "business_initiated", "meta_account", "quality_rating", "messaging_limit", "last_delivery", "templates", "ai_balance",
  "automations",
] as const;

const connectionHealthLocationSchema = z
  .union([
    z.object({ point: openEnum(CONNECTION_HEALTH_POINTS) }).strip(),
    z.object({ between: z.array(openEnum(CONNECTION_HEALTH_POINTS)) }).strip(),
  ])
  .nullable()
  .describe("Onde para: { point } (contact, channel, meta ou botozap) ou { between: [dois pontos] }.");

const connectionHealthCheckSchema = z
  .object({
    code: openEnum(CONNECTION_HEALTH_CHECK_CODES),
    group: openEnum(["connection", "sending", "usage"]),
    status: openEnum(["healthy", "warning", "blocked", "pending", "unknown", "not_applicable"])
      .describe("unknown: sem leitura recente, nunca quer dizer que está tudo certo."),
    severity: openEnum(["info", "warning", "critical"]),
    title: z.string(),
    result: z.string().describe("O resultado curto, como \"Pendente desde 03/12\"."),
    description: z.string().nullable(),
    impact: z.string().nullable(),
    recommended_action: z.string().nullable(),
    action_url: z.string().nullable().describe("Só link oficial (Meta ou o painel)."),
    last_checked_at: z.string().nullable(),
    last_error_at: z.string().nullable(),
    evidence_source: z.string(),
    affected_features: z.array(z.string()).describe("receive, reply, start_conversations, ai_agent ou automations."),
    can_retry: z.boolean(),
    resolved_at: z.string().nullable(),
    location: connectionHealthLocationSchema,
  })
  .strip() satisfies z.ZodType<OpenEnums<ConnectionHealthCheck>>;

const connectionHealthDiagnosisSchema = z
  .object({
    status: openEnum(["healthy", "warning", "blocked", "unknown"]),
    situation: z
      .object({
        type: z.string(),
        check: openEnum(CONNECTION_HEALTH_CHECK_CODES).nullable(),
        title: z.string(),
        summary: z.string(),
        description: z.string(),
        steps: z.array(z.string()),
        who_acts: z.string().nullable(),
        note: z.string().nullable(),
        actions: z.array(
          z
            .object({
              type: openEnum(["open_url", "recheck", "reconnect", "follow_steps"])
                .describe("recheck é chamar esta mesma tool de novo; reconnect, reconectar em Configurações › Canais."),
              label: z.string(),
              url: z.string().nullable(),
              recommended_action: z.string(),
            })
            .strip(),
        ),
      })
      .strip(),
    paths: z.array(
      z
        .object({
          id: openEnum(["receive", "reply", "start_conversations"]),
          direction: openEnum(["inbound", "outbound"]).describe("inbound: do contato ao BotoZap; outbound: do BotoZap ao contato."),
          state: openEnum(["working", "stopped", "warning", "unverified"]),
          location: connectionHealthLocationSchema,
          label: z.string(),
          reason: z.string().nullable(),
        })
        .strip(),
    ),
    checks: z.array(connectionHealthCheckSchema),
    billing: z.array(
      z
        .object({
          payer: openEnum(["botozap_subscription", "meta", "ai_balance"]),
          title: z.string(),
          description: z.string(),
          state: z.string(),
          tone: openEnum(["ok", "attention", "unknown"]),
          url: z.string(),
        })
        .strip(),
    ),
  })
  .strip() satisfies z.ZodType<OpenEnums<ConnectionHealthDiagnosis>>;

export const phoneNumberHealthSchema = z
  .object({
    status: z.string(),
    timestamp: z.string(),
    error: z.string().optional(),
    checks: z.record(z.string(), z.string()).optional(),
    diagnosis: connectionHealthDiagnosisSchema
      .nullable()
      .optional()
      .describe("Com a saúde da conexão ligada no servidor: o diagnóstico do Início. null quando a leitura falhou (não quer dizer que está tudo bem)."),
  })
  // Health is an intentionally open diagnostic contract in the SDK.
  .passthrough() satisfies z.ZodType<Record<string, unknown>>;

export const phoneNumberHealthResultSchema = itemResultSchemaFor(
  phoneNumberHealthSchema,
);

/** Perfil do WhatsApp do número (configurações do número, out/2026). */
export const whatsappProfileResultSchema = itemResultSchemaFor(
  z
    .object({
      about: z.string().nullable(),
      address: z.string().nullable(),
      description: z.string().nullable(),
      email: z.string().nullable(),
      websites: z.array(z.string()),
      vertical: z.string().nullable(),
      profile_picture_url: z.string().nullable().describe("URL temporária da foto no CDN da Meta."),
      editable: z.boolean().describe("false em coexistência: a Meta não aceita mudar o perfil pela API."),
    })
    .strip(),
);

const conversationalAutomationSchema = z
  .object({
    prompts: z.array(z.string()),
    commands: z.array(z.object({ command_name: z.string(), command_description: z.string() }).strip()),
  })
  .strip();
export const conversationalAutomationResultSchema = itemResultSchemaFor(conversationalAutomationSchema);

const qrCodeSchema = z
  .object({
    code: z.string(),
    prefilled_message: z.string(),
    deep_link_url: z.string().describe("Link curto https://wa.me/message/…"),
    qr_image_url: z.string().optional().describe("URL temporária da imagem no CDN da Meta: baixe na hora."),
  })
  .strip();
export const qrCodeResultSchema = itemResultSchemaFor(qrCodeSchema);
export const listQrCodesResultSchema = itemResultSchemaFor(z.array(qrCodeSchema));

/** Conexão que não sincronizou (`failures` de sync_phone_numbers). */
const phoneNumberSyncFailureSchema = z
  .object({
    waba_connection_id: internalUuidSchema.describe("A conexão que falhou: o mesmo waba_connection_id de list_phone_numbers."),
    customer_id: internalUuidSchema.describe("O Cliente da conexão: o mesmo customer_id de list_phone_numbers."),
    code: openEnum(["reconnect_required", "meta_error"])
      .describe("reconnect_required: reconecte os números daquela conexão em Configurações › Canais, ou mande ao Cliente um link de setup com allowed_connection_types só no modo da conexão (dedicated ou coexistence); meta_error: sincronize de novo depois."),
    message: z.string().describe("O motivo e o que fazer, em português, para mostrar a quem opera."),
  })
  .strip();

export const phoneNumberSyncResultSchema = itemResultSchemaFor(
  z
    .object({
      connections: z.number().int().describe("Conexões ativas do WhatsApp percorridas."),
      synced: z.number().int().describe("Conexões que a Meta respondeu."),
      failed: z.number().int().describe("Conexões que não sincronizaram: o mesmo que o tamanho de failures."),
      updated: z.number().int().describe("Números atualizados com o que a Meta devolveu."),
      failures: z
        .array(phoneNumberSyncFailureSchema)
        .describe("Uma linha por conexão que não sincronizou, da mais antiga para a mais nova; vazia quando todas sincronizaram."),
    })
    .strip() satisfies z.ZodType<OpenEnums<PhoneNumberSyncResult>>,
);

export const webhookSubscriptionResultSchema = itemResultSchemaFor(
  z
    .object({
      webhook_subscription: openEnum(["subscribed", "missing", "unknown"])
        .describe("subscribed: a Meta manda as mensagens para o BotoZap; missing: não manda; unknown: a Meta não respondeu."),
    })
    .strip(),
);

export const historyImportResultSchema = itemResultSchemaFor(
  z
    .object({
      phone_id: z.string(),
      status: openEnum(["awaiting_choice", "queued", "requested", "declined", "failed", "expired", "unconfirmed", "skipped"])
        .describe("awaiting_choice: esperando a escolha; queued: escolhida, pedido à Meta ainda vai sair; os demais são o desfecho."),
      // Os dias conhecidos e outro número que a API passe a oferecer.
      window_days: openIntEnum([0, 30, 180])
        .nullable()
        .describe("Dias escolhidos; null sem escolha."),
      window_source: openEnum(["customer", "default"]).nullable(),
      window_set_at: z.string().nullable(),
      can_choose: z.boolean().describe("A escolha ainda é aceita."),
      default_window_days: z.number().int().describe("Dias aplicados se ninguém escolher."),
      default_at: z.string().describe("Quando o padrão é aplicado sem escolha."),
      deadline_at: z.string().describe("Fim do prazo da Meta para pedir o histórico."),
      onboarded_at: z.string(),
    })
    .strip(),
);

export const listBlockedUsersResultSchema = cursorListResultSchemaFor(
  z
    .object({
      wa_id: z.string(),
      contact_id: z.string().nullable().describe("Contato da Conta com esse wa_id, quando há."),
      name: z.string().nullable(),
    })
    .strip(),
);
export const blockUserResultSchema = itemResultSchemaFor(
  z
    .object({
      blocked: z.boolean(),
      wa_id: z.string().nullable(),
      contact_id: z.string().nullable().optional(),
    })
    .strip(),
);

export const templateSchema = z
  .object({
    rejection_reason: z.string().nullable().optional(),
    id: internalUuidSchema.describe("UUID interno do Template no BotoZap."),
    name: z.string(),
    language: z.string(),
    category: z.string().nullable(),
    status: z.string(),
    meta_template_id: z.string().nullable(),
    components: jsonValueSchema.nullable(),
    waba_connection_id: internalUuidSchema,
    created_at: z.string(),
    last_synced_at: z.string().nullable(),
  })
  .strip() satisfies z.ZodType<Template>;

export const listTemplatesResultSchema = offsetListResultSchemaFor(templateSchema);

export const templateResultSchema = itemResultSchemaFor(templateSchema);

/**
 * Template no catálogo completo: acrescenta `opt_out_buttons`. O perfil
 * assistant segue com {@link templateSchema} (ver `catalog-profile.ts`).
 */
export const fullTemplateSchema = templateSchema
  .extend({
    opt_out_buttons: z
      .array(z.string())
      .optional()
      .describe("Textos dos botões de resposta rápida marcados como de saída: o toque grava a recusa da finalidade do template. [] quando não há."),
  })
  .strip() satisfies z.ZodType<Template>;

export const listFullTemplatesResultSchema = offsetListResultSchemaFor(fullTemplateSchema);

export const fullTemplateResultSchema = itemResultSchemaFor(fullTemplateSchema);

export const deletedTemplateResultSchema = itemResultSchemaFor(
  z.object({ id: z.string(), deleted: z.literal(true) }).strip(),
);

export const templateSyncResultSchema = itemResultSchemaFor(
  z
    .object({
      connections: z.number().int(),
      synced: z.number().int().describe("Templates que a Meta tem e foram gravados."),
      removed: z.number().int().describe("Templates tirados daqui porque foram excluídos na Meta."),
      skipped_without_token: z.number().int().describe("Conexões sem autorização guardada, puladas."),
      automations_outdated: z.boolean().describe("true: uma régua de modelo não acompanhou a mudança; sincronize de novo."),
    })
    .strip(),
);

const metaCostGroupShape = {
  currency: z.string().nullable().describe("Moeda da WABA; moedas nunca são somadas nem convertidas."),
  volume: z.number().nonnegative(),
  cost: z
    .number()
    .nullable()
    .describe("Custo aproximado informado pela Meta; null se faltou custo em alguma linha (nunca 0)."),
  estimated_cost: z
    .number()
    .nullable()
    .describe("Custo da Meta + volume × tarifa publicada onde a Meta não informou; null sem tarifa conhecida."),
  cost_source: openEnum(["meta", "estimate", "mixed"]).nullable(),
};

export const metaCostReportSchema = z
  .object({
    customer_id: internalUuidSchema
      .nullable()
      .describe("Cliente do recorte; null quando cobre a Conta inteira."),
    source: openEnum(["meta_pricing_analytics"]),
    approximate: z.literal(true),
    from: z.string(),
    to: z.string(),
    unavailable: z.boolean(),
    unavailable_reason: openEnum(["not_synced", "cost_not_returned"]).nullable(),
    totals: z.array(z.object(metaCostGroupShape).strip()),
    by_day: z.array(z.object({ day: z.string(), ...metaCostGroupShape }).strip()),
    by_category: z.array(
      z
        .object({
          pricing_category: z.string(),
          pricing_type: z.string(),
          ...metaCostGroupShape,
        })
        .strip(),
    ),
    estimate: z
      .object({
        available: z.boolean(),
        basis: openEnum(["published_rates"]),
        market: openEnum(["BR"]),
        rates_effective_from: z.string(),
        rates_as_of: z.string(),
        source_url: z.string(),
        excludes: z.array(openEnum(["volume_tiers", "non_brazil_recipients"])),
      })
      .strip(),
    sync: z
      .object({
        connections: z.number().int().nonnegative(),
        synced_connections: z.number().int().nonnegative(),
        last_synced_at: z.string().nullable(),
        covered_from: z.string().nullable(),
      })
      .strip(),
  })
  .strip() satisfies z.ZodType<OpenEnums<MetaCostReport>>;

export const metaCostsResultSchema = itemResultSchemaFor(metaCostReportSchema);

export const businessSlotSchema = z
  .object({
    id: internalUuidSchema.describe("UUID interno do slot; use em cancel_business_slot."),
    status: openEnum(["open", "canceled"]),
    customer_id: internalUuidSchema
      .nullable()
      .describe("Cliente que ocupa o slot; null quando o slot está vazio."),
    customer_name: z.string().nullable(),
    amount_cents: z.number().int().describe("Valor mensal em centavos (4700 = R$ 47)."),
    paid: z.boolean().describe("A fatura atual do slot está paga."),
    next_due_date: z.string().describe("Vencimento em aberto (YYYY-MM-DD)."),
    invoice_url: z
      .string()
      .nullable()
      .describe("Link da fatura; null enquanto ainda não está disponível."),
    paused: z
      .boolean()
      .describe("O negócio que ocupa o slot está pausado porque a fatura venceu há mais de 7 dias; pagar libera na hora."),
    created_at: z.string(),
  })
  .strip() satisfies z.ZodType<OpenEnums<BusinessSlot>>;

export const businessSlotResultSchema = itemResultSchemaFor(businessSlotSchema);

export const billingSchema = z
  .object({
    plan: openEnum(["paid", "free", "trial", "courtesy"])
      .describe("paid = plano pago; free; trial = teste grátis; courtesy = conta cortesia, sem cobrança."),
    included_businesses: z
      .number()
      .int()
      .nullable()
      .describe("Negócios incluídos no plano; null = sem limite."),
    legacy_extra_businesses: z
      .number()
      .int()
      .describe("Negócios extras do contrato antigo (não usam slot)."),
    slot_amount_cents: z.number().int().describe("Valor de cada slot em centavos (4700)."),
    can_add_slot: z
      .boolean()
      .describe("Dá para comprar slot (plano pago com cadastro de cobrança)."),
    slots: z.array(businessSlotSchema).describe("Slots ativos, dos mais antigos aos mais novos."),
    guarantee: z
      .object({
        term: openEnum(["monthly", "annual"]).describe("Ciclo da assinatura."),
        amount_cents: z.number().int().describe("Valor devolvido no cancelamento, em centavos."),
        deadline: z.string().describe("Prazo final da garantia (ISO 8601)."),
      })
      .strip()
      .nullable()
      .optional()
      .describe("Garantia de 7 dias: presente enquanto cancelar ainda devolve a primeira mensalidade integral; null quando não há direito."),
  })
  .strip() satisfies z.ZodType<OpenEnums<Billing>>;

export const billingResultSchema = itemResultSchemaFor(billingSchema);

/** Pedido de exportação com as listas abertas; escopo de tipo novo chega só com `type`. */
type OpenAccountExport = OpenEnums<Omit<AccountExport, "scope">> & {
  scope: AccountExport["scope"] | { type: string };
};

export const accountExportSchema = z
  .object({
    id: internalUuidSchema,
    status: openEnum(["pending", "processing", "ready", "failed", "expired"])
      .describe("pending (na fila), processing, ready (pronto), failed ou expired (passou os 7 dias)."),
    format: openEnum(["json", "csv"]),
    scope: openTypeUnion([
      z
        .object({
          type: z.literal("account"),
          customer_id: z.null(),
          customer_name: z.null(),
        })
        .strip(),
      z
        .object({
          type: z.literal("customer"),
          customer_id: z.string(),
          customer_name: z.string().nullable(),
        })
        .strip(),
    ]),
    requested_by: z.string(),
    requested_via: openEnum(["painel", "api"]).describe("painel ou api."),
    created_at: z.string(),
    finished_at: z.string().nullable(),
    expires_at: z.string().nullable().describe("Quando o arquivo é apagado (7 dias depois de pronto)."),
    size_bytes: z.number().nullable(),
    counts: z.record(z.string(), z.number()).nullable().describe("Registros por tipo; null antes de pronto."),
    error: z.object({ code: z.string(), message: z.string() }).strip().nullable(),
    download: z
      .object({
        url: z.string().describe("Link assinado do zip."),
        expires_in: z.number().describe("Validade do link em segundos (poucos minutos)."),
      })
      .strip()
      .nullable()
      .describe("Só em get_export, com o pedido pronto e dentro do prazo."),
  })
  .strip() satisfies z.ZodType<OpenAccountExport>;

export const exportResultSchema = itemResultSchemaFor(accountExportSchema);

export const listExportsResultSchema = itemResultSchemaFor(z.array(accountExportSchema));

export const teamEventSchema = z
  .object({
    id: internalUuidSchema,
    created_at: z.string(),
    actor: z
      .object({
        type: z.string().describe("user, api_key ou system."),
        user_id: z.string().nullable(),
        api_key_id: z.string().nullable(),
        label: z.string().nullable(),
      })
      .strip(),
    action: z.string().describe("Código da ação, por exemplo export.requested."),
    action_label: z.string(),
    target: z
      .object({
        type: z.string().nullable(),
        type_label: z.string().nullable(),
        id: z.string().nullable(),
        label: z.string().nullable(),
      })
      .strip(),
    before: jsonValueSchema.nullable(),
    after: jsonValueSchema.nullable(),
    ip_address: z.string().nullable(),
  })
  .strip() satisfies z.ZodType<TeamEvent>;

export const listTeamEventsResultSchema = cursorListResultSchemaFor(teamEventSchema);

/** Conta de canal pública (GET /v1/channel_accounts): Número, Conta do Instagram ou Página do Facebook. */
export const channelAccountSchema = z
  .object({
    id: internalUuidSchema.describe("UUID interno da Conta de canal; serve de `from` no envio."),
    channel: z.string().describe("whatsapp, instagram ou messenger."),
    customer_id: internalUuidSchema,
    display: z.string().nullable().describe("Telefone formatado no WhatsApp, @username no Instagram, nome da Página no Messenger."),
    status: z.string(),
    sandbox: z.boolean(),
    external_id: z.string().describe("Id na Meta: phone_number_id no WhatsApp, id da conta no Instagram, id da Página no Messenger."),
    created_at: z.string(),
    updated_at: z.string(),
    whatsapp: z
      .object({
        id: internalUuidSchema.nullable(),
        phone_number_id: z.string(),
        display_phone_number: z.string().nullable(),
        verified_name: z.string().nullable(),
        quality_rating: z.string().nullable(),
        type: z.string().nullable(),
        waba_connection_id: internalUuidSchema.nullable(),
        waba_id: z.string().nullable(),
        connection_status: z.string().nullable(),
        token_status: z.string().nullable(),
      })
      .strip()
      .optional()
      .describe("Detalhes do Número; só em Contas de canal do WhatsApp."),
    instagram: z
      .object({
        instagram_account_id: z.string(),
        username: z.string().nullable(),
        name: z.string().nullable(),
        instagram_connection_id: internalUuidSchema.nullable(),
        connection_status: z.string().nullable(),
        token_status: z
          .string()
          .nullable()
          .describe("ok, expiring, expired, invalid, revoked ou unknown; com expired/invalid/revoked os envios falham até reconectar."),
        token_expires_at: z.string().nullable(),
        token_refreshed_at: z.string().nullable(),
      })
      .strip()
      .optional()
      .describe("Detalhes e saúde do token da conexão; só em Contas de canal do Instagram. Nunca traz o token."),
  })
  .strip();

export const listChannelAccountsResultSchema = offsetListResultSchemaFor(channelAccountSchema);

/** Configuração pública da IA de comentários, sem credenciais ou campos internos. */
export const instagramCommentAiSchema = z.object({
  enabled: z.boolean(),
  agent_id: internalUuidSchema.nullable(),
  daily_limit: z.number().int().min(1),
  reply_mode: z.string().optional().describe("base: só perguntas da base e elogios; instructions: segue instructions, só em público."),
  instructions: z.string().nullable().optional().describe("Orientação para comentários do modo instructions."),
  reply_in_threads: z.boolean().optional().describe("Responde também dentro dos fios de comentário."),
  ads_enabled: z.boolean().optional().describe("Responde comentários em anúncio."),
  ads_instructions: z.string().nullable().optional().describe("Orientação para comentários em anúncio; sem ela, vale instructions."),
  status: z.string(),
  answered_today: z.number().int().nonnegative(),
  reserved_today: z.number().int().nonnegative(),
  timezone: z.string(),
  gate_mode: z.string(),
  readiness: z.array(z.string()),
}).strip();
export const instagramCommentAiResultSchema = itemResultSchemaFor(instagramCommentAiSchema);
export const instagramCommentAiRunSchema = z.object({
  id: internalUuidSchema,
  comment_id: z.string(),
  comment_text: z.string().nullable(),
  author_username: z.string().nullable(),
  media_id: z.string().nullable(),
  execution_id: internalUuidSchema.nullable(),
  status: z.string(),
  action: z.string().nullable(),
  reason: z.string().nullable(),
  reason_message: z.string(),
  reply_text: z.string().nullable(),
  dm_status: z.string(),
  reply_status: z.string(),
  created_at: z.string(),
  completed_at: z.string().nullable(),
}).strip();
export const listInstagramCommentAiRunsResultSchema = offsetListResultSchemaFor(instagramCommentAiRunSchema);

/** Regra de comentário do Instagram (GET /v1/channel_accounts/:id/comment-rules). */
export const commentRuleSchema = z
  .object({
    id: internalUuidSchema,
    channel_account_id: internalUuidSchema,
    keyword: z.string().nullable().describe("Palavra-chave; null = qualquer comentário."),
    keywords: z.array(z.string()).optional(),
    excluded_keywords: z.array(z.string()).optional(),
    reply_variations: z.array(z.string()).optional(),
    next_post: z.boolean().optional(),
    live: z.boolean().optional(),
    require_follow: z.boolean().optional(),
    non_follower_text: z.string().nullable().optional(),
    next_post_activated_at: z.string().nullable().optional(),
    dm_text: z.string().nullable().describe("Direct enviado a quem comentou; null = regra só pública."),
    match_mode: z.string().optional().describe("word: o comentário contém a palavra; exact: o comentário inteiro é a palavra."),
    dm_button_title: z.string().nullable().optional(),
    delivery_text: z.string().nullable().optional(),
    delivery_media: z.string().nullable().optional(),
    reply_text: z.string().nullable().describe("Resposta pública ao comentário; null = sem resposta."),
    media_id: z.string().nullable().describe("Id do post; null = todos os posts."),
    is_active: z.boolean().describe("Configuração gravada; o efeito real está em status."),
    status: z.string().describe("active, inactive ou paused_plan (ativa, mas pausada pelo plano)."),
    paused_by_plan: z.boolean(),
    notice: z.string().nullable().describe("Aviso não bloqueante (regra ampla demais)."),
    created_at: z.string(),
    updated_at: z.string(),
  })
  .strip();

export const listCommentRulesResultSchema = offsetListResultSchemaFor(commentRuleSchema);

export const commentRuleResultSchema = itemResultSchemaFor(commentRuleSchema);


export const deleteCommentRuleResultSchema = itemResultSchemaFor(z.object({
  id: internalUuidSchema,
  deleted: z.literal(true),
}).strip());

// Menu, perguntas e regras de mensagem do Instagram. A entrada (o que a API
// aceita) é fechada e strict; a resposta usa as mesmas formas, mas aceita campo
// novo (fica de fora) e tipo novo (chega só com `type`).
const postbackShape = { type: z.literal("postback"), title: z.string(), payload: z.string() };
const webUrlShape = { type: z.literal("web_url"), title: z.string(), url: z.string() };
const iceBreakerShape = { question: z.string(), payload: z.string() };

export const instagramMenuItemSchema = z.discriminatedUnion("type", [
  z.object(postbackShape).strict(),
  z.object(webUrlShape).strict(),
]);
export const instagramIceBreakerSchema = z.object(iceBreakerShape).strict();
const menuItemResponseSchema = openTypeUnion([z.object(postbackShape), z.object(webUrlShape)]);

export const messengerProfileResultSchema = itemResultSchemaFor(z.object({
  channel_account_id: internalUuidSchema,
  config: z.object({
    ice_breakers: z.array(z.object(iceBreakerShape)),
    persistent_menu: z.array(menuItemResponseSchema),
  }).strip(),
  revision: z.number().int().nonnegative(),
  sync_status: z.string(),
  synced_at: z.string().nullable(),
  last_error_code: z.number().nullable(),
  updated_at: z.string().nullable(),
}).strip());

const genericElementShape = { title: z.string(), subtitle: z.string().optional(), image_url: z.string().optional() };
const defaultActionShape = { type: z.literal("web_url"), url: z.string() };

export const instagramInteractiveSchema = z.union([
  z.object({ type: z.literal("button"), body: z.object({ text: z.string() }).strict(),
    action: z.object({ buttons: z.array(instagramMenuItemSchema) }).strict() }).strict(),
  z.object({ type: z.literal("generic"), elements: z.array(z.object({
    ...genericElementShape,
    default_action: z.object(defaultActionShape).strict().optional(),
    buttons: z.array(instagramMenuItemSchema).optional(),
  }).strict()) }).strict(),
]);
const interactiveResponseSchema = openTypeUnion([
  z.object({ type: z.literal("button"), body: z.object({ text: z.string() }),
    action: z.object({ buttons: z.array(menuItemResponseSchema) }) }),
  z.object({ type: z.literal("generic"), elements: z.array(z.object({
    ...genericElementShape,
    default_action: openTypeUnion([z.object(defaultActionShape)]).optional(),
    buttons: z.array(menuItemResponseSchema).optional(),
  })) }),
]);

const textMessageShape = { type: z.literal("text"), text: z.string(), quick_replies: z.array(z.record(z.unknown())).optional() };
const mediaMessageShape = { type: z.enum(["image", "video", "audio", "document"]), link: z.string(), filename: z.string().optional() };
const agentActionShape = { type: z.literal("agent"), agent_id: z.string().uuid().optional(), router_id: z.string().uuid().optional() };
const stageActionShape = { type: z.literal("stage"), stage_id: z.string().uuid().nullable() };
const tagsActionShape = { type: z.literal("tags"), add: z.array(z.string()).optional(), remove: z.array(z.string()).optional() };
const assignActionShape = { type: z.literal("assign"), user_id: z.string().uuid() };

export const messageRuleActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("message"), message: z.union([
    z.object(textMessageShape).strict(),
    z.object(mediaMessageShape).strict(),
    z.object({ type: z.literal("interactive"), interactive: instagramInteractiveSchema }).strict(),
  ]) }).strict(),
  z.object(agentActionShape).strict(),
  z.object(stageActionShape).strict(),
  z.object(tagsActionShape).strict(),
  z.object(assignActionShape).strict(),
]);
const messageRuleActionResponseSchema = openTypeUnion([
  z.object({ type: z.literal("message"), message: openTypeUnion([
    z.object(textMessageShape),
    z.object(mediaMessageShape),
    z.object({ type: z.literal("interactive"), interactive: interactiveResponseSchema }),
  ]) }),
  z.object(agentActionShape),
  z.object(stageActionShape),
  z.object(tagsActionShape),
  z.object(assignActionShape),
]);
const MESSAGE_RULE_TRIGGERS = ["keyword", "story_reply", "story_mention", "share", "ref", "ad"] as const;
export const messageRuleTriggerSchema = z.enum(MESSAGE_RULE_TRIGGERS);
export const messageRuleSchema = z.object({
  id: internalUuidSchema, account_id: internalUuidSchema, channel_account_id: internalUuidSchema,
  name: z.string(), trigger: openEnum(MESSAGE_RULE_TRIGGERS), keywords: z.array(z.string()), excluded_keywords: z.array(z.string()),
  story_contains: z.string().nullable(), ref: z.string().nullable(), ad_id: z.string().nullable(),
  ref_link: z.string().nullable().optional(), require_follow: z.boolean().optional(), non_follower_text: z.string().nullable().optional(),
  priority: z.number(), is_active: z.boolean(), actions: z.array(messageRuleActionResponseSchema),
  created_at: z.string(), updated_at: z.string(),
}).strip();
export const messageRuleResultSchema = itemResultSchemaFor(messageRuleSchema);
export const listMessageRulesResultSchema = offsetListResultSchemaFor(messageRuleSchema);
export const deleteMessageRuleResultSchema = deleteCommentRuleResultSchema;
const commentRuleCountersSchema = z.object({
  comments_matched: z.number(), dms_delivered: z.number(), public_replies: z.number(),
  dm_touches: z.number(), conversations_opened: z.number(), touch_rate: z.number().nullable(),
});
export const commentRuleMetricsResultSchema = itemResultSchemaFor(z.object({
  rule_id: internalUuidSchema, channel_account_id: internalUuidSchema, from: z.string(), to: z.string(),
  totals: commentRuleCountersSchema, posts: z.array(commentRuleCountersSchema.extend({ media_id: z.string().nullable(), live: z.boolean().optional() })),
}).strip());
