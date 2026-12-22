---
"@botozap/sdk": minor
"@botozap/cli": minor
"@botozap/mcp": minor
---

Contato de e-mail (prévia; planos pagos), como em `POST /v1/contacts` com `email` no lugar de `wa_id`: nasce no domínio de e-mail ativo do Cliente. SDK: `contacts.create` aceita também `CreateEmailContactParams` (exportado), e `ConsentChannel` ganha `email` (um `switch` exaustivo sobre ele passa a pedir esse caso). O `granted` no canal `email` exige `evidence`: onde e quando a pessoa pediu para receber.

CLI: `botozap contacts create --email <endereço>`, com `--consent-evidence` para gravar o aceite de Marketing; `--wa-id` segue obrigatório sem `--email`. `contacts record-consent` aceita `--channel email`.

MCP: `create_contact` aceita `email`, `channel_account_id` e `consents`, e `record_contact_consent` aceita o canal `email`.
