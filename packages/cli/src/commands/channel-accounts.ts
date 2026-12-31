import { Command, Option } from "commander";
import { readFileSync, writeFileSync } from "node:fs";
import type { UpdateCommentAiParams, CreateCommentRuleParams, UpdateCommentRuleParams, UpdateMessengerProfileParams, CreateMessageRuleParams, UpdateMessageRuleParams } from "@botozap/sdk";
import { BOOLEANOS, YES_FLAG, YES_HELP, confirmDestructive, context, inputFileOptions, inputFilePath, toBool, toInt } from "./shared.js";
import { comValores } from "../valores.js";
import {
  type OutputFormat,
  printJson,
  printTable,
  printDetail,
  printOffsetFooter,
  printLine,
} from "../output.js";

const RULE_COLUMNS = [
  { header: "ID", key: "id", max: 36 },
  { header: "PALAVRA-CHAVE", key: "keyword" },
  { header: "POST", key: "media_id" },
  { header: "STATUS", key: "status" },
  { header: "DIRECT", key: "dm_text", max: 40 },
];

/** Texto opcional que pode ser limpo: `--x ""` ou `--clear-x` viram `null`. */
function nullable(value: string | undefined, clear: boolean | undefined, flag: string): string | null | undefined {
  if (value !== undefined && clear) throw new Error(`Use --${flag} OU --clear-${flag}, não os dois.`);
  if (clear) return null;
  return value;
}

function stringList(raw: string | undefined, flag: string): string[] | undefined {
  if (raw === undefined) return undefined;
  let value: unknown;
  try { value = JSON.parse(raw); }
  catch { throw new Error(`--${flag} deve ser uma lista JSON de textos.`); }
  if (!Array.isArray(value) || !value.every((item) => typeof item === "string")) {
    throw new Error(`--${flag} deve ser uma lista JSON de textos.`);
  }
  return value;
}

/** Os campos do modo de resposta da IA de comentário, a partir das opções do `comment-ai set`. */
const REPLY_MODES = ["base", "instructions"] as const;
function commentAiReplyFields(opts: { replyMode?: string; instructions?: string; clearInstructions?: boolean; replyInThreads?: string; adsEnabled?: string; adsInstructions?: string; clearAdsInstructions?: boolean }): UpdateCommentAiParams {
  const replyMode = oneOf(opts.replyMode, REPLY_MODES, "--reply-mode deve ser base ou instructions.");
  const instructions = nullable(opts.instructions, opts.clearInstructions, "instructions");
  const adsInstructions = nullable(opts.adsInstructions, opts.clearAdsInstructions, "ads-instructions");
  const replyInThreads = toBool(opts.replyInThreads, "reply-in-threads");
  const adsEnabled = toBool(opts.adsEnabled, "ads-enabled");
  return {
    ...(replyMode !== undefined ? { reply_mode: replyMode } : {}),
    ...(instructions !== undefined ? { instructions } : {}),
    ...(replyInThreads !== undefined ? { reply_in_threads: replyInThreads } : {}),
    ...(adsEnabled !== undefined ? { ads_enabled: adsEnabled } : {}),
    ...(adsInstructions !== undefined ? { ads_instructions: adsInstructions } : {}),
  };
}

/** O valor da flag na lista fechada, ou recusa local com a mensagem dada (como `toBool`). */
function oneOf<T extends string>(value: string | undefined, values: readonly T[], message: string): T | undefined {
  if (value === undefined) return undefined;
  if (!(values as readonly string[]).includes(value)) throw new Error(message);
  return value as T;
}

const MATCH_MODES = ["word", "exact"] as const;
const matchModeOption = () => comValores(new Option("--match-mode <modo>", "word (o comentário contém a palavra) | exact (o comentário inteiro é a palavra)"), MATCH_MODES);

