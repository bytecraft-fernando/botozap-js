---
"@botozap/cli": patch
---

A ajuda mostra os valores aceitos das flags que a CLI já validava sozinha: `-o, --output` (`human`, `json`), `messages send-media --type`, `messages send-interactive --tag`, `messages list --sort`, `conversations mark-send --outcome`, `conversations request-consent --purpose`, `numbers history-import set --days`, `numbers qr create`/`get --format` e as flags `true`/`false` de `channel-accounts` (`--enabled`, `--live`, `--require-follow`, `--next-post`, `--active`). Nada muda no que cada flag aceita nem nos erros: valor fora da lista continua saindo com a mesma mensagem e, com `-o json`, no JSON de erro.
