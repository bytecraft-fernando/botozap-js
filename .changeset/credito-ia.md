---
"@botozap/sdk": minor
"@botozap/cli": minor
"@botozap/mcp": minor
---

Consulte o saldo e o extrato do crédito de IA, inclusive o gasto por Cliente, com `agents:read`.
As sete operações de `client.ai.credit`, `botozap ai credit` e `ai_credit_*` também permitem listar, gerar e consultar recargas por Pix e conferir o pagamento com chave live e escopo de cobrança. O MCP entrega o QR como imagem e o copia e cola em texto.

Só se reaproveita uma recarga da mesma Conta e valor criada há menos de
30 minutos e ainda em preparação, envio, pendente ou com resultado incerto.
Após o pagamento, repetir pode gerar outra cobrança. Em 429, 502 ou queda de
rede, consulte a recarga pelo ID, a lista de abertas ou o extrato antes de
criar de novo.
