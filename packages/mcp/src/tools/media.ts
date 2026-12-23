import { sendIntentKey } from "../send-intent.js";
/** Ferramentas de envio e ingest de mídia a partir de uma URL. */
import { z } from "zod/v3";
import type { UploadMediaParams } from "@botozap/sdk";
import type { Register } from "../register.js";
import { FREE_SEND_NOTE } from "../free-plan-notes.js";
import { CLOSED_CONVERSATION_SEND_NOTE } from "../message-notes.js";
import {
  mediaUploadResultSchema,
  fullSendMessageResultSchema,
} from "../schemas.js";
import { replyToSchema } from "./messages.js";

const MEDIA_LINK_MAX = 2048;
const MEDIA_CAPTION_MAX = 1024;
const MEDIA_FILENAME_MAX = 240;

/** URL https pública do arquivo (obrigatória no audio, que não sai da biblioteca). */
const mediaLink = z
  .string()
  .trim()
  .max(MEDIA_LINK_MAX)
  .url()
  .regex(/^https:\/\//);
const sendMediaShape = {
  idempotency_key: sendIntentKey.optional(),
  to: z
    .string()
    .describe("Destinatário: telefone E.164 (ex.: 5511999999999) ou wa_id no WhatsApp; IGSID do contato no Instagram."),
  from: z
    .string()
    .optional()
    .describe("Origem: ID Meta ou UUID interno do Número (WhatsApp); id da conta na Meta ou UUID da Conta de canal (Instagram). Obrigatório quando há mais de uma origem do mesmo canal."),
  type: z
    .enum(["image", "video", "audio", "document"])
    .describe("Tipo da mídia a enviar."),
  link: mediaLink
    .optional()
    .describe("URL https pública do arquivo; o BotoZap delega o download à Meta. Informe link ou file_id."),
  file_id: z
    .string()
    .uuid()
    .optional()
    .describe("No lugar do link: id de um arquivo pronto da biblioteca do agente (ai_files_list), para image, video ou document. Sai por um link curto assinado; a legenda da biblioteca não entra sozinha. Chave sandbox: 403."),
  caption: z
    .string()
    .trim()
    .min(1)
    .max(MEDIA_CAPTION_MAX)
    .optional()
    .describe("Legenda para image, video ou document; audio não aceita. O Instagram não aceita legenda."),
  filename: z
    .string()
    .max(MEDIA_FILENAME_MAX)
    .optional()
    .describe("Nome do arquivo; aceito somente quando type='document'."),
  voice: z
    .boolean()
    .optional()
    .describe("Só type='audio' no WhatsApp: mensagem de voz (ícone de microfone; o contato ouvir gera whatsapp.message.played). O arquivo precisa ser .ogg com Opus mono (senão 422 invalid_voice); no Instagram, 422 unsupported_voice."),
  reply_to: replyToSchema.optional(),
} as const;

const commonMediaShape = {
  idempotency_key: sendIntentKey.optional(),
  to: sendMediaShape.to,
  from: sendMediaShape.from,
  link: sendMediaShape.link,
  file_id: sendMediaShape.file_id,
  reply_to: sendMediaShape.reply_to,
} as const;
const noFileId = z
  .never({ invalid_type_error: "file_id não vale para audio: a biblioteca tem foto, vídeo e PDF." })
  .optional();
const noVoice = z
  .never({ invalid_type_error: "voice é aceito somente quando type='audio'." })
  .optional();
const noCaption = z
  .never({ invalid_type_error: "type='audio' não aceita caption." })
  .optional();
const noFilename = z
  .never({
    invalid_type_error: "filename é aceito somente quando type='document'.",
  })
  .optional();

/**
 * Union forte usada pelo handler: cada discriminante aceita somente seus
 * campos. O MCP SDK 1.29 não anuncia union/effect na raiz (degrada para `{}`),
 * então o raw shape documentado acima continua no registerTool e esta union
 * valida as regras cruzadas antes de qualquer request, preservando isError
 * estruturado.
 */
export const sendMediaSchema = z.discriminatedUnion("type", [
  z.object({
    ...commonMediaShape,
    type: z.literal("image"),
    caption: sendMediaShape.caption,
    filename: noFilename,
    voice: noVoice,
  }),
  z.object({
    ...commonMediaShape,
    type: z.literal("video"),
    caption: sendMediaShape.caption,
    filename: noFilename,
    voice: noVoice,
  }),
  z.object({
    ...commonMediaShape,
    type: z.literal("audio"),
    link: mediaLink,
    file_id: noFileId,
    caption: noCaption,
    filename: noFilename,
    voice: sendMediaShape.voice,
  }),
  z.object({
    ...commonMediaShape,
    type: z.literal("document"),
    caption: sendMediaShape.caption,
    filename: sendMediaShape.filename,
    voice: noVoice,
  }),
]);

export function registerMediaTools(register: Register): void {
  register(
    "send_media_message",
    "Recomendado: use prepare_send_intent uma vez e reutilize idempotency_key em retries. Recusas confirmadas liberam a chave; após aguardar/corrigir, repita com a mesma chave. Resultado desconhecido exige conferir o histórico. Chamadas sem chave continuam aceitas, com o comportamento anterior sem deduplicação. Envia image, video, audio ou document por URL https (ou image/video/document por file_id, um arquivo pronto da biblioteca do agente) pelo endpoint canônico de mensagens, no WhatsApp ou no Instagram (`to` = IGSID); isso pode entregar uma mensagem real ao destinatário. image/video/document aceitam caption no WhatsApp; audio não, e o Instagram não aceita caption (422 unsupported_caption). filename é exclusivo de document. voice=true (só audio, WhatsApp) manda mensagem de voz: arquivo .ogg com Opus mono. reply_to={ message_id } responde citando uma mensagem da mesma conversa (UUID ou wamid/mid; 422 reply_target_not_found fora dela). O processo MCP não baixa o arquivo. Retorna `id` (UUID interno do BotoZap), `wamid` (ID da Meta no WhatsApp; null no Instagram) e, fora do WhatsApp, `channel` e `external_id` (o mid), além de `to` e `status`. " + FREE_SEND_NOTE + " " + CLOSED_CONVERSATION_SEND_NOTE,
    sendMediaShape,
    fullSendMessageResultSchema,
    (client, args) => {
      const parsed = sendMediaSchema.safeParse(args);
      if (!parsed.success) {
        throw new Error(parsed.error.issues.map((issue) => (issue.path.length ? `${issue.path.join(".")}: ${issue.message}` : issue.message)).join(" "));
      }
      if ((parsed.data.link === undefined) === (parsed.data.file_id === undefined)) {
        throw new Error("Informe link ou file_id (um dos dois).");
      }
      const { idempotency_key, ...payload } = parsed.data;
      return client.messages.sendMedia(payload, { idempotencyKey: idempotency_key });
    },
  );

  register(
    "ingest_media",
    "Busca a mídia na URL HTTPS informada e faz upload para a Meta (a URL será acessada pelo servidor BotoZap). Não envia mensagem. `phone_number_id` deve ser o identificador Meta do número. `delivery='meta_media'` (padrão) retorna um `media_id` para mensagens; `delivery='meta_resumable_asset'` retorna um handle reutilizável, por exemplo em cabeçalho de template. Retorna { data }.",
    {
      phone_number_id: z.string().describe("phone_number_id (Meta) dono da mídia."),
      source: z.string().describe("URL de origem da mídia (https)."),
      filename: z.string().optional(),
      mime_type: z.string().optional().describe("Force o mime (ex.: image/png); senão é inferido."),
      delivery: z
        .enum(["meta_media", "meta_resumable_asset"])
        .optional()
        .describe("Forma de entrega à Meta (default meta_media)."),
    },
    mediaUploadResultSchema,
    async (client, args) => ({
      data: await client.media.upload(args as unknown as UploadMediaParams),
    }),
  );
}
