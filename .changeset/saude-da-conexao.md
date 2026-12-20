---
"@botozap/sdk": minor
"@botozap/mcp": minor
"@botozap/cli": minor
---

Saúde da conexão (botozap#2515): `phoneNumbers.health` passa a devolver o tipo `PhoneNumberHealth`, com `diagnosis` quando o servidor tem a saúde da conexão ligada. É o mesmo diagnóstico do quadro do Início do painel:

- a situação em destaque, com os passos e os botões;
- as três pistas (`receive`, `reply` e `start_conversations`), com onde cada uma para;
- as verificações (o saldo da IA só com o escopo `agents:read`);
- quem cobra o quê (a assinatura do BotoZap só com `billing:read`; o saldo da IA só com `agents:read`).

`diagnosis` vem `null` quando não dá para dizer agora: a leitura falhou, a Meta não respondeu ou o acesso do número não está guardado. Isso não quer dizer que está tudo certo. O tipo novo cabe no antigo (`Record<string, unknown>`): quem já lia a resposta continua funcionando.

MCP: `phone_number_health` anuncia e valida `diagnosis` na saída estruturada, com as listas abertas para valor novo.

CLI: `numbers health` mostra o diagnóstico em texto: a situação, as pistas, como resolver e as verificações. No `-o json`, a resposta sai inteira.
