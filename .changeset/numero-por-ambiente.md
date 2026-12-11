---
"@botozap/mcp": minor
"@botozap/sdk": patch
---

Número por ambiente em `/v1/phone_numbers/{id}` (botozap#847). Com a chave sandbox, a ferramenta `get_phone_number` passa a aparecer no MCP, e `phoneNumbers.get` lê o número do sandbox, como a lista; o número do outro ambiente responde 404 `not_found`. Nas configurações do número, nas conversas antigas, na reinscrição dos webhooks e na saúde, o número do sandbox responde 404 `not_found` à chave de produção (antes, 409 `sandbox_not_supported`; na saúde, 200 com `readiness.state: "sandbox"`), e a chave sandbox recebe 403 `sandbox_forbidden`. O mesmo vale para o rótulo e a remoção do número (`phoneNumbers.update`, `phoneNumbers.delete` e `update_phone_number`): com a chave de produção, o número do sandbox passa a responder 404 `not_found` (antes, 200 e 204). As descrições das ferramentas e a documentação dos métodos passam a dizer isso. `sandbox_not_supported` continua em `BotoZapErrorCode`: a edição de template no sandbox ainda o devolve (422).
