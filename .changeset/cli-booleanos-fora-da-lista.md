---
"@botozap/cli": patch
---

`webhooks create --active`, `webhooks update --active` e `contacts list --has-customer` recusam valor que não é `true` nem `false` (botozap#423). Antes, `--active ture` era ignorado: o `webhooks update` saía com 0 sem mudar nada, o `webhooks create` criava o webhook com o padrão da API e o `contacts list` listava sem o filtro. Agora o valor fora da lista é erro de uso, como nas outras flags booleanas da CLI: código 1 e, com `-o json`, `{ "error": { "code", "message", "status": 0 } }` no stderr, sem chamar a API. A ajuda mostra os valores aceitos dessas três flags. `true` e `false` continuam como antes.
