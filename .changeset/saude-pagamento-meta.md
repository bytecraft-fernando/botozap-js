---
"@botozap/mcp": patch
"@botozap/sdk": patch
"@botozap/cli": patch
---

Saúde do número (`phoneNumbers.health`, `botozap numbers health`, ferramenta `phone_number_health`): com o token aceito e a forma de pagamento da conta travada na Meta (bloqueio `meta_payment_method`, mesmo que outro motivo venha antes em `readiness`), a API passou a conferir se a Meta já liberou e, se liberou, tira o bloqueio na hora, como o "Já resolvi" do aviso do painel. A resposta traz `checks.meta_payment_method`: `cleared` (a Meta liberou e o bloqueio saiu), `blocked` (ainda não liberou) ou `unknown` (não deu para conferir agora). O texto da ferramenta, do método e dos READMEs passa a contar isso; o contrato de `checks` já era aberto, então nada muda no código.
