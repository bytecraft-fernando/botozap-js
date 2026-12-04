---
"@botozap/mcp": minor
"@botozap/sdk": minor
"@botozap/cli": minor
---

Sincronizar números (`phoneNumbers.sync`, `botozap numbers sync`, ferramenta `sync_phone_numbers`): o Sincronizar da tela de Canais pela API (`POST /v1/phone_numbers/sync`). Em cada conexão ativa (ou de um Cliente, com `customer_id`), traz da Meta o número exibido, o nome verificado e a qualidade, aplica o nome de exibição que a Meta aprovou, tira o bloqueio de pagamento que ela já liberou e confere o token e a inscrição do app. Devolve `connections`, `synced`, `failed` e `updated`.
