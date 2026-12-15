---
"@botozap/sdk": minor
"@botozap/mcp": minor
---

Trava por campo do contato na configuração do agente (`tool_conditions`). A ferramenta só roda para o contato da conversa que tem, no campo Sim/Não escolhido, o valor pedido. Fora disso a chamada é recusada com `contact_condition_unmet`, e o agente não recebe nenhum dado. O agente também não grava em campo usado numa trava.

SDK: `AiAgentConfig.tool_conditions`, até 30 itens `{ tool_id, field_key, equals }`, opcional.

MCP: `ai_agents_save_draft` aceita a chave, que o esquema estrito recusava.

A API responde 422 `condition_field_invalid` quando o campo não existe ou não é Sim/Não.
