---
"@botozap/mcp": patch
"@botozap/sdk": patch
"@botozap/cli": patch
---

Saúde do número (`phoneNumbers.health`, `botozap numbers health`, ferramenta `phone_number_health`): com a forma de pagamento da conta travada na Meta (`readiness.reason` `meta_payment_method`), a API passou a conferir se a Meta já liberou e, se liberou, tira o bloqueio na hora, como o "Já resolvi" do aviso do painel. A resposta traz `checks.meta_payment_method`: `cleared` (a Meta liberou e o bloqueio saiu), `blocked` (ainda não liberou) ou `unknown` (a Meta não respondeu agora). O texto da ferramenta, do método e dos READMEs passa a contar isso; o contrato de `checks` já era aberto, então nada muda no código.
