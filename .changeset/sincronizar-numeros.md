---
"@botozap/mcp": minor
"@botozap/sdk": minor
"@botozap/cli": minor
---

Sincronizar números (`phoneNumbers.sync`, `botozap numbers sync`, ferramenta `sync_phone_numbers`): o Sincronizar da tela de Canais pela API (`POST /v1/phone_numbers/sync`). Em cada conexão ativa (ou de um Cliente, com `customer_id`), traz da Meta o número exibido, o nome verificado e a qualidade, aplica o nome de exibição aprovado nos números que o BotoZap registrou (a coexistência fica de fora), tira o bloqueio de pagamento que a Meta já liberou e confere o token e a inscrição do app. Devolve `connections`, `synced`, `failed` e `updated`.

Quando nenhuma conexão sincroniza, a resposta é 409 `reconnect_required` se todas falharam por acesso (sem autorização guardada, autorização recusada pela Meta, erro 190, ou conta do WhatsApp que ela não deixa mais o app ler ou não acha, erro 100/33 ou 404): reconecte o número em Configurações › Canais e sincronize de novo. Se alguma falhou por outro erro da Meta, a resposta é 502 `meta_error` (botozap#2075).
