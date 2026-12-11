---
"@botozap/cli": minor
---

Superfície da 1.0 (botozap#423, fase 2), ainda na `0.x`. Algumas mudanças quebram; o que fazer em cada uma está no [guia de migração](https://github.com/bytecraft-fernando/botozap-js/blob/main/docs/migracao-1.0.md#cli-botozapcli).

- Todo comando que apaga, remove, cancela, revoga, desconecta ou limpa pede `--yes`, e o `ai routers archive` também: 27 comandos, contra 3 antes. Num terminal a CLI pergunta; fora dele, recusa sem chamar a API, com o código `confirmation_required` (antes, `error`). Resposta negativa e Ctrl+D na pergunta também recusam com esse código; antes, o Ctrl+D saía como `error` ou, com o stderr redirecionado, terminava com código 0.
- Os comandos `ai` crescem com o `@botozap/sdk` instalado: operação nova do SDK vira comando e funciona de ponta a ponta. Ela pede `--yes` quando o método é DELETE ou quando muda dado e tem no nome, em qualquer posição, uma palavra como `delete`, `remove`, `purge`, `discard` ou `uninstall` (`bulk-delete`, `discard-draft`); uma leitura (GET) nunca pede. Operação ou grupo novo com o nome de um comando próprio da CLI (como `ai files upload`) fica de fora; antes, o nome repetido derrubava a CLI inteira.
- Erros locais (`config_error`, `confirmation_required` e o `error` genérico) saem com `status: 0` no `-o json`.
- `messages send` e `messages send-interactive` recusam duas fontes de JSON ao mesmo tempo (`--json`, `--input-file`, `--stdin`), em vez de ignorar uma delas calados.
- `-o` aceita maiúsculas (`-o JSON`) e recusa formato desconhecido como erro de uso, em vez de cair calado no formato humano.
- `login` lê a chave sem quebra de linha no fim (`printf %s "$CHAVE" | botozap login`) e trata stdin vazio ou Ctrl+D como nenhuma chave. Antes, a chave sem quebra e o stdin vazio terminavam com código 0 sem gravar nem avisar.
- `login`, `config set` e `config path` respondem em JSON com `-o json`, sempre com a chave mascarada. No `login`, o stderr fica vazio: só a pergunta da chave aparece ali, e só quando o stdin é um terminal.
- Operação sem corpo de resposta imprime `{ "success": true }`, como o MCP. `contacts`, `customers`, `webhooks`, `conversations` e `numbers qr delete` mantêm `"deleted": true`, e `billing slots cancel` mantém `"canceled": true`, ao lado de `success`.

Descontinuado, funciona até a 2.0:

- `--input` vira `--input-file` em `messages send`, `messages send-interactive`, `comment-rules create`/`update`, `message-rules create`/`update` e `messenger-profile update`. `--input` continua aceito, com aviso no stderr no formato humano; com `-o json`, sem aviso, e o stderr fica só com o JSON de erro.

O README lista todos os comandos (faltavam `ai`, `appointments`, `saved-replies`, `inbox-tools`, `opportunities`, `demands`, `radar`, `journeys`, `assignments`, `calendar`, `contact-stages`, `contact-fields`, `numbers sync` e `numbers resubscribe-webhooks`), e o pacote passa a levar o `CHANGELOG.md`.
