---
"@botozap/sdk": patch
"@botozap/cli": patch
"@botozap/mcp": patch
---

MCP: `create_journey` e `update_journey` aceitam `template_variables` do `variable_map` com até 4.096 caracteres. A chave tinha o teto de 200 das origens, e por isso copiar o `variable_map` de `get_journey` falhava em template com muitas variáveis. As origens de cada posição continuam com até 200 caracteres. A descrição de `update_journey` explica o 422 de quando as variáveis do template mudaram na Meta, e a de `get_journey` explica `pause_reason`.

SDK: a documentação de `Journey.pause_reason` cita `variable_unmapped` e `template_unsupported`.

CLI: a ajuda de `numbers sync` e o README citam o link de setup como outro jeito de resolver `reconnect_required`.

Política de compatibilidade: o domínio de e-mail do Cliente (os quatro métodos de `customers`, `botozap email-domain` e as quatro ferramentas do MCP) e o contato de e-mail (a criação com `email` e o canal `email` nos consentimentos) estão em prévia, e o formato pode mudar numa minor da 1.x. O README do MCP e a política também dizem que a entrada fora do `inputSchema` é recusada pelo protocolo, só em texto.
