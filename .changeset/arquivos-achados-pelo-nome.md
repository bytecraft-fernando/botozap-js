---
"@botozap/sdk": minor
"@botozap/mcp": minor
"@botozap/cli": patch
---

Arquivos achados pelo nome (botozap#2423): uma segunda biblioteca de arquivos do agente, de até 5.000 por cliente, que o agente procura pelo nome que o contato disse, como "lote 313". SDK: `ai.files.upload` aceita `lookup: true` (nome repetido volta 409 `file_name_taken`); `ai.files.list` aceita `lookup: true`, `q` (até 200 caracteres) e `limit` (1 a 50) para buscar como o agente acha, com o tipo `AiAgentFileLookupQuery` (exportado); `AiAgentFile` traz `lookup`; a configuração da versão aceita `file_lookup`. Sem `lookup`, a lista e o upload seguem como antes.

MCP: `ai_files_upload` aceita `lookup`, `ai_files_list` aceita `lookup`, `q` e `limit`, e o rascunho do agente aceita `file_lookup`.

CLI: `ai files upload` aceita `lookup` no JSON de entrada, e `ai files list` aceita `lookup`, `q` e `limit`.
