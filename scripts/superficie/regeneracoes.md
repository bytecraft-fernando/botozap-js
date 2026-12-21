# Regenerações da base da superfície

Cada `node scripts/superficie-publica.mjs --regerar --motivo "…"` acrescenta uma entrada
aqui, com o motivo e o que saiu ou mudou da base. Entre candidatas da 1.0, registre assim
uma quebra documentada no guia de migração e no changeset. A partir da 1.0.0 estável,
a regeneração só cabe numa nova major. Antes da primeira candidata, também serviu para
as remoções da fase 2 e para registrar limites que o código já aplicava.

## 2026-12-11

O inventário passa a ver os valores das flags que a CLI já validava dentro da ação (-o, --type, --tag, --sort, --outcome, --purpose, --days, --format e os booleanos true/false). Nenhum valor aceito mudou: a lista agora fica junto da flag, a validação usa a mesma lista e o gate a congela (revisão do #124, achado 2).

Saiu ou mudou:

- botozap (opção global) --output: aceitava qualquer valor e passou a aceitar só human, json
- botozap channel-accounts comment-ai set --enabled: aceitava qualquer valor e passou a aceitar só true, false
- botozap channel-accounts comment-rules create --live: aceitava qualquer valor e passou a aceitar só true, false
- botozap channel-accounts comment-rules create --next-post: aceitava qualquer valor e passou a aceitar só true, false
- botozap channel-accounts comment-rules create --require-follow: aceitava qualquer valor e passou a aceitar só true, false
- botozap channel-accounts comment-rules update --active: aceitava qualquer valor e passou a aceitar só true, false
- botozap channel-accounts comment-rules update --live: aceitava qualquer valor e passou a aceitar só true, false
- botozap channel-accounts comment-rules update --next-post: aceitava qualquer valor e passou a aceitar só true, false
- botozap channel-accounts comment-rules update --require-follow: aceitava qualquer valor e passou a aceitar só true, false
- botozap channel-accounts message-rules create --require-follow: aceitava qualquer valor e passou a aceitar só true, false
- botozap channel-accounts message-rules update --require-follow: aceitava qualquer valor e passou a aceitar só true, false
- botozap conversations mark-send --outcome: aceitava qualquer valor e passou a aceitar só sent, not_sent
- botozap conversations request-consent --purpose: aceitava qualquer valor e passou a aceitar só marketing, utility
- botozap messages list --sort: aceitava qualquer valor e passou a aceitar só created_at, event_at
- botozap messages send-interactive --tag: aceitava qualquer valor e passou a aceitar só human_agent
- botozap messages send-media --type: aceitava qualquer valor e passou a aceitar só image, video, audio, document
- botozap numbers history-import set --days: aceitava qualquer valor e passou a aceitar só 0, 30, 180
- botozap numbers qr create --format: aceitava qualquer valor e passou a aceitar só PNG, SVG
- botozap numbers qr get --format: aceitava qualquer valor e passou a aceitar só PNG, SVG

## 2026-12-11

O --active de webhooks create e update e o --has-customer de contacts list só tinham efeito com true ou false: a CLI descartava outro valor, como --active ture, sem avisar (botozap#423). O webhooks update com --active ture sozinho mandava a atualização sem campo e voltava 422 no_fields da API; com outra flag, saía com 0 sem mudar o active. O webhooks create saía com 0 e criava com o padrão da API, e o contacts list saía com 0 e listava sem o filtro. Agora o valor fora da lista é recusa local no formato pedido, como nas outras flags booleanas da CLI, e o gate congela a lista. Nenhum valor que tinha efeito deixou de ser aceito.

Saiu ou mudou:

- botozap contacts list --has-customer: aceitava qualquer valor e passou a aceitar só true, false
- botozap webhooks create --active: aceitava qualquer valor e passou a aceitar só true, false
- botozap webhooks update --active: aceitava qualquer valor e passou a aceitar só true, false

## 2026-12-14

Entre candidatas da 1.0, AiRouter.classifier.credential_id passa de string para string | null na leitura. AiRouterConfig permite omitir o classificador na Conta no crédito. O teto em dólar continua obrigatório no PATCH. Para mantê-lo ao gravar o teto em reais, reenvie monthly_limit_usd do GET. O valor null apaga o teto em dólar. Veja docs/migracao-1.0.md.

Saiu ou mudou:

- AiRouter (resposta: o tipo novo tem de caber no antigo)
- AiRouterConfig (resposta: o tipo novo tem de caber no antigo)
- client.ai.routers.list (aceita a chamada antiga e devolve o que cabia no retorno antigo)
- client.ai.routers.get (aceita a chamada antiga e devolve o que cabia no retorno antigo)
- client.ai.routers.create (aceita a chamada antiga e devolve o que cabia no retorno antigo)
- client.ai.routers.update (aceita a chamada antiga e devolve o que cabia no retorno antigo)
- client.ai.routers.operation (aceita a chamada antiga e devolve o que cabia no retorno antigo)

## 2026-12-21

Entre candidatas da 1.0, CommentRule.dm_text passa de string para string | null na leitura: a regra de comentário só com resposta pública (botozap #2567) não manda direct, e a API devolve dm_text null para ela desde 21/12/2026. CreateCommentRuleParams.dm_text fica opcional com resposta pública. Acréscimos: match_mode na regra, e reply_mode, instructions, reply_in_threads, ads_enabled e ads_instructions na IA de comentários (botozap #2569). Veja docs/migracao-1.0.md.

Saiu ou mudou:

- CommentRule (resposta: o tipo novo tem de caber no antigo)
- client.channelAccounts.listCommentRules (aceita a chamada antiga e devolve o que cabia no retorno antigo)
- client.channelAccounts.getCommentRule (aceita a chamada antiga e devolve o que cabia no retorno antigo)
- client.channelAccounts.createCommentRule (aceita a chamada antiga e devolve o que cabia no retorno antigo)
- client.channelAccounts.updateCommentRule (aceita a chamada antiga e devolve o que cabia no retorno antigo)
