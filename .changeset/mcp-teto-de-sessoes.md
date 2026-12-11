---
"@botozap/mcp": patch
---

Teto de sessões do MCP por HTTP por Conta e pela memória do processo (botozap#423). Uma Conta mantém no máximo 8 sessões ao mesmo tempo, somadas todas as credenciais dela (`BOTOZAP_MCP_MAX_SESSIONS_PER_ACCOUNT`), e, acima de 70% do limite do heap do processo, a sessão nova é recusada (`BOTOZAP_MCP_MAX_HEAP_PERCENT`); as sessões abertas seguem. No teto da Conta, como no da chave, a sessão mais antiga sem `POST` ou `DELETE` em andamento cede a vaga: primeiro uma da mesma credencial e, sem ela, uma de outra credencial da mesma Conta. Sessão de outra Conta nunca cede. A recusa é a mesma do teto por chave: `429` JSON-RPC `-32000`, "Limite de sessões MCP atingido.", e a vaga volta quando uma sessão fecha ou é recolhida. A requisição atendida sem sessão, quando o id da sessão é desconhecido, também é recusada acima desse percentual.
