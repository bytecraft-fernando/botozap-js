---
"@botozap/sdk": minor
"@botozap/cli": minor
"@botozap/mcp": minor
---

A cota de e-mails do Cliente e o pacote avulso (prévia; planos pagos). A campanha traz `quota`, com o que resta no mês (`available`), e `pause_reason` pode ser `quota`. Agendar ou continuar sem saldo responde 409 `email_quota_exceeded`.

SDK: o recurso `emailPacks`, com `list`, `create`, `get`, `getPix` e `check`. CLI: `botozap email-packs list | create | get | pix | check`. MCP: `list_email_packs`, `create_email_pack`, `get_email_pack`, `get_email_pack_pix` e `check_email_pack`. Pedem chave de API com `billing:read` ou `billing:write`; não funcionam por OAuth nem no sandbox.
