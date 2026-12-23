---
"@botozap/mcp": patch
---

**Correção: atualize se você lê ou regrava o público de campanhas de e-mail pelo MCP 1.0.0.** Nessa versão, a campanha para todos menos quem tem certas tags (`except_tags`) aparecia como `{ "kind": "all" }`, sem a exclusão. Regravar esse público com `update_email_campaign` apagava a exclusão, e a campanha passava a incluir quem estava de fora. A campanha com público escolhido (`selection`) aparecia sem as tags e sem os contatos.

A partir da 1.1.0, as ferramentas de campanha mostram o público inteiro, e `update_email_campaign` aceita de volta o que elas mostram. Se você regravou o público de uma campanha pelo MCP 1.0.0, confira-o antes de agendar.
