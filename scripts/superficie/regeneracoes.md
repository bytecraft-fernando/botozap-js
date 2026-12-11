# Regenerações da base da superfície

Cada `node scripts/superficie-publica.mjs --regerar --motivo "…"` acrescenta uma entrada
aqui, com o motivo e o que saiu ou mudou da base. Na 1.x, a base só se regenera numa major;
antes do candidato da 1.0, também nas remoções da fase 2 e quando o inventário passa a ver
um limite que o código já tinha.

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
