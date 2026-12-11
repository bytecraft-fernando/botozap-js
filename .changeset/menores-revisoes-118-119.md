---
"@botozap/sdk": minor
"@botozap/mcp": patch
"@botozap/cli": patch
---

SDK: `HistoryImport.window_days`, `HistoryImport.default_window_days` e `AiEvolution.days` aceitam um número novo na resposta (`HistoryImportWindowDays | (number & {})` e `7 | 30 | 90 | (number & {})`), como os outros campos de enum (botozap#423). A entrada continua com a lista conhecida: `setHistoryImport` com 0, 30 ou 180 e `ai.evolution.get` com 7, 30 ou 90. Guardar um desses campos numa variável de tipo literal (`HistoryImportWindowDays`), ou devolvê-lo à entrada, deixa de compilar: use o tipo do próprio campo (`HistoryImport["window_days"]`) ou trate o valor novo antes.

SDK: o JSDoc de `templates.sync()` diz que a autorização recusada pela Meta (190) e a conta do WhatsApp que ela não deixa mais ler ou não acha (100/33 ou 404) respondem 409 `reconnect_required`, e que as outras falhas da Meta respondem 502 `meta_error` (botozap#408). O JSDoc de `BotoZapError` e o README dizem quais falhas que não são resposta da API saem com `status` diferente de 0 (`invalid_credential` com 401, `conversation_recipient_unavailable` com 422 no `conversations.reply` e `upload_transport_error` com o status do armazenamento) e que `headers` só vem quando a API respondeu com erro. O README lista o que a chave sandbox usa e ganha a seção do guia Primeiro envio pela API.

MCP: `configure_radar_stage_rule` deixa de aparecer no catálogo da chave sandbox, que a API sempre recusou nessa rota com 403 `sandbox_forbidden`. A descrição de `sync_templates` cita o 409 `reconnect_required` e o 502 `meta_error`, e o README lista as ferramentas que a chave sandbox vê.

CLI: o README diz que o arquivo que o armazenamento recusa num upload da IA sai com `upload_transport_error` e o status que o armazenamento devolveu.
