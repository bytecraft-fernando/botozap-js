# Política de compatibilidade

Vale para `@botozap/sdk`, `@botozap/cli` e `@botozap/mcp` a partir da versão **1.0.0**.
As versões `0.x` e as candidatas (`X.Y.Z-rc.N`) ficam fora dela: nelas, uma versão nova pode
quebrar, e a recomendação é fixar a versão exata.

Esta página responde quatro perguntas: o que você atualiza sem mexer na integração, o que só
muda numa versão major, quais versões do Node têm suporte e o que fica fora dos pacotes (o
serviço e o app que roda o MCP). A lista completa do que os pacotes expõem hoje está em
[`docs/superficie-publica.md`](./docs/superficie-publica.md), gerada a partir do código.

## Resumo

- Dentro da 1.x, atualizar não exige mudar código que segue o contrato descrito aqui, exceto a
  correção de tipo descrita nas [regras do SDK](#sdk-botozapsdk) e o que está
  [em prévia](#em-prévia).
- Patch corrige, minor acrescenta, major quebra. Quebra, só numa 2.0.
- Node: as linhas LTS dentro do suporte oficial. Em dezembro de 2026, 22 (a partir da 22.12),
  24 e 26.
- O pacote garante o próprio comportamento. Não garante que a API esteja no ar nem que o app
  cliente do MCP use tudo o que o servidor expõe.

## Três coisas diferentes

1. **Compatibilidade do pacote.** É o que esta política promete: a mesma chamada, com a mesma
   entrada, continua aceita e devolve o mesmo formato em toda a 1.x.
2. **Disponibilidade do serviço.** A API em `https://botozap.com.br/api/v1` e o MCP remoto que o
   BotoZap opera. Queda, lentidão, limite de requisições (429) e manutenção são do serviço: não
   geram versão nova dos pacotes nem contam como quebra. Esta política não cria SLA. O que
   depende da conta também é do serviço: escopos da chave, plano contratado, sandbox e recusa da
   Meta chegam como erro estruturado (`BotoZapError` no SDK, `{ "error": … }` na CLI e no MCP).
3. **Capacidades do app cliente de MCP.** Claude, ChatGPT, Cursor, Codex e os demais decidem
   que partes do protocolo usam: pedir confirmação antes de uma ferramenta destrutiva, assinar
   resources, mostrar telas de MCP Apps, começar um turno novo do modelo. O pacote garante o que
   o servidor anuncia e responde; o que o app faz com isso é do app.

O serviço também tem compromisso com os pacotes: mudanças na API preservam o que a última versão
de cada série usa, durante toda a série atual e por 12 meses depois da major seguinte (veja
[Manutenção](#manutenção)). Campos novos e valores novos de enum podem aparecer nas respostas da
API a qualquer momento, e os pacotes de uma série tratam isso sem quebrar (veja
[Valores novos nas respostas](#valores-novos-nas-respostas)).

O MCP remoto do BotoZap roda sempre a série atual, e quem o usa não escolhe versão. Ele passa
para a 2.0 junto com o pacote e não recebe as correções da 1.x. O que a 2.0 remove foi
descontinuado pelo menos 6 meses antes, com o aviso de sempre (veja
[Descontinuação](#descontinuação)). Uma quebra que não é remoção, como mudar o formato da
paginação, não passa por descontinuação: ela aparece no CHANGELOG da 2.0. Quem precisa ficar na
1.x roda o `@botozap/mcp` na própria máquina, com a versão fixada.

### Entrega de eventos e envios

A 1.0 não muda as garantias de entrega. Elas são do serviço e estão em
[Confiabilidade](https://botozap.com.br/docs/confiabilidade):

- **Webhooks** chegam pelo menos uma vez (at-least-once). Duplicata acontece: deduplique pelo
  header `X-Idempotency-Key`. Não há ordem global: não deduza o estado pela ordem de chegada.
  Use o timestamp do payload, o `wamid` e a máquina de estados do seu sistema (um `read` vale
  mais que um `sent` que chegou depois).
- **Stream de Eventos** (`events.list` no SDK, resource `botozap://events{?after,limit}` no MCP)
  é lido em ordem crescente pelo cursor `after`, que é contínuo por Conta e ambiente. Guarde o
  `paging.cursor` depois de processar a página; após uma queda, releia a partir dele. Uma
  releitura pode repetir Eventos: deduplique por `event.id`. Cada Evento fica 90 dias; um cursor
  mais velho que o Evento mais antigo guardado continua a partir dele, sem erro.
- **Aviso do MCP** (`notifications/resources/updated`) só diz que há Evento novo. Não traz o
  Evento e pode se repetir ou se perder numa queda de conexão. O dado vem do `resources/read`
  pelo cursor.
- **O MCP não acorda o modelo.** Começar um turno quando chega um Evento é tarefa de quem
  consome: o app ou o seu worker. Para acordar um agente sem depender do app, use webhook ou o
  [Endpoint durável](./examples/agent-endpoint).
- **Envio** não é exactly-once. Com chave de idempotência (`idempotencyKey` no SDK,
  `--idempotency-key` na CLI, `idempotency_key` no MCP), repetir a mesma intenção com o mesmo
  corpo devolve a resposta original, sem enviar de novo. Enquanto o primeiro pedido está em
  andamento, ou se ele falhou sem resultado conhecido, a resposta é 409 `idempotency_pending`, e
  a mensagem pode ter saído. Prazos e os outros casos estão em
  [Mensagens](https://botozap.com.br/docs/mensagens#idempotencia). Sem chave, um erro ambíguo
  (timeout, por exemplo) pode esconder uma mensagem que saiu.

## O contrato de cada pacote

### SDK (`@botozap/sdk`)

Faz parte do contrato:

- A entrada `@botozap/sdk` em ESM (`import`) e CJS (`require`), com os tipos de cada uma.
- Tudo o que essa entrada exporta: a classe `BotoZap` e as opções dela (`apiKey`, `accessToken`,
  `baseUrl`, `fetch`); os recursos (`client.messages`, `client.ai.agents` e os demais) e seus
  métodos, com parâmetros e retorno; os tipos exportados; as funções `is*` e as constantes.
- `BotoZapError` e os campos `code`, `status`, `headers`, `outcome`, `retry` e `metaCode`.
- O formato das respostas: item desembrulhado (a entidade), lista por cursor `{ data, paging }`,
  lista por página `{ data, meta }` e o recibo direto de `messages.send` e afins.
- O comportamento nos erros. Opção inválida no construtor lança `Error` comum, na criação do
  cliente. Depois disso, toda falha de uma chamada sai como `BotoZapError`, inclusive validação
  local dos parâmetros (`code: "invalid_request"`, `status: 0`) e erro do provider de
  `accessToken` (`code: "access_token_error"`, `status: 0`). Falha de rede, mesmo no meio da
  leitura da resposta, tem `code: "network_error"` e `status: 0`; o `signal` cancelado tem
  `code: "aborted"`, e o que venceu o prazo (`AbortSignal.timeout`), `code: "timeout"`, os dois
  com `status: 0`; resposta fora do formato que o método espera tem
  `code: "malformed_response"`. A exceção é o erro lançado pelo seu próprio callback
  (`onUploadPrepared` em `client.ai.files.upload`, `client.ai.knowledge.upload` e
  `client.ai.skills.importZip`): ele interrompe a chamada e chega como você o lançou. Nesses três
  uploads, a falha ao mandar o arquivo para o armazenamento tem `code: "upload_transport_error"`
  em vez de `network_error`, com `status: 0` se o armazenamento não respondeu, ou o status que
  ele devolveu ao recusar o arquivo. A chave ou o token com espaço ou com vírgula, e o token
  vazio que o provider de `accessToken` devolve, passam pelo construtor: a chamada falha sem ir à
  API, com `code: "invalid_credential"` e `status: 401`, o mesmo status da credencial que a API
  recusa. E `client.conversations.reply` lê a conversa antes de enviar: se o Contato não tem
  `wa_id` nem `phone` (o `wa_id` é o telefone, o BSUID ou, no Instagram, o IGSID), a chamada
  falha sem enviar, com `code: "conversation_recipient_unavailable"` e `status: 422`. `headers` só vem quando a API respondeu com erro; em todos os casos acima, ele
  falta.
- O `AbortSignal` em `signal`, aceito por `events.list` e `client.request()`, cancela a
  requisição.
- `client.request()`, para chamar uma rota da API que ainda não tem método. Erro HTTP e
  envelope `{ error }` viram `BotoZapError` como nos outros métodos, mas o corpo de sucesso volta
  como a API mandou, sem validar o formato.

Fica fora do contrato:

- Caminhos internos do pacote (`@botozap/sdk/dist/...`) e o que estiver marcado `@internal`.
- Criar à mão as classes de recurso exportadas (`new Calendar(client)`, por exemplo). Elas são
  exportadas para tipar e para `instanceof`; use os recursos que o `BotoZap` já monta.
- O texto de `message` nos erros. Ramifique por `code`, nunca pela mensagem.

Regras para os tipos:

- **Tipos de resposta** (o que o SDK devolve) podem ganhar campos numa minor. Se você monta
  esses objetos à mão, num teste por exemplo, um campo novo pode pedir ajuste no teste; isso
  não conta como quebra.
- **Tipo corrigido para o que a API sempre devolveu** sai numa patch, mesmo que peça ajuste de
  compilação. Exemplo: um campo tipado `string` que a API já mandava como `null` passa a
  `string | null`. O CHANGELOG avisa. Se é a resposta da API que muda, a mudança é major.
- **Tipos de entrada** (`*Params`, `*Input`) podem aceitar mais numa minor: campo opcional novo,
  campo que passa a ser opcional, valor novo aceito. Código que lê esses tipos, em vez de
  montá-los, pode precisar tratar o caso novo; isso também não conta como quebra. Exemplo real:
  na 0.30.0, `link` passou a ser opcional em `SendImageParams` para aceitar `file_id`. Na 1.x,
  isso sai numa minor.

### CLI (`@botozap/cli`)

Faz parte do contrato:

- O binário `botozap`, os comandos, os argumentos, as flags e os valores que cada flag aceita.
- As opções globais `--api-key`, `--api-url`, `-o, --output` e `-v, --version`.
- A configuração: a ordem flag > variável de ambiente > `config.json` > padrão; as variáveis
  `BOTOZAP_API_KEY`, `BOTOZAP_API_URL` e `BOTOZAP_CONFIG_DIR`; o arquivo
  `~/.botozap/cli/config.json`, com as chaves `apiKey` e `baseUrl`, gravado com permissão
  `0600`.
- A saída com `-o json`, em todos os comandos, inclusive `login` e `config`: vai inteira para o
  stdout, é JSON válido e segue a API (lista com `{ data, paging }` ou `{ data, meta }`, item
  desembrulhado). Campos podem entrar; nenhum sai nem muda de tipo na 1.x.
- Os erros de execução (API, rede, configuração, confirmação recusada) vão para o stderr. Com
  `-o json`, saem como `{ "error": { "code", "message", "status" } }`, com `meta_code` e
  `rate_limit` quando houver. Erro sem resposta HTTP tem `status: 0`, exceto a chave com espaço
  ou com vírgula, que sai com `invalid_credential` e `status: 401`, como no SDK. O arquivo que o
  armazenamento recusa num upload da IA sai com `upload_transport_error` e o status que o
  armazenamento devolveu. Erro de uso,
  encontrado antes de executar (flag desconhecida, argumento faltando), sai em texto.
- Com `-o json`, o stdout traz só o JSON do resultado, e o stderr só o JSON do erro, quando
  houver. Nenhum aviso (de descontinuação ou qualquer outro) sai em texto nesse modo. São três
  as exceções: o erro de uso, descrito acima; `--help` e `--version`, que imprimem texto; e a
  pergunta feita num terminal (a confirmação de um comando que apaga, sem `--yes`, e a chave no
  `botozap login`), que sai em texto no stderr porque alguém precisa lê-la para responder. Fora
  de um terminal, nesse modo, a CLI não pergunta nada.
- O código de saída: `0` no sucesso e `1` em qualquer falha.
- A chave de API nunca aparece na saída; `botozap config get` mostra a chave mascarada.
- A confirmação de comandos que apagam: o que hoje pede confirmação continua pedindo, `--yes`
  confirma sem perguntar e, fora de um terminal, a falta de `--yes` recusa a operação. No
  terminal, `sim` (ou `s`) confirma; outra resposta, ou o fim da entrada (Ctrl+D), recusa, com
  código `1`.

Fica fora do contrato a **saída para leitura humana**, que é o padrão (`-o human`): tabelas,
colunas, cores, textos, rodapés de paginação, ajuda (`--help`) e mensagens de progresso. Ela
melhora em qualquer versão. Em script, use sempre `-o json`.

### MCP (`@botozap/mcp`)

Faz parte do contrato:

- O binário `botozap-mcp` e os dois transportes: stdio (o padrão) e Streamable HTTP com sessão
  (`BOTOZAP_MCP_TRANSPORT=streamable-http`), em `/mcp`, com `GET /healthz`.
- As variáveis de ambiente da tabela do README do pacote: `BOTOZAP_API_KEY` e `BOTOZAP_API_URL`
  no stdio; `BOTOZAP_MCP_HOST`, `BOTOZAP_MCP_PORT`, `BOTOZAP_MCP_ALLOWED_HOSTS`,
  `BOTOZAP_MCP_ALLOWED_ORIGINS`, `BOTOZAP_MCP_RATE_LIMIT_PER_CLIENT`,
  `BOTOZAP_MCP_RATE_LIMIT_GLOBAL`, `BOTOZAP_MCP_AUTH_FAILURE_LIMIT_PER_CLIENT`,
  `BOTOZAP_MCP_MAX_SESSIONS_PER_ACCOUNT`, `BOTOZAP_MCP_MAX_HEAP_PERCENT`,
  `BOTOZAP_MCP_TRUSTED_PROXY_CIDRS` e
  `BOTOZAP_EVENT_BUS_DATABASE_URL` no HTTP. E `BOTOZAP_MCP_UI_ENABLED`, que liga as telas.
- As ferramentas: nome, argumentos (`inputSchema`), formato da saída (`outputSchema`, entregue
  em `structuredContent`) e as quatro dicas (`readOnlyHint`, `destructiveHint`,
  `idempotentHint`, `openWorldHint`). O `content[].text` repete a saída em JSON, com duas
  exceções: nas operações sem corpo de resposta ele traz `null`, e as ferramentas de imagem
  acrescentam a imagem.
- As recusas do serviço nas ferramentas: `isError: true`, com
  `{ "error": { "code", "message", "status" } }` em `structuredContent`. A entrada fora do
  `inputSchema` é recusada antes, pelo protocolo: vem com `isError: true` e só em texto
  (`MCP error -32602: …`), sem `structuredContent`.
- O resource de Eventos: o template `botozap://events{?after,limit}`, a assinatura por
  `resources/subscribe` e o aviso `notifications/resources/updated`.
- As versões do protocolo MCP que o SDK oficial do MCP instalado junto aceita
  (`@modelcontextprotocol/sdk`, na faixa `^1`). Hoje são cinco: `2025-11-25`, `2025-06-18`,
  `2025-03-26`, `2024-11-05` e `2024-10-07`, esta anterior à primeira revisão publicada da
  especificação. Uma minor do SDK oficial pode tirar uma versão sem versão nova do
  `@botozap/mcp`.
- Com a mesma credencial e os mesmos escopos, uma ferramenta que aparece no catálogo continua
  aparecendo em toda a 1.x.

Na troca de uma das quatro dicas (veja [Como numeramos as versões](#como-numeramos-as-versões)):

- Ela nunca sai numa patch, nem quando corrige uma dica que estava errada: a que passa a pedir
  mais cuidado sai numa minor, e a que passa a pedir menos cuidado, numa major.
- A que passa a pedir mais cuidado é minor mesmo quando o app passa a pedir confirmação antes de
  rodar a ferramenta. As dicas orientam o app e não garantem que uma automação rode sem ninguém
  olhando: quem automatiza libera a ferramenta na configuração do app.

Fica fora do contrato:

- O texto das descrições das ferramentas e dos argumentos. Ele muda para o modelo usar melhor a
  ferramenta.
- O texto das `instructions` que o servidor manda no `initialize`. Como o das descrições, ele
  muda para orientar melhor o modelo.
- As telas de MCP Apps: o conteúdo e o endereço (`ui://botozap/<tela>/<hash>.html`, que muda a
  cada versão da tela) são saída para leitura humana. O app chega à tela pelo `_meta` da
  ferramenta; as ferramentas que abrem telas seguem o contrato das demais.
- O perfil `assistant` (o app do BotoZap no ChatGPT) e as variáveis que só o MCP remoto do
  BotoZap usa: `OAUTH_ENABLED`, `OAUTH_ISSUER_URL`, `OAUTH_RESOURCE_URL`,
  `OPENAI_APPS_CHALLENGE`, `BOTOZAP_MCP_OAUTH_CLIENT_PROFILES`, `BOTOZAP_MCP_UI_ACCOUNTS` e
  `BOTOZAP_MCP_UI_DOMAIN`. Esse perfil é parte do serviço e segue a revisão do diretório da
  OpenAI.
- Importar o pacote como biblioteca (`buildServer` e os outros módulos de `dist/`). O pacote não
  declara `exports`: o contrato é o binário e o protocolo.
- Os limites do modo HTTP (sessões por processo, por Conta e por chave, o percentual do heap
  acima do qual a sessão nova é recusada, validações de credencial recusadas por cliente,
  assinaturas por sessão, tempo até recolher uma sessão abandonada) podem subir em qualquer
  versão. Descer, só numa major ou por segurança.

### Valores novos nas respostas

Vale para os três pacotes. Campos de enum nas respostas (`status`, `kind`, `outcome`, códigos de
erro e afins) podem ganhar valores numa minor, ou direto pela API, sem versão nova dos pacotes.
Trate o valor desconhecido: um `default` no `switch`, um texto genérico na tela.

- No SDK, todo campo de enum de uma resposta, mesmo o que hoje tem um valor só, aceita qualquer
  `string` além dos valores conhecidos (no enum de números, qualquer `number`), para o
  compilador não prometer uma lista fechada. O padrão é `ConsentState | (string & {})`, que
  mantém o autocompletar dos valores conhecidos; no enum de números,
  `HistoryImportWindowDays | (number & {})`.
  Em regra, o tipo com nome (`ConsentState`) é a
  lista conhecida, e é ela que a entrada aceita: abrir uma entrada numa minor não quebra
  ninguém, fechá-la quebraria. Há entradas abertas de propósito. Os tipos com nome publicados
  abertos antes da 1.0 (`MessageChannel`, `MessageSource`, `BotoZapErrorCode` e outros)
  continuam abertos, também nas entradas que os usam. E cinco entradas aceitam qualquer valor:
  `channel` em `conversations.list` e `channelAccounts.list`, `status` em
  `webhookDeliveries.list`, `tool_ids` em `ai.knowledge.coverage` e `type` em
  `contactFields.create`. Ficam fechados na resposta, de propósito:
  - o campo que escolhe o formato do objeto numa união (como `JourneyCatalogTrigger.kind`),
    mesmo quando ela tem hoje um formato só (o `default_action.type` do Instagram), para o
    estreitamento por `if (x.kind === …)` funcionar. O formato novo chega numa minor do
    SDK, com o ramo novo. Um `switch` que confere com `never` que cobriu todos os ramos deixa de
    compilar nessa minor; isso não conta como quebra. Até lá, a API pode mandar o formato novo,
    então trate o caso desconhecido também nesses campos;
  - `outcome` e `retry` do `BotoZapError`, que decidem se repetir um envio é seguro: valor que o
    SDK não conhece chega como `undefined`, e se trata como `unknown`.
- No SDK, fora das respostas, as constantes que listam valores (`PLAN_ERROR_CODES`,
  `AI_CREDENTIAL_PROVIDERS`, `AI_PURPOSES` e afins) ganham valor novo no fim, numa minor. O que
  já está nelas não sai nem muda de lugar. O tipo que deriva de uma delas ganha o valor junto: o
  `code` que `isPlanError` estreita e o `AiEnabledProvider`, que as entradas de IA aceitam (a
  leitura já aceita qualquer provedor).
- Na CLI, o JSON repassa o valor que a API mandou.
- No MCP, a saída das ferramentas aceita o valor novo em vez de responder com erro.

### Em prévia

O que está em prévia já funciona, mas o formato ainda pode mudar: nome, parâmetros, argumentos,
flags, campos da resposta e códigos de erro. Na 1.x, essa mudança sai numa minor, sem esperar uma
major e sem passar por [Descontinuação](#descontinuação), e o CHANGELOG diz o que mudou. A API
que atende a prévia pode mudar junto, sem o prazo de 12 meses. Se você usa uma prévia, fixe a
versão exata e atualize os três pacotes juntos. No MCP remoto do BotoZap não há versão para fixar:
a mudança chega direto.

Hoje estão em prévia o domínio de e-mail do Cliente, o contato de e-mail, as campanhas de e-mail e os pacotes de e-mails, que dependem dele:

| Pacote | Domínio de e-mail | Contato de e-mail | Campanha e pacote |
| --- | --- | --- | --- |
| SDK | `customers.getEmailDomain`, `connectEmailDomain`, `checkEmailDomain` e `disconnectEmailDomain`, com os tipos `EmailDomain`, `EmailDomainDnsRecord` e `ConnectEmailDomainParams` | `contacts.create` com `CreateEmailContactParams`, o contato de e-mail em `contacts.get` e `contacts.list` (o endereço vem no `wa_id`), e o canal `email` nos consentimentos (`ConsentChannel`), ao gravar e em `contacts.listConsents` | o recurso `emailCampaigns` (`EmailCampaigns`), com os tipos `EmailCampaign*`, `CreateEmailCampaignParams`, `UpdateEmailCampaignParams`, `ScheduleEmailCampaignParams`, `ListEmailCampaignsParams` e `ListEmailCampaignRecipientsParams`; e o recurso `emailPacks` (`EmailPacks`), com `EmailPack`, `EmailPackPix` e `CreateEmailPackParams` |
| CLI | `botozap email-domain get`, `connect`, `check` e `disconnect` | `botozap contacts create --email`, com `--consent-evidence`, o contato de e-mail em `botozap contacts get` e `list`, `botozap contacts record-consent --channel email` e o canal `email` em `botozap contacts consents` | todo `botozap email-campaigns` e `botozap email-packs` |
| MCP | `get_email_domain`, `connect_email_domain`, `check_email_domain` e `disconnect_email_domain` | `create_contact` com `email`, o contato de e-mail em `get_contact` e `list_contacts`, e o canal `email` em `consents`, `record_contact_consent` e `list_contact_consents` | as dez ferramentas com `email_campaign` no nome e as cinco com `email_pack` |

O contato e o consentimento do WhatsApp e do Instagram, nos mesmos métodos, comandos e
ferramentas, seguem o contrato normal.

Um item sai desta lista numa minor, com aviso no CHANGELOG, e a partir dela segue o contrato do
pacote.

## Como numeramos as versões

Seguimos o [SemVer 2.0.0](https://semver.org/lang/pt-BR/). Cada versão é comparada com a última
publicada da mesma série.

### Patch: 1.4.2 → 1.4.3

Corrige sem mudar o contrato.

- SDK: um tipo de retorno que não batia com a resposta da API passa a bater, mesmo que peça
  ajuste de compilação (veja as [regras para os tipos](#sdk-botozapsdk)).
- CLI: o `-o json` deixava de imprimir um campo que a API devolve e passa a imprimir.
- MCP: o `outputSchema` recusava uma resposta válida da API e passa a aceitá-la.
- Todos: descrição, ajuda ou mensagem de erro mais clara; dependência atualizada sem efeito no
  contrato.
- Todos: comportamento que contrariava a documentação passa a seguir a documentação, mesmo que
  alguém dependesse do defeito. O CHANGELOG diz o que muda. A troca de uma das quatro dicas de
  uma ferramenta do MCP fica de fora: ela nunca sai numa patch, nem quando corrige uma dica
  errada (veja o [contrato do MCP](#mcp-botozapmcp)).

### Minor: 1.4.3 → 1.5.0

Acrescenta sem quebrar.

- SDK: método novo (como `phoneNumbers.sync`), parâmetro opcional novo, campo novo numa
  resposta, código de erro novo, valor novo num campo de enum.
- CLI: comando novo (como `botozap numbers sync`), flag opcional nova, campo novo no JSON.
- MCP: ferramenta nova (como `sync_phone_numbers`), argumento opcional novo, campo novo na
  saída, resource novo, versão nova do protocolo.
- MCP: uma das quatro dicas de uma ferramenta passa a pedir mais cuidado: `destructiveHint` ou
  `openWorldHint` para `true`, `readOnlyHint` ou `idempotentHint` para `false`. O app pode
  passar a pedir confirmação antes de rodá-la.
- MCP: deixa de aceitar uma versão do protocolo que a especificação abandonou, com 60 dias de
  aviso. Quando é o SDK oficial do MCP que tira a versão, ela sai sem aviso nosso (veja o
  [contrato do MCP](#mcp-botozapmcp)).
- Todos: algo passa a ser descontinuado e continua funcionando (veja
  [Descontinuação](#descontinuação)); uma linha nova do Node entra; uma linha que chegou ao fim
  do suporte oficial sai (veja [Runtimes](#runtimes)).

### Major: 1.x → 2.0.0

Qualquer mudança que faça uma integração que segue o contrato parar de funcionar ou de
compilar, ou que tire do app um sinal de cuidado que ele usava, como para pedir confirmação
antes de rodar uma ferramenta ou para não repeti-la. Exigiriam uma 2.0:

- SDK: remover ou renomear método, export ou campo de resposta; tornar obrigatório um parâmetro
  opcional; mudar o tipo de um campo porque a resposta da API mudou (`id` passar a vir `null`,
  por exemplo); mudar o formato da paginação; lançar outro tipo de erro no lugar de
  `BotoZapError`; deixar de publicar o build CJS; trocar a URL base padrão por um endereço que
  não atende como o anterior.
- CLI: remover ou renomear comando ou flag; mudar o formato do `-o json` (tirar ou renomear
  campo, embrulhar o item em `data`); mudar o significado do código de saída; mudar a ordem de
  prioridade da chave ou o lugar do `config.json` sem migração; tornar `-o json` o padrão;
  passar a exigir `--yes` num comando que hoje roda sem confirmação.
- MCP: remover ou renomear ferramenta; criar argumento obrigatório; aceitar menos valores num
  argumento (um `enum` que encolhe); tirar campo da saída ou mudar seu tipo; trocar uma das
  quatro dicas para pedir menos cuidado (`destructiveHint` para `false`, por exemplo), porque o
  app pode passar a rodar a ferramenta sem perguntar; mudar o template de Eventos ou o
  significado do cursor; tirar um transporte; renomear variável de ambiente; deixar de aceitar
  uma versão do protocolo que a especificação e o SDK oficial do MCP ainda aceitam.
- Todos: deixar de suportar uma linha do Node que ainda está dentro do suporte oficial.

### Exceções

Estas mudanças podem sair numa patch ou minor, sempre com o motivo no CHANGELOG:

- **Segurança.** Para fechar uma falha, um pacote pode recusar uma entrada que antes aceitava,
  como um argumento grande demais.
- **Meta.** Quando a Meta tira um recurso do ar, a API passa a responder com erro documentado,
  e o método e a ferramenta continuam existindo até a próxima major. Um campo que perde o dado
  continua na resposta, passa a vir `null` e é descontinuado. Se o tipo não aceitava `null`,
  passa a aceitar nessa mesma versão. Fora da [prévia](#em-prévia), é a única mudança na
  resposta da API em que, sem uma major, um campo que já existia passa a vir `null`, porque a
  alternativa seria o dado sumir sem aviso.
- **Prévia.** O que está na lista [em prévia](#em-prévia) pode mudar de nome ou de
  formato numa minor. Vale para o SDK, a CLI, o catálogo do MCP e a API que os atende.

## Runtimes

### Node

Têm suporte as linhas LTS do Node que estão dentro do suporte oficial (fases Active LTS e
Maintenance), conforme o [calendário do projeto Node](https://github.com/nodejs/Release#release-schedule).
Em 10/12/2026:

| Linha | Situação oficial | Fim do suporte oficial | Na 1.0 |
| --- | --- | --- | --- |
| 20 | fora de suporte desde 30/04/2026 | — | sem suporte |
| 22 | Maintenance LTS | 30/04/2027 | com suporte, a partir da 22.12 |
| 24 | Maintenance LTS | 30/04/2028 | com suporte |
| 26 | Active LTS | 30/04/2029 | com suporte |

- O campo `engines` dos três pacotes declara o mínimo: `>=22.12` na 1.0. O CI testa esse mínimo
  e a versão mais recente de cada linha com suporte.
- Uma linha nova entra numa minor quando vira LTS, em outubro. Antes disso ela pode funcionar,
  sem garantia.
- Uma linha que chega ao fim do suporte oficial sai numa minor, depois da data, com aviso no
  CHANGELOG e no README pelo menos 60 dias antes. A saída acontece nos três pacotes ao mesmo
  tempo. Exemplo: o Node 22 sai de suporte em 30/04/2027; a primeira minor depois dessa data
  pode exigir o Node 24. Quem precisa continuar no 22 fixa no lockfile a versão dos três
  pacotes, inclusive o SDK que a CLI e o MCP trazem, porque eles aceitam qualquer SDK `^1` (com
  `npx`, veja [Versões entre os pacotes](#versões-entre-os-pacotes)).
- Deixar uma linha que ainda tem suporte oficial, só numa major.
- Bun, Deno, navegador e runtimes de borda não são testados. O SDK só depende de `fetch` e
  aceita um `fetch` injetado, mas isso não é garantia.

### TypeScript

Os tipos do SDK compilam do TypeScript 5.0 ao 7.0 (conferido em 10/12/2026). Subir esse mínimo
sai numa minor, com aviso no CHANGELOG, e só para uma versão do TypeScript lançada há mais de
dois anos.

## Descontinuação

Como avisamos que algo vai sair:

- **SDK:** `@deprecated` no tipo, com o substituto e a versão em que sai. O editor mostra o
  aviso.
- **CLI:** aviso no stderr quando o comando ou a flag é usado na saída humana, e no `--help`.
  Com `-o json` o aviso não sai, para o stdout e o stderr terem só JSON; quem usa a CLI em
  script acompanha pelo CHANGELOG.
- **MCP:** a descrição da ferramenta ou do argumento começa com "Descontinuada:" e diz o
  substituto.
- **Todos:** entrada no CHANGELOG da minor que descontinua.

O que é descontinuado continua funcionando até a próxima major, e só sai numa major publicada
pelo menos 6 meses depois do aviso.

## Manutenção

- As correções saem na última minor da série atual. Não há correção em minors antigas da mesma
  série: atualize dentro da 1.x, que é compatível.
- Quando sair uma 2.0, a última 1.x recebe correções de segurança e de defeitos graves por 6
  meses, e a API preserva o que ela usa por pelo menos 12 meses. Defeito grave é perda ou
  duplicação de mensagem, dado ou credencial exposto, ou envio, leitura ou recebimento de
  Eventos parado sem contorno.
- Versão publicada no npm não muda nem é apagada. Erro de publicação se corrige com uma versão
  nova e, quando preciso, com o ajuste da dist-tag `latest`.
- Dist-tags no npm: `latest` é a versão estável; `next` é a candidata (`1.0.0-rc.1`, por
  exemplo). Depois de uma 2.0, as correções da série anterior saem com a dist-tag da série
  (`v1`), para não tirar o `latest` da 2.0.

## Versões entre os pacotes

- A 1.0.0 sai junta nos três pacotes. Depois, cada um segue o próprio número: uma correção só
  no MCP gera só uma patch do MCP.
- CLI e MCP dependem do SDK por faixa compatível (`^1.x`) e recebem as correções do SDK sem
  esperar uma versão própria. Para isso funcionar, CLI e MCP usam só o contrato público do SDK,
  nunca o que é `@internal`.
- Os comandos `ai` da CLI e as ferramentas de IA do MCP são montados a partir do catálogo de
  operações do SDK instalado (`AI_OPERATIONS`). A CLI ganha os comandos de uma operação nova com
  uma minor do SDK, sem versão própria. O MCP só expõe as operações que já classificou: uma
  operação nova fica de fora até uma versão do MCP. Um argumento opcional de um tipo que o MCP
  não conhece sai da ferramenta, que continua no catálogo. Nos dois casos, o MCP avisa no stderr
  e não cai.
- No `AI_OPERATIONS`, operações e campos só entram na 1.x. Nada sai, e o que já existe não muda:
  nem o nome, o método, o caminho, o `shape` e o `scope` da operação (a falta de `scope`, que vale
  o padrão do método, também conta), nem o nome e o tipo do campo. No que já existe, só vale um
  campo obrigatório passar a opcional, como nos tipos de entrada. A CLI e o MCP já publicados
  montam os comandos e as ferramentas com esses valores, então qualquer outra troca mudaria o que
  eles fazem sem nenhuma mudança na API. Trocar o tipo de um campo (de `string` para `text`, por
  exemplo) mudaria a validação da CLI e tiraria o argumento do MCP. Trocar o `shape` mudaria a
  saída da ferramenta (`{ data, meta }`, `{ success: true }` ou `{ data }`) e o upload da CLI.
  Trocar o `scope` mudaria quem vê a ferramenta no catálogo.
- Para fixar tudo, fixe os três pacotes no lockfile. O `npx @botozap/mcp@1.2.0` não usa lockfile
  e resolve o SDK mais novo da série: para fixar, instale o MCP num projeto com lockfile (com
  `overrides` para o SDK, se precisar) e aponte o app para o `node_modules/.bin/botozap-mcp`
  desse projeto.
- O número dos pacotes não acompanha a versão da API. A API é a `/api/v1` e evolui como
  descrito em [Três coisas diferentes](#três-coisas-diferentes).

## Quando uma atualização quebrar

Se uma atualização dentro da 1.x quebrou uma integração que segue este contrato, o defeito é
nosso, exceto a correção de tipo descrita nas [regras do SDK](#sdk-botozapsdk) e o que está
[em prévia](#em-prévia). Abra uma
[issue](https://github.com/bytecraft-fernando/botozap-js/issues) com a versão anterior e a nova
(nunca inclua a chave de API). A correção sai numa patch que devolve o comportamento anterior.
