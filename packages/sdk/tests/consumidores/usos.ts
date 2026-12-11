// Usos típicos do @botozap/sdk, escritos como um projeto consumidor escreve.
// O `scripts/consumidores-sdk.sh` copia este arquivo para cada consumidor
// (ESM e CJS; nodenext, node16 e bundler) e o compila com o TypeScript mínimo
// da política e com o atual, contra o tarball empacotado. Só compila: nada roda
// e nada chama a API.
//
// Use só o que o COMPATIBILITY.md promete: nada de `@internal`, de caminho em
// `dist/` nem de `new Recurso(client)`. E não trave com `@ts-expect-error` o que
// uma minor pode abrir, como uma entrada que passa a aceitar mais.
import {
  AI_OPERATIONS,
  BotoZap,
  BotoZapError,
  Messages,
  PLAN_ERROR_CODES,
  WEBHOOK_CATEGORIES,
  isNotConnected,
  isPlanError,
  type AiOperation,
  type BotoZapEvent,
  type BotoZapOptions,
  type Contact,
  type Conversation,
  type CursorList,
  type EventList,
  type Me,
  type Message,
  type MessageStatus,
  type OffsetList,
  type SendOptions,
  type SendResult,
  type Template,
  type Webhook,
  type WebhookCategory,
} from "@botozap/sdk";

// Cliente: chave, token renovado a cada requisição, URL base e fetch próprio.
export const comChave = new BotoZap({ apiKey: "bz_sandbox_consumidor" });
export const comToken = new BotoZap({ accessToken: async () => "token-atual" });
const opcoes: BotoZapOptions = {
  apiKey: "bz_sandbox_consumidor",
  baseUrl: "https://botozap.com.br/api/v1",
  fetch: (input, init) => fetch(input, init),
};
export const configurado = new BotoZap(opcoes);

// Envio com uma chave de idempotência por intenção e o recibo direto (sem `{ data }`).
export async function avisarPedidoPronto(boto: BotoZap, pedidoId: string): Promise<string | null> {
  const chave = (intencao: string): SendOptions => ({ idempotencyKey: `${intencao}-${pedidoId}` });
  const recibo: SendResult = await boto.messages.send(
    { to: "+5500000000001", text: "Seu pedido está pronto." },
    chave("pedido-pronto"),
  );
  await boto.messages.sendTemplate(
    { to: "+5500000000001", template: { name: "boas_vindas", language: { code: "pt_BR" } } },
    chave("boas-vindas"),
  );
  await boto.messages.sendMedia(
    { to: "+5500000000001", type: "image", link: "https://exemplo.com/pedido.jpg", caption: "Seu pedido" },
    chave("foto-do-pedido"),
  );
  const resposta = await boto.conversations.reply("conversa", { text: "Já separamos." }, chave("resposta"));
  if (resposta.channel === "instagram") return resposta.external_id ?? null;
  return recibo.external_id ?? recibo.wamid;
}

// Lista por cursor: `{ data, paging }`, avançando por `paging.next`.
export async function todosOsContatos(boto: BotoZap): Promise<Contact[]> {
  const contatos: Contact[] = [];
  let page: CursorList<Contact> = await boto.contacts.list({ limit: 100 });
  contatos.push(...page.data);
  while (page.paging.next !== null) {
    page = await boto.contacts.list({ limit: 100, after: page.paging.next });
    contatos.push(...page.data);
  }
  return contatos;
}

// Lista por página: `{ data, meta }`.
export async function templatesDaPagina(boto: BotoZap, page: number): Promise<{ data: Template[]; total: number }> {
  const { data, meta }: OffsetList<Template> = await boto.templates.list({ page, per_page: 20 });
  return { data, total: meta.total_count };
}

export async function conversaEMensagens(boto: BotoZap, id: string): Promise<[Conversation, Message[]]> {
  const conversa = await boto.conversations.get(id);
  const { data } = await boto.messages.list({ conversation_id: id, sort: "event_at", limit: 50 });
  return [conversa, data];
}

// Eventos: ordem crescente pelo cursor, deduplicação por `id` e cancelamento.
// Guarde o cursor depois de processar a página; numa queda, releia a partir dele.
export async function lerEventos(
  boto: BotoZap,
  cursor: string,
  vistos: Set<string>,
): Promise<{ cursor: string; haMais: boolean; descricoes: string[] }> {
  const page: EventList = await boto.events.list({
    after: cursor,
    limit: 100,
    signal: AbortSignal.timeout(10_000),
  });
  const descricoes: string[] = [];
  for (const evento of page.data) {
    if (vistos.has(evento.id)) continue;
    vistos.add(evento.id);
    descricoes.push(descrever(evento));
  }
  return { cursor: page.paging.cursor, haMais: page.paging.has_more, descricoes };
}

