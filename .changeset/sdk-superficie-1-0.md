---
"@botozap/sdk": minor
---

Superfície da 1.0 (fase 2 da botozap#423). Muda o que pode pedir ajuste; o roteiro está em `docs/migracao-1.0.md`.

- Toda falha de uma chamada sai como `BotoZapError`. Queda de conexão no meio da leitura da resposta é `network_error` (antes, `TypeError: terminated`). Cancelamento pelo `signal` é `aborted`, e o prazo vencido de um `AbortSignal.timeout` é `timeout`, antes ou depois dos headers (antes, `network_error` ou `AbortError` cru). Erro do provider de `accessToken` é `access_token_error`. Validação local (`sendMedia` sem `link` nem `file_id`, campos e arquivos da IA, `audio_pricing`, `ai.invoke` de operação desconhecida, corpo que não vira JSON, arquivo que não se deixa ler no upload) é `invalid_request` com `status` 0, e na IA rejeita a promessa em vez de lançar na hora.
- `baseUrl` que não é URL `http(s)` absoluta lança `Error` no construtor, em vez de falhar na primeira chamada.
- Todo campo de enum das respostas aceita valor novo além dos conhecidos (`Consent.state` é `ConsentState | (string & {})`). O tipo com nome continua a lista conhecida, a mesma da entrada, que segue fechada; a estrutura usada nos dois lados (`OpportunityFields`, `JourneyConfig`, `AiAgentConfig`…) ganha o parâmetro `V`, fechado por padrão e aberto na resposta. Devolver à entrada um campo lido da resposta pede conferir o valor antes. Ficam fechados os discriminantes de união e `outcome`/`retry` do `BotoZapError`. `MessageStatus` e `MediaUploadResult.target.kind` passam de `| string` para `| (string & {})`: aceitam o mesmo, e a lista conhecida volta ao autocompletar.
- `Appointment.google_etag` e `google_base_data`, descontinuados desde a 0.6.0, saem do tipo.
- `requestItem`, `requestObject`, `requestCursorList`, `requestOffsetList`, `requestBinary` e `putArtifact` ficam `@internal`; `request()` continua no contrato. O construtor de toda classe de recurso fica `@internal`, e as 19 classes que não eram exportadas (`Messages`, `Customers`…) passam a ser exportadas. `PhoneNumberQrCodes` e `PhoneNumberBlockedUsers`, que estavam nos tipos mas não no JS, passam a existir no JS.
- `isPlanError` e as outras funções `is*` estreitam para o código exato: o ramo falso depois de `instanceof BotoZapError` deixa de virar `never`.
- Novos `AiInput`, `AiOutput`, `AiResourceName` e `AiMethodName` para nomear a entrada e o resultado dos métodos de `client.ai`; `PendingSend` e `PendingSendMarkResult` exportados.
- README: o exemplo de `me.get()` mostra o escopo `messages:send`, e a seção de idempotência diz o que fazer com `idempotency_pending`, como a API faz (a chave fica presa; concilie e, se a mensagem não saiu, use outra chave).
