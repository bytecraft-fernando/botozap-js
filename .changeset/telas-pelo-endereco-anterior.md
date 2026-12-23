---
"@botozap/mcp": patch
---

MCP: as telas abrem também pelo endereço de uma versão anterior. O endereço de cada tela muda quando ela muda, e o app pode guardar o antigo por um tempo. Até aqui, o servidor atualizado recusava esse endereço e a tela não abria. Agora ele responde com a tela atual, para as mesmas contas que já têm telas. A lista de ferramentas e a de telas não mudam.
