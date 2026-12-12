---
"@botozap/sdk": minor
"@botozap/mcp": minor
"@botozap/cli": patch
---

Sincronizar números: a resposta parcial diz quais conexões falharam (botozap#2173). SDK: `phoneNumbers.sync` traz `failures`, uma linha por conexão que não sincronizou, da mais antiga para a mais nova, vazia quando todas sincronizam; `failed` continua igual a `failures.length`. Cada item é um `PhoneNumberSyncFailure` (exportado) com `waba_connection_id` e `customer_id` (os mesmos de `phoneNumbers.list`), `code` e `message`, em português. O `code` é `reconnect_required` (reconecte o número em Configurações › Canais ou mande um link de setup ao Cliente) ou `meta_error` (sincronize de novo depois), e aceita outro texto, para um código novo da API não quebrar a compilação. A recusa de quando nenhuma conexão sincroniza não mudou: 409 `reconnect_required` ou 502 `meta_error`.

MCP: `sync_phone_numbers` passa `failures` adiante, que o esquema de saída declara, com o `code` aberto a valor novo. A descrição manda olhar `failures` e reconectar os números com `code` `reconnect_required`.

CLI: `numbers sync` lista na saída em texto cada conexão que falhou, com o código e o motivo, e a ajuda cita `failures`, que o `-o json` já imprime.
