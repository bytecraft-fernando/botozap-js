---
"@botozap/sdk": minor
"@botozap/cli": patch
"@botozap/mcp": patch
---

Busca e diagnóstico do conhecimento reconhecem `422 insufficient_credit` (saldo
zerado) e `422 budget_exceeded` (limite mensal do Cliente atingido). Corrija o
saldo ou o limite antes de repetir. Se a fonte falhou com um desses códigos em
`last_error`, reindexe-a após a correção. Em `503 embedding_unavailable`, aguarde
alguns minutos antes de repetir a busca.
