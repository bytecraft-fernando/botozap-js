---
"@botozap/sdk": minor
"@botozap/mcp": minor
---

Fechar a conversa parada (botozap#2438): a configuração da versão do agente aceita `idle_close_hours` (1, 2, 4, 8, 12, 24, 48 ou 72), as horas sem o contato escrever até o BotoZap fechar na Inbox a conversa que o agente respondeu por último. É o mesmo Fechar da Inbox: se o contato escrever de novo, a conversa reabre e a IA começa um atendimento novo. Não fecha com a IA pausada, resposta esperando aprovação, caso aberto, régua, retorno combinado ou envio saindo. Sem a chave, nada fecha sozinho.

MCP: o rascunho do agente (`ai_agents_save_draft`) aceita `idle_close_hours` e recusa outro tempo.
