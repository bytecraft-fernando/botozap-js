---
"@botozap/cli": patch
---

`webhooks create --active`, `webhooks update --active` e `contacts list --has-customer` recusam valor que não é `true` nem `false` (botozap#423). Antes, a CLI descartava esse valor sem avisar: o `webhooks update --active ture` sozinho mandava a atualização sem campo nenhum e voltava 422 `no_fields` da API, como se nenhum campo tivesse sido informado; com outra flag, como `--url`, saía com 0, aplicava o resto e não mudava o `active`; o `webhooks create` saía com 0 e criava o webhook com o padrão da API; e o `contacts list` saía com 0 e listava sem o filtro. Agora o valor fora da lista é uma recusa local, como nas outras flags booleanas da CLI: código 1, sem chamar a API, e, com `-o json`, `{ "error": { "code", "message", "status": 0 } }` no stderr. A ajuda mostra os valores aceitos dessas três flags. `true` e `false` continuam como antes.
