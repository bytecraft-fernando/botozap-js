---
"@botozap/sdk": minor
"@botozap/cli": minor
"@botozap/mcp": minor
---

Domínio de e-mail do Cliente, de onde saem as campanhas do e-mail marketing (prévia; planos pagos), como em `/v1/customers/:id/email_domain`. SDK: `customers.getEmailDomain`, `connectEmailDomain` (o domínio do site e o remetente: `from_local_part`, `from_name` e `reply_to`; o mesmo domínio de novo troca só o remetente), `checkEmailDomain` (confere o DNS na hora, uma vez a cada 10 segundos) e `disconnectEmailDomain`, com os tipos `EmailDomain`, `EmailDomainDnsRecord` e `ConnectEmailDomainParams` exportados. Fora da prévia, a API responde 403 `email_not_enabled`, que `isPlanError` não trata como plano; no Free, 403 `plan_restricted`.

CLI: `botozap email-domain get | connect | check | disconnect` com `--customer`; `disconnect` pede `--yes`.

MCP: `get_email_domain`, `connect_email_domain`, `check_email_domain` e `disconnect_email_domain`, com `numbers:read` e `numbers:write`, sem sandbox. Pelo OAuth, só ler e conferir.
