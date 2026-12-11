---
"@botozap/cli": patch
---

A saída de texto da CLI (tabelas, detalhes, linhas e a mensagem de erro) mostra os caracteres de controle como visíveis (botozap#423). O C0 e o DEL viram o símbolo do Unicode para o caractere, como `␛` para o ESC e `␊` para a quebra de linha, e o C1 vira `�`. Uma sequência de escape que viesse num campo aparece como texto, sem mudar o terminal. O TAB continua como está. Na tabela, quebra de linha e TAB continuam virando espaço, como antes. No detalhe, um valor com várias linhas continua nas linhas de baixo, recuado até a coluna dos valores. Acento, emoji e o resto do texto saem iguais.

No `-o json`, o JSON do resultado, no stdout, e o do erro, no stderr, passam a escapar também o DEL e o C1, de `\u007f` a `\u009f`, como o C0 já saía escapado. O JSON continua válido, e o `JSON.parse` devolve o mesmo valor de antes.
