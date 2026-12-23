---
"@botozap/sdk": minor
"@botozap/cli": minor
"@botozap/mcp": minor
---

Campanha de e-mail (prévia; planos pagos): duas formas novas de escolher o público em `audience`. `{ kind: "all", except_tags }` envia a todos, menos a quem tem uma das tags. `{ kind: "selection", tags, contact_ids }` envia a quem tem uma das tags e aos contatos escolhidos (até 500), sem repetir. Só recebe quem deu o aceite de Marketing no e-mail.

SDK: os dois formatos nos tipos, em `EmailCampaignAudience`. Um `switch` que confere com `never` todos os valores de `audience.kind` passa a pedir o caso `selection`. CLI: o README descreve os dois formatos no `audience` do `--input-file` de `botozap email-campaigns create` e `update`; a 1.0.0 já os enviava. MCP: os dois formatos em `create_email_campaign` e `update_email_campaign`, e na saída das ferramentas de campanha.
