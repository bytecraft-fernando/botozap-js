---
"@botozap/sdk": minor
"@botozap/mcp": minor
"@botozap/cli": patch
---

Mensagem editada e apagada (botozap#2160, #2162 e #2165). SDK: `messages.get` traz `versions`, o que a mensagem dizia antes de cada edição, da mais antiga à mais nova; cada item é um `MessageVersion` (exportado) com `type`, `content`, `replaced_at` e `edited_by` (`contact` ou `team`). A lista vem vazia quando a mensagem nunca foi editada, e com `content.edited.count` maior que o tamanho dela, alguma versão não ficou guardada. A marca `content.edited` vale também no WhatsApp, não só no Instagram. O JSDoc de `Conversation.last_message` cita `revoked_at`, e o de `BotoZapEvent.type` cita `whatsapp.message.contact_edited` (o conteúdo novo em `data.edit.content` e o anterior em `data.edit.previous_content`, quando a BotoZap já tinha a mensagem) e `whatsapp.message.contact_revoked` (`data.message.revoked_at`, sem o conteúdo apagado).

MCP: no catálogo completo, `get_message` passa `versions` adiante, e `get_conversation` e `list_conversations` passam `last_message.revoked_at`, que o esquema de saída descartava. A descrição de `get_message` explica `versions`. A definição do perfil `assistant` (app do ChatGPT) não muda.

CLI: a ajuda de `messages get` cita `versions`, que o comando já imprime.