function descrever(evento: BotoZapEvent): string {
  switch (evento.type) {
    case "whatsapp.message.received":
      return `mensagem ${evento.external_id ?? evento.id}`;
    default:
      return `${evento.type} em ${evento.occurred_at}`;
  }
}

// Enum aberto na resposta: o valor que a API acrescentar cai no `default`.
export function rotuloDoStatus(status: SendResult["status"]): string {
  switch (status) {
    case "sent":
      return "Enviada";
    case "delivered":
      return "Entregue";
    case "read":
      return "Lida";
    case "failed":
      return "Falhou";
    default:
      return status;
  }
}
export const statusConhecido: MessageStatus = "delivered";

// Erros: ramificar por `code`, nunca pela mensagem. A chave sai da intenção e
// vai em toda tentativa: sem ela, um erro ambíguo (rede, prazo) pode esconder
// uma mensagem que já saiu, e repetir duplica.
export async function enviarComTratamento(boto: BotoZap, pedidoId: string): Promise<string> {
  try {
    const recibo = await boto.messages.send(
      { to: "+5500000000002", text: "Olá" },
      { idempotencyKey: `saudacao-${pedidoId}` },
    );
    return recibo.status;
  } catch (err) {
    if (isPlanError(err)) return `plano: ${err.code}`;
    if (isNotConnected(err)) return "reconecte o número";
    if (!(err instanceof BotoZapError)) throw err;
    return explicar(err);
  }
}

function explicar(err: BotoZapError): string {
  switch (err.code) {
    case "network_error":
    case "timeout":
      return "repita com a mesma chave e o mesmo corpo: se a primeira saiu, a API devolve o recibo dela";
    case "idempotency_pending":
      return "a primeira tentativa pode ter saído: confira o histórico antes de repetir";
    case "aborted":
      return "cancelado";
  }
  if (err.status === 429) return `aguarde ${err.headers?.["retry-after"] ?? "um pouco"}`;
  // O `outcome` decide se repetir é seguro, também no `meta_error`: só
  // `rejected` é recusa. Com `unknown` (o 502 em que a Meta falhou ou não
  // respondeu) ou `accepted`, a mensagem pode ter saído. No envio, todo erro
  // em que a API respondeu traz `outcome`: sem ele, é o valor que o SDK não
  // conhece, e vale como `unknown`.
  if (err.outcome === "rejected") {
    if (err.code === "meta_error") return `a Meta recusou (${err.metaCode ?? "sem código"})`;
    if (err.retry === "after_correction") return "corrija e repita";
  } else if (err.outcome !== undefined || err.status > 0) {
    return "confira se a mensagem saiu antes de repetir";
  }
  return `${err.status} ${err.code}: ${err.message}`;
}
export const codigosDePlano: readonly string[] = PLAN_ERROR_CODES;

// As classes de recurso servem para tipar e para `instanceof`.
export function servicoDeEnvio(messages: Messages): Messages {
  return messages;
}
export const ehMessages: boolean = comChave.messages instanceof Messages;

// `client.request`: o corpo volta como a API mandou, aqui com o envelope `{ data }`.
export function conversaCrua(boto: BotoZap, id: string): Promise<{ data: Conversation }> {
  return boto.request<{ data: Conversation }>("GET", `/conversations/${id}`, {
    signal: AbortSignal.timeout(5_000),
  });
}

// Webhooks, escopos da chave e o catálogo de operações de IA.
export const categorias: readonly WebhookCategory[] = WEBHOOK_CATEGORIES;
export function criarWebhook(boto: BotoZap): Promise<Webhook> {
  return boto.webhooks.create({ url: "https://exemplo.com/webhook", events: ["messages", "statuses"] });
}
export async function escopos(boto: BotoZap): Promise<Me["scopes"]> {
  return (await boto.me.get()).scopes;
}
export const leiturasDeIa: AiOperation[] = AI_OPERATIONS.filter((op) => op.method === "GET");
export async function totalDeAgentes(boto: BotoZap, customerId: string): Promise<number> {
  return (await boto.ai.agents.list({ customer_id: customerId, page: 1 })).meta.total_count;
}

// Biblioteca que repassa o que o SDK devolve sem anotar o tipo. Os consumidores
// que emitem `.d.ts` (esm-nodenext e cjs-node16) só compilam se todo tipo
// inferido tiver nome exportado pelo SDK.
export const listarConversas = (boto: BotoZap) => boto.conversations.list({ limit: 20 });
export const buscarAgente = (boto: BotoZap, customerId: string, id: string) =>
  boto.ai.agents.get({ customer_id: customerId, id });
export const recursos = (boto: BotoZap) => ({ mensagens: boto.messages, ia: boto.ai, eventos: boto.events });
