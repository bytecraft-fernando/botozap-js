---
"@botozap/mcp": patch
---

Manutenção de dependências, sem mudança nas ferramentas (botozap#423): o `zod` passa para a `4.6.7`, e o `@openai/mcp-extensions` sai das dependências. Quem instala o pacote deixa de ver o aviso do `npm audit` sobre o `zod` (GHSA-mrhx-c7xc-m3w5). O catálogo continua igual, com os mesmos schemas de entrada e de saída. O formulário nativo de `review_template_variables` é pedido ao app no mesmo formato, e a resposta do app passa a ser limitada pelo próprio formulário: um campo que ele não pediu é ignorado, em vez de voltar em `variables`.
