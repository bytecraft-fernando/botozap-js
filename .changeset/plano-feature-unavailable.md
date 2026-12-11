---
"@botozap/sdk": minor
---

`isPlanError` passa a reconhecer `feature_unavailable`, que entra no fim de `PLAN_ERROR_CODES`. A API recusa o recurso fora do plano com `plan_restricted` (403 ou 422, conforme a rota) ou com `feature_unavailable`: 403 no CRM (`opportunities`, `demands`) e no Radar, leituras incluídas, e 422 nas propostas comerciais da IA, numa Conta que tem os agentes de IA e não tem o CRM. Até aqui, o 403 do CRM e do Radar não contava como recusa de plano. Um caso usa o mesmo código e não é plano: a regra de comentário com `live: true` responde 422 `feature_unavailable` enquanto as lives estão em liberação. Ali `isPlanError` passa a ser `true`, mas assinar não resolve. O `code` estreitado por `isPlanError` ganha o valor novo: um `switch` que cobre todos os valores precisa tratar `feature_unavailable`.
