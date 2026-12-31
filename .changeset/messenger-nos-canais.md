---
"@botozap/sdk": minor
"@botozap/cli": minor
"@botozap/mcp": minor
---

Messenger (a Página do Facebook do Cliente) ao lado do WhatsApp e do Instagram. Link de conexão com `channel: "messenger"`, filtro por canal nas contas de canal e nas conversas, e consentimento do contato no canal. SDK: `conversations.reply` responde numa conversa do Messenger, que antes falhava com `malformed_response`. `ConsentChannel` é um tipo fechado e ganhou `messenger`: o código que cobre todos os casos dele precisa do novo. CLI: `setup-links create --channel messenger`, e as mensagens de "digitando", pedido de consentimento e pausa da IA dizem o canal certo. MCP: `reply_to_conversation` responde no Messenger, e as telas mostram o nome do canal e deixam de oferecer template fora do WhatsApp.
