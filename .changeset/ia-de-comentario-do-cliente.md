---
"@botozap/sdk": minor
"@botozap/cli": minor
"@botozap/mcp": minor
---

Regra de comentário só com resposta pública e modo exatamente igual (botozap #2567), e IA de comentários no jeito do cliente (botozap #2569).

SDK: `CommentRule.dm_text` passa a `string | null` (ajuste de tipos antes da 1.0.0, no [guia de migração](https://github.com/bytecraft-fernando/botozap-js/blob/main/docs/migracao-1.0.md)), e `CreateCommentRuleParams.dm_text` fica opcional quando a regra tem resposta pública. `match_mode` (`word` ou `exact`) na leitura, na criação e na edição. `InstagramCommentAi` e `UpdateCommentAiParams` ganham `reply_mode`, `instructions`, `reply_in_threads`, `ads_enabled` e `ads_instructions`; `daily_limit` vai de 1 a 2000.

MCP: `create_comment_rule` aceita a regra sem `dm_text` e `match_mode`; `update_comment_rule` aceita `dm_text: null` e `match_mode`; a saída das regras aceita `dm_text: null` (antes, listar uma regra só pública quebrava na validação da saída). `update_instagram_comment_ai` aceita os campos novos e `daily_limit` até 2000, e a saída de `get_instagram_comment_ai` deixa de quebrar com teto acima de 200.

CLI: `comment-rules create` aceita a regra sem `--dm-text` com resposta pública e `--match-mode`; `comment-rules update` aceita `--clear-dm-text` e `--match-mode`; `comment-ai set` aceita `--reply-mode`, `--instructions`, `--clear-instructions`, `--reply-in-threads`, `--ads-enabled`, `--ads-instructions`, `--clear-ads-instructions` e `--daily-limit` até 2000.
