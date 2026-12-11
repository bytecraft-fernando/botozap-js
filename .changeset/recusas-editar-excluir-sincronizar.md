---
"@botozap/sdk": patch
"@botozap/mcp": patch
"@botozap/cli": patch
---

O que os pacotes dizem sobre editar e excluir template e sincronizar números passa a seguir o contrato de erro novo da API (botozap#2075). O comportamento dos pacotes não muda: o erro da API já chegava com o código e o status. Ao editar (`components`) ou excluir, autorização recusada pela Meta (erro 190) ou ausente responde 409 `reconnect_required`. No erro 100/33 ou 404, a API confere se ainda lê a conta do WhatsApp: sem acesso, 409 `reconnect_required`; com acesso, 404 `not_found`, porque o template saiu da Meta, e a sincronização de templates o tira daqui. Sem resposta dessa conferência, editar responde 404 `not_found` e excluir responde 409 `reconnect_required`. Quando a Meta recusa, o excluir não apaga nada aqui. Outra recusa da Meta responde 502 `meta_error`, com o código do erro da Meta na mensagem (não em `metaCode`). Na sincronização de números, quando nenhuma conexão sincroniza, a resposta é 409 `reconnect_required` se todas falharam por acesso (sem autorização guardada, 190, 100/33 ou 404) e 502 `meta_error` se alguma falhou por outro erro da Meta.

SDK: o JSDoc de `templates.update()`, `templates.delete()`, `phoneNumbers.sync()` e `BotoZapErrorCode` descreve essas respostas. Nenhum tipo muda.

MCP: as descrições de `update_template`, `delete_template` e `sync_phone_numbers` dizem o que fazer com cada recusa: reconectar o número em Configurações › Canais no 409 e rodar `sync_templates` no 404.

CLI: a ajuda de `templates update`, `templates delete` e `numbers sync` diz o mesmo, com `botozap templates sync` no lugar da ferramenta.
