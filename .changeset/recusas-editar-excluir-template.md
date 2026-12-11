---
"@botozap/sdk": patch
"@botozap/mcp": patch
"@botozap/cli": patch
---

O que os pacotes dizem sobre editar e excluir template passa a seguir o contrato de erro novo da API (botozap#2075). O comportamento dos pacotes não muda: o erro da API já chegava com o código e o status. Ao editar (`components`) ou excluir, autorização recusada pela Meta (erro 190) ou ausente responde 409 `reconnect_required`. No erro 100/33 ou 404, a API confere se ainda lê a conta do WhatsApp: sem acesso, 409 `reconnect_required`; com acesso, 404 `not_found`, porque o template saiu da Meta, e a sincronização de templates o tira daqui. Sem resposta dessa conferência, editar responde 404 `not_found` e excluir responde 409 `reconnect_required`. Quando a Meta recusa, o excluir não apaga nada aqui. Outra recusa da Meta responde 502 `meta_error`; quando a Meta informa o código do erro, ele vem no texto da mensagem, só para leitura (a mensagem não é contrato). As mesmas rotas têm outros 409 e 404: decida pelo `code`.

SDK: o JSDoc de `templates.update()`, `templates.delete()` e o trecho de templates em `BotoZapErrorCode` descrevem essas respostas. Nenhum tipo muda.

MCP: as descrições de `update_template` e `delete_template` dizem o que fazer com cada recusa: no 409 `reconnect_required`, reconectar o número em Configurações › Canais; no 404 `not_found` que diz que a Meta não encontra mais o template, rodar `sync_templates`.

CLI: a ajuda de `templates update` e `templates delete` diz o mesmo, com `botozap templates sync` no lugar da ferramenta.
