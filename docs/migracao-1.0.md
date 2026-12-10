# Migração para a 1.0

O que muda nos pacotes entre as versões `0.x` atuais e a `1.0.0`, e o que fazer em cada caso.
Depois da 1.0, vale a [política de compatibilidade](../COMPATIBILITY.md): quebra, só numa 2.0.

## CLI (`@botozap/cli`)

As mudanças abaixo saem numa `0.x` antes da 1.0. As que quebram algo vêm primeiro, depois o que
só acrescenta; as descontinuadas, no fim, continuam funcionando até a 2.0.

### Comandos que apagam pedem `--yes`

Antes, só `conversations delete`, `numbers qr delete` e `templates delete` pediam confirmação.
Agora pedem todos os comandos que apagam, removem, cancelam, revogam, desconectam ou limpam algo,
e o `ai routers archive`. Num terminal, a CLI pergunta e só segue com "sim"; outra resposta ou
Ctrl+D recusam. Fora de um terminal (script, CI, pipe), recusa sem chamar a API. "Terminal" quer
dizer stdin interativo: um agente que roda a CLI num pseudo-terminal também recebe a pergunta.

Passaram a pedir:

- `appointments delete` e `appointments exceptions delete`;
- `saved-replies delete`, `journeys delete`, `contact-stages delete` e `contact-fields delete`;
- `contacts delete`, `customers delete` e `webhooks delete`;
- `calendar disconnect` e `billing slots cancel`;
- `numbers prompts clear`;
- `channel-accounts connection disconnect`, `channel-accounts comment-rules delete`,
  `channel-accounts message-rules delete` e `channel-accounts messenger-profile delete`;
- `ai credentials remove`, `ai providers remove-binding`, `ai knowledge remove`, `ai skills remove`,
  `ai files remove`, `ai followups cancel-promise`, `ai routers archive` e
  `ai eligibility revoke-authorization`.

**O que fazer:** em script, acrescente `--yes` a esses comandos.

```bash
botozap contacts delete <id> --yes
botozap ai knowledge remove --input-file remover.json --yes
```

Arquivar com volta (`ai agents archive`, `ai memory archive-entry`), desfazer vínculo
(`unlink-conversation`) e desbloquear (`numbers blocked unblock`) continuam sem confirmação.

### Confirmação recusada tem código próprio

Com `-o json`, a recusa por falta de `--yes` saía com `"code": "error"`. Agora sai com
`"code": "confirmation_required"`. O mesmo vale para a resposta negativa e para o Ctrl+D na
pergunta. Antes, o Ctrl+D saía como `error`, ou, com o stderr redirecionado, a CLI terminava com
código 0 sem fazer nada.

**O que fazer:** se o script reconhecia a recusa pelo `code` `error`, troque por
`confirmation_required`.

### Erros locais trazem `status: 0`

`config_error`, `confirmation_required` e o `error` genérico (validação local dos argumentos)
saíam sem `status` no `-o json`. Agora trazem `"status": 0`, como o `network_error`: erro sem
resposta da API.

```json
{ "error": { "code": "config_error", "message": "Nenhuma API key encontrada. …", "status": 0 } }
```

**O que fazer:** nada, a menos que o script exija o objeto exato do erro.

### `-o` recusa formato desconhecido e aceita maiúsculas

Antes, qualquer valor que não fosse `json` caía calado no formato humano: `-o JSON` e `-o xml`
imprimiam texto. Agora `-o JSON` vale como `json`, e um formato desconhecido é erro de uso: a CLI
sai com código 1, em texto, sem rodar o comando.

**O que fazer:** use `-o json` ou `-o human`.

### Uma fonte de JSON só em `messages send` e `send-interactive`

Com duas fontes de JSON ao mesmo tempo, esses comandos usavam uma e ignoravam a outra sem
avisar: em `send-interactive`, `--json` ganhava de `--input` e `--stdin`; em `send`, o arquivo
ganhava do `--stdin`. Agora recusam antes de chamar a API, como os comandos de
`channel-accounts` já faziam.

**O que fazer:** passe uma fonte só: `--json`, `--input-file` ou `--stdin`.

### `login`, `config set` e `config path` respondem em JSON

Com `-o json`, esses três imprimiam texto. Agora respondem em JSON, com a chave sempre mascarada:

| Comando | JSON |
| --- | --- |
| `config set <chave> <valor>` | `{ "path", "apiKey", "baseUrl" }` (a config gravada) |
| `config path` | `{ "path" }` |
| `login` | `{ "saved": true, "path", "apiKey" }`, ou `{ "saved": false, "path" }` sem chave |

No `login`, o stdout leva só o JSON e o stderr fica vazio: as instruções e o aviso de chave fora
do formato `bz_` não saem. A pergunta da chave só aparece, no stderr, quando o stdin é um terminal.

**O que fazer:** nada, se o script não usa `-o json` nesses comandos.

### `success` nas respostas sem corpo

Operação sem corpo de resposta (a API responde 204) imprime `{ "success": true }`, como o MCP.
Seis comandos imprimiam outro campo: passam a trazer `success` e mantêm o que já tinham.

| Comando | JSON |
| --- | --- |
| `contacts delete`, `customers delete`, `webhooks delete`, `conversations delete`, `numbers qr delete` | `{ "success": true, "deleted": true }` |
| `billing slots cancel` | `{ "success": true, "canceled": true }` |

Comando cuja API devolve corpo continua imprimindo o corpo: `templates delete`,
`channel-accounts comment-rules delete` e `channel-accounts message-rules delete` trazem
`{ "id", "deleted": true }`, sem `success`.

**O que fazer:** nada. `deleted` e `canceled` continuam.

### Descontinuado: `--input`

A entrada por arquivo JSON se chama `--input-file` em todos os comandos. Sete comandos usavam
`--input`: `messages send`, `messages send-interactive`, `channel-accounts comment-rules create`
e `update`, `channel-accounts message-rules create` e `update`, e
`channel-accounts messenger-profile update`. Neles, `--input` continua aceito e sai na 2.0. No
formato humano, avisa no stderr; com `-o json`, não avisa, para o stderr continuar só com o JSON
de erro. Passar as duas flags juntas é recusado.

**O que fazer:** troque `--input` por `--input-file`.

```bash
botozap messages send --input-file ./mensagem.json
```

### Pacote

O pacote publicado passa a levar o `CHANGELOG.md`. Nada a fazer.
