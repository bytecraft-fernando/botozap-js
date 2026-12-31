# @botozap/sdk

SDK oficial da [BotoZap](https://botozap.com.br) para Node.js. Envie mensagens e gerencie clientes na WhatsApp Cloud API oficial, em modelo multi-tenant.

O core da plataforma é fechado. Este cliente é a camada pública sobre a API HTTP: um envelope fino, tipado, sem dependências de runtime.

## Status: estável

- O pacote segue a
  [política de compatibilidade](https://github.com/bytecraft-fernando/botozap-js/blob/main/COMPATIBILITY.md):
  dentro da `1.x`, quem segue o contrato atualiza sem quebrar. Ela lista o que ainda está em prévia
  e a exceção da correção de tipo.
- A [API REST](https://botozap.com.br/docs) é a interface oficial e estável —
  se algo faltar ou quebrar no SDK, o fallback é sempre chamar
  `https://botozap.com.br/api/v1` direto (o SDK é um envelope fino sobre ela).
- Bugs e pedidos: [issues do monorepo](https://github.com/bytecraft-fernando/botozap-js/issues).
  Nunca inclua sua chave de API no relato.

## Sandbox

Uma chave de ambiente **sandbox** (`bz_sandbox_...`, criada em `/chaves`) testa o
fluxo completo sem credencial Meta, sem número real e sem custo: `POST /messages`
responde `201` com `sandbox: true` e `wamid.sandbox.<...>`, e os eventos
simulados percorrem o pipeline real (webhook assinado com retry). Números
mágicos: `+5500000000001` (sent→delivered→read, janela de 24h sempre aberta),
`+5500000000002` (falha `131026`), `+5500000000003` (delivered + resposta
inbound que abre a janela real, no máximo uma a cada 5 minutos).

A chave sandbox só vê os dados do sandbox, e usa:

- mensagens: os envios, `messages.list`, `messages.get`, `media.get` e
  `events.list`;
- conversas: `conversations.list`, `get`, `update`, `markRead`, `reply` e as
  atribuições, as ferramentas do inbox (`inbox.get` e `inbox.mutate`) e a lista
  de contatos (`contacts.list`);
- templates: `templates.list`, `get`, `create` e `update` (marcar os botões de
  saída vale; editar o conteúdo responde `422 sandbox_not_supported`);
- números e Contas de canal: `phoneNumbers.list`, `phoneNumbers.get`,
  `channelAccounts.list` e `channelAccounts.get`, que só acham os do sandbox;
- Regras de comentário e de mensagem do Instagram;
- CRM: `opportunities`, `demands`, `radar.list` e `radar.stageRules`;
- `me.get`.

O resto responde `403 sandbox_forbidden`. Com a chave de produção, o número do
sandbox não aparece: `phoneNumbers.get`, `update`, `delete`, `health`, as
configurações do número, as conversas antigas e a reinscrição respondem
`404 not_found`, como a um número que não existe.

## Garantias de entrega (leia antes de ir a produção)

Espelha [a documentação de confiabilidade](https://botozap.com.br/docs):

- **Webhooks são at-least-once**: duplicatas raras acontecem — deduplique pelo
  header `X-Idempotency-Key` do evento recebido.
- **Sem ordem global**: ordene pelo timestamp do evento, não pela chegada.
- **Envio não é exactly-once**: num erro ambíguo (ex.: timeout depois do envio
  aceito pela Meta), o SDK lança `BotoZapError` mas a mensagem PODE ter saído.
  Em produção, persista sua própria chave de idempotência → `wamid` antes de
  reenviar. Transmissões (broadcasts) são at-least-once por natureza.

## Instalação

```bash
pnpm add @botozap/sdk
```

Requer Node 22.12 ou superior.

## Início rápido

```ts
import { BotoZap } from "@botozap/sdk";

const boto = new BotoZap({ apiKey: process.env.BOTOZAP_KEY! });

const result = await boto.messages.send({
  to: "+5531988887777",
  text: "Seu pão tá saindo do forno",
});

console.log(result.wamid, result.status);
```

No Instagram o recibo traz `wamid: null`, `channel: "instagram"` e o `mid` da
Meta em `external_id`. Para correlacionar envios de qualquer canal, use
`result.external_id ?? result.wamid`.

A conta é derivada da chave de API. Você nunca passa um id de conta: o isolamento multi-tenant é garantido no servidor.

## Primeiro envio pelo seu número

O exemplo acima manda texto para um contato que escreveu para o seu número nas últimas 24 horas.
O caminho inteiro, do número conectado à mensagem entregue, está no guia
[Primeiro envio pela API](https://botozap.com.br/docs/quickstart/negocio?utm_source=github&utm_medium=referral&utm_campaign=guia-primeiro-envio-api-r1&utm_content=readme-sdk):
chave de produção, envio por template para quem não escreveu e os erros mais comuns do primeiro
envio. Funciona no plano Free.

## Mensagens

```ts
// Texto
await boto.messages.send({ to: "+5531988887777", text: "Olá!" });

// Template aprovado
await boto.messages.sendTemplate({
  to: "+5531988887777",
  template: { name: "boas_vindas", language: { code: "pt_BR" } },
});

// Mídia por link (image, video, audio ou document)
await boto.messages.sendMedia({
  to: "+5531988887777",
  type: "image",
  link: "https://cdn.exemplo.com/pedido.jpg",
  caption: "Seu pedido ficou pronto",
});

// De um número específico (obrigatório se a conta tem mais de um)
await boto.messages.send({
  to: "+5531988887777",
  text: "Olá!",
  // Aceita o phone_number_id Meta ou o UUID interno retornado pelo SDK.
  from: "uuid-ou-phone_number_id",
});

// Responder sem combinar manualmente Contato e origem: no WhatsApp sai pelo
// Número da Conversa; no Instagram, pela Conta de canal (channel_account.id).
await boto.conversations.reply("uuid-da-conversa", {
  text: "Resposta do agente",
});

// Botões de resposta, lista ou botão de link (objeto interactive da Cloud API)
await boto.messages.sendInteractive({
  to: "+5531988887777",
  interactive: {
    type: "button",
    body: { text: "Confirma o horário?" },
    action: {
      buttons: [
        { type: "reply", reply: { id: "sim", title: "Sim" } },
        { type: "reply", reply: { id: "nao", title: "Não" } },
      ],
    },
  },
});

// Localização
await boto.messages.sendLocation({
  to: "+5531988887777",
  latitude: -3.119,
  longitude: -60.0217,
  name: "Loja Centro",
});

// Reação a uma mensagem RECEBIDA (UUID interno ou wamid, até 30 dias); "" retira
const r = await boto.messages.sendReaction({
  to: "+5531988887777",
  message_id: "wamid.HBgM...",
  emoji: "👍",
});
r.reaction?.action; // "react" | "unreact"

// Instagram: o mesmo endpoint, com o IGSID do contato em `to`. `from` aceita o
// id da conta na Meta ou o UUID da Conta de canal (channelAccounts.list).
const ig = await boto.messages.send({
  to: "17841400000000123",
  text: "Tenho estes horários no sábado:",
  // Opções de resposta: só Instagram, só com texto, até 13 (título ≤ 20).
  quick_replies: [
    { title: "9h", payload: "sabado_09" },
    { title: "10h30", payload: "sabado_1030" },
  ],
});
ig.wamid; // null
ig.external_id; // "aWdEZ...mlk" (mid)

// Listar na ordem real das mensagens (histórico importado incluído)
const page = await boto.messages.list({ sort: "event_at", limit: 50 });
page.data[0]?.source; // "api" | "app" | "history" | "broadcast"
```

Interactive, localização e reação são mensagens livres: exigem a janela de 24h
aberta. A API valida o `interactive` (limites da Cloud API) e recusa com `422
invalid_request`; reação recusa com `invalid_reaction`, `missing_reaction_target`,
`reaction_target_not_found`, `reaction_target_invalid` ou `reaction_target_expired`.
O cursor de `messages.list` vale só para o `sort` que o gerou.

`quick_replies` só existe no Instagram e só com texto, dentro da janela de 24h:
no WhatsApp a API recusa com `channel_not_supported`; acima de 13 opções,
`too_many_quick_replies`; título acima de 20 caracteres,
`quick_reply_title_too_long`; fora da janela, `quick_replies_window_closed`.
No Instagram não existe `caption` em mídia (`unsupported_caption`).

### Botões e cards no Instagram

```ts
await boto.messages.sendInteractive({
  to: "17841400000000123", from: contaInstagramId,
  interactive: { type: "button", body: { text: "Como posso ajudar?" }, action: { buttons: [
    { type: "web_url", title: "Ver loja", url: "https://exemplo.com" },
    { type: "postback", title: "Horários", payload: "horarios" },
  ] } },
}, { idempotencyKey: chaveDaIntencao });
await boto.messages.sendInteractive({
  to: "17841400000000123", from: contaInstagramId,
  interactive: { type: "generic", elements: [{
    title: "Produto", subtitle: "Disponível na loja",
    image_url: "https://exemplo.com/foto.jpg",
    default_action: { type: "web_url", url: "https://exemplo.com/produto" },
    buttons: [{ type: "postback", title: "Quero saber mais", payload: "produto" }],
  }] },
});
```

`button` aceita 1–3 botões e texto até 640 caracteres; `generic` aceita 1–10
cards com título (até 80 caracteres) e ao menos uma propriedade adicional.
Subtítulo: até 80 caracteres; até 3 botões por card. Botões usam título de até
20 caracteres e postback de até 1000 caracteres; links são HTTPS. A API valida
os limites (`422`). `tag: "human_agent"` é opcional e depende da flag e da
janela autorizada pela API. O recibo traz `wamid: null`, `external_id`,
`channel: "instagram"` e `type: "interactive"`. Os formatos WhatsApp
`button` com `reply`, `list` e `cta_url` continuam disponíveis.

## Contas de canal e Regras de comentário

```ts
// Números do WhatsApp e Contas do Instagram lado a lado
const { data: contas } = await boto.channelAccounts.list({ channel: "instagram" });
const conta = await boto.channelAccounts.get(contas[0]!.id); // UUID ou id na Meta
// Saúde da conexão do Instagram (o token nunca é exposto)
conta.instagram?.token_status; // "ok" | "expiring" | "expired" | "invalid" | "revoked" | "unknown"

// Conversas de uma origem específica
await boto.conversations.list({ channel: "instagram", channel_account_id: conta.id });

// Regras de comentário (comment-rules:read / comment-rules:write)
const regra = await boto.channelAccounts.createCommentRule(conta.id, {
  keyword: "preço",
  dm_text: "Oi! Te mandei os valores por aqui.",
  reply_text: "Te chamei no direct!",
});
await boto.channelAccounts.listCommentRules(conta.id);
await boto.channelAccounts.updateCommentRule(conta.id, regra.id, { is_active: false });
```

`keyword` vazia vale para qualquer comentário e `media_id` vazio para todos os
posts. Criar ou ativar exige plano com Regras de comentário (`422
plan_restricted`); a mesma palavra-chave no mesmo alvo é `409 duplicate_rule`.
`deleteCommentRule(conta.id, regra.id)` exclui e retorna `{ id, deleted: true }`.
`keywords` (até 20 expressões), `excluded_keywords` (até 20 exclusões),
`reply_variations` (até 10 respostas públicas) e `next_post` estão disponíveis
na criação, leitura e atualização. `keywords` prevalece sobre `keyword`, e
`reply_variations` sobre `reply_text`; `[]` limpa a lista. `next_post: true`
aguarda o próximo post e não deve ser combinado com `media_id` explícito.

Com `token_status` `expired`, `invalid` ou `revoked`, os envios pela conta
falham até reconectá-la em Canais. Mensagens editadas (no Instagram e no
WhatsApp) trazem o conteúdo atualizado com `content.edited` (`{ count, at }`), e
`messages.get` traz em `versions` o que a mensagem dizia antes de cada edição; as
apagadas trazem `revoked_at`. Os Eventos `instagram.message.edited` e
`instagram.message.revoked` (e, no WhatsApp, `whatsapp.message.contact_edited` e
`whatsapp.message.contact_revoked`) chegam pelo webhook e por `events.list`.

### Perguntas e menu do Instagram

```ts
const perfil = await boto.channelAccounts.getMessengerProfile(conta.id);
await boto.channelAccounts.updateMessengerProfile(conta.id, {
  ice_breakers: [{ question: "Quais os horários?", payload: "horarios" }],
  persistent_menu: [{ type: "web_url", title: "Ver loja", url: "https://exemplo.com" }],
});
await boto.channelAccounts.updateMessengerProfile(conta.id, { ice_breakers: null });
await boto.channelAccounts.syncMessengerProfile(conta.id);
await boto.channelAccounts.deleteMessengerProfile(conta.id);
```

GET usa `messenger-profile:read`; PATCH, DELETE e sync usam
`messenger-profile:write`. Sem sandbox. PATCH preserva seções ausentes;
`null` ou `[]` remove a seção. Até 4 perguntas e 5 itens de menu (`postback`
ou `web_url`). Perguntas: 80 caracteres; títulos: 20; payloads: 1000; URLs
http/https: 2000. Os quatro métodos retornam o snapshot com
`channel_account_id`, `config`, `revision`, `sync_status`, `synced_at`,
`last_error_code` e `updated_at`. GET lê o espelho salvo; sync verifica/reaplica
explicitamente o desejado. Falhas de aplicação conservam a configuração para
retry; `profile_busy` e `profile_sync_unconfirmed` pedem reconciliar após um
minuto. Sync sem configuração salva retorna `profile_not_configured`.
Perguntas e menu são do plano pago e do teste: no Free, salvar conteúdo
(PATCH) ou reaplicar uma configuração com conteúdo (sync) responde
`403 plan_restricted`; remover seções e DELETE seguem livres.

## Clientes e templates

```ts
const { data: customers, meta } = await boto.customers.list({ per_page: 20 });
const customer = await boto.customers.get("uuid-do-cliente");

const { data: templates } = await boto.templates.list();
```

## Mídia

Para enviar por link, use `messages.sendMedia`. O SDK só envia o contrato ao
endpoint canônico; não baixa o arquivo no processo do cliente:

```ts
await boto.messages.sendMedia({
  to: "+5531988887777",
  type: "document",
  link: "https://cdn.exemplo.com/fatura.pdf",
  caption: "Fatura de agosto",
  filename: "fatura-agosto.pdf",
});
```

Um arquivo pronto da biblioteca do agente (`ai.files.list`) sai por `file_id` no lugar do `link`
(foto, vídeo e PDF; um dos dois). A legenda da biblioteca não entra sozinha:

```ts
await boto.messages.sendMedia({ to: "5511999999999", type: "image", file_id: arquivo.id, caption: "Ouro 18k" });
```

`caption` é aceito em `image`, `video` e `document`; `audio` aceita apenas o
link; `filename` é exclusivo de `document`.

Para fazer ingest de um arquivo, a BotoZap baixa da URL com guard SSRF e envia
à Cloud API:

```ts
const up = await boto.media.upload({
  source: "https://exemplo.com/foto.png",
  phone_number_id,
});
// up.target.media_id → usável no envio
```

Para uma mídia **recebida**, busque metadados e a URL de download pelo `media_id`
da Cloud API. A mídia é espelhada de forma assíncrona: se ainda não terminou, o
método lança `BotoZapError` com `code: "media_not_ready"` (202) e você retenta,
respeitando o `Retry-After`:

```ts
try {
  const media = await boto.media.get(mediaId);
  // media.download_url é uma URL assinada e efêmera — baixe direto (GET).
} catch (err) {
  if (err instanceof BotoZapError && err.code === "media_not_ready") {
    const wait = Number(err.headers?.["retry-after"] ?? 5);
    // aguarde `wait` segundos e tente de novo
  }
}
```

## Retornos e paginação

O SDK **desempacota o envelope `{ data }`** da API pra você:

- **Item** (`get`, `create`, `update`, `send` de broadcast…): devolve a entidade
  direto — `boto.customers.get(id)` resolve para `Customer`, não `{ data: Customer }`.
- **Lista**: devolve o objeto com os itens **e** a paginação — `{ data, paging }`
  (cursor) ou `{ data, meta }` (offset/página). Nunca só o array.
- **`messages.send` / `sendTemplate`**: essa rota responde o objeto direto (sem
  envelope), então você recebe `SendResult` cru.
- **`delete`**: responde `204` — retorno `void`.

Dois modelos de paginação, conforme a coleção:

```ts
// Cursor (contacts, conversations, webhooks, apiLogs, webhookDeliveries,
// broadcasts.listRecipients): params { limit, after, before }.
let page = await boto.contacts.list({ limit: 50 });
if (page.paging.next) {
  page = await boto.contacts.list({ limit: 50, after: page.paging.next });
}

// Offset/página (customers, templates, broadcasts, phoneNumbers,
// channelAccounts, users, conversations.listAssignments): params { page, per_page }.
const { data, meta } = await boto.templates.list({ page: 2, per_page: 20 });
console.log(meta.total_count, meta.total_pages);
```

Campo de enum da resposta (`status`, `channel`, `provider`…) aceita valor novo
além dos conhecidos: a API pode acrescentar um sem esperar versão do SDK. O tipo
com nome (`ConsentState`) é a lista conhecida, e o campo da resposta é
`ConsentState | (string & {})`; trate o caso desconhecido num `default`. O
enum de números segue a mesma regra: a janela das conversas antigas é
`HistoryImportWindowDays | (number & {})`. Na entrada vale só a lista conhecida.

## Tratamento de erro

Respostas fora de 2xx viram `BotoZapError`, com o `code` e a `message` do envelope da API.

```ts
import { BotoZap, BotoZapError } from "@botozap/sdk";

try {
  await boto.messages.send({ to: "+5531988887777", text: "Olá!" });
} catch (err) {
  if (err instanceof BotoZapError) {
    console.error(err.code, err.status, err.message);
  }
}
```

Toda falha de uma chamada sai como `BotoZapError`, inclusive as que não tiveram
resposta HTTP, com `status` 0: `network_error` (falha de rede, também no meio da
leitura da resposta), `timeout` (o `signal` que você passou venceu o prazo,
como `AbortSignal.timeout(5000)`; pode repetir), `aborted` (o `signal` foi
cancelado por outro motivo; não repita),
`access_token_error` (o provider de `accessToken` falhou), `invalid_request`
(parâmetro que o SDK recusa antes de chamar a API, como `sendMedia` sem `link`
nem `file_id`) e `malformed_response` (resposta fora do formato que o método
espera). Ramifique pelo `code`, nunca pela `message`. Opção inválida no
construtor, como uma `baseUrl` que não é URL http(s), lança `Error` comum na
criação do cliente.

Três falhas que não são resposta da API saem com `status` diferente de 0:

- a credencial malformada: a chave ou o token com espaço ou com vírgula, e o
  token vazio que o provider de `accessToken` devolve, passam pelo construtor, e
  a chamada falha sem ir à API, com `invalid_credential` e `status` 401, o mesmo
  da credencial que a API recusa;
- `conversations.reply` numa conversa cujo Contato não tem `wa_id` nem `phone`
  (o `wa_id` é o telefone, o BSUID ou, no Instagram, o IGSID): o SDK lê a
  conversa e falha sem enviar, com `conversation_recipient_unavailable` e
  `status` 422;
- o arquivo que o armazenamento recusa num upload da IA (`ai.files.upload`,
  `ai.knowledge.upload` e `ai.skills.importZip`): `upload_transport_error`, com
  o status que o armazenamento devolveu.

Quando a API respondeu com erro, e só nesse caso, o erro expõe também `err.headers` (os headers da resposta). Útil num `429`, para ler `Retry-After` / `X-RateLimit-*` e decidir quando reenviar:

```ts
catch (err) {
  if (err instanceof BotoZapError && err.status === 429) {
    const retryAfter = err.headers?.["retry-after"];
    // aguarde `retryAfter` segundos antes de tentar de novo
  }
}
```

`err.headers` traz só os headers da resposta — nenhuma credencial de request entra nele.

Quando a Meta recusa um envio (`messages.send` e afins, `conversations.reply` e
`conversations.requestConsent`), o erro chega como `meta_error` e
`err.metaCode` traz o código numérico da Meta (por exemplo, `131026`), se ela
informou um. Use-o para consultar a causa na documentação de erros da Meta.

```ts
catch (err) {
  if (err instanceof BotoZapError && err.metaCode !== undefined) {
    console.error(`Meta recusou com o código ${err.metaCode}: ${err.message}`);
  }
}
```

### Recusas de plano

`isPlanError(err)` reconhece recusas que só um upgrade resolve (retry não).
Ele decide pelo `code`, não pelo status: 403 também é falta de escopo
(`forbidden_scope`), e 422 também é campo inválido.
`403 plan_restricted` nas escritas de IA, Agenda, Calendário, Jornadas, execuções,
Regras de mensagem do Direct, Perguntas e menu do Instagram, automação do número e
IA dos comentários (`422 plan_restricted` em funil, transmissões e regras de comentário),
`403 feature_unavailable` no CRM (`opportunities`, `demands`) e no Radar, leituras
incluídas (`422 feature_unavailable` nas propostas comerciais da IA, numa Conta que
tem os agentes de IA e não tem o CRM), `429 free_form_limit_reached` (limite de mensagens 1:1 do Free),
`402 free_number_cap` (setup além do teto de Números do Free ou envio por um
Número suspenso) e `402 free_cap` (2º Cliente no Free ou envio por um Cliente
suspenso). Um caso usa o mesmo código e não é plano: a regra de comentário com
`live: true` responde `422 feature_unavailable` enquanto as lives estão em
liberação, em qualquer plano. Ali `isPlanError` é `true`, mas assinar não
resolve: escolha um post. Em `createCommentRule` e `updateCommentRule` com
`live: true`, trate `feature_unavailable` antes do `isPlanError`. A rota de cada
recusa está na
[Referência da API](https://botozap.com.br/docs/referencia#recurso-fora-do-plano).
O catálogo de IA tem só `openai` e `anthropic`
(`AI_CREDENTIAL_PROVIDERS`, tipo `AiEnabledProvider`). Com provedor descontinuado,
a API responde `422 provider_not_enabled` ao criar uma credencial, gravar um vínculo
ou salvar o rascunho de um agente. No classificador do roteador, a recusa é
`422 invalid`. `ai.providers.get()` lista só os dois provedores. As
leituras de credenciais, vínculos e agentes antigos podem trazer, desativados, os
provedores descontinuados (`AiProvider` mantém os seis).

```ts
import { isPlanError } from "@botozap/sdk";

catch (err) {
  if (isPlanError(err)) mostrarUpgrade(err.code);
}
```

### Acima dos limites do Free

O Free permite 1 Cliente (com canal conectado ou não) e 1 número de WhatsApp.
Quem passa disso, por exemplo depois do teste grátis, não é apagado nem
desconectado: fica suspenso. As leituras de `customers` e `phoneNumbers`
(`list`, `get` e o `update` do número) trazem `plan_suspended: true`. O recurso
suspenso continua recebendo mensagens, mas não envia: o envio responde
`402 free_cap` (Cliente suspenso) ou `402 free_number_cap` (Número suspenso; o
Número de um Cliente suspenso também vem com `plan_suspended: true`). Criar o 2º
Cliente no Free responde `402 free_cap`. Assinar libera tudo na hora; para
seguir no Free, desconecte o outro número ou apague o Cliente que não usa.

```ts
import { isFreeCap, isFreeNumberCap } from "@botozap/sdk";

const numeros = await boto.phoneNumbers.list();
const ativos = numeros.data.filter((n) => !n.plan_suspended);

catch (err) {
  if (isFreeNumberCap(err)) avisar("Número suspenso no Free: assine ou desconecte o outro número.");
  else if (isFreeCap(err)) avisar("Negócio suspenso no Free: assine ou apague o outro Cliente.");
}
```

### Plano e slots adicionais

O plano pago inclui 1 negócio. Cada negócio a mais ocupa um slot adicional de
R$ 47/mês, com assinatura própria. Estas rotas aceitam só chave de API, com os
scopes `billing:read` e `billing:write` (OAuth não tem acesso).

```ts
const { plan, can_add_slot, slots } = await boto.billing.get();

// Compra um slot vazio (gera cobrança de R$ 47/mês). A mesma idempotencyKey
// devolve o mesmo slot em vez de comprar outro.
const slot = await boto.billing.slots.create({ idempotencyKey: "compra-2026-10-17" });

// Cancela um slot vazio, sem reembolso.
await boto.billing.slots.cancel(slot.id);
```

Recusas da compra: `402 plan_required` (Free ou teste: assine o plano),
`402 slot_limit` (já há 2 slots com fatura em aberto: pague uma) e
`402 billing_customer_required` (conta sem cadastro de cobrança: fale com o
suporte). Cancelar slot ocupado responde `409 slot_in_use`: desconecte o negócio
antes. `invoice_url` pode vir `null` logo depois da compra; leia de novo em
`billing.get()`.

Cada link de setup traz `connection_billing`, que diz o que acontece quando o
Cliente conectar (`included`, `occupies_slot`, `creates_slot` ou `refused`, com
`message` pronta para mostrar). Cada Cliente traz `business_slot` (`null` quando
está no que o plano inclui).

Quando a fatura de um slot vence há mais de 7 dias, o negócio fica pausado e o
envio responde `402 business_payment_required`. Pagar libera na hora; não é
recusa de plano (`isPlanError` é `false`).

```ts
import { isBusinessPaymentRequired } from "@botozap/sdk";

catch (err) {
  if (isBusinessPaymentRequired(err)) avisarFaturaVencida();
}
```

### Consentimento e recusa

Cada contato tem um consentimento por canal (`whatsapp`, `instagram`, `messenger` ou, em prévia, `email`) e
finalidade (`marketing` ou `utility`), com a origem de cada registro: `manual`,
`import`, `api`, `keyword` (Palavra de saída), `conversation_button` (botão do
pedido de consentimento), `contact_keyword` (Palavra de volta), `template_button`
(botão de saída do template), `meta_opt_out` (recusa informada pela Meta) e
`owner_declaration` (declaração do dono num follow-up de Marketing). Só o
próprio contato volta a aceitar depois de recusar.

```ts
const { current, history } = await boto.contacts.listConsents(contactId);
await boto.contacts.recordConsent(contactId, {
  channel: "whatsapp",
  purpose: "marketing",
  state: "granted",
  evidence: "Aceitou no formulário do site",
});

// Pedido de consentimento na conversa (botões no WhatsApp, respostas rápidas no
// Instagram; só com a janela de 24h aberta). A resposta traz `channel`.
const pedido = await boto.conversations.requestConsent(conversationId, {
  purposes: ["marketing"],
});
```

Recusas: `409 consent_opted_out` ao registrar aceite sobre uma recusa do contato
(nada é gravado; `isConsentOptedOut`), `422 consent_revoked` ao enviar template de
marketing a quem recusou, também por outro número da Conta (`isConsentRevoked`;
`consent_basis` em `sendTemplate` não desfaz a recusa), `outside_window` (WhatsApp)
ou `window_closed` (Instagram) no pedido de consentimento com a janela fechada,
`channel_not_supported`, e `409 not_connected` quando o número está desconectado
(`isNotConnected`; vale também no envio, em mídia, transmissão e criação de
template). `contacts.create` aceita `consents` iniciais; recriar um contato que
recusou responde 201 com `warnings` (`consent_opted_out` ou `consent_unconfirmed`)
e o contato nasce como Recusou. Excluir o contato (`contacts.delete`) apaga a
mídia dele e guarda a recusa só como código cifrado (hash), que vale se ele voltar.

As Palavras de saída e de volta e os textos de confirmação são do Cliente
(`customers.update` com `opt_out_keywords`, `opt_in_keywords`,
`opt_out_confirmation` e `opt_in_confirmation`; não existe lista padrão). Num
template, `templates.update(id, { opt_out_buttons })` (ou `opt_out_buttons` em
`templates.create`) marca os botões de resposta rápida que são de saída.

### Por que a IA pausou na conversa?

Cada conversa de `conversations.list`, `get` e `update` traz `agent_paused_at`
(início da pausa em ISO 8601 ou `null`) e `agent_paused_reason`. Use a data
para saber se a IA está pausada. Uma pausa antiga pode não ter motivo gravado.

```ts
const conversa = await boto.conversations.get("00000000-0000-4000-8000-000000000001");
if (conversa.agent_paused_at) {
  console.log("IA pausada desde", conversa.agent_paused_at);
  if (conversa.agent_paused_reason === "handoff") {
    console.log("A IA passou a conversa para a equipe.");
  }
}
```

| `agent_paused_reason` | O que aconteceu |
| --- | --- |
| `app_echo` | Alguém respondeu fora do BotoZap, pelo app do WhatsApp Business (`channel: "whatsapp"`) direto pelo Instagram (`channel: "instagram"`) ou pela Página do Facebook (`channel: "messenger"`). |
| `panel` | Uma mensagem foi enviada ou tentada pelo painel ou pela API, ou alguém pausou a IA. |
| `handoff` | A IA passou a conversa para a equipe. |
| `null` | A conversa não está pausada ou a pausa não tem motivo gravado. |

O SDK repassa o valor da API. Trate qualquer código desconhecido como `null`.

### Responder citando, voz e "digitando…"

```ts
// "Digitando…" enquanto prepara a resposta (só com mensagem recebida e janela aberta;
// repetir em menos de 20 s não chama a Meta de novo; a IA da conversa espera) e marcar como lida.
await boto.conversations.typing(conversationId);
await boto.conversations.markRead(conversationId);

// Responder citando uma mensagem da mesma conversa (UUID ou wamid/mid).
await boto.messages.send({ to, text: "Combinado!", reply_to: { message_id: wamid } });
await boto.conversations.reply(conversationId, { text: "Sim", reply_to: { message_id: wamid } });

// Mensagem de voz (WhatsApp; .ogg com Opus mono). "Ouvida" chega em
// whatsapp.message.played e em Message.played_at; o status continua read.
await boto.messages.sendMedia({ to, type: "audio", link: "https://cdn.exemplo.com/oi.ogg", voice: true });
```

Recusas: `no_inbound_message` (409, "digitando…" sem mensagem do contato),
`reply_target_not_found` e `reply_target_unavailable` (422), `invalid_voice` e
`unsupported_voice` (422).

### Conversas antigas do app WhatsApp Business

Número em coexistência (também no app WhatsApp Business do celular) pode trazer
as conversas antigas logo depois de conectar: 0 (nada), 30 ou 180 dias.

```ts
const historico = await boto.phoneNumbers.getHistoryImport(id); // status, window_days, can_choose, deadline_at
await boto.phoneNumbers.setHistoryImport(id, { window_days: 180 });
```

A escolha vale uma vez por conexão, enquanto `can_choose`; repetir a mesma
escolha devolve 200 e outra responde 409 `history_import_locked`. Sem escolha,
o último mês (30 dias) vale 20 h depois da conexão. Número sem importação
responde 404 `history_import_not_available`.

### Sincronizar os números com a Meta

O Sincronizar da tela de Canais: traz da Meta o número exibido, o nome verificado
e a qualidade de cada conexão ativa (ou só de um Cliente, com `customer_id`).
Quando só parte das conexões falha, a resposta continua de sucesso, e `failures`
traz uma linha por conexão que falhou, da mais antiga para a mais nova, com os
mesmos `waba_connection_id` e `customer_id` de `phoneNumbers.list`; vem vazia
quando todas sincronizam, e `failed` é o mesmo que `failures.length`.

```ts
const resultado = await boto.phoneNumbers.sync(); // { customer_id } limita a um Cliente
// {
//   connections: 2, synced: 1, failed: 1, updated: 1,
//   failures: [{
//     waba_connection_id: "c41f7b2e-9a3d-4e8b-b5f1-2d6a8e0c3f97",
//     customer_id: "7e2d9c4a-1b6f-4a3e-9d8c-5f0b2a7e6c14",
//     code: "reconnect_required",
//     message: "O BotoZap não tem mais acesso aos números na Meta. Em Configurações › Canais, …",
//   }],
// }
for (const falha of resultado.failures) {
  if (falha.code === "reconnect_required") reconectar(falha.customer_id, falha.waba_connection_id);
  else avisar(falha.message); // meta_error, ou um código que o SDK ainda não conhece
}
```

`reconnect_required` se resolve reconectando os números daquela conexão em
Configurações › Canais, ou com um link de setup para o Cliente
(`customers.createSetupLink`) com `allowed_connection_types` só no modo da
conexão, como faz o Reconectar do painel: `["coexistence"]` quando o número
continua no app WhatsApp Business do celular, `["dedicated"]` quando não.
`meta_error` se resolve sincronizando de novo depois. O `code` pode ganhar valor
novo: trate o desconhecido como falha genérica e mostre `message`. Quando
nenhuma conexão sincroniza, a chamada lança `BotoZapError`: 409
`reconnect_required` se todas pedem reconexão, 502 `meta_error` se alguma falhou
por erro da Meta.

### Configurações do número do WhatsApp

Perfil, perguntas prontas e comandos, QR codes e bloqueados, direto na Meta (sem
sandbox). `{id}` aceita o UUID interno ou o `phone_number_id` da Meta.

```ts
const perfil = await boto.phoneNumbers.getProfile(id); // editable=false em coexistência
await boto.phoneNumbers.updateProfile(id, { about: "Atendemos de segunda a sábado" });
await boto.phoneNumbers.uploadProfilePhoto(id, { file: blob, mime_type: "image/png" });
await boto.phoneNumbers.updateConversationalAutomation(id, { prompts: ["Ver horários"] });
const qr = await boto.phoneNumbers.qrCodes.create(id, { prefilled_message: "Oi!" }); // não é idempotente
await boto.phoneNumbers.blockedUsers.block(id, { contact_id }); // só quem escreveu nas últimas 24 h
```

Mudar o perfil por token OAuth responde 403 (só painel e chave de API); em
coexistência, 409 `coexistence_not_supported`. Gravar perguntas ou comandos
exige plano com automações (403 `plan_restricted`).

### Excluir conversa

`conversations.delete(id)` exclui a conversa sem volta, com efeito imediato:
mensagens, notas, atribuições, vínculos com o CRM e o que a IA guardou dela, e a
mídia. O contato fica. Só Administrador; responde 204.

### Exportação de dados e registro de atividades

Scopes `exports:read`/`exports:write` e `team:read`; no OAuth, só pelo painel.

```ts
// Conta inteira ou um Cliente; o arquivo fica 7 dias, num zip por tipo de dado.
const pedidoExport = await boto.exports.create({ customer_id, format: "csv" });
const pronto = await boto.exports.get(pedidoExport.id); // pronto.download.url vale poucos minutos
const recentes = await boto.exports.list();

// Quem fez o quê, quando e de que IP. Só Administrador (403 admin_required).
const { data: eventos } = await boto.teamEvents.list({
  action: "export.requested",
  target_type: "conversation",
  since: "2026-10-01T00:00:00Z",
});
```

`billing.get()` traz também `guarantee` (garantia de 7 dias: ciclo, valor e prazo
final) enquanto o cancelamento ainda devolve a primeira mensalidade integral.
Chave com lista de IPs autorizados responde `403 ip_not_allowed` a chamadas de
outro IP, e rotas removidas respondem `410 gone` (por exemplo, as de confirmação
de uso de dados da IA, que não existem mais).

### Webhooks

`WEBHOOK_CATEGORIES` lista as categorias de `webhooks.create({ events })`:
`messages`, `statuses`, `crm`, `account` (inclui `whatsapp.phone_number.connected`)
e `app_messages`, opt-in, com `whatsapp.message.echo`, `.edited` e `.revoked` do
app WhatsApp Business em coexistência. Em `webhookDeliveries.list`, o status
`limited` marca a entrega cortada pelo limite de repasse do Free (sem retry).

`webhookDeliveries.replay(id)` reenvia uma entrega `exhausted` (esgotada) ou
`limited`, como o botão Reenviar do painel: ela volta para a fila
(`{ id, status: "pending", replayed: true }`) e o evento sai de novo com a mesma
`X-Idempotency-Key`. Repetir não duplica: a entrega que já voltou para a fila
responde `409 delivery_not_replayable`. Outras recusas: `404 not_found`,
`409 forward_limit_reached` (entrega `limited` e o limite de repasse do mês
acabou) e `429 replay_rate_limited` (headers de rate limit em `err.headers`).
Exige o escopo `webhooks:write`.

```ts
const { data } = await boto.webhookDeliveries.list({ status: "exhausted", limit: 1 });
if (data[0]) await boto.webhookDeliveries.replay(data[0].id);
```

`channel_account_ids` limita um Endpoint a alguns canais (ids de
`channelAccounts.list`, os mesmos de `channel_account.id` nos payloads; 1 a
100). No create, omitido ou `null` = todos os canais. No update, omitido não
muda, `null` volta a todos e um array substitui a lista. A leitura devolve
`channel_account_ids` (`null` = todos; vazio quando os canais marcados foram
excluídos, e o Endpoint então não recebe eventos) e `channels_health`, só com
os canais em falha (`channel_account_id: null` = eventos sem canal). A espera,
as falhas seguidas e a pausa (na 15ª falha) contam por canal: um canal pausado
não para os outros. `health_status` e `failure_streak` do Endpoint resumem o
pior canal; `paused` só aparece quando todos os canais com falha estão
pausados. Erros: `422 invalid_channel_account_ids` e
`404 channel_account_not_found`.

```ts
await boto.webhooks.update(endpointId, { channel_account_ids: [canalId] });
await boto.webhooks.update(endpointId, { channel_account_ids: null }); // todos
const { channels_health } = await boto.webhooks.get(endpointId);
```

## Configuração

```ts
new BotoZap({
  apiKey: "...",
  baseUrl: "https://botozap.com.br/api/v1", // padrão
  fetch: customFetch, // opcional
});
```

> `baseUrl` existe para testes e ambientes controlados. A chave de API é
> enviada como `Authorization: Bearer` para o host configurado — nunca aponte
> `baseUrl`/`BOTOZAP_API_URL` para um host que não seja de sua confiança.

## Recursos

O SDK cobre os recursos da API `/v1`. Use os recursos que o `BotoZap` monta
(`boto.messages`, `boto.calendar`…): as classes deles (`Messages`, `Calendar`…)
são exportadas para tipar ou usar em `instanceof`, e criar uma à mão (`new Calendar(boto)`) fica fora do
contrato.

- `messages` — enviar texto (com `quick_replies` no Instagram), template e mídia por link, **listar** e buscar por id; `reply_to` (responder citando) em todos os envios menos reação, `voice: true` em áudio (mensagem de voz); leituras trazem `reply_to`, `played_at` e `transcription`
- `customers` — listar, buscar, criar, **atualizar** (nome, id externo e Palavras de saída/volta com os textos de confirmação), **remover**, e **links de setup** (listar/criar/atualizar; `channel` `whatsapp`, `instagram` ou `messenger`, um canal por link)
- `templates` — listar, buscar, **criar**, **atualizar** (`opt_out_buttons`)
- `broadcasts` — criar, destinatários, agendar, enviar, cancelar
- `contacts` — listar, buscar, criar, atualizar, remover, **`listConsents`/`recordConsent`**; `display_name` é o nome que a empresa dá ao Contato (1–200 caracteres; `null` limpa), separado do `profile_name` que vem do canal
- `conversations` — **`typing`** ("digitando…") e **`markRead`** (marcar como lida); **`requestConsent`** e **`delete`**; `reply` aceita `reply_to`; listar (filtros `channel` e `channel_account_id`), buscar, atualizar, responder, atribuições; leituras trazem `entry_point` (`ctwa`/`organic`/`null`), `referral` do último clique em anúncio Click-to-WhatsApp, `fep_expires_at` (fim da janela grátis informado pela Meta) e `fep_reply_by` (estimativa do prazo para responder)
- `webhooks` — CRUD e teste; `customer_id` opcional limita as entregas a um Cliente da Conta (`null` no update remove o filtro); `channel_account_ids` limita a alguns canais (`null` = todos) e `channels_health` traz a saúde por canal
- `channelAccounts` — listar e buscar Contas de canal (WhatsApp e Instagram); **Regras de comentário** do Instagram (listar, buscar, criar, atualizar, excluir) e **Perguntas e menu** (ler, salvar/aplicar, remover, verificar/reaplicar)
- `phoneNumbers` — listar, buscar, **atualizar o `label`** (nome local, até 100 caracteres; `null` limpa), remover, saúde; `sync` (o Sincronizar de Canais, com `failures` quando parte das conexões falha); configurações do número do WhatsApp: `getProfile`/`updateProfile`/`uploadProfilePhoto`, `get`/`update`/`clearConversationalAutomation` (perguntas prontas e comandos), `qrCodes.list`/`create`/`get`/`update`/`delete` e `blockedUsers.list`/`block`/`unblock`; conversas antigas do app WhatsApp Business (coexistência): `getHistoryImport`/`setHistoryImport`
- `media` — subir arquivo (obter um media_id) e **buscar metadados + URL de download** de uma mídia recebida
- `events` — reler inbound e mudanças de status pelo cursor durável da Conta/ambiente
- `usage` — `metaCosts`: custo aproximado da Meta por dia, categoria e moeda (Pricing Analytics), com estimativa por tarifa publicada onde a Meta não devolveu custo
- `billing` — `get`: plano e slots adicionais; `slots.create` (compra, com `idempotencyKey`) e `slots.cancel` (slot vazio, sem reembolso); `guarantee` (garantia de 7 dias). Só chave de API
- `exports` — `create`, `list`, `get` (exportação de dados da Conta; `exports:read`/`exports:write`)
- `teamEvents` — `list`: registro de atividades da equipe, com filtros (`team:read`, só Administrador)
- `me` — `get`: Conta, ambiente (`live` ou `sandbox`) e scopes efetivos da chave autenticada; não retorna a chave nem uma identidade pessoal
- `webhookDeliveries` — histórico de Entregas de webhook e reenvio das esgotadas (`replay`)
- `users`, `apiLogs` — leitura; `apiLogs.metaHourly` traz os avisos da Meta contados por hora, com a conta de cada número ou conta do Instagram

`me.get()` é útil para conferir a identidade configurada antes de executar
operações em uma integração:

```ts
const identity = await boto.me.get();
// { account_id: "…", environment: "live", scopes: ["messages:send"] }
```

Inbound e mudanças de status compartilham um stream crescente. Guarde
`paging.cursor` e use-o como `after` na leitura seguinte; após uma desconexão,
isso recupera o intervalo persistido sem depender de memória do processo. Cada
Evento fica 90 dias no stream: um `after` anterior ao mais antigo guardado
continua dele, sem erro.

```ts
const page = await boto.events.list({ after: ultimoCursor, limit: 100 });

for (const event of page.data) {
  console.log(event.cursor, event.type, event.data);
}

ultimoCursor = page.paging.cursor;
```

Cada Evento traz `message_id` (o `wamid`, só no WhatsApp; `null` em outros
canais) e `external_id` (o id da mensagem no canal de origem: `wamid` no
WhatsApp, `mid` no Instagram). Para correlacionar mensagens de qualquer canal,
use `external_id`; ambos podem ser `null` em Eventos sem mensagem.

Passe um `AbortSignal` quando a leitura fizer parte de um tail cancelável:

```ts
const controller = new AbortController();
const page = await boto.events.list({
  after: ultimoCursor,
  signal: controller.signal,
});
controller.abort(); // interrompe o I/O se a assinatura deixou de existir
```

O cancelamento sai como `BotoZapError` com `code: "aborted"`, antes ou depois de a
resposta começar a chegar. Um `signal` de prazo (`AbortSignal.timeout(ms)`, ou um
`AbortSignal.any` que o inclua) que vence sai com `code: "timeout"`, que se pode
repetir como um `network_error`.

```ts
// Transmissão: template_name + template_language são obrigatórios.
await boto.broadcasts.create({
  name: "Promo de sexta",
  phone_number_id,
  template_name: "promo_sexta",
  template_language: "pt_BR",
});

// Destinatários: objetos { to_recipient, components? } (até 1000 por chamada,
// só em draft). Strings soltas NÃO são aceitas. Itens inválidos voltam em
// `errors` ({ index, to_recipient?, reason }) sem derrubar o lote.
const { added, duplicates, errors } = await boto.broadcasts.addRecipients(broadcastId, [
  { to_recipient: "5592999990000" },
  {
    to_recipient: "5592988880000",
    components: [{ type: "body", parameters: [{ type: "text", text: "Ana" }] }],
  },
]);

// Criar um template (submetido à Meta para análise).
await boto.templates.create({
  name: "boas_vindas",
  language: "pt_BR",
  category: "MARKETING",
  components: [{ type: "BODY", text: "Olá {{1}}, seja bem-vindo!" }],
  phone_number_id,
});

// Listar mensagens (paginação por cursor + filtros).
const msgs = await boto.messages.list({ limit: 50, direction: "inbound" });

// Cliente + link de setup (Embedded Signup).
await boto.customers.update(customerId, { name: "Padaria do João" });
const link = await boto.customers.createSetupLink(customerId, {
  allowed_connection_types: ["dedicated"],
  // https, sem usuário/senha, até 2048 caracteres (senão 422 invalid_redirect_url).
  // Concluído → success com ?setup_link_id=…&status=completed. Link esgotado →
  // failure com status=failed; cliente volta num erro recuperável → failure com
  // status=cancelled (o link segue válido). A query da URL é preservada e o
  // token do link nunca é enviado.
  success_redirect_url: "https://seu-app.com/whatsapp/ok?ref=42",
  failure_redirect_url: "https://seu-app.com/whatsapp/erro",
});
// Envie link.url ao Cliente. No sucesso, confirme o número em phoneNumbers.list:
// uma conexão concluída ainda pode ter pendência de registro.

// Cada link conecta um canal só: channel "whatsapp" (padrão), "instagram"
// ou "messenger" (outro valor → 422 invalid_channel). No Instagram, o Cliente confirma que a
// conta é profissional e que as mensagens estão liberadas e entra com o
// Instagram; no Messenger, quem administra a Página do Facebook entra com o
// Facebook e marca só a Página dele. allowed_connection_types não vale (enviar → 422
// invalid_connection_types); o link volta com allowed_connection_types: [] e
// url em /instagram/setup/<token> ou /messenger/setup/<token>.
// whatsapp_setup_status vale para todos os canais e passa a completed quando a
// conta do Instagram ou a Página conecta.
const linkIg = await boto.customers.createSetupLink(customerId, {
  channel: "instagram",
  success_redirect_url: "https://seu-app.com/instagram/ok", // status=completed
  failure_redirect_url: "https://seu-app.com/instagram/erro", // status=cancelled
});
// linkIg.channel === "instagram"

// Cor da sua marca na página do link (todos os canais, temas claro e escuro). Só
// primary_color (#RRGGBB) é aplicada; as outras chaves do formato da Kapso são
// aceitas e ignoradas. Cor inválida → 422 invalid_theme_config.
const linkCor = await boto.customers.createSetupLink(customerId, {
  theme_config: { primary_color: "#0A66C2" },
});
// linkCor.theme_config → { primary_color: "#0a66c2" } (minúsculas)

// Domínio de e-mail do Cliente, de onde saem as campanhas (prévia; planos
// pagos). connectEmailDomain devolve os dns_records a colocar no DNS; a
// conferência roda sozinha por 3 dias, ou na hora com checkEmailDomain (uma vez a
// cada 10 segundos; antes, 429 checked_recently com Retry-After em
// error.headers). Fora da prévia, 403 email_not_enabled, que não é recusa de
// plano.
const dominio = await boto.customers.connectEmailDomain(customerId, {
  domain: "loja.com.br",
  from_local_part: "novidades",
  from_name: "Loja",
  reply_to: "contato@loja.com.br",
});
// dominio.dns_records → [{ key, type, name, value, priority, found }, ...]
const conferido = await boto.customers.checkEmailDomain(customerId);
// conferido.status === "active" quando os registros estão no lugar

// Campanha de e-mail (prévia; planos pagos): nasce em rascunho e sai em ondas, 100
// pessoas primeiro. Só recebe quem tem o aceite de Marketing no e-mail; o rodapé
// com o link de saída entra sozinho. Para começar na hora, schedule com start_now: true.
const campanha = await boto.emailCampaigns.create({
  customer_id: customerId,
  name: "Natal",
  subject: "Oi, {{nome}}",
  blocks: [
    { type: "text", text: "Chegou a coleção de Natal." },
    { type: "button", text: "Ver", url: "https://loja.com.br/natal" },
  ],
  // Quem tem a tag. Para todos, menos uma tag: { kind: "all", except_tags: ["fornecedor"] }.
  // No TypeScript, o público selection e o except_tags pedem a 1.1, que os traz nos tipos.
  audience: { kind: "selection", tags: ["clientes de dezembro"] },
});
await boto.emailCampaigns.sendTest(campanha.id, "voce@loja.com.br"); // só para a equipe
await boto.emailCampaigns.schedule(campanha.id, {
  scheduled_at: "2026-12-24T09:00:00-03:00",
  revision: campanha.revision,
});
const { results } = await boto.emailCampaigns.get(campanha.id);
// results → { sent, delivered, bounced, complained, unsubscribed, clicked, ... }

// Cada Cliente tem 5 mil e-mails por mês (quota). Se o público não cabe no saldo,
// schedule responde 409 email_quota_exceeded: compre um pacote de 10 mil por Pix (hoje R$ 29), com
// uma chave que tenha billing:write. Na primeira cobrança da Conta, mande cpf_cnpj e email.
const pacote = await boto.emailPacks.create(customerId);
// pacote.pix → { payload (copia e cola), encoded_image (QR em PNG base64) }
const compra = await boto.emailPacks.get(pacote.id);
// compra.status → "open", "paid", "expired", "refunded" ou "failed"

// No update, o objeto substitui o tema inteiro: null, {} ou sem primary_color
// voltam às cores padrão.
await boto.customers.updateSetupLink(customerId, linkCor.id, { theme_config: null });

await boto.webhooks.create({
  url: "https://seu-app.com/hooks",
  events: ["messages", "statuses"], // categorias aceitas pela API (a rota rejeita nomes finos)
  customer_id, // opcional: só entregas deste Cliente (omitido = todos da Conta)
});
const { data: numeros } = await boto.phoneNumbers.list({ customer_id });
await boto.phoneNumbers.update(numeros[0]!.id, { label: "Recepção" });

// Custo da Meta (aproximado; a fatura da Meta é a autoridade). Custo ausente
// vem null, nunca 0 — veja `unavailable_reason` e `estimated_cost`.
const custos = await boto.usage.metaCosts({ customer_id, from: "2026-09-01", to: "2026-09-25" });
```

## Exemplos

Exemplos mínimos e rodáveis na raiz do monorepo, em [`examples/`](../../examples):

- [`node-javascript`](../../examples/node-javascript) — envio sandbox e tratamento de `BotoZapError`
- [`node-typescript`](../../examples/node-typescript) — envio tipado, leitura paginada e erro estruturado
- [`webhook-receiver`](../../examples/webhook-receiver) — receber os eventos encaminhados (valida `X-Webhook-Signature-V2`, a assinatura com data)
- [`mcp-sandbox`](../../examples/mcp-sandbox) — servidor MCP com chave sandbox

## Licença

MIT

## Atendimento, CRM e Agenda

Recursos tipados: `savedReplies`, `inbox`, `opportunities`, `demands`, `radar`,
`journeys`, `appointments` (inclui `services`, `schedules`, `exceptions`),
`calendar`, `contactStages` e `contactFields`. As edições preservam os campos CAS
exigidos pela API. Notas internas nunca enviam mensagem ao contato; rascunhos e
respostas pessoais pertencem à sessão do Painel. Autorize Google Calendar no
Painel antes de gerenciar conexões pelo SDK.

Exemplo: `client.savedReplies.update(id, { body, expected_updated_at: row.updated_at })`.
Importar planilha: `client.demands.import({ customer_id, key_field, new_fields, rows })` (e
`client.opportunities.import`) cria ou atualiza até 500 registros, cada um com o contato pelo
`phone` ou pelo `contact_id`. Com `key_field`, a linha com o mesmo valor no mesmo contato
atualiza o registro em vez de criar outro. A recusa vem por linha em `refused`, sem desfazer
as outras. A importação não cria contato, e `new_fields` pede também `contacts:write` e a
chave de produção.
Modelos prontos de Régua: `client.journeys.catalog()` lista os modelos da galeria
e `client.journeys.enableModel(key, { customer_id })` liga um no Cliente (cria e
submete o template; a Régua liga sozinha quando a Meta aprova).
Não arredonde `updated_at`: preserve a precisão recebida do servidor.
Criação de compromisso aceita segundo argumento `{ idempotencyKey: 'chave-estavel' }`.
[Contratos, exemplos e roteiro de release](https://github.com/bytecraft-fernando/botozap-js/blob/main/docs/attendance-release.md).

A IA aceita crédito em reais ou chave própria do provedor (BYOK). Use o SDK
`client.ai`, a CLI `botozap ai` ou as ferramentas MCP `ai_*`. Agentes versionados, provedores, credenciais, conhecimento,
memória, skills, follow-ups e retornos prometidos, roteadores, casos, alertas,
avisos, propostas de aprendizado e comerciais, controle de acesso (elegibilidade),
inferências, promessas do operador, catálogo de modelos, execuções e uso. Scopes
`agents:read/write`; aprovação exige chave criada por
owner/admin ainda autorizado. Prévia não envia WhatsApp.

Use `client.ai.credit.get()` para o saldo e
`client.ai.credit.entries({ month: "2026-01", type: "out" })` para as saídas.
`agents:read` inclui o saldo e o extrato com o gasto por Cliente.
`listTopups`, `getTopup` e `getTopupPix` exigem `billing:read`.
`createTopup({ pack: "20" })` gera uma cobrança Pix e `checkTopup({ id })`
confere o pagamento, ambos com `billing:write`. Recargas exigem chave live.
Só se reaproveita uma recarga da mesma Conta e valor criada há menos de
30 minutos e ainda em preparação, envio, pendente ou com resultado incerto.
Após o pagamento, repetir pode gerar outra cobrança. Em 429, 502 ou queda de
rede, consulte a recarga pelo ID, a lista de abertas ou o extrato antes de
criar de novo. O SDK faz uma tentativa por chamada.
Em 429, aguarde o intervalo de `err.headers?.["retry-after"]`.

Em `client.ai.routers.create` e `update`, `config.classifier` é opcional na Conta
marcada no crédito. Ao atualizar, omitir mantém o gravado se o provedor ainda
estiver no catálogo. Se foi descontinuado, a API limpa o modelo e a credencial.
Sem a marca, envie o classificador completo. Na leitura, trate
`classifier.credential_id` como `string | null`.

Só a Conta no crédito aceita `monthly_limit_brl` em `saveBudget`.
O campo `monthly_limit_usd` é obrigatório mesmo em `off`. Para manter o teto
em dólar ao gravar o de reais, reenvie o valor do GET. Enviar
`monthly_limit_usd: null` apaga o teto em dólar.

```ts
const cliente = { customer_id: "11111111-1111-4111-8111-111111111111" };
const { monthly_limit_brl, spent_brl, reserved_brl } = await client.ai.usage.budget(cliente);
```

`client.ai.knowledge.search` e `searchDiagnostics` lançam `BotoZapError` com
status 422 por saldo disponível insuficiente (`insufficient_credit`) ou porque
a operação excederia o limite mensal do Cliente (`budget_exceeded`, inclusive
com chave própria). Corrija antes de repetir. Em `503 embedding_unavailable`
ou `503 unavailable`, aguarde alguns minutos. O SDK faz uma tentativa por chamada.
Se a indexação falhar por saldo ou limite, aguarde as tentativas da fila após
a correção. Releia a fonte com `get` ou `list` e chame `reindex` só se `status`
continuar `failed` e `last_error` indicar a mesma recusa.

[Contratos e exemplos IA](https://github.com/bytecraft-fernando/botozap-js/blob/main/docs/ai.md).

Muitos métodos de `client.ai` declaram a entrada por extenso
(`AiScope & { id: string }`, por exemplo). Para dar nome à entrada ou ao
resultado de um método, use `AiInput` e `AiOutput` com o grupo e o método:

```ts
import type { AiInput, AiOutput } from "@botozap/sdk";

type AbrirAgente = AiInput<"agents", "get">; // { customer_id, id }
type AgenteAberto = AiOutput<"agents", "get">; // { agent, versions }
```

### Tarifas próprias de transcrição

`client.ai.usage.saveRate` aceita `audio_pricing` separado das tarifas de texto.
Omitir preserva a configuração anterior; `null` remove a tarifa de áudio.
Informe os preços do contrato da sua chave, sem assumir valores padrão:

- `{ unit: "duration", usd_per_minute }` cobra por duração verificada.
- `{ unit: "tokens", input_audio_usd_per_million, input_text_usd_per_million, output_text_usd_per_million, max_input_tokens, max_output_tokens }` usa as unidades de áudio/texto informadas pelo provedor.

Preços: 0–100.000, até oito casas decimais. Reservas de tokens: inteiros de
1–100.000.000. São estimativas para admissão, não limites técnicos impostos ao
provedor; o custo real pode superar a reserva. Cada chamada preserva sua tarifa.
A ausência de preço ou de medição compatível mantém o custo desconhecido e pode
bloquear novas chamadas. `usage.reprice`, com confirmação explícita, também estima
transcrições anteriores com unidades compatíveis e sem tarifa registrada; não
substitui snapshots nem transforma uma inferência incerta em custo zero.

A CLI `ai usage save-rate` recebe o mesmo JSON por `--input-file`; o MCP expõe
`audio_pricing` opcional e anulável na ferramenta `ai_usage_save_rate`.

## Token OAuth

Além de `apiKey`, o cliente aceita `accessToken`. Um provider permite usar o token renovado em cada requisição:

```ts
const boto = new BotoZap({
  accessToken: async () => getCurrentOAuthAccessToken(),
});
await boto.contacts.list();
```

Informe uma única credencial. O SDK envia `Authorization: Bearer` e não realiza o fluxo de login ou a renovação; o aplicativo fornece o token atual. `boto.me.get()` devolve os scopes e, para OAuth, `auth_type`, `user_id`, `client_id`, `grant_id` e `allowed_routes`. A autorização sempre é revalidada pelo servidor.


### Repetir um envio sem duplicar a intenção

A opção `idempotencyKey` é opcional. Derive a chave do evento no seu sistema
(o pedido, a assinatura, a data do aviso), para que qualquer processo que tente
o mesmo envio use a mesma chave; o corpo e a credencial também devem ser os
mesmos. Sem a opção, o SDK mantém o comportamento anterior.

```ts
const options = { idempotencyKey: `pedido-pronto-${pedido.id}` };
await boto.messages.send({ to: "5511999999999", text: "Seu pedido está pronto." }, options);
// Retry da mesma intenção: use novamente o mesmo payload e options.
```

Uma chave aleatória (`crypto.randomUUID()`) só protege se for criada e
guardada antes da primeira tentativa: dois processos que geram cada um a sua
não se enxergam, e as duas mensagens saem.

`sendTemplate`, `sendMedia`, `sendInteractive`, `sendLocation`, `sendReaction` e
`conversations.reply` aceitam a mesma opção como último argumento.

- Mesma chave e mesmo corpo: a API devolve a resposta original, sem enviar de
  novo, por 24 horas depois que o primeiro pedido terminou. Passado esse prazo, a mesma chave envia de
  novo: confira o histórico antes de repetir.
- Mesma chave com outro corpo: 409 `idempotency_conflict`, e nada é enviado.
- Primeiro pedido ainda em andamento, ou sem resultado conhecido: 409
  `idempotency_pending`, e a mensagem pode ter saído. A chave fica presa nesse
  estado, sem prazo para liberar. Não troque de chave para tentar de novo às
  cegas: concilie antes (histórico da conversa, Eventos, `messages.get`). Se
  concluir que a mensagem não saiu e decidir reenviar, use outra chave.
- Recusa confirmada (`outcome: "rejected"`) libera a chave: aguarde o backoff ou
  corrija a causa e repita com a mesma chave. Depois da liberação, outro corpo é
  uma intenção nova.
- `outcome: "unknown"` ou `"accepted"` pedem conciliação antes de qualquer outro
  envio.

SDK e MCP preservam `outcome`, `retry` e o código da Meta (`metaCode`) da API.

## Instagram — onda 2

Regras de comentário incluem `dm_button_title`, `delivery_text` e `delivery_media`.
Regras de mensagem têm CRUD com gatilhos e ações tipados (`message-rules:read/write`);
no Free, criar ou editar responde `403 plan_restricted` (pausar com
`{ is_active: false }` e excluir seguem livres);
métricas de comentário recebem `from`/`to` (`comment-rules:read`).
[Contrato e exemplos de SDK, CLI e MCP](../../docs/instagram-wave-two.md).

### Instagram: conexão, QR, lives e seguidores

```ts
const connection = await boto.channelAccounts.getConnection(channelAccountId);
await boto.channelAccounts.resubscribeConnection(channelAccountId);
// Chave de API; no OAuth, a desconexão é feita pelo painel.
await boto.channelAccounts.disconnect(channelAccountId);
const svg = await boto.channelAccounts.getMessageRuleQr(channelAccountId, ruleId, { format: "svg" });
// ArrayBuffer; formato padrão: png. Não contém envelope JSON.
const followers = await boto.contacts.list({ ig_follows_business: true });
const nonFollowers = await boto.conversations.list({ ig_follows_business: false });
```

As Regras de mensagem retornam `ref_link` (`https://ig.me/m/usuario?ref=...` ou `null`). Regras de comentário aceitam `live`; as métricas incluem `posts[].live`. Servidores sem lives habilitadas devolvem `422 feature_unavailable`. Não combine `live: true` com `media_id` ou `next_post`.

Ambos os tipos de regra aceitam `require_follow` e `non_follower_text`. Nas regras de comentário, a condição exige botão e texto para quem não segue (até 640 caracteres); nas de mensagem, esse texto é opcional e limitado a 1.000 bytes. `null` limpa o texto; campos ausentes no PATCH preservam o valor. Contatos expõem somente para leitura `ig_follows_business`, `ig_followed_by_business`, `ig_follower_count`, `ig_verified` e `ig_follow_checked_at`; valores desconhecidos são `null` e ficam fora dos filtros `true` e `false`. Eventos `instagram.message_rule.failed` podem ter `message_id: null` quando vêm de referral sem mensagem.

### IA de comentários do Instagram

```ts
const config = await boto.channelAccounts.getCommentAi(channelAccountId);
await boto.channelAccounts.updateCommentAi(channelAccountId, {
  enabled: true, agent_id: publishedAgentId, daily_limit: 50,
});
const runs = await boto.channelAccounts.listCommentAiRuns(channelAccountId, { page: 1, per_page: 30 });
await boto.channelAccounts.updateCommentAi(channelAccountId, { enabled: false });
```

Leitura e histórico exigem `agents:read`; PATCH exige `agents:write` e capacidade
`ai` do plano, exceto o patch que somente desliga. Sem sandbox; no OAuth, PATCH
é exclusivo do painel. Ativar pode publicar respostas e enviar DMs automáticas.
Campos ausentes preservam a configuração; `agent_id: null` limpa o agente quando
desligada. `daily_limit` aceita inteiros de 1 a 200; o dia usa `America/Sao_Paulo`.
`answered_today` conta respostas públicas confirmadas e `reserved_today` inclui
tentativas incertas. `status`, `gate_mode` e `readiness` descrevem a prontidão.

`InstagramCommentAi` e `InstagramCommentAiRun` tipam os retornos. Execuções deste
recurso incluem `estimated_cost_usd?: number | null` e `finish_reason` com prefixo
`comment_ai_`; `source` continua `live`. `InstagramCommentAiRepliedEvent` tipa
`instagram.comment.replied` com `automation.kind = instagram_comment_ai`,
`execution_id` e `comment_id`. A Private Reply em `instagram.message.sent` traz
`source: agent`, `ai_execution_id` e `comment_id` no conteúdo da mensagem.
