---
"@botozap/sdk": minor
"@botozap/cli": minor
"@botozap/mcp": minor
---

**Ajuste de tipos antes da 1.0.0.** No SDK, `AiRouter.classifier.credential_id` passa de `string` para `string | null`. Confira a credencial antes de usá-la. Na Conta marcada no crédito, o classificador usa a chave da plataforma e pode voltar com modelo vazio. SDK, CLI e MCP aceitam criar e atualizar o roteador com o classificador ausente, nulo, vazio ou completo. Omitir ao atualizar mantém o gravado. Na Conta sem a marca, ele continua obrigatório e completo.

O teto mensal do Cliente aceita `monthly_limit_brl` só na Conta no crédito. Em `warn` e `block`, informe ao menos um limite. Omitir `monthly_limit_usd` remove o teto em dólar. Omitir `monthly_limit_brl` mantém o teto em reais. A leitura traz também `spent_brl` e `reserved_brl`. Para tipar a gravação sem esses totais, use `AiOutput<"usage", "saveBudget">` no lugar de `AiBudget`. Veja o [guia de migração](https://github.com/bytecraft-fernando/botozap-js/blob/main/docs/migracao-1.0.md).
