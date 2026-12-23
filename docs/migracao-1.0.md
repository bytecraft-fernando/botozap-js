# Migração para a 1.0

O que muda entre as versões `0.x` e a `1.0` de cada pacote, e o que fazer na sua integração.
Quem já está no SDK 0.33.0, na CLI 0.28.0 ou no MCP 0.30.0 confere só a seção "Na 1.0.0" do
pacote ([SDK](#na-100), [CLI](#na-100-1) e [MCP](#na-100-2)). Quem vem de uma versão anterior lê
também as mudanças da série `0.x`. A partir da `1.0.0`, vale a
[política de compatibilidade](../COMPATIBILITY.md).

## SDK (`@botozap/sdk`)

### Na 1.0.0

**A credencial do classificador pode ser nula.** Em `AiRouter`,
`classifier.credential_id` passou de `string` para `string | null`. Na Conta
marcada no crédito, o classificador pode vir com `model: ""` e sem credencial
própria. Confira o valor antes de usá-lo como string.

```ts
const id = roteador.classifier.credential_id;
if (id !== null) await boto.ai.credentials.get({ customer_id, id });
```

Em `AiRouterConfig`, `classifier` passou a ser opcional e aceita `null` e a forma
vazia. Na Conta no crédito, omitir na atualização mantém o gravado se o provedor
ainda estiver no catálogo. Se foi descontinuado, a API limpa o modelo e a credencial
(`model: ""` e `credential_id: null`). Sem a marca, envie o classificador completo.

**O teto em reais e os totais do mês.** Em `AiBudgetInput`, `monthly_limit_usd`
continua obrigatório mesmo em `off`. Para mudar só o teto em reais, reenvie o valor
em dólar e a revisão lidos em `budget` (GET). Enviar `monthly_limit_usd: null` apaga
o teto em dólar. Omitir `monthly_limit_brl` preserva o teto em reais. Se você tipava a resposta
de `saveBudget` como `AiBudget`, use `AiOutput<"usage", "saveBudget">` ou deixe o
TypeScript inferir. Só `budget` devolve o `AiBudget` com `spent_brl` e `reserved_brl`.
Veja os [exemplos de IA](./ai.md#roteador-na-conta-no-crédito).

**A regra de comentário pode vir sem direct.** Em `CommentRule`, `dm_text` passou de
`string` para `string | null`. A regra só com resposta pública (botozap #2567) não manda
direct, e a API devolve `dm_text: null` para ela. Confira o valor antes de usá-lo como
string. Na criação, `dm_text` ficou opcional: sem ele, a regra precisa de `reply_text` ou
`reply_variations` e não aceita botão.

```ts
const regra = await boto.channelAccounts.getCommentRule(canal, id);
if (regra.dm_text !== null) mostrarDirect(regra.dm_text);
```

**Quatro tipos fechados ganharam valor.** O código que cobre todos os casos de um deles, como um
`Record<ConsentChannel, string>` ou um `switch` sem `default`, deixa de compilar até tratar o
valor novo. Isso vale mesmo para quem não usa o recurso.

| Tipo | Valor novo |
| --- | --- |
| `ConsentChannel` | `email`, o canal do contato de e-mail, [em prévia](../COMPATIBILITY.md#em-prévia) |
| `JourneyConfig["trigger_kind"]` | `manual`, a Régua que nenhum evento dispara |
| `AiOperation["scope"]`, do catálogo `AI_OPERATIONS` | `billing:read` e `billing:write` |
| `AiResourceName` | `credit` |

```ts
const nomes: Record<ConsentChannel, string> = {
  whatsapp: "WhatsApp",
  instagram: "Instagram",
  email: "E-mail",
};
```

`contacts.create` passou a aceitar também `CreateEmailContactParams`. Quem só chama o método não
muda nada. Quem tira o tipo do parâmetro dele usa `CreateContactParams` direto.

Acréscimos, sem ajuste: `match_mode` (`word` ou `exact`) na regra de comentário, e na IA
de comentários `reply_mode`, `instructions`, `reply_in_threads`, `ads_enabled` e
`ads_instructions`, com `daily_limit` de 1 a 2000.

### Na 0.33.0

Tudo abaixo sai junto, na `0.33.0`: quem vem da `0.31.0` (a última publicada antes) ou da
`0.32.0` encontra as mesmas mudanças. Quem segue o contrato da política (ramifica pelo `code`, usa os
recursos que o `BotoZap` monta e trata valor desconhecido nos campos de enum) muda pouco ou
nada.

### Mudanças que podem pedir ajuste

**Cancelamento tem `code: "aborted"`, e prazo vencido tem `code: "timeout"`.** O
`AbortSignal` passado em `events.list` ou em `client.request()` cancelava com
`network_error` antes de a resposta chegar e com um `AbortError` cru depois dos headers. Agora
os dois casos saem como `BotoZapError` com `status: 0` e um código que diz o motivo:
`timeout` quando o signal venceu o prazo (`AbortSignal.timeout(ms)`, também dentro de um
`AbortSignal.any`) e `aborted` quando foi cancelado por outro motivo.

```ts
// Antes: if (err instanceof BotoZapError && err.code === "network_error") { /* cancelou, venceu ou caiu */ }
if (err instanceof BotoZapError && err.code === "aborted") return; // você cancelou
if (err instanceof BotoZapError && (err.code === "timeout" || err.code === "network_error")) tentarDeNovo();
```

**Toda falha de uma chamada é `BotoZapError`.** Antes escapavam:

| Falha | Antes | Agora |
| --- | --- | --- |
| Conexão caiu no meio da leitura da resposta | `TypeError: terminated` | `network_error`, status 0 |
| Provider de `accessToken` lançou erro | o erro do provider | `access_token_error`, status 0, com a mensagem do provider |
| Validação local (`sendMedia` sem `link` nem `file_id`, campo de caminho vazio na IA, arquivo vazio ou grande demais na IA, `audio_pricing` inválido, `ai.invoke` de operação desconhecida) | `Error` | `invalid_request`, status 0 |
| Corpo que não vira JSON (`BigInt`, referência circular) | `TypeError` | `invalid_request`, status 0 |
| `putArtifact` com URL malformada | `TypeError: Invalid URL` | `invalid_upload_url` |
| Arquivo que não se deixa ler no upload da IA (mudou ou sumiu do disco) | o erro da leitura | `invalid_request`, status 0 |

O erro que o seu callback `onUploadPrepared` lançar continua chegando como foi lançado: é
código do app, não falha da chamada.

Se você tratava essas falhas pela classe (`instanceof TypeError`) ou pela mensagem, trate
pelo `code`.

**Validação local da IA rejeita a promessa.** Os métodos de `client.ai` lançavam a recusa
local na hora da chamada, antes de devolver a promessa. Agora a promessa é rejeitada. Com
`await` dentro de `try`, nada muda. Quem chamava sem `await` e esperava a exceção síncrona
precisa tratar a rejeição:

```ts
// Antes: expect(() => boto.ai.files.upload(entrada)).toThrow();
await expect(boto.ai.files.upload(entrada)).rejects.toMatchObject({ code: "invalid_request" });
```

**`baseUrl` inválida falha na criação do cliente.** `new BotoZap({ baseUrl })` com valor que
não é URL `http` ou `https` absoluta lança `Error` no construtor. Antes, o cliente era criado e
a primeira chamada falhava com `TypeError: Invalid URL`.

**Campos de enum das respostas aceitam valor novo.** Todo campo de enum das respostas
(`status`, `kind`, `channel`, `provider`, `source`, `severity`, `reason` e os outros) passa a
aceitar qualquer string além dos valores conhecidos, como `MessageStatus` já fazia: a API pode
acrescentar um valor sem esperar uma versão do SDK. Um `switch` que contava com a lista fechada
para checar que cobriu todos os casos deixa de compilar: acrescente o caso desconhecido.

```ts
function rotulo(status: AiCase["status"]): string {
  switch (status) {
    case "open": return "Aberto";
    case "waiting": return "Aguardando";
    case "resolved": return "Resolvido";
    case "closed": return "Fechado";
    default: return "Outro"; // valor novo da API
  }
}
```

`MessageStatus` e o `kind` de `MediaUploadResult.target` passam de `| string` para
`| (string & {})`, como os outros: continuam aceitando qualquer string e voltam a mostrar os
valores conhecidos no autocompletar. Um `Record<MessageStatus, …>` passa a exigir as chaves
conhecidas; para guardar só as que vieram, use `Partial<Record<MessageStatus, …>>`.

O tipo com nome (`ConsentState`, `AppointmentStatus`, `StageColor`, `AiProvider` e os outros)
continua sendo a lista conhecida, a mesma que a entrada aceita; é o campo da resposta que
acrescenta o valor novo (`Consent.state` é `ConsentState | (string & {})`). Guardar o campo
numa variável do tipo com nome deixa de compilar: use o tipo do próprio campo
(`Consent["state"]`) ou trate o valor novo antes.

```ts
// Antes: const estado: ConsentState = consentimento.state;
const estado: Consent["state"] = consentimento.state;
```

Os enums de número seguem a mesma regra: `HistoryImport.window_days` e `default_window_days`
passam a `HistoryImportWindowDays | (number & {})`, e `AiEvolution.days` a
`7 | 30 | 90 | (number & {})`. Guardar a janela num `HistoryImportWindowDays`, ou devolvê-la ao
`setHistoryImport`, deixa de compilar: use o tipo do campo (`HistoryImport["default_window_days"]`)
ou confira o valor antes, como no exemplo da entrada mais abaixo.

Comparar com `===` não estreita para a literal: depois de `if (c.status === "open")`, o tipo
de `c.status` ainda inclui o valor novo, e atribuí-lo a um tipo literal (`const s: "open" =
c.status`) não compila. Para chegar à lista conhecida, devolva a literal num `switch`, como no
exemplo acima.

A entrada aceita só os valores conhecidos, e erro de digitação aparece na compilação
(`opportunities.create({ status: "wonn" })` não compila). Onde a entrada e a resposta usam a
mesma estrutura (`OpportunityFields`, `DemandFields`, `JourneyConfig`, `AppointmentFields`,
`AiAgentConfig`, `AiFlowSettings`, `AiBudgetInput` e `AppointmentExceptionInput`), ela ganhou o
parâmetro de tipo `V`: sem ele (`JourneyConfig`), é a entrada fechada; a resposta usa
`JourneyConfig<string & {}>`. Ficam abertos na entrada os filtros que já eram abertos
(`channel` em `conversations.list` e `channelAccounts.list`, `status` em `webhookDeliveries.list`,
`tool_ids` em `ai.knowledge.coverage`) e o `type` de `contactFields.create`, que recebe o tipo do
campo da resposta.

Por isso, devolver à entrada um campo lido da resposta deixa de compilar:
`appointments.update(ap.id, { status: ap.status })`, ou copiar um registro para criar outro
(`appointments.create({ ...ap, scheduled_at })`). O valor pode ser um que esta versão do SDK não
conhece, e a entrada só aceita os conhecidos. Mande só os campos que mudaram, ou confira o valor
antes com uma função que devolve a lista conhecida:

```ts
const STATUS: readonly AppointmentStatus[] = ["pending", "confirmed", "cancelled", "completed", "no_show"];
const statusConhecido = (status: string): status is AppointmentStatus =>
  (STATUS as readonly string[]).includes(status);

// Antes: await boto.appointments.update(ap.id, { status: ap.status });
if (statusConhecido(ap.status)) {
  await boto.appointments.update(ap.id, { status: ap.status, expected_revision: ap.revision });
}

// Antes: await boto.appointments.create({ ...ap, scheduled_at });
const { status, ...copia } = ap;
await boto.appointments.create({ ...copia, scheduled_at });
```

Continuam fechados de propósito: o campo que escolhe o formato do objeto numa união (como
`JourneyCatalogTrigger.kind`, `FixedRuleMessage.type` e o `kind` do gatilho em
`AiFlowSettings`), para o estreitamento por `if (x.kind === …)` funcionar; e `outcome` e
`retry` do `BotoZapError`, que o SDK já limita aos valores conhecidos.

**`Appointment.google_etag` e `google_base_data` saíram do tipo.** Eram dados internos da
sincronização com o Google Calendar, descontinuados desde a 0.6.0. Tire as referências; o
resto do estado da sincronização (`google_event_id`, `google_sync_error`, `google_conflict`,
`google_synced_revision`) continua.

**Métodos de baixo nível ficam fora do contrato.** `requestItem`, `requestObject`,
`requestCursorList`, `requestOffsetList`, `requestBinary` e `putArtifact` continuam no
`BotoZap`, mas marcados `@internal`: podem mudar em qualquer versão. Para uma rota que ainda
não tem método, use `client.request()`, que segue no contrato.

**Construtor das classes de recurso fica fora do contrato.** Todas as classes de recurso
(`Calendar`, `Messages`, `AiAgentsResource`…) têm o construtor `@internal`. Use o recurso que o
`BotoZap` monta (`boto.calendar`) em vez de `new Calendar(boto)`.

### Acréscimos, sem ajuste

- `isPlanError`, `isFreeCap`, `isFreeNumberCap`, `isNotConnected`, `isConsentOptedOut`,
  `isConsentRevoked` e `isBusinessPaymentRequired` estreitam para o código exato
  (`BotoZapError & { code: "free_cap" }`). Depois de um `instanceof BotoZapError`, o ramo
  falso continua `BotoZapError`, e `if (isPlanError(e)) …; return e.code` passa a compilar.
- `isPlanError` reconhece também `feature_unavailable`, que entra no fim de `PLAN_ERROR_CODES`.
  A API recusa com ele o CRM (`opportunities`, `demands`) e o Radar fora do plano, com 403 e
  leituras incluídas, e as propostas comerciais da IA numa Conta sem o CRM, com 422. Antes, o 403
  do CRM e do Radar não contava como recusa de plano. Um `switch` que cobre todos os valores do
  `code` estreitado por `isPlanError` precisa tratar o valor novo. Um caso usa o mesmo código e
  não é plano: a regra de comentário com `live: true` responde 422 `feature_unavailable` enquanto
  as lives estão em liberação. Ali `isPlanError` dá `true`, mas assinar não resolve: se você
  mostra "assine" quando `isPlanError` dá `true`, trate esse caso antes.
- `AiInput<"agents", "get">` e `AiOutput<"agents", "get">` dão nome à entrada e ao resultado
  de qualquer método de `client.ai`, cujas entradas muitas vezes são declaradas por extenso.
- `PendingSend` e `PendingSendMarkResult` são exportados.
- As 19 classes de recurso que não eram exportadas (`Messages`, `Customers`, `Templates`,
  `Conversations` e outras) passam a ser, para você poder nomeá-las ou usar `instanceof`.
  `PhoneNumberQrCodes` e `PhoneNumberBlockedUsers` constavam nos tipos, mas não existiam no
  JS: o import compilava e falhava ao rodar. Agora existem.
- `BotoZapErrorCode` lista também os códigos do próprio SDK: `network_error`, `timeout`, `aborted`,
  `malformed_response`, `http_error`, `invalid_credential`, `access_token_error`,
  `invalid_upload_url` e `upload_transport_error`.

## CLI (`@botozap/cli`)

### Na 1.0.0

Comandos e flags da 0.28.0 continuam iguais. Com `-o json`, dois campos podem vir `null`:

- `dm_text`, na regra de comentário que só tem resposta pública;
- `classifier.credential_id`, no roteador da Conta que usa crédito de IA.

O `null` vem da API, então a 0.28.0 já o recebe. **O que fazer:** no script que lê um desses campos
como texto, trate o `null`.

### Na 0.28.0

Tudo abaixo sai junto, na `0.28.0`: quem vem da `0.26.0` (a última publicada antes) ou da
`0.27.0` encontra as mesmas mudanças. As que quebram algo vêm primeiro, depois o que só acrescenta;
as descontinuadas, no fim, continuam funcionando até a 2.0.

### Comandos que apagam pedem `--yes`

Antes, só `conversations delete`, `numbers qr delete` e `templates delete` pediam confirmação.
Agora pedem todos os comandos que apagam, removem, cancelam, revogam, desconectam ou limpam algo,
e o `ai routers archive`. Num terminal, a CLI pergunta e só segue com "sim" (ou "s"); outra
resposta ou Ctrl+D recusam. Fora de um terminal (script, CI, pipe), recusa sem chamar a API.
"Terminal" quer dizer stdin interativo: um agente que roda a CLI num pseudo-terminal também recebe
a pergunta.

Passaram a pedir:

- `appointments delete` e `appointments exceptions delete`;
- `saved-replies delete`, `journeys delete`, `contact-stages delete` e `contact-fields delete`;
- `contacts delete`, `customers delete` e `webhooks delete`;
- `calendar disconnect` e `billing slots cancel`;
- `numbers prompts clear`;
- `channel-accounts connection disconnect`, `channel-accounts comment-rules delete`,
  `channel-accounts message-rules delete` e `channel-accounts messenger-profile delete`;
- `ai credentials remove`, `ai providers remove-binding`, `ai knowledge remove`, `ai skills remove`,
  `ai files remove`, `ai followups cancel-promise`, `ai routers archive` e
  `ai eligibility revoke-authorization`.

**O que fazer:** em script, acrescente `--yes` a esses comandos.

```bash
botozap contacts delete <id> --yes
botozap ai knowledge remove --input-file remover.json --yes
```

Arquivar com volta (`ai agents archive`, `ai memory archive-entry`), desfazer vínculo
(`unlink-conversation`) e desbloquear (`numbers blocked unblock`) continuam sem confirmação.

### Confirmação recusada tem código próprio

Com `-o json`, a recusa por falta de `--yes` saía com `"code": "error"`. Agora sai com
`"code": "confirmation_required"`. O mesmo vale para a resposta negativa e para o Ctrl+D na
pergunta. Antes, o Ctrl+D saía como `error`, ou, com o stderr redirecionado, a CLI terminava com
código 0 sem fazer nada.

**O que fazer:** se o script reconhecia a recusa pelo `code` `error`, troque por
`confirmation_required`.

### Erros locais trazem `status: 0`

`config_error`, `confirmation_required` e o `error` genérico (validação local dos argumentos)
saíam sem `status` no `-o json`. Agora trazem `"status": 0`, como o `network_error`: erro sem
resposta da API.

```json
{ "error": { "code": "config_error", "message": "Nenhuma API key encontrada. …", "status": 0 } }
```

**O que fazer:** nada, a menos que o script exija o objeto exato do erro.

### `-o` recusa formato desconhecido e aceita maiúsculas

Antes, qualquer valor que não fosse `json` caía calado no formato humano: `-o JSON` e `-o xml`
imprimiam texto. Agora `-o JSON` vale como `json`, e um formato desconhecido é erro de uso: a CLI
sai com código 1, em texto, sem rodar o comando.

**O que fazer:** use `-o json` ou `-o human`.

### Uma fonte de JSON só em `messages send` e `send-interactive`

Com duas fontes de JSON ao mesmo tempo, esses comandos usavam uma e ignoravam a outra sem
avisar: em `send-interactive`, `--json` ganhava de `--input` e `--stdin`; em `send`, o arquivo
ganhava do `--stdin`. Agora recusam antes de chamar a API, como os comandos de
`channel-accounts` já faziam.

**O que fazer:** passe uma fonte só: `--json`, `--input-file` ou `--stdin`.

### `login`, `config set` e `config path` respondem em JSON

Com `-o json`, esses três imprimiam texto. Agora respondem em JSON, com a chave sempre mascarada:

| Comando | JSON |
| --- | --- |
| `config set <chave> <valor>` | `{ "path", "apiKey", "baseUrl" }` (a config gravada) |
| `config path` | `{ "path" }` |
| `login` | `{ "saved": true, "path", "apiKey" }`, ou `{ "saved": false, "path" }` sem chave |

No `login`, o stdout leva só o JSON e o stderr fica vazio: as instruções e o aviso de chave fora
do formato `bz_` não saem. A pergunta da chave só aparece, no stderr, quando o stdin é um terminal.

**O que fazer:** nada, se o script não usa `-o json` nesses comandos.

### `success` nas respostas sem corpo

Operação sem corpo de resposta (a API responde 204) imprime `{ "success": true }`, como o MCP.
Seis comandos imprimiam outro campo: passam a trazer `success` e mantêm o que já tinham.

| Comando | JSON |
| --- | --- |
| `contacts delete`, `customers delete`, `webhooks delete`, `conversations delete`, `numbers qr delete` | `{ "success": true, "deleted": true }` |
| `billing slots cancel` | `{ "success": true, "canceled": true }` |

Comando cuja API devolve corpo continua imprimindo o corpo: `templates delete`,
`channel-accounts comment-rules delete` e `channel-accounts message-rules delete` trazem
`{ "id", "deleted": true }`, sem `success`.

**O que fazer:** nada. `deleted` e `canceled` continuam.

### Descontinuado: `--input`

A entrada por arquivo JSON se chama `--input-file` em todos os comandos. Sete comandos usavam
`--input`: `messages send`, `messages send-interactive`, `channel-accounts comment-rules create`
e `update`, `channel-accounts message-rules create` e `update`, e
`channel-accounts messenger-profile update`. Neles, `--input` continua aceito e sai na 2.0. No
formato humano, avisa no stderr; com `-o json`, não avisa, para o stderr continuar só com o JSON
de erro. Passar as duas flags juntas é recusado.

**O que fazer:** troque `--input` por `--input-file`.

```bash
botozap messages send --input-file ./mensagem.json
```

### Pacote

O pacote publicado passa a levar o `CHANGELOG.md`. Nada a fazer.

## MCP (`@botozap/mcp`)

### Na 1.0.0

Na saída das ferramentas de regra de comentário, `dm_text` pode vir `null` quando a regra só tem
resposta pública. **O que fazer:** quem gera tipos a partir do `outputSchema` gera de novo e trata o
`null`.

**Confira a Régua ligada a um serviço da Agenda.** Até a 0.30.0, `create_journey` e
`update_journey` descartavam o `appointment_service_id` sem avisar, e a Régua passava a valer para
todos os serviços. **O que fazer:** se você criou ou editou uma dessas Réguas pelo MCP, leia o
`appointment_service_id` em `get_journey`. Se ele veio `null` e a Régua devia valer para um serviço
só, envie o serviço em `update_journey`, com o resto da configuração que você leu.

**Modo HTTP: dois limites novos, por segurança.** O corpo de um `POST` com mais de 20.000
elementos recebe `413`, e o corpo acima de 1 MiB, que já era recusado, passa a receber a mesma
resposta. O texto de erro que o servidor monta tem teto de 8.192 caracteres e termina com um aviso
quando é cortado. O stdio não muda. **O que fazer:** nada, se as chamadas ficam abaixo disso. Um
lote JSON-RPC conta inteiro: divida o que passar do limite. Os detalhes estão no
[README do MCP](../packages/mcp/README.md#streamable-http-operador-da-plataforma).

### Na 0.30.0

Tudo abaixo sai junto, na `0.30.0`: quem vem da `0.28.0` (a última publicada antes) ou da
`0.29.0` encontra as mesmas mudanças. Nenhum argumento ou campo de saída sai, e nenhuma
ferramenta sai do catálogo da chave de produção. Com a chave sandbox, sai uma ferramenta que
nunca funcionou nela (veja
[abaixo](#a-chave-sandbox-deixa-de-ver-configure_radar_stage_rule)). Quem usa o catálogo
completo (chave de API) não precisa mudar nada, a não ser em dois casos. Quem gera tipos a
partir do `outputSchema` ajusta esse código. Quem roda automação sem ninguém olhando, num app
que pede confirmação antes de ferramenta destrutiva, libera `ai_memory_create_entry` na
configuração do app (veja [abaixo](#criar-entrada-de-memória-passa-a-ser-destrutiva)).
À parte disso, quem opera o MCP por HTTP confere os limites que desceram por segurança (veja
[abaixo](#modo-remoto-limites-mais-baixos-por-segurança)).

### Valor novo num campo de enum chega na resposta

Antes, quando a API mandava um valor fora da lista conhecida (um `status` de conversa novo,
um papel de usuário novo), o MCP recusava a própria saída e a ferramenta respondia `isError`,
mesmo com a chamada feita na API. Agora o valor passa.

O `outputSchema` anuncia os valores conhecidos e aceita qualquer texto. No `get_conversation`,
por exemplo:

```jsonc
// Antes
"status": { "type": "string", "enum": ["active", "ended"] }
// Agora
"status": { "anyOf": [{ "type": "string", "enum": ["active", "ended"] }, { "type": "string" }] }
```

Vale para os campos de lista conhecida das saídas (`status`, `type`, `role`, `direction`,
`channel`, `purpose`, `state`, origem, plano e afins). `outcome` e `retry` em
`structuredContent.error` passam a ser anunciados do mesmo jeito, mas chegam por outro
caminho: o SDK repassa só os valores que conhece e descarta os outros. Um valor novo ali
aparece quando uma versão mais nova do SDK, dentro da mesma major, passar a conhecê-lo, e o
MCP já o aceita. A entrada não muda: os argumentos continuam aceitando só os valores
listados.

**O que fazer:** se você gera tipos a partir do `outputSchema` (com `json-schema-to-typescript`,
por exemplo), esses campos passam a sair como `string`, ou como a lista conhecida unida a
`string`. Trate o valor desconhecido com um caso padrão:

```ts
switch (conversa.status) {
  case "active": return "Em andamento";
  case "ended": return "Encerrada";
  default: return conversa.status; // valor novo da API
}
```

Quem lê o JSON sem gerar tipos não precisa mudar nada.

### Tipo novo nas listas com `type`

Nas listas em que o `type` define o formato do item (as ações das regras de mensagem do
Instagram, como em `list_message_rules`, os itens de menu de
`get_instagram_messenger_profile` e o `scope` de `get_export`), um tipo que a API passar a
mandar chega só com o campo `type`, sem os outros campos. Antes a ferramenta respondia
`isError`. Um tipo conhecido em formato errado continua recusado.

**O que fazer:** ignore o item cujo `type` você não conhece.

### A chave sandbox deixa de ver `configure_radar_stage_rule`

Com a chave sandbox, `configure_radar_stage_rule` sai do catálogo, com e sem as telas. A API
sempre recusou essa rota com a chave sandbox (403 `sandbox_forbidden`): a ferramenta aparecia,
mas nenhuma chamada passava. Com a chave de produção, nada muda. **O que fazer:** nada.

### Criar entrada de memória passa a ser destrutiva

`ai_memory_create_entry` passa a anunciar `destructiveHint: true`, como
`ai_memory_update_entry`, `ai_memory_approve_entry`, `ai_memory_reactivate_entry` e
`ai_memory_publish`. A entrada criada nasce ativa, sem aprovação nem publicação, e vale na
hora se a memória estiver ligada: sem `contact_id`, entra nas instruções do agente em todos os
atendimentos do Cliente; com `contact_id`, entra só nas conversas desse contato, como dado do
contato. A descrição da ferramenta passa a dizer isso. As outras três dicas não mudam.
**O que fazer:** nada no código. O app cliente que pede confirmação antes de uma ferramenta
destrutiva pode passar a pedir nessa também; numa automação sem ninguém olhando, libere a
ferramenta na configuração do app.

### O `initialize` traz `instructions`

O servidor passa a mandar `instructions` no `initialize`, nos dois transportes: uma
orientação curta para o modelo sobre o conteúdo de mensagens, comentários, contatos e
conversas e sobre mudanças de configuração. O app cliente decide se a usa. O texto fica fora
do contrato, como as descrições das ferramentas. **O que fazer:** nada.

### Campo novo em objeto de resposta é removido, não recusado

Os itens de menu, os ice breakers e as ações de regra do Instagram eram validados como
objetos fechados na saída: um campo novo na API virava `isError`. Agora o campo novo é
removido, como nas demais saídas tipadas. **O que fazer:** nada.

### Operação de IA nova no SDK não derruba o MCP

As ferramentas `ai_*` vêm do catálogo de operações de IA do SDK instalado. Antes, se esse SDK
trouxesse uma operação que o MCP não tinha classificado, ou um campo de um tipo que ele não
conhecia, o MCP não subia. Isso acontece quando o SDK instalado é mais novo que o MCP: a
partir da 1.0, com o SDK em `^1`, por exemplo com `npx`, que resolve as dependências sem
lockfile. Na `0.x`, o MCP pede o SDK da mesma minor (`^0.33.0`, por exemplo; as versões
anteriores fixavam a versão exata), e o caso aparece com uma patch do SDK que traga operação
nova ou com `overrides`. Agora a operação não classificada fica sem ferramenta, e o campo de
tipo desconhecido sai da entrada; se o campo for obrigatório, a ferramenta fica de fora. Cada
caso gera um aviso no stderr, e as demais ferramentas seguem iguais. **O que fazer:** nada. Para
ter a ferramenta nova, atualize o MCP.

### O pacote publicado leva o `CHANGELOG.md`

O `CHANGELOG.md` passa a ir no pacote do npm, ao lado do `README.md` e da `LICENSE`.
**O que fazer:** nada.

### Modo remoto: limites mais baixos, por segurança

Só para quem opera o transporte Streamable HTTP (`BOTOZAP_MCP_TRANSPORT=streamable-http`). Três
padrões desceram, por segurança, para proteger a memória do processo, que é compartilhada entre
as Contas, e a validação de credenciais na API. A [política](../COMPATIBILITY.md#mcp-botozapmcp)
permite descer esses limites por segurança.

| Limite | Até a 0.28.0 | Agora | Para mudar |
| --- | --- | --- | --- |
| Sessões de uma chave sozinha | 16 | 8: o teto novo é por Conta, somadas todas as credenciais dela, e o de 16 por chave continua | `BOTOZAP_MCP_MAX_SESSIONS_PER_ACCOUNT=16` volta às 16 |
| Sessão nova com pouca memória | sem recusa | recusada acima de 70% do limite do heap do processo; as abertas seguem, menos as ociosas | `BOTOZAP_MCP_MAX_HEAP_PERCENT`, um inteiro de 1 a 100 |
| Validações de credencial que a API recusa (`401`) | sem teto | 60 por minuto por cliente/IP (no IPv6, por /64) | `BOTOZAP_MCP_AUTH_FAILURE_LIMIT_PER_CLIENT`, um inteiro positivo |

- **No teto de sessões e pela memória,** o `initialize` recebe `429` JSON-RPC (`-32000`, "Limite
  de sessões MCP atingido."). No teto, antes da recusa, a sessão há mais tempo sem `POST` ou
  `DELETE`, sem nenhum em andamento, cede a vaga: primeiro uma da mesma credencial e, no teto da
  Conta, depois uma de outra credencial da mesma Conta. Sessão de outra Conta nunca cede.
- **No teto de validações recusadas,** a credencial que o processo ainda não validou recebe `429`
  JSON-RPC (`-32001`, "Limite de introspecção atingido.") com `Retry-After: 60`, sem ir à API. A
  validada há menos de 60 s segue atendida.

Os detalhes estão no [README do MCP](../packages/mcp/README.md#streamable-http-operador-da-plataforma).
**O que fazer:** se os hosts abrem mais de 8 sessões ao mesmo tempo numa Conta, somadas as
credenciais dela, suba `BOTOZAP_MCP_MAX_SESSIONS_PER_ACCOUNT`. Antes de subir os outros dois, confira a memória do
processo e o tráfego de credenciais recusadas.

### Modo remoto: o upload em URL assinada é reconhecido pelo destino

Só para quem opera o transporte Streamable HTTP (`BOTOZAP_MCP_TRANSPORT=streamable-http`).
Nesse modo, o MCP põe a credencial de cada requisição nas chamadas à API. Antes, ele
reconhecia o envio de arquivo da IA para a URL assinada (arquivos, conhecimento e skills)
pela forma do pedido que o SDK montava. Agora decide pelo endereço: o que vai para a base da
API (`BOTOZAP_API_URL`) leva a credencial, depois da conferência de rota; o que vai para fora
dela segue sem credencial, sem cookies e sem redirecionamento, e é recusado com
`invalid_api_target` se levar `Authorization`. **O que fazer:** nada; o comportamento visto
pelo cliente MCP é o mesmo.

### Perfil `assistant`: ferramentas sem mudança

As sessões OAuth do app do BotoZap no ChatGPT (perfil `assistant`) mantêm as ferramentas, os
schemas revisados no diretório da OpenAI e as dicas. Elas também passam a receber o
`instructions` no `initialize` (veja [acima](#o-initialize-traz-instructions)). Esse perfil
é do serviço, fora do contrato do pacote (veja a
[política](../COMPATIBILITY.md#mcp-botozapmcp)).
