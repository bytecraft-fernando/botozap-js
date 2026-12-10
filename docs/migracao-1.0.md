# Migração para a 1.0

O que muda entre as versões `0.x` atuais e a `1.0` de cada pacote, e o que fazer na sua
integração. As mudanças que quebram saem ainda na série `0.x`, antes da `1.0`; a partir dela
vale a [política de compatibilidade](../COMPATIBILITY.md).

## SDK (`@botozap/sdk`)

Tudo abaixo sai na `0.33.0`. Quem segue o contrato da política (ramifica pelo `code`, usa os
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

**Campos de enum das respostas aceitam valor novo.** Os campos `status`, `kind`, `outcome` e
`state` das respostas (e os `*_status`, `*_kind` e `*_state`, como `measurement_status`)
passam a aceitar qualquer string além dos valores conhecidos, como `MessageStatus` já fazia.
Um `switch` que contava com a lista fechada para checar que cobriu todos os casos deixa de
compilar: acrescente o caso desconhecido.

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

Quando o tipo tem nome (`ConsentState`, `AppointmentStatus`, `AiCaseKind`,
`HistoryImportStatus`, `WebhookDeliveryStatus` e outros), é o tipo nomeado que aceita o valor
novo: quem guarda o campo numa variável desse tipo continua compilando. Onde a entrada usa o
mesmo tipo da resposta (`RecordConsentParams.state`, `status` de oportunidade, demanda,
compromisso e régua), a entrada também passa a aceitar qualquer string; a API continua
recusando valor inválido.

Continuam fechados de propósito: o `kind` ou o `status` que escolhe o formato do objeto numa
união (como `JourneyCatalogTrigger.kind` e `AiAgentChannelSync.status`), para o estreitamento
por `if (x.kind === …)` funcionar; o que só existe na entrada (como
`UpdateBroadcastParams.status`); e `outcome` e `retry` do `BotoZapError`, que o SDK já limita
aos valores conhecidos.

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
