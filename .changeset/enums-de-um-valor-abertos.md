---
"@botozap/sdk": minor
---

SDK: os campos de enum da resposta que tinham um valor só também aceitam valor novo, como os outros (botozap#423). `AiStyleAdjustment.adjustment` passa a `AiStyleAdjustmentId | (string & {})`, `ConsentRequestResult.type` a `"interactive" | (string & {})`, `AiCatalogModel.pricing.source` a `"openrouter" | (string & {})` e o `data.channel` de `InstagramCommentAiRepliedEvent` a `"instagram" | (string & {})`. A entrada de `ai.styleAdjustments.save` continua aceitando só `AiStyleAdjustmentId`. Guardar um desses campos numa variável do tipo literal deixa de compilar: use o tipo do próprio campo (`AiStyleAdjustment["adjustment"]`) ou trate o valor novo antes.