function ruleExtensions(opts: { matchMode?: string; live?: string; requireFollow?: string; nonFollowerText?: string; clearNonFollowerText?: boolean; keywords?: string; excludedKeywords?: string; replyVariations?: string; nextPost?: string; dmButtonTitle?: string; deliveryText?: string; deliveryMedia?: string; clearDmButtonTitle?: boolean; clearDeliveryText?: boolean; clearDeliveryMedia?: boolean }): UpdateCommentRuleParams {
  const live = toBool(opts.live, "live");
  const matchMode = oneOf(opts.matchMode, MATCH_MODES, "--match-mode deve ser word ou exact.");
  const follow = followFields(opts);
  const keywords = stringList(opts.keywords, "keywords");
  const excludedKeywords = stringList(opts.excludedKeywords, "excluded-keywords");
  const replyVariations = stringList(opts.replyVariations, "reply-variations");
  const nextPost = toBool(opts.nextPost, "next-post");
  const dmButtonTitle = nullable(opts.dmButtonTitle, opts.clearDmButtonTitle, "dm-button-title");
  const deliveryText = nullable(opts.deliveryText, opts.clearDeliveryText, "delivery-text");
  const deliveryMedia = nullable(opts.deliveryMedia, opts.clearDeliveryMedia, "delivery-media");
  return {
    ...follow,
    ...(matchMode !== undefined ? { match_mode: matchMode } : {}),
    ...(live !== undefined ? { live } : {}),
    ...(dmButtonTitle !== undefined ? { dm_button_title: dmButtonTitle } : {}),
    ...(deliveryText !== undefined ? { delivery_text: deliveryText } : {}),
    ...(deliveryMedia !== undefined ? { delivery_media: deliveryMedia } : {}),
    ...(keywords !== undefined ? { keywords } : {}),
    ...(excludedKeywords !== undefined ? { excluded_keywords: excludedKeywords } : {}),
    ...(replyVariations !== undefined ? { reply_variations: replyVariations } : {}),
    ...(nextPost !== undefined ? { next_post: nextPost } : {}),
  };
}

function followFields(opts: { requireFollow?: string; nonFollowerText?: string; clearNonFollowerText?: boolean }) {
  const requireFollow = toBool(opts.requireFollow, "require-follow");
  const nonFollowerText = nullable(opts.nonFollowerText, opts.clearNonFollowerText, "non-follower-text");
  return {
    ...(requireFollow !== undefined ? { require_follow: requireFollow } : {}),
    ...(nonFollowerText !== undefined ? { non_follower_text: nonFollowerText } : {}),
  };
}

/** Fonte do JSON: `--json`, arquivo (`--input-file` ou o `--input` descontinuado) ou `--stdin`. */
interface JsonSource { json?: string; file?: string; stdin?: boolean }

/** Lê a fonte uma vez por comando (o aviso do `--input` sai uma vez só). */
function jsonSource(opts: { json?: string; inputFile?: string; input?: string; stdin?: boolean }, format: OutputFormat): JsonSource {
  return { json: opts.json, file: inputFilePath(opts, format), stdin: opts.stdin };
}

function hasJsonSource(source: JsonSource): boolean {
  return source.json !== undefined || source.file !== undefined || Boolean(source.stdin);
}

/** JSON carrega os campos principais; flags explícitas complementam o objeto. */
function messagePayload(source: JsonSource, opts: { requireFollow?: string; nonFollowerText?: string; clearNonFollowerText?: boolean }) {
  const fields = followFields(opts);
  const hasSource = hasJsonSource(source);
  if (!hasSource && !Object.keys(fields).length) throw new Error("Informe uma fonte: --json, --input-file ou --stdin, ou flags de campos.");
  const body = hasSource ? jsonObject(source) : {};
  for (const key of Object.keys(fields)) {
    if (key in body) throw new Error(`Campo ${key} informado no JSON e na flag.`);
  }
  return { ...body, ...fields };
}

function jsonObject(source: JsonSource): Record<string, unknown> {
  if ([source.json !== undefined, source.file !== undefined, Boolean(source.stdin)].filter(Boolean).length !== 1) {
    throw new Error("Informe uma fonte: --json, --input-file ou --stdin.");
  }
  const raw = source.json ?? readFileSync(source.file ?? 0, "utf8");
  let value: unknown;
  try { value = JSON.parse(raw); }
  catch { throw new Error("O payload informado não é um JSON válido."); }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("O patch deve ser um objeto JSON.");
  }
  return value as Record<string, unknown>;
}

