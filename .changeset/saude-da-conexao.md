---
"@botozap/sdk": minor
"@botozap/mcp": minor
"@botozap/cli": minor
---

Saúde da conexão (botozap#2515): `phoneNumbers.health` passa a devolver o tipo `PhoneNumberHealth`, com `diagnosis` quando o servidor tem a saúde da conexão ligada. É o mesmo diagnóstico do quadro do Início do painel:

- a situação em destaque, com os passos e os botões;
- as três pistas (`receive`, `reply` e `start_conversations`), com onde cada uma para;
- as 14 verificações;
- quem cobra o quê.

`diagnosis` vem `null` quando a leitura falhou, o que não quer dizer que está tudo certo. O tipo novo cabe no antigo (`Record<string, unknown>`): quem já lia a resposta continua funcionando.

MCP: `phone_number_health` anuncia e valida `diagnosis` na saída estruturada, com as listas abertas para valor novo.

CLI: `numbers health` mostra o diagnóstico em texto: a situação, as pistas, como resolver e as verificações. No `-o json`, a resposta sai inteira.
