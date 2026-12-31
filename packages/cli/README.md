# @botozap/cli

CLI dev-first para a **API pública do BotoZap** — a plataforma multi-tenant sobre a
WhatsApp Cloud API oficial, também com o Instagram e o Messenger. Envie mensagens, gerencie contatos,
clientes, números, templates e webhooks direto do terminal ou de scripts.

A CLI é uma casca fina sobre o SDK oficial [`@botozap/sdk`](../sdk) — toda chamada de
rede passa por ele.

> Requer **Node ≥ 22.12**. Projeto usa **pnpm** (nunca npm/npx/yarn/bun).

> **Status: estável.** Comandos, flags e a saída com `-o json` seguem a
> [política de compatibilidade](https://github.com/bytecraft-fernando/botozap-js/blob/main/COMPATIBILITY.md)
> em toda a `1.x`, exceto o que ela lista em prévia.
> O que mudou antes da `1.0` está no
> [guia de migração para a 1.0](https://github.com/bytecraft-fernando/botozap-js/blob/main/docs/migracao-1.0.md). A [API REST](https://botozap.com.br/docs)
> é a interface oficial e estável — se algo faltar na CLI, chame
> `https://botozap.com.br/api/v1` direto (`curl` + `Authorization: Bearer`).
> A CLI cobre hoje um SUBCONJUNTO da API: transmissões (`broadcasts`) existem
> no SDK/REST, mas ainda não têm comando. Bugs:
> [issues do monorepo](https://github.com/bytecraft-fernando/botozap-js/issues)
> — nunca inclua sua chave de API no relato.

## Instalação

Instalação global com pnpm:

```bash
pnpm add --global @botozap/cli
botozap --version
```

Para experimentar sem instalar globalmente:

```bash
pnpm dlx @botozap/cli --help
```

## Autenticação

A CLI fala com `/api/v1` autenticando com o header `Authorization: Bearer bz_live_…`
(herdado do SDK). O servidor também aceita o legado `X-API-Key`, mas a CLI agora envia
**Bearer**. A chave é criada no painel do BotoZap, em **/chaves**.

A chave (e a URL base) são resolvidas nesta **ordem de prioridade**:

| Item     | 1º (maior)        | 2º                   | 3º                          | padrão                          |
| -------- | ----------------- | -------------------- | --------------------------- | ------------------------------- |
| API key  | `--api-key`       | `BOTOZAP_API_KEY`    | `~/.botozap/cli/config.json`| —                               |
| URL base | `--api-url`       | `BOTOZAP_API_URL`    | `~/.botozap/cli/config.json`| `https://botozap.com.br/api/v1` |

O `config.json` fica em `~/.botozap/cli/`; para usar outro diretório, defina
`BOTOZAP_CONFIG_DIR` (ex.: `BOTOZAP_CONFIG_DIR=/caminho/do/config botozap login`).

> **Segurança:** prefira `BOTOZAP_API_KEY` (env) ou `botozap login` a passar
> `--api-key` na linha de comando — argumentos de CLI ficam no histórico do shell
> e visíveis em `ps`/argv. A flag existe para conveniência e CI, mas trata a chave
> como segredo em argv. O `config.json` é gravado com permissão `0600` (diretório `0700`).

### Gravando a chave

```bash
# stub amigável: explica /chaves e oferece colar a chave
botozap login

# sem perguntar (CI); a chave fica no histórico do shell
botozap login --api-key bz_live_xxxxxxxxxxxx

# direto
botozap config set apiKey bz_live_xxxxxxxxxxxx
botozap config set baseUrl https://botozap.com.br/api/v1

botozap config get     # mostra config (apiKey mascarada)
botozap config path    # caminho do config.json
```

Com `-o json`, `login`, `config set` e `config path` também respondem em JSON,
sempre com a chave mascarada: `config get` traz `{ "apiKey", "baseUrl" }`,
`config set` acrescenta `"path"`, `config path` traz `{ "path" }` e `login` traz
`{ "saved", "path", "apiKey" }`. No `login`, o stdout leva só o JSON e o stderr
fica vazio, sem instruções nem avisos; a pergunta da chave só aparece, no stderr,
quando o stdin é um terminal.

> **`botozap login` é um stub.** O BotoZap ainda não tem login OAuth por navegador;
> o comando apenas instrui a criar a chave em `/chaves` e grava
> a chave colada no config local.

### Verificando

```bash
botozap status
# Autenticado. Conta acessível.
# URL base       https://botozap.com.br/api/v1
# Origem da chave config
# Números        3
```

## Saída: humano vs. JSON

Por padrão a saída é **humana** (tabelas/linhas compactas). Para scripts, use
`-o json` (ou `--output json`), que imprime o JSON **cru** da resposta:

```bash
botozap messages list -o json | jq '.data[].id'
```

> **Listas** preservam o envelope da API (`{ data, paging }` por cursor, `{ data, meta }`
> por offset). **Itens** (`get`, `create`, `update`, `media ingest`, `webhooks test`, `deliveries replay`)
> saem **desembrulhados** — o objeto direto, sem a chave `data` em volta — porque os
> métodos de item do SDK já entregam a entidade. `messages send` sempre respondeu o
> objeto direto (a rota `POST /messages` não usa envelope).

O valor de `-o` aceita maiúsculas (`-o JSON`). Um formato desconhecido (`-o xml`) é
erro de uso: a CLI sai com código 1 sem rodar o comando.

Operação **sem corpo de resposta** (a API responde 204) imprime `{ "success": true }`,
como o MCP. `contacts`, `customers`, `webhooks`, `conversations` e `numbers qr delete`
também trazem `"deleted": true`, e `billing slots cancel` traz `"canceled": true`, os
campos que já imprimiam. Comando cuja API devolve corpo imprime o corpo: `templates
delete`, `comment-rules delete` e `message-rules delete` trazem `{ "id", "deleted": true }`.

## Comandos

```
botozap messages       send | send-media | send-interactive | send-location | react | list | get
botozap conversations  list | get | update | typing | read | pending-sends | mark-send | request-consent | delete
botozap assignments    list | create | get | update        (atribuições de conversa)
botozap inbox-tools    get | mutate                         (notas, retornos, arquivo e adiamento)
botozap saved-replies  list | get | create | update | delete
botozap contacts       list | get | create | update | delete | consents | record-consent
botozap contact-stages list | create | update | delete | reorder   (etapas do funil)
botozap contact-fields list | create | update | delete             (campos personalizados)
botozap opportunities  list | get | create | import | update | activities | conversations | link-conversation | unlink-conversation
botozap demands        list | get | create | import | update | activities | conversations | link-conversation | unlink-conversation
botozap radar          list | stage-rules | stage-rule      (pendências do CRM)
botozap journeys       list | catalog | enable-model | get | create | update | delete | control | runs | enroll | get-run | control-run
botozap appointments   list | get | create | update | delete | history | availability
botozap appointments services   list | create | update
botozap appointments schedules  list | create | update
botozap appointments exceptions list | create | update | delete
botozap calendar       connections | disconnect | calendars | refresh | select | jobs | retry-job | resolve-conflict   (Google Calendar)
botozap ai             conversation-control e os grupos da IA (lista abaixo)
botozap media          ingest
botozap customers      list | get | create | update | delete
botozap setup-links    list | create | update      (--customer <id>)
botozap email-domain   get | connect | check | disconnect   (--customer <id>; domínio de e-mail, prévia)
botozap email-campaigns list | get | create | update | delete | duplicate | test | schedule | unschedule | pause | resume | cancel | recipients   (campanhas de e-mail, prévia)
botozap email-packs    list | create (--customer <id>) | get | pix | check   (pacotes de 10 mil e-mails por Pix, prévia)
botozap numbers        list | get | update | health | sync | resubscribe-webhooks
botozap numbers profile get | update | photo        (perfil do WhatsApp)
botozap numbers prompts get | update | clear        (perguntas prontas e comandos)
botozap numbers qr      list | create | get | update | delete
botozap numbers blocked list | block | unblock
botozap numbers history-import get | set          (conversas antigas do app, coexistência)
botozap channel-accounts list | get
botozap channel-accounts connection get | resubscribe | disconnect   (Instagram)
botozap channel-accounts comment-ai get | set | runs   (Instagram)
botozap channel-accounts comment-rules list | get | create | update | delete | metrics   (Instagram)
botozap channel-accounts message-rules list | qr | get | create | update | delete   (Instagram)
botozap channel-accounts messenger-profile get | update | delete | sync   (Instagram)
botozap templates      list | get | create | update | delete | sync
botozap webhooks       list | get | create | update | delete | test
botozap deliveries     list | replay                 (webhook_deliveries)
botozap logs           list | meta                   (api_logs; meta = avisos da Meta por hora)
botozap users          list
botozap usage          meta-costs                    (custo aproximado da Meta)
botozap billing        (plano, slots e garantia) | slots create | slots cancel
botozap exports        create | list | get           (exportação de dados da Conta)
botozap team-events    list                          (registro de atividades; só Administrador)
botozap config         set | get | path
botozap login
botozap status
```

A IA (`botozap ai`) usa `agents:read` ou `agents:write` e as recargas usam
`billing:read` ou `billing:write`. Cada operação lê os
campos de `--input-file` e mostra os campos em `--help`. Os comandos saem do
catálogo de operações do `@botozap/sdk` instalado, então crescem com ele: com um
SDK mais novo, uma operação nova já aparece como comando. Ela pede `--yes` quando o
método é DELETE ou quando muda dado e tem no nome, em qualquer posição, uma palavra
como `delete`, `remove`, `purge`, `discard` ou `uninstall` (`bulk-delete`,
`discard-draft`). Uma leitura (GET) nunca pede, mesmo com um nome desses. A lista
abaixo é a do SDK que acompanha esta versão da CLI:

```
botozap ai conversation-control <id>
botozap ai agents               list | get | create | save-draft | publish | restore | duplicate | operation | archive | preview | capability-usage | diagnostic
botozap ai credentials          list | get | create | update | revalidate | remove
botozap ai providers            get | save-binding | remove-binding | models | catalog | sync-catalog
botozap ai executions           list | get | decide
botozap ai knowledge            list | get | create | update | remove | reindex | chunks | search | upload | import-source | conversations | conversation-permission | conversation-preview | search-diagnostics | catalog-items | sync-catalog | citations | coverage
botozap ai memory               get | publish | set-enabled | versions | entries | create-entry | update-entry | archive-entry | approve-entry | checkpoints | entry-events | reactivate-entry
botozap ai skills               list | get | create | update | remove | versions | reference | import-zip | catalog | install | near-misses | decide-near-miss | composition
botozap ai followup-flows       list | get | create | update | control | publish | versions | rollback | models | install-model
botozap ai followups            list | get | enroll | control | decide-effect | resolve-effect | queue | promises | schedule-promise | get-promise | cancel-promise | resolve-promise
botozap ai routers              list | get | create | update | archive | operation | test | activate-member
botozap ai cases                list | get | messages | update | reply | consult | chat-history | events
botozap ai alerts               list | update | resolve-bulk
botozap ai notices              get | update | options | jobs | test | retry | diagnostics | effect
botozap ai proposals            list | decide | analyze | settings | save-settings
botozap ai usage                get | budget | save-budget | rates | save-rate | reprice
botozap ai credit               get | entries | list-topups | create-topup | get-topup | get-topup-pix | check-topup
botozap ai uploads              prepare | complete
botozap ai commercial-proposals list | request | decide | jobs | settings | save-settings
botozap ai eligibility          get | save-settings | channel | save-channel | authorizations | revoke-authorization
botozap ai inferences           list
botozap ai operator             metrics | promises
botozap ai evolution            get
botozap ai style-adjustments    list | save
botozap ai files                list | get | update | remove | upload
botozap ai voice                get | save-key | set-model | revalidate | remove | voices
```

### Flags globais

- `--api-key <chave>` / `--api-url <url>` — sobrepõem env e config.
- `-o, --output <human|json>` — formato de saída (padrão `human`; aceita maiúsculas).
- Listas por **cursor**: `--limit`, `--after`, `--before`.
- Listas por **offset**: `--page`, `--per-page`.
- Arquivo JSON de entrada: `--input-file <arquivo>`. Em `messages send`,
  `messages send-interactive`, `comment-rules create`/`update`, `message-rules
  create`/`update` e `messenger-profile update`, o nome antigo `--input` continua
  aceito até a 2.0. No formato humano, ele avisa no stderr; com `-o json`, não.

### Comandos que apagam

Pedem confirmação os comandos que apagam, removem, cancelam, revogam, desconectam ou
limpam algo, e o `ai routers archive`. Num terminal, a CLI pergunta e só segue com
"sim" (ou "s"); outra resposta ou Ctrl+D recusam. Fora de um terminal (script, CI,
pipe), recusa sem chamar a API: passe `--yes` para confirmar. A recusa sai com o
código `confirmation_required`. "Terminal" quer dizer stdin interativo: um agente que
roda a CLI num pseudo-terminal também recebe a pergunta, então passe `--yes`.

```
appointments delete             appointments exceptions delete   saved-replies delete
journeys delete                 calendar disconnect              contact-stages delete
contact-fields delete           conversations delete             contacts delete
customers delete                numbers prompts clear            numbers qr delete
templates delete                webhooks delete                  billing slots cancel
channel-accounts connection disconnect          channel-accounts comment-rules delete
channel-accounts message-rules delete           channel-accounts messenger-profile delete
ai credentials remove           ai providers remove-binding      ai knowledge remove
ai skills remove                ai files remove                  ai voice remove
ai followups cancel-promise     ai routers archive               ai eligibility revoke-authorization
```

Arquivar com volta não pede: `ai agents archive` desarquiva com o mesmo comando
(`"archived": false`), e `ai memory archive-entry` se desfaz com `reactivate-entry`.
Desfazer vínculo (`unlink-conversation`) e desbloquear (`numbers blocked unblock`)
também não pedem.

### Motivo da pausa da IA

```bash
botozap conversations list
botozap conversations get 00000000-0000-4000-8000-000000000001
```

Na lista, a coluna **IA PAUSADA DESDE** mostra a data e o motivo da pausa.
Em `get` e `update`, o motivo aparece junto de `agent_paused_at`.
Com `-o json`, a CLI preserva o código original em `agent_paused_reason`.

- `app_echo` indica que alguém respondeu pelo app do WhatsApp Business
  (`channel=whatsapp`), direto pelo Instagram (`channel=instagram`) ou pela Página
  do Facebook (`channel=messenger`).
- `panel` indica envio ou tentativa pelo painel ou pela API, ou pausa manual da IA.
- `handoff` indica que a IA passou a conversa para a equipe.
- `null` indica conversa sem pausa ou pausa antiga sem motivo gravado.
  A CLI omite o motivo no texto nesse caso e quando o código é desconhecido.

### Exemplos

```bash
# Enviar texto simples
botozap messages send --to 5511999999999 --text "Olá do BotoZap!"

# Enviar payload completo (template, mídia, etc.) via arquivo ou stdin
botozap messages send --input-file ./mensagem.json
cat ./mensagem.json | botozap messages send --stdin

# Repetir sem mandar em dobro: a mesma chave com o mesmo corpo devolve a
# resposta original. Derive a chave do evento, não gere uma nova a cada chamada.
# Vale em send, send-media, send-interactive, send-location e react.
botozap messages send --input-file ./entrega.json --idempotency-key entrega-123-2026-10-20

# Botões/lista/link (objeto interactive da Cloud API), localização e reação
botozap messages send-interactive --to 5511999999999 --input-file ./botoes.json
botozap messages send-location --to 5511999999999 --latitude -3.119 --longitude -60.0217 --name "Loja"
botozap messages react --to 5511999999999 --message-id <uuid-ou-wamid> --emoji 👍
botozap messages react --to 5511999999999 --message-id <uuid-ou-wamid> --remove

# Mídia por link (WhatsApp ou Instagram; o Instagram não aceita --caption)
botozap messages send-media --to 5511999999999 --type image --link https://exemplo.com/foto.jpg --caption "Seu pedido"

# Instagram: --to é o IGSID do contato; --from aceita o id da conta na Meta ou o
# UUID da Conta de canal. O recibo traz wamid null e o mid em external_id.
botozap messages send --to 17841400000000123 --text "Tenho estes horários:" \
  --quick-reply "9h=sabado_09" --quick-reply "10h30=sabado_1030"
botozap messages send-media --to 17841400000000123 --type image --link https://exemplo.com/foto.jpg
botozap messages react --to 17841400000000123 --message-id <mid> --emoji ❤️
# Opções de resposta: só Instagram e Messenger, só com --text, até 13 (título ≤ 20 caracteres),
# dentro da janela de 24h. Formato completo (content_type user_email/user_phone_number):
botozap messages send --to 17841400000000123 --text "Qual seu e-mail?" \
  --quick-replies-json '[{"content_type":"user_email"}]'

# Contas de canal e conversas de uma origem
botozap channel-accounts list --channel instagram   # coluna TOKEN: saúde da conexão
botozap conversations list --channel instagram --channel-account-id <uuid>

# Regras de comentário do Instagram (comment-rules:read / comment-rules:write)
botozap channel-accounts comment-rules list <conta>
botozap channel-accounts comment-rules create <conta> --keyword preço --dm-text "Te mandei os valores!" --reply-text "Te chamei no direct!"
botozap channel-accounts comment-rules update <conta> <regra> --active false
botozap channel-accounts comment-rules delete <conta> <regra> --yes

# Listas JSON preservam frases; [] limpa. next-post true aguarda o próximo post.
botozap channel-accounts comment-rules create <conta> --dm-text "Oi!" \
  --keywords '["preço","valor"]' --excluded-keywords '["não quero"]' \
  --reply-variations '["Te chamei!","Veja o direct!"]' --next-post true
botozap channel-accounts comment-rules update <conta> <regra> --keywords '[]' --next-post false

# Instagram: interactive button (web_url/postback) ou generic (1–10 cards)
botozap messages send-interactive --to 17841400000000123 --from <conta> --input-file ./cards.json
cat cards.json | botozap messages send-interactive --to 17841400000000123 --from <conta> --stdin
# --tag human_agent é opcional, sujeito à flag e janela da API.

# Perguntas e menu (messenger-profile:read/write; sem sandbox)
botozap channel-accounts messenger-profile get --channel-account-id <conta>
botozap channel-accounts messenger-profile update --channel-account-id <conta> \
  --json '{"ice_breakers":[{"question":"Horários?","payload":"horarios"}]}'
botozap channel-accounts messenger-profile update --channel-account-id <conta> --input-file ./perfil.json
cat perfil.json | botozap channel-accounts messenger-profile update --channel-account-id <conta> --stdin
# PATCH: ausente preserva; null ou [] remove a seção.
botozap channel-accounts messenger-profile update --channel-account-id <conta> --json '{"persistent_menu":null}'
botozap channel-accounts messenger-profile sync --channel-account-id <conta>
botozap channel-accounts messenger-profile delete --channel-account-id <conta> --yes

# Listar mensagens com filtro e paginação por cursor (coluna ORIGEM = source)
botozap messages list --direction inbound --limit 20
botozap messages list --after <cursor>
botozap messages list --sort event_at   # ordem real; reuse o cursor com o mesmo --sort

# Webhook com a categoria opt-in de mensagens do app (coexistência)
botozap webhooks create --url https://exemplo.com/hook --events messages,app_messages

# Encerrar uma conversa
botozap conversations update <id> --status ended

# Criar contato (display_name = nome dado pela empresa; o profile_name vem do canal)
botozap contacts create --wa-id 5511999999999 --display-name "Maria (loja centro)"
botozap contacts create --email ana@exemplo.com.br --customer-id <id> --consent-evidence "Cadastro no site em 10/12"   # prévia
botozap contacts update <id> --clear-display-name

# Consentimento. Pedido na conversa (botões no WhatsApp, respostas rápidas no
# Instagram; só com a janela de 24h aberta: outside_window ou window_closed):
botozap conversations request-consent <id> --purpose marketing
# Consentimentos do contato (vigente e histórico) e registro de um novo (origem api).
# Sobre uma recusa do contato: consent_opted_out (409), nada é gravado.
botozap contacts consents <id>
botozap contacts record-consent <id> --channel whatsapp --purpose marketing --state granted --evidence "site"
# Palavras de saída/volta e textos de confirmação do Cliente (sem lista padrão):
botozap customers update <id> --opt-out-keyword sair --opt-out-keyword parar \
  --opt-in-keyword voltar --opt-out-confirmation "Pronto, sem mais mensagens."
# Botões de resposta rápida do template que são de saída (o toque grava a recusa):
botozap templates update <id> --opt-out-button "Sair"
# Editar o conteúdo (volta para análise da Meta) e excluir (sem volta):
botozap templates update <id> --components novo.json [--category UTILITY]
botozap templates delete <id> --yes
# Status parado (ex.: PENDING muito depois do normal)? Traz o estado real da Meta:
botozap templates sync                      # --customer-id <id> limita a um cliente
# Excluir conversa: SEM VOLTA (mensagens, notas, vínculos e mídia; o contato fica).
# Só Administrador; pede confirmação (use --yes fora de um terminal).
botozap conversations delete <id> --yes

# "Digitando…" enquanto prepara a resposta (só com mensagem recebida e janela aberta;
# repetir em menos de 20 s não chama a Meta de novo; a IA da conversa espera) e marcar como lida (tiques azuis):
botozap conversations typing <id>
botozap conversations read <id>

# Responder citando uma mensagem da conversa (UUID ou wamid/mid; não vale em react)
botozap messages send --to 5511999999999 --text "Combinado!" --reply-to <message_id>
# Mensagem de voz (só audio, WhatsApp; arquivo .ogg com Opus mono)
botozap messages send-media --to 5511999999999 --type audio --link https://cdn.exemplo.com/oi.ogg --voice

# Modelos prontos de Régua (os mesmos da galeria de Automações) e ligar um no Cliente
botozap journeys catalog
botozap journeys enable-model boas_vindas --customer-id <id> [--phone-number-id <id>]

# Diagnóstico do agente de IA (o mesmo do painel; só lê, sem custo)
botozap ai agents diagnostic --input-file diag.json   # {"customer_id":"…","id":"…"}

# Configurações do número do WhatsApp (direto na Meta; sem sandbox)
botozap numbers profile get <id>
botozap numbers profile update <id> --about "Atendemos de segunda a sábado" --website https://loja.com.br
botozap numbers profile photo <id> logo.png      # JPG ou PNG até 4 MB
botozap numbers prompts update <id> --prompt "Ver horários" --command "cardapio=Receber o cardápio"
botozap numbers qr create <id> --message "Oi! Vi o cartaz na loja." --format SVG
botozap numbers qr delete <id> <code>            # sem volta; pede confirmação (--yes)
botozap numbers blocked block <id> --contact-id <uuid>   # só quem escreveu nas últimas 24 h
botozap numbers blocked unblock <id> <wa_id>

# Conversas antigas do app WhatsApp Business (número em coexistência, logo depois de conectar)
botozap numbers history-import get <id>
botozap numbers history-import set <id> --days 180   # 0, 30 ou 180; uma vez por conexão

# Exportação de dados (exports:read / exports:write) e registro de atividades (team:read)
botozap exports create --customer-id <id> --format csv
botozap exports get <exportId>
botozap team-events list --action export.requested --since 2026-10-01

# Ingerir mídia por URL (WhatsApp: sobe para a Meta pelo Número; não envia mensagem)
botozap media ingest --phone-number-id <id> --source https://exemplo.com/foto.jpg

# Clientes (offset). A coluna SUSPENSO marca o Cliente acima do teto do Free
# (1 negócio): recebe, mas não envia (402 free_cap). No Free, criar o 2º Cliente
# também responde 402 free_cap.
botozap customers list --page 1 --per-page 25
botozap customers create --name "Acme LTDA" --external-customer-id acme-001

# Setup links de um cliente
botozap setup-links list --customer <customerId>
botozap setup-links create --customer <customerId> \
  --success-redirect-url "https://seu-app.com/whatsapp/ok" \
  --failure-redirect-url "https://seu-app.com/whatsapp/erro"
# Redirects só em estado final: concluído → success (status=completed); link
# esgotado → failure (status=failed); cliente volta num erro recuperável →
# failure (status=cancelled, o link segue válido). Todo destino recebe
# setup_link_id; URLs https, sem usuário/senha, até 2048 caracteres.

# Link do Instagram (um canal por link; padrão whatsapp). O cliente confirma que
# a conta é profissional e que as mensagens estão liberadas e entra com o
# Instagram. --connection-types não vale aqui (422 invalid_connection_types).
botozap setup-links create --customer <customerId> --channel instagram \
  --success-redirect-url "https://seu-app.com/instagram/ok"

# Link do Messenger: quem administra a Página do Facebook entra com o Facebook e
# marca só a Página deste cliente. Também sem --connection-types.
botozap setup-links create --customer <customerId> --channel messenger

# Cor da sua marca na página do link (todos os canais, temas claro e escuro; a
# página ajusta a luminosidade só o necessário para o texto ficar legível). Use
# aspas: sem elas, o shell lê o # como comentário. --clear-color volta às cores
# padrão; as duas opções juntas são recusadas.
botozap setup-links create --customer <customerId> --primary-color '#0A66C2'
botozap setup-links update <linkId> --customer <customerId> --primary-color '#E91E63'
botozap setup-links update <linkId> --customer <customerId> --clear-color

# Domínio de e-mail do cliente, de onde saem as campanhas (prévia; planos pagos).
# connect mostra os registros a colocar no DNS; check confere na hora (uma vez a
# cada 10 segundos) e diz se o domínio está pronto. O mesmo domínio de novo troca
# só o remetente.
botozap email-domain connect --customer <customerId> --domain loja.com.br \
  --from-local-part novidades --from-name "Loja" --reply-to contato@loja.com.br
botozap email-domain check --customer <customerId>
botozap email-domain disconnect --customer <customerId> --yes

# Campanhas de e-mail (prévia; planos pagos). O conteúdo vai num arquivo JSON com
# subject, preheader, blocks, button_color e audience: {"kind":"all"} (com except_tags,
# menos quem tem a tag) ou {"kind":"selection","tags":["vip"]}. schedule pede --at ou --now;
# a campanha sai em ondas, 100 pessoas primeiro. cancel e delete pedem --yes.
botozap email-campaigns create --customer <customerId> --name "Natal" --input-file natal.json
botozap email-campaigns test <id> --to voce@loja.com.br
botozap email-campaigns schedule <id> --at 2026-12-24T09:00:00-03:00
botozap email-campaigns recipients <id> --filter bounced

# Cada cliente tem 5 mil e-mails por mês; acima disso, um pacote de 10 mil por Pix (hoje R$ 29).
# Pede chave com billing:write. Na primeira cobrança da conta, mande quem paga.
botozap email-packs create --customer <customerId> --cpf-cnpj 52998224725 --email voce@loja.com.br
botozap email-packs check <id>

# Números, rótulo local e saúde. A coluna SUSPENSO marca o número acima do teto
# do Free (1 número), ou de um Cliente suspenso: recebe, mas não envia
# (402 free_number_cap ou free_cap). Assine ou desconecte o outro número.
botozap numbers list
botozap numbers update <id> --label "Recepção"   # --clear-label remove
# O Sincronizar de Canais: número, nome verificado e qualidade da Meta, com o nome
# aprovado aplicado e o bloqueio de pagamento já liberado fechado. Quando só parte
# das conexões falha, a saída lista cada uma com o código e o motivo (no -o json,
# failures); com reconnect_required, reconecte os números daquela conexão em
# Configurações › Canais, ou mande ao cliente um link de setup só com o modo da
# conexão: setup-links create --customer <id> --connection-types coexistence
# (o número continua no app WhatsApp Business do celular) ou dedicated (não continua).
botozap numbers sync                       # --customer-id <id> limita a um cliente
botozap numbers health <phoneNumberId>
# Forma de pagamento travada na Meta (readiness meta_payment_method): depois de
# corrigir no WhatsApp Manager, o health confere de novo e tira o bloqueio se a
# Meta já liberou (checks.meta_payment_method "cleared").
# Mensagens pararam de chegar com a autorização valendo (checks.webhook_subscription
# "missing"): inscreve o BotoZap de novo na Meta, sem refazer a conexão.
botozap numbers resubscribe-webhooks <phoneNumberId>

# Custo aproximado da Meta (custo ausente aparece como "indisponível", nunca 0)
botozap usage meta-costs --customer-id <customerId> --from 2026-09-01 --to 2026-09-25

# Plano e slots adicionais (só chave de API; scopes billing:read / billing:write).
# O plano pago inclui 1 negócio; cada negócio a mais ocupa um slot de R$ 47/mês.
botozap billing
# Compra um slot vazio (gera cobrança). A mesma --idempotency-key devolve o mesmo
# slot em vez de comprar outro. Recusas: plan_required (assine o plano),
# slot_limit (pague uma fatura em aberto), billing_customer_required (fale com o suporte).
botozap billing slots create --idempotency-key compra-2026-10-17
# Cancela um slot vazio, sem reembolso (ocupado: slot_in_use, desconecte o negócio antes).
botozap billing slots cancel <slotId> --yes

# Templates (componentes via arquivo JSON)
botozap templates create --name boas_vindas --language pt_BR \
  --category UTILITY --components ./components.json

# Webhooks (eventos válidos: messages, statuses, crm, account, app_messages (opt-in); secret: 16–256 caracteres)
botozap webhooks create --url https://meu.app/webhook \
  --events messages,statuses --secret troque-por-um-segredo-longo
# Só entregas de um cliente; --clear-customer volta a receber de toda a conta
botozap webhooks update <id> --customer-id <customerId>
# Só eventos de alguns canais (ids de `channel-accounts list`, 1 a 100;
# repetível ou separado por vírgula). Omitido no create = todos os canais.
botozap webhooks create --url https://meu.app/webhook --events messages \
  --channel-account-id <canalA> --channel-account-id <canalB>
botozap webhooks update <id> --channel-account-id <canalA>,<canalB>   # substitui a lista
botozap webhooks update <id> --all-channels                           # volta a todos
# get mostra os canais (todos | lista | nenhum) e a saúde por canal: só canais
# com falha, com falhas seguidas, próxima tentativa e pausa. Um canal pausado
# (15ª falha) não para os outros; health_status do webhook resume o pior canal.
# Na listagem, CANAIS e SAÚDE ("degraded (1 canal com falha)").
botozap webhooks get <id>
botozap webhooks test <id>

# Entregas e logs
botozap deliveries list --status failed
botozap deliveries list --status failed --channel-account-id <id-do-canal>
# reenvia uma entrega esgotada (exhausted) ou cortada pelo limite (limited), como o Reenviar do painel
botozap deliveries list --status exhausted
botozap deliveries replay <id-da-entrega>
botozap logs list --status-code 500
botozap logs meta --since 2026-11-19T00:00:00Z
```

## Tratamento de erros

A API usa o envelope `{ "error": { "code", "message" } }`. A CLI imprime a `message`
(em PT-BR) no **stderr** e sai com **código 1**:

```
Erro [authentication_error]: Chave de API inválida ou expirada.
```

Num `429 rate_limited`, a CLI acrescenta o `Retry-After` (e `X-RateLimit-*`,
quando presentes) à mensagem — espere esse tempo antes de reenviar.

Quando a Meta recusa um envio ou pedido de consentimento, a CLI mostra o código
da Meta junto da mensagem:

```
Erro [meta_error]: <mensagem da API> — código da Meta: 131026
```

Com `-o json`, erros saem **estruturados no stderr** (stdout fica limpo para
pipes): `{ "error": { "code", "message", "status", "meta_code"?, "rate_limit"? } }`. O exit
code é **1** para qualquer erro (`0` só no sucesso) — trate classes de erro pelo
`code` do JSON, não pelo exit code.

Com `-o json`, o stderr só leva esse JSON: avisos, como o de flag descontinuada,
não saem. A exceção é a pergunta de confirmação ou da chave do `login`, quando o
stdin é um terminal (alguém digitando).

Erro que não teve resposta da API sai com `status: 0`: falha de rede
(`network_error`), falta de chave (`config_error`), confirmação recusada
(`confirmation_required`) e validação local dos argumentos (`error`). São duas
as exceções. A chave com espaço ou com vírgula, recusada antes de chamar a API,
sai com `invalid_credential` e `status: 401`, como a chave que a API recusa. E o
arquivo que o armazenamento recusa num upload da IA sai com
`upload_transport_error` e o status que o armazenamento devolveu. Erro de uso
encontrado antes de executar (flag desconhecida, argumento faltando, `-o xml`) sai
em texto, mesmo com `-o json`.

## Estrutura

```
src/
  index.ts            # entrada (bin): roda o programa e trata o erro
  program.ts          # monta o programa: opções globais e todos os comandos
  client.ts           # resolve config e instancia `BotoZap` de @botozap/sdk
  config.ts           # leitura/escrita de ~/.botozap/cli/config.json + resolução
  output.ts           # formatação human/json (tabelas, detalhes, paginação)
  commands/*.ts        # um arquivo por recurso
```

## Desenvolvimento

```bash
pnpm --filter @botozap/cli typecheck   # tsc --noEmit
pnpm --filter @botozap/cli test        # vitest
pnpm --filter @botozap/cli build       # tsc -> dist/
node packages/cli/dist/index.js --help
```

## Atendimento, CRM e Agenda

Comandos: `saved-replies`, `inbox-tools`, `opportunities`, `demands`, `radar`,
`journeys`, `appointments`, `calendar`, `assignments`, `contact-stages` e
`contact-fields`. Cada subcomando mostra campos e CAS em `--help`; os campos e
filtros são lidos de `--input-file arquivo.json`. Use `-o json` para scripts.
O arquivo mantém listas, objetos, null e timestamps precisos sem escape de shell.

```sh
botozap saved-replies list --input-file filtros.json -o json
botozap opportunities create --input-file oportunidade.json -o json
botozap demands import --input-file planilha.json
botozap appointments availability --input-file disponibilidade.json -o json
```

`import` cria ou atualiza até 500 registros de um arquivo de até 1 MiB, com `customer_id`,
`rows` e, se quiser, `key_field` e `new_fields`, como em `POST /v1/demands/import`. No terminal,
diz quantos entraram e cada linha que ficou de fora, com o motivo.

[Contratos e exemplos dos arquivos JSON](https://github.com/bytecraft-fernando/botozap-js/blob/main/docs/attendance-release.md).

A IA aceita crédito em reais ou chave própria do provedor (BYOK). Use o SDK
`client.ai`, a CLI `botozap ai` ou as ferramentas MCP `ai_*`. Agentes versionados, provedores, credenciais, conhecimento,
memória, skills, follow-ups e retornos prometidos, roteadores, casos, alertas,
avisos, propostas de aprendizado e comerciais, controle de acesso (elegibilidade),
inferências, promessas do operador, catálogo de modelos, execuções e uso. Scopes
`agents:read/write`; aprovação exige chave criada por
owner/admin ainda autorizado. Prévia não envia WhatsApp.

Com `agents:read`, consulte o saldo e o extrato com gasto por Cliente.
Por exemplo, use `{"month":"2026-01","type":"out"}` em `filtros.json`.

```text
botozap ai credit get -o json
botozap ai credit entries --input-file filtros.json -o json
botozap ai credit list-topups -o json
```

As recargas exigem chave live. Para listar, consultar ou obter o código, use
`billing:read`. Para criar ou conferir, use `billing:write`.
`create-topup --input-file pedido.json` com `{"pack":"20"}` gera uma cobrança
Pix de R$ 20 para quem já tem cadastro no Asaas. No terminal aparece o copia
e cola. Com `-o json`, vem também o QR em base64. Para consultar ou conferir,
passe um arquivo com `{"id":"11111111-1111-4111-8111-111111111111"}` e substitua
o exemplo pelo ID recebido.

Só se reaproveita uma recarga da mesma Conta e valor criada há menos de
30 minutos e ainda em preparação, envio, pendente ou com resultado incerto.
Após o pagamento, repetir pode gerar outra cobrança. Em 429, 502 ou queda de
rede, consulte a recarga pelo ID, a lista de abertas ou o extrato antes de
criar de novo.

Na Conta marcada no crédito, `ai routers create` e `ai routers update` aceitam
`config` sem `classifier`. Na atualização, omitir mantém o gravado se o provedor
ainda estiver no catálogo. Se foi descontinuado, a API limpa o modelo e a credencial.
Sem a marca, envie o classificador completo. A leitura pode trazer
`classifier.credential_id` nulo.

Só a Conta no crédito aceita `monthly_limit_brl` em `ai usage save-budget`.
O campo `monthly_limit_usd` é obrigatório mesmo em `off`. Para manter o teto
em dólar ao gravar o de reais, reenvie o valor do GET. Enviar
`monthly_limit_usd: null` apaga o teto em dólar.
Para ler o teto, os gastos e as reservas, salve
`{"customer_id":"11111111-1111-4111-8111-111111111111"}` como `cliente.json` e rode
`botozap ai usage budget --input-file cliente.json -o json`.

`botozap ai knowledge search` e `search-diagnostics` mostram HTTP 422, o código
e a mensagem no stderr. Com `-o json`, leia `error.status`, `error.code` e
`error.message`. Em `insufficient_credit`, adicione saldo. Em `budget_exceeded`,
aumente o limite mensal do Cliente, inclusive com chave própria. Após corrigir
uma falha de indexação por saldo ou limite, aguarde as tentativas da fila e
releia a fonte com `get` ou `list` em `-o json`. Use `reindex` só se `status`
continuar `failed` e `last_error` indicar a mesma recusa. Em `503 embedding_unavailable`
ou `503 unavailable`, aguarde alguns minutos antes de repetir a busca.

[Contratos e exemplos IA](https://github.com/bytecraft-fernando/botozap-js/blob/main/docs/ai.md).

## Instagram — onda 2

Regras de comentário incluem `dm_button_title`, `delivery_text` e `delivery_media`.
Regras de mensagem têm CRUD com gatilhos e ações tipados (`message-rules:read/write`);
métricas de comentário recebem `from`/`to` (`comment-rules:read`).
[Contrato e exemplos de SDK, CLI e MCP](../../docs/instagram-wave-two.md).

### Instagram: conexão, QR e seguidores

```sh
botozap channel-accounts connection get CONTA
botozap channel-accounts connection resubscribe CONTA
botozap channel-accounts connection disconnect CONTA --yes
botozap channel-accounts message-rules qr CONTA REGRA --out campanha.png --format png
botozap channel-accounts message-rules qr CONTA REGRA --out campanha.svg --format svg
botozap channel-accounts comment-rules update CONTA REGRA --live true
botozap channel-accounts comment-rules update CONTA REGRA --require-follow true --non-follower-text 'Siga a conta e toque de novo'
botozap channel-accounts message-rules update CONTA REGRA --require-follow false --clear-non-follower-text
botozap contacts list --follows-business true
botozap conversations list --follows-business false
```

Conexão exige chave live e permissões `numbers:read`/`numbers:write`; a desconexão por OAuth acontece no painel. QR exige `message-rules:read`, `--out` e usa PNG por padrão. `--live true|false` está disponível na criação e edição de regras de comentário; sem suporte no servidor, a API retorna `422 feature_unavailable`. `--require-follow true|false`, `--non-follower-text` e `--clear-non-follower-text` estão disponíveis na criação e edição dos dois tipos de regra. Nas regras de mensagem, essas flags complementam a fonte JSON; campos duplicados entre JSON e flags são recusados. Nas de comentário, use flags de campos ou uma fonte JSON, como nos demais campos.

### IA de comentários do Instagram

```sh
botozap channel-accounts comment-ai get CONTA
botozap channel-accounts comment-ai set CONTA --enabled true --agent AGENTE --daily-limit 50
botozap channel-accounts comment-ai runs CONTA --page 1 --per-page 30 -o json
botozap channel-accounts comment-ai set CONTA --enabled false
botozap channel-accounts comment-ai set CONTA --agent null
```

Use o UUID interno da Conta de canal. GET/runs exigem `agents:read`; set exige
`agents:write` e plano com IA, exceto quando somente desliga. Sem sandbox; PATCH
no OAuth é exclusivo do painel. Ativar permite respostas públicas e DMs
automáticas. O set altera somente as flags enviadas; `--agent null` limpa a
seleção quando desligada. O limite aceita inteiros de 1 a 200 e renova no dia de
`America/Sao_Paulo`. A leitura distingue respostas confirmadas de reservas
(inclusive incertas), gate e pré-requisitos; runs inclui decisão, motivo legível
e estado dos envios.
