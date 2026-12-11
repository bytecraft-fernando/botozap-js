---
"@botozap/mcp": patch
---

MCP no HTTP: o servidor montado para um `initialize` que o transporte recusa (`406` ou `415`), ou para uma requisição sem sessão cujo cliente desiste antes da resposta, é fechado ao fim da requisição e solta as assinaturas de Eventos (botozap#423). Antes, ele ficava na memória do processo, fora da contagem de sessões.