/** Fonte JSON exclusiva com flags; ausências/null são preservadas. */
function commentPayload(source: JsonSource, flags: UpdateCommentRuleParams): UpdateCommentRuleParams {
  if (hasJsonSource(source)) {
    if (Object.keys(flags).length) throw new Error("Use uma fonte JSON OU flags de campos, não as duas.");
    return jsonObject(source) as UpdateCommentRuleParams;
  }
  return flags;
}

export function registerChannelAccounts(program: Command): void {
  const accounts = program
    .command("channel-accounts")
    .description("Contas de canal e configurações do Instagram");

  accounts
    .command("list")
    .description("Lista Contas de canal (paginação por offset)")
    .option("--channel <canal>", "whatsapp | instagram | messenger")
    .option("--customer-id <id>", "filtra por cliente")
    .option("--page <n>", "página")
    .option("--per-page <n>", "itens por página")
    .action(async (opts, cmd: Command) => {
      const { client, format } = context(cmd);
      const res = await client.channelAccounts.list({
        channel: opts.channel,
        customer_id: opts.customerId,
        page: toInt(opts.page),
        per_page: toInt(opts.perPage),
      });
      if (format === "json") return printJson(res);
      // Token da conexão: bloco `instagram` ou `whatsapp`, conforme o canal.
      const rows = res.data.map((account) => ({
        ...account,
        token: account.instagram?.token_status ?? account.whatsapp?.token_status ?? null,
      }));
      printTable(rows, [
        { header: "ID", key: "id", max: 36 },
        { header: "CANAL", key: "channel" },
        { header: "NOME", key: "display" },
        { header: "ID NA META", key: "external_id" },
        { header: "STATUS", key: "status" },
        { header: "TOKEN", key: "token" },
        { header: "CLIENTE", key: "customer_id", max: 36 },
      ]);
      printOffsetFooter(res.meta);
    });

  accounts
    .command("get <id>")
    .description("Detalha uma Conta de canal (UUID interno ou id na Meta)")
    .action(async (id: string, _opts, cmd: Command) => {
      const { client, format } = context(cmd);
      const data = await client.channelAccounts.get(id);
      if (format === "json") return printJson(data);
      printDetail(data as Record<string, unknown>);
    });

  const connection = accounts.command("connection").description("Estado e operações da conexão Instagram (sem sandbox)");
  for (const operation of ["get", "resubscribe", "disconnect"] as const) {
    const command = connection.command(`${operation} <channel_account_id>`)
      .description({ get: "Lê estado e diagnóstico", resubscribe: "Refaz a assinatura com a autorização existente", disconnect: "Desconecta a conta (chave de API; OAuth somente painel)" }[operation]);
    if (operation === "disconnect") command.option(YES_FLAG, YES_HELP);
    command.action(async (id: string, opts: { yes?: boolean }, cmd: Command) => {
      const { client, format } = context(cmd);
      if (operation === "disconnect") {
        await confirmDestructive("Isto desconecta a conta do Instagram; para voltar, conecte de novo no painel.", opts.yes);
      }
      const data = operation === "get" ? await client.channelAccounts.getConnection(id)
        : operation === "resubscribe" ? await client.channelAccounts.resubscribeConnection(id)
        : await client.channelAccounts.disconnect(id);
      if (format === "json") return printJson(data);
      printDetail({ ...data });
    });
  }

  const commentAi = accounts.command("comment-ai").description("IA de comentários do Instagram (sem sandbox)");
  commentAi.command("get <channel_account_id>")
    .description("Lê configuração, uso diário e prontidão (agents:read)")
    .action(async (id: string, _opts, cmd: Command) => {
      const { client, format } = context(cmd);
      const data = await client.channelAccounts.getCommentAi(id);
      if (format === "json") return printJson(data);
      printDetail({ ...data });
    });
  commentAi.command("set <channel_account_id>")
    .description("Configura respostas públicas e DMs automáticas (agents:write e plano IA; OAuth somente painel)")
    .addOption(comValores(new Option("--enabled <bool>", "true | false; ativa/desativa a automação pública"), BOOLEANOS))
    .option("--agent <id>", "UUID do agente publicado; null limpa a seleção")
    .option("--daily-limit <n>", "limite diário de 1 a 2000 (America/Sao_Paulo)")
    .addOption(comValores(new Option("--reply-mode <modo>", "base (só perguntas da base e elogios) | instructions (segue --instructions, só em público)"), REPLY_MODES))
    .option("--instructions <texto>", "orientação para comentários do modo instructions (até 4000 caracteres); texto entre aspas sai como está")
    .option("--clear-instructions", "remove a orientação para comentários")
    .addOption(comValores(new Option("--reply-in-threads <bool>", "true | false; responde também dentro dos fios de comentário"), BOOLEANOS))
    .addOption(comValores(new Option("--ads-enabled <bool>", "true | false; responde comentários em anúncio"), BOOLEANOS))
    .option("--ads-instructions <texto>", "orientação para comentários em anúncio (até 4000 caracteres)")
    .option("--clear-ads-instructions", "remove a orientação para anúncios")
    .action(async (id: string, opts, cmd: Command) => {
      const enabled = toBool(opts.enabled, "enabled");
      const patch: UpdateCommentAiParams = {
        ...(enabled !== undefined ? { enabled } : {}),
        ...(opts.agent !== undefined ? { agent_id: opts.agent === "null" ? null : opts.agent } : {}),
      };
      if (opts.dailyLimit !== undefined) {
        const limit = Number(opts.dailyLimit);
        if (!Number.isInteger(limit) || limit < 1 || limit > 2000) throw new Error("--daily-limit deve ser um inteiro de 1 a 2000.");
        patch.daily_limit = limit;
      }
      Object.assign(patch, commentAiReplyFields(opts));
      if (!Object.keys(patch).length) throw new Error("Informe ao menos um campo para alterar.");
      const { client, format } = context(cmd);
      const data = await client.channelAccounts.updateCommentAi(id, patch);
      if (format === "json") return printJson(data);
      printDetail({ ...data });
    });
  commentAi.command("runs <channel_account_id>")
    .description("Lista decisões e envios da IA (agents:read; paginação offset)")
    .option("--page <n>", "página").option("--per-page <n>", "itens por página")
    .action(async (id: string, opts, cmd: Command) => {
      const { client, format } = context(cmd);
      const res = await client.channelAccounts.listCommentAiRuns(id, { page: toInt(opts.page), per_page: toInt(opts.perPage) });
      if (format === "json") return printJson(res);
      printTable(res.data.map(row => ({ ...row })), [
        { header: "ID", key: "id", max: 36 }, { header: "COMENTÁRIO", key: "comment_text", max: 40 },
        { header: "STATUS", key: "status" }, { header: "AÇÃO", key: "action" },
        { header: "MOTIVO", key: "reason_message", max: 50 }, { header: "DIRECT", key: "dm_status" },
        { header: "RESPOSTA", key: "reply_status" },
      ]);
      printOffsetFooter(res.meta);
    });

  const rules = accounts
    .command("comment-rules")
    .description("Regras de comentário de uma Conta do Instagram (direct automático para quem comenta)");

  rules
    .command("list <channel_account_id>")
    .description("Lista as Regras de comentário (paginação por offset)")
    .option("--page <n>", "página")
    .option("--per-page <n>", "itens por página")
    .action(async (channelAccountId: string, opts, cmd: Command) => {
      const { client, format } = context(cmd);
      const res = await client.channelAccounts.listCommentRules(channelAccountId, {
        page: toInt(opts.page),
        per_page: toInt(opts.perPage),
      });
      if (format === "json") return printJson(res);
      printTable(res.data, RULE_COLUMNS);
      printOffsetFooter(res.meta);
    });

  rules
    .command("get <channel_account_id> <rule_id>")
    .description("Detalha uma Regra de comentário")
    .action(async (channelAccountId: string, ruleId: string, _opts, cmd: Command) => {
      const { client, format } = context(cmd);
      const data = await client.channelAccounts.getCommentRule(channelAccountId, ruleId);
      if (format === "json") return printJson(data);
      printDetail(data as Record<string, unknown>);
    });

  const createRule = rules
    .command("create <channel_account_id>")
    .description("Cria uma Regra de comentário (exige plano com Regras de comentário)")
    .option("--dm-text <texto>", "abertura (1000 bytes sem botão; 640 caracteres com botão); omitida = só resposta pública")
    .option("--keyword <palavra>", "palavra-chave (até 60 caracteres); omitida = qualquer comentário")
    .addOption(matchModeOption())
    .option("--reply-text <texto>", "resposta pública ao comentário (até 2200 caracteres)")
    .option("--media-id <id>", "id numérico do post (media.id); omitido = todos os posts")
    .option("--keywords <json>", "lista JSON de expressões; [] = qualquer comentário")
    .option("--excluded-keywords <json>", "lista JSON de expressões excluídas")
    .option("--reply-variations <json>", "lista JSON de respostas públicas")
    .addOption(comValores(new Option("--live <bool>", "true | false; durante lives (422 feature_unavailable sem suporte no servidor)"), BOOLEANOS))
    .addOption(comValores(new Option("--require-follow <bool>", "true | false; entrega só para seguidores"), BOOLEANOS))
    .option("--non-follower-text <texto>", "resposta para quem não segue")
    .option("--clear-non-follower-text", "remove o texto para quem não segue")
    .addOption(comValores(new Option("--next-post <bool>", "true | false; aguarda o próximo post"), BOOLEANOS))
    .option("--dm-button-title <texto>", "título do botão (20 caracteres)")
    .option("--delivery-text <texto>", "texto entregue após toque (1000 bytes)")
    .option("--delivery-media <url>", "imagem HTTPS pública entregue após toque");
  inputFileOptions(createRule, "objeto JSON da regra")
    .option("--json <objeto>", "objeto JSON inline")
    .option("--stdin", "lê objeto JSON do stdin")
    .option("--inactive", "cria a regra desligada")
    .action(async (channelAccountId: string, opts, cmd: Command) => {
      const { client, format } = context(cmd);
      const params = commentPayload(jsonSource(opts, format), {
        ...ruleExtensions(opts),
        ...(opts.dmText !== undefined ? { dm_text: opts.dmText } : {}),
        ...(opts.keyword !== undefined ? { keyword: opts.keyword } : {}),
        ...(opts.replyText !== undefined ? { reply_text: opts.replyText } : {}),
        ...(opts.mediaId !== undefined ? { media_id: opts.mediaId } : {}),
        ...(opts.inactive ? { is_active: false } : {}),
      });
      const hasReply = Boolean(params.reply_text) || (Array.isArray(params.reply_variations) && params.reply_variations.length > 0);
      if (!params.dm_text && !hasReply) throw new Error("Informe --dm-text ou uma resposta pública (--reply-text ou --reply-variations), ou os mesmos campos na fonte JSON.");
      const data = await client.channelAccounts.createCommentRule(channelAccountId, params as CreateCommentRuleParams);
      if (format === "json") return printJson(data);
      printLine("Regra de comentário criada.");
      if (data.notice) printLine(data.notice);
      printDetail(data as Record<string, unknown>);
    });

  const updateRule = rules
    .command("update <channel_account_id> <rule_id>")
    .description("Altera uma Regra de comentário (só os campos informados; desative com --active false)")
    .option("--dm-text <texto>", "direct enviado a quem comentou")
    .option("--clear-dm-text", "tira o direct: a regra só responde em público")
    .option("--keyword <palavra>", "palavra-chave")
    .option("--clear-keyword", "vale para qualquer comentário")
    .addOption(matchModeOption())
    .option("--reply-text <texto>", "resposta pública ao comentário")
    .option("--clear-reply-text", "remove a resposta pública")
    .option("--media-id <id>", "id numérico do post")
    .option("--clear-media-id", "vale para todos os posts")
    .option("--keywords <json>", "lista JSON de expressões; [] limpa")
    .option("--excluded-keywords <json>", "lista JSON de exclusões; [] limpa")
    .option("--reply-variations <json>", "lista JSON de respostas públicas; [] limpa")
    .addOption(comValores(new Option("--live <bool>", "true | false; durante lives (422 feature_unavailable sem suporte no servidor)"), BOOLEANOS))
    .addOption(comValores(new Option("--require-follow <bool>", "true | false; entrega só para seguidores"), BOOLEANOS))
    .option("--non-follower-text <texto>", "resposta para quem não segue")
    .option("--clear-non-follower-text", "remove o texto para quem não segue")
    .addOption(comValores(new Option("--next-post <bool>", "true | false"), BOOLEANOS))
    .addOption(comValores(new Option("--active <bool>", "true | false"), BOOLEANOS))
    .option("--dm-button-title <texto>", "título do botão (20 caracteres)")
    .option("--clear-dm-button-title", "remove o botão")
    .option("--delivery-text <texto>", "texto entregue após toque")
    .option("--clear-delivery-text", "remove o texto de entrega")
    .option("--delivery-media <url>", "imagem HTTPS pública")
    .option("--clear-delivery-media", "remove a imagem de entrega");
  inputFileOptions(updateRule, "patch JSON da regra")
    .option("--json <objeto>", "patch JSON inline")
    .option("--stdin", "lê patch JSON do stdin")
    .action(async (channelAccountId: string, ruleId: string, opts, cmd: Command) => {
      const { client, format } = context(cmd);
      const keyword = nullable(opts.keyword, opts.clearKeyword, "keyword");
      const dmText = nullable(opts.dmText, opts.clearDmText, "dm-text");
      const replyText = nullable(opts.replyText, opts.clearReplyText, "reply-text");
      const mediaId = nullable(opts.mediaId, opts.clearMediaId, "media-id");
      const active = toBool(opts.active, "active");
      const params = commentPayload(jsonSource(opts, format), {
        ...ruleExtensions(opts),
        ...(dmText !== undefined ? { dm_text: dmText } : {}),
        ...(keyword !== undefined ? { keyword } : {}),
        ...(replyText !== undefined ? { reply_text: replyText } : {}),
        ...(mediaId !== undefined ? { media_id: mediaId } : {}),
        ...(active !== undefined ? { is_active: active } : {}),
      });
      if (Object.keys(params).length === 0) {
        throw new Error("Informe ao menos um campo para alterar.");
      }
      const data = await client.channelAccounts.updateCommentRule(channelAccountId, ruleId, params);
      if (format === "json") return printJson(data);
      printLine("Regra de comentário atualizada.");
      if (data.notice) printLine(data.notice);
      printDetail(data as Record<string, unknown>);
    });

  rules
    .command("delete <channel_account_id> <rule_id>")
    .description("Exclui uma Regra de comentário")
    .option(YES_FLAG, YES_HELP)
    .action(async (channelAccountId: string, ruleId: string, opts: { yes?: boolean }, cmd: Command) => {
      const { client, format } = context(cmd);
      await confirmDestructive(`Isto exclui a Regra de comentário ${ruleId}.`, opts.yes);
      const data = await client.channelAccounts.deleteCommentRule(channelAccountId, ruleId);
      if (format === "json") return printJson(data);
      printLine("Regra de comentário excluída.");
      printDetail({ ...data });
    });

  rules.command("metrics <channel_account_id> <rule_id>")
    .description("Resultados por período e post (comment-rules:read)")
    .requiredOption("--from <iso>", "início ISO 8601 com fuso")
    .requiredOption("--to <iso>", "fim ISO 8601 com fuso; posterior ao início")
    .action(async (id: string, ruleId: string, opts, cmd: Command) => {
      const { client, format } = context(cmd);
      const data = await client.channelAccounts.getCommentRuleMetrics(id, ruleId, { from: opts.from, to: opts.to });
      if (format === "json") return printJson(data);
      printDetail(data as unknown as Record<string, unknown>);
    });

  const messageRules = accounts.command("message-rules").description("Regras de mensagem do Instagram (message-rules:read/write)");
  messageRules.command("list <channel_account_id>")
    .description("Lista Regras de mensagem (paginação offset)")
    .option("--page <n>", "página").option("--per-page <n>", "itens por página")
    .action(async (id: string, opts, cmd: Command) => {
      const { client, format } = context(cmd);
      const res = await client.channelAccounts.listMessageRules(id, { page: toInt(opts.page), per_page: toInt(opts.perPage) });
      if (format === "json") return printJson(res);
      printTable(res.data.map(rule => ({ ...rule })), [{ header: "ID", key: "id", max: 36 }, { header: "NOME", key: "name" },
        { header: "GATILHO", key: "trigger" }, { header: "PRIORIDADE", key: "priority" }, { header: "ATIVA", key: "is_active" }]);
      printOffsetFooter(res.meta);
    });
  messageRules.command("qr <channel_account_id> <rule_id>")
    .description("Baixa o QR do link ig.me da Regra (message-rules:read)")
    .requiredOption("--out <arquivo>", "arquivo de destino")
    .addOption(new Option("--format <formato>", "formato do QR").choices(["png", "svg"]).default("png"))
    .action(async (id: string, ruleId: string, opts, cmd: Command) => {
      const { client, format } = context(cmd);
      const bytes = await client.channelAccounts.getMessageRuleQr(id, ruleId, { format: opts.format });
      writeFileSync(opts.out, Buffer.from(bytes));
      if (format === "json") return printJson({ out: opts.out, format: opts.format, bytes: bytes.byteLength });
      printLine(`QR salvo em ${opts.out}.`);
    });
  for (const operation of ["get", "create", "update", "delete"] as const) {
    const command = messageRules.command(`${operation} <channel_account_id>${operation === "create" ? "" : " <rule_id>"}`)
      .description({ get: "Detalha a Regra", create: "Cria a Regra por JSON", update: "Altera campos por patch JSON", delete: "Exclui a Regra" }[operation]);
    if (operation === "create" || operation === "update") inputFileOptions(command, "objeto JSON")
      .option("--json <objeto>", "objeto JSON inline")
      .option("--stdin", "lê objeto JSON do stdin")
      .addOption(comValores(new Option("--require-follow <bool>", "true | false"), BOOLEANOS))
      .option("--non-follower-text <texto>", "resposta para quem não segue")
      .option("--clear-non-follower-text", "remove a resposta para quem não segue");
    if (operation === "delete") command.option(YES_FLAG, YES_HELP);
    command.action(async (...args: unknown[]) => {
      const id = args[0] as string;
      const ruleId = operation === "create" ? undefined : args[1] as string;
      const opts = args[args.length - 2] as Parameters<typeof jsonSource>[0] & Parameters<typeof messagePayload>[1] & { yes?: boolean };
      const { client, format } = context(args[args.length - 1] as Command);
      if (operation === "delete") await confirmDestructive(`Isto exclui a Regra de mensagem ${ruleId}.`, opts.yes);
      const data = operation === "get" ? await client.channelAccounts.getMessageRule(id, ruleId!)
        : operation === "delete" ? await client.channelAccounts.deleteMessageRule(id, ruleId!)
        : operation === "create" ? await client.channelAccounts.createMessageRule(id, messagePayload(jsonSource(opts, format), opts) as unknown as CreateMessageRuleParams)
        : await client.channelAccounts.updateMessageRule(id, ruleId!, messagePayload(jsonSource(opts, format), opts) as UpdateMessageRuleParams);
      if (format === "json") return printJson(data);
      printDetail(data as unknown as Record<string, unknown>);
    });
  }

  const profile = accounts.command("messenger-profile")
    .description("Perguntas e menu do Instagram (sem sandbox)");
  for (const operation of ["get", "update", "delete", "sync"] as const) {
    const command = profile.command(operation)
      .description({ get: "Lê o espelho salvo", update: "Salva/aplica o patch (ausente preserva; null remove)",
        delete: "Remove perguntas e menu", sync: "Verifica/reaplica a configuração salva" }[operation])
      .requiredOption("--channel-account-id <id>", "UUID da Conta do Instagram");
    if (operation === "update") inputFileOptions(command, "arquivo JSON com o patch")
      .option("--stdin", "lê o patch JSON do stdin")
      .option("--json <patch>", "patch JSON inline");
    if (operation === "delete") command.option(YES_FLAG, YES_HELP);
    command.action(async (opts, cmd: Command) => {
      const { client, format } = context(cmd);
      const id = opts.channelAccountId;
      if (operation === "delete") await confirmDestructive("Isto remove as perguntas e o menu do Instagram.", opts.yes);
      const data = operation === "get" ? await client.channelAccounts.getMessengerProfile(id)
        : operation === "update" ? await client.channelAccounts.updateMessengerProfile(id, jsonObject(jsonSource(opts, format)) as UpdateMessengerProfileParams)
        : operation === "delete" ? await client.channelAccounts.deleteMessengerProfile(id)
        : await client.channelAccounts.syncMessengerProfile(id);
      if (format === "json") return printJson(data);
      printDetail(data as unknown as Record<string, unknown>);
    });
  }

}
