---
"@botozap/sdk": patch
"@botozap/mcp": patch
---

Sincronizar templates (`templates.sync`, ferramenta `sync_templates`): sem número do WhatsApp conectado, na conta ou no Cliente do `customer_id`, a API responde 422 `no_phone`, o mesmo código das outras rotas, em vez de 404 `not_found`. Um `customer_id` que não é da conta recebe 422 `invalid_customer`, como nas outras rotas. O texto do método e da ferramenta passa a citar os dois códigos.
