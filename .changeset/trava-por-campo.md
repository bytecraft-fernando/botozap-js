---
"@botozap/sdk": minor
"@botozap/mcp": minor
---

Trava por campo do contato na configuração do agente (`tool_conditions`), nas leituras `crm.demands.read` e `crm.opportunities.read`. A leitura só roda para o contato da conversa que tem, no campo Sim/Não escolhido, o valor pedido. A busca no CRM, o Radar, a proposta de retomada e a atualização do mesmo tipo seguem a mesma trava; criar continua livre. Fora disso a chamada é recusada com `contact_condition_unmet`, e o agente não recebe nenhuma demanda (ou oportunidade). O agente também não grava nem propõe gravar em campo usado numa trava.

SDK: `AiAgentConfig.tool_conditions`, até 30 itens `{ tool_id, field_key, equals }`, opcional, e o tipo `AiLockableToolId`.

MCP: `ai_agents_save_draft` aceita a chave, que o esquema estrito recusava.

A API responde 422 `condition_field_invalid` quando o campo não existe ou não é Sim/Não.
