---
"@botozap/mcp": minor
"@botozap/sdk": minor
"@botozap/cli": minor
---

Importar planilha no CRM (`demands.import` e `opportunities.import`, `botozap demands import` e `botozap opportunities import`, ferramentas `import_demands` e `import_opportunities`): o botão Importar planilha de Oportunidades e demandas pela API (`POST /v1/{demands,opportunities}/import`). Cria ou atualiza até 500 registros numa chamada, cada um ligado ao contato do Cliente achado pelo telefone (só contatos do WhatsApp) ou pelo `contact_id`. Com `key_field`, a linha com o mesmo valor no mesmo contato atualiza o registro em vez de criar outro; `new_fields` cria como Texto os campos que faltam (pede também `contacts:write` e a chave de produção). Devolve `created`, `updated`, `records` e `refused`, uma linha por recusa com `line`, `code` e `message`, sem desfazer as outras.
