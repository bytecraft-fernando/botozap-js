---
"@botozap/mcp": patch
"@botozap/sdk": patch
"@botozap/cli": patch
---

Encerrar e reabrir conversa (`conversations.update`, `botozap conversations update`, ferramenta `update_conversation`): o texto passa a dizer o que a API faz. `status: "ended"` encerra a conversa como o botão Encerrar do painel (preenche `closed_at`, tira da lista padrão da caixa de entrada, volta sozinha quando o contato escreve; 409 `conversation_changed` se o contato escreveu no mesmo instante) e `status: "active"` a reabre como o botão Reabrir. Nenhum dos dois mexe na janela de 24h da Meta. A ferramenta do MCP dizia que `ended` fechava a janela de 24h e que `active` não fazia nada.
