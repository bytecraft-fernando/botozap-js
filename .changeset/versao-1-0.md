---
"@botozap/sdk": major
"@botozap/cli": major
"@botozap/mcp": major
---

SDK, CLI e MCP na 1.0 (botozap#423). A partir da 1.0.0, vale para os três a [política de compatibilidade](https://github.com/bytecraft-fernando/botozap-js/blob/main/COMPATIBILITY.md): ela diz o que muda numa patch, o que muda numa minor e o que só muda numa 2.0. A maior parte das mudanças que quebram saiu antes, no SDK 0.33.0, na CLI 0.28.0 e no MCP 0.30.0. Quem já está nessas versões confere três tipos do SDK antes de atualizar: `AiRouter.classifier.credential_id` e `CommentRule.dm_text` podem vir `null`, e a resposta de `ai.usage.saveBudget` tem tipo próprio. Quem gera tipos a partir do `outputSchema` do MCP também passa a receber `null` em `dm_text`. O que ajustar, desde essas ou de versões anteriores, está no [guia de migração](https://github.com/bytecraft-fernando/botozap-js/blob/main/docs/migracao-1.0.md).
