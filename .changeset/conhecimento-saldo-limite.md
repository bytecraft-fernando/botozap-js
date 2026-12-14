---
"@botozap/sdk": minor
"@botozap/cli": patch
"@botozap/mcp": patch
---

Busca e diagnóstico do conhecimento reconhecem `422 insufficient_credit`
(saldo disponível insuficiente) e `422 budget_exceeded` (a operação excederia
o limite mensal do Cliente). Corrija o saldo ou o limite antes de repetir.
Se a indexação falhar, aguarde as tentativas da fila e releia a fonte. Só
reindexe se `status` continuar `failed` e `last_error` indicar a mesma recusa.
Em `503 embedding_unavailable`, aguarde alguns minutos antes de repetir a busca.
