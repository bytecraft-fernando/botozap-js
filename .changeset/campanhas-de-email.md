---
"@botozap/sdk": minor
"@botozap/cli": minor
"@botozap/mcp": minor
---

Campanhas de e-mail do Cliente (prévia; planos pagos), como em `/v1/email_campaigns`. SDK: o recurso `emailCampaigns`, com `list`, `get`, `create`, `update`, `delete`, `duplicate`, `sendTest`, `schedule`, `unschedule`, `pause`, `resume`, `cancel` e `listRecipients`. O conteúdo vai em `blocks` (título, texto, imagem, botão e divisória), o público em `audience` (todos, com `except_tags` para tirar quem tem uma tag; por `tags` e `contact_ids`; ou por um campo do contato), e `schedule` pede `scheduled_at` ou `start_now: true`.

CLI: `botozap email-campaigns list | get | create | update | delete | duplicate | test | schedule | unschedule | pause | resume | cancel | recipients`. `schedule` pede `--at` ou `--now`; `delete` e `cancel` pedem `--yes`.

MCP: `list_email_campaigns`, `get_email_campaign`, `list_email_campaign_recipients`, `create_email_campaign`, `update_email_campaign`, `duplicate_email_campaign`, `delete_email_campaign`, `test_email_campaign`, `schedule_email_campaign` e `control_email_campaign`, com `broadcasts:read` e `broadcasts:write`, sem sandbox.
