# Migração para a 1.0

O que muda entre as versões `0.x` atuais e a `1.0` de cada pacote, e o que fazer na sua
integração. As mudanças que quebram saem ainda na série `0.x`, antes da `1.0`; a partir dela
vale a [política de compatibilidade](../COMPATIBILITY.md).

## SDK (`@botozap/sdk`)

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
