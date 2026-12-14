---
"@botozap/sdk": minor
"@botozap/mcp": minor
"@botozap/cli": patch
---

As conversas de `conversations.list`, `get` e `update` no SDK e de `list_conversations`, `get_conversation` e `update_conversation` no catálogo completo do MCP trazem `agent_paused_reason`. O campo distingue resposta pelo app do WhatsApp Business ou pelo Instagram (`app_echo`), envio ou tentativa pelo painel ou pela API ou pausa manual (`panel`) e transferência da IA para a equipe (`handoff`). Sem pausa ou sem motivo gravado, vem `null`.

A CLI mostra o motivo junto à data da pausa. O SDK, o MCP e a CLI com `-o json` preservam códigos novos da API. Trate-os como `null`, como faz a CLI na saída em texto.
