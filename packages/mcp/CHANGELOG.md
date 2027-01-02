# @botozap/mcp

## 1.3.0

### Minor Changes

- 5ed9217: Messenger (a Página do Facebook do Cliente) ao lado do WhatsApp e do Instagram. Link de conexão com `channel: "messenger"`, filtro por canal nas contas de canal e nas conversas, e consentimento do contato no canal. SDK: `conversations.reply` responde numa conversa do Messenger, que antes falhava com `malformed_response`. `ConsentChannel` é um tipo fechado e ganhou `messenger`: o código que cobre todos os casos dele precisa do novo. CLI: `setup-links create --channel messenger`, e as mensagens de "digitando", pedido de consentimento e pausa da IA dizem o canal certo. MCP: `reply_to_conversation` responde no Messenger, e as telas mostram o nome do canal e deixam de oferecer template fora do WhatsApp.

### Patch Changes

- Updated dependencies [5ed9217]
  - @botozap/sdk@1.3.0

## 1.2.0

### Minor Changes

- cd5008e: Resposta rápida com várias mensagens e com imagem, vídeo ou PDF: `messages` no lugar de `body`, com até 10 mensagens.

### Patch Changes

- Updated dependencies [cd5008e]
  - @botozap/sdk@1.2.0

## 1.1.0

### Minor Changes

- Campanha de e-mail (prévia; planos pagos): duas formas novas de escolher o público em `audience`. `{ kind: "all", except_tags }` envia a todos, menos a quem tem uma das tags. `{ kind: "selection", tags, contact_ids }` envia a quem tem uma das tags e aos contatos escolhidos (até 500), sem repetir. Só recebe quem deu o aceite de Marketing no e-mail.

  SDK: os dois formatos nos tipos, em `EmailCampaignAudience`. Um `switch` que confere com `never` todos os valores de `audience.kind` passa a pedir o caso `selection`. CLI: o README descreve os dois formatos no `audience` do `--input-file` de `botozap email-campaigns create` e `update`; a 1.0.0 já os enviava. MCP: os dois formatos em `create_email_campaign` e `update_email_campaign`, e na saída das ferramentas de campanha.

### Patch Changes

- 4a7ccc6: **Correção: atualize se você lê ou regrava o público de campanhas de e-mail pelo MCP 1.0.0.** Nessa versão, a campanha para todos menos quem tem certas tags (`except_tags`) aparecia como `{ "kind": "all" }`, sem a exclusão. Regravar esse público com `update_email_campaign` apagava a exclusão, e a campanha passava a incluir quem estava de fora. A campanha com público escolhido (`selection`) aparecia sem as tags e sem os contatos.

  A partir da 1.1.0, as ferramentas de campanha mostram o público inteiro, e `update_email_campaign` aceita de volta o que elas mostram. Se você regravou o público de uma campanha pelo MCP 1.0.0, confira-o antes de agendar.

- Updated dependencies
  - @botozap/sdk@1.1.0

## 1.0.0

### Major Changes

- 5d92d2f: SDK, CLI e MCP na 1.0 (botozap#423). A partir da 1.0.0, vale para os três a [política de compatibilidade](https://github.com/bytecraft-fernando/botozap-js/blob/main/COMPATIBILITY.md): ela diz o que muda numa patch, o que muda numa minor e o que só muda numa 2.0. A maior parte das mudanças que quebram saiu antes, no SDK 0.33.0, na CLI 0.28.0 e no MCP 0.30.0. Quem já está nessas versões confere estes tipos do SDK antes de atualizar: `AiRouter.classifier.credential_id` e `CommentRule.dm_text` podem vir `null`, e a resposta de `ai.usage.saveBudget` tem tipo próprio. Quatro tipos fechados ganharam valor, e o código que cobre todos os casos deles precisa do novo: `ConsentChannel` (`email`), `JourneyConfig.trigger_kind` (`manual`), `AiOperation.scope` (`billing:read` e `billing:write`) e `AiResourceName` (`credit`). Quem gera tipos a partir do `outputSchema` do MCP também passa a receber `null` em `dm_text`. O que ajustar, desde essas ou de versões anteriores, está no [guia de migração](https://github.com/bytecraft-fernando/botozap-js/blob/main/docs/migracao-1.0.md).

### Minor Changes

- 55b1d67: Arquivos achados pelo nome (botozap#2423): uma segunda biblioteca de arquivos do agente, de até 5.000 por cliente, que o agente procura pelo nome que o contato disse, como "lote 313". SDK: `ai.files.upload` aceita `lookup: true` (nome repetido volta 409 `file_name_taken`); `ai.files.list` aceita `lookup: true`, `q` (até 200 caracteres) e `limit` (1 a 50) para buscar como o agente acha, com o tipo `AiAgentFileLookupQuery` (exportado); `AiAgentFile` traz `lookup`; a configuração da versão aceita `file_lookup`. Sem `lookup`, a lista e o upload seguem como antes.

  MCP: `ai_files_upload` aceita `lookup`, `ai_files_list` aceita `lookup`, `q` e `limit`, e o rascunho do agente aceita `file_lookup`.

  CLI: `ai files upload` aceita `lookup` no JSON de entrada, e `ai files list` aceita `lookup`, `q` e `limit`.

- 37d6efe: Campanhas de e-mail do Cliente (prévia; planos pagos), como em `/v1/email_campaigns`. SDK: o recurso `emailCampaigns`, com `list`, `get`, `create`, `update`, `delete`, `duplicate`, `sendTest`, `schedule`, `unschedule`, `pause`, `resume`, `cancel` e `listRecipients`. O conteúdo vai em `blocks` (título, texto, imagem, botão e divisória), o público em `audience`, e `schedule` pede `scheduled_at` ou `start_now: true`.

  CLI: `botozap email-campaigns list | get | create | update | delete | duplicate | test | schedule | unschedule | pause | resume | cancel | recipients`. `schedule` pede `--at` ou `--now`; `delete` e `cancel` pedem `--yes`.

  MCP: `list_email_campaigns`, `get_email_campaign`, `list_email_campaign_recipients`, `create_email_campaign`, `update_email_campaign`, `duplicate_email_campaign`, `delete_email_campaign`, `test_email_campaign`, `schedule_email_campaign` e `control_email_campaign`, com `broadcasts:read` e `broadcasts:write`, sem sandbox.

- de3e57d: Contato de e-mail (prévia; planos pagos), como em `POST /v1/contacts` com `email` no lugar de `wa_id`: nasce no domínio de e-mail ativo do Cliente. SDK: `contacts.create` aceita também `CreateEmailContactParams` (exportado), e `ConsentChannel` ganha `email` (um `switch` exaustivo sobre ele passa a pedir esse caso). O `granted` no canal `email` exige `evidence`: onde e quando a pessoa pediu para receber.

  CLI: `botozap contacts create --email <endereço>`, com `--consent-evidence` para gravar o aceite de Marketing; `--wa-id` segue obrigatório sem `--email`. `contacts record-consent` aceita `--channel email`.

  MCP: `create_contact` aceita `email`, `channel_account_id` e `consents`, e `record_contact_consent` aceita o canal `email`.

- 7316d4f: Consulte o saldo e o extrato do crédito de IA, inclusive o gasto por Cliente, com `agents:read`.
  As sete operações de `client.ai.credit`, `botozap ai credit` e `ai_credit_*` também permitem listar, gerar e consultar recargas por Pix e conferir o pagamento com chave live e escopo de cobrança. O MCP entrega o QR como imagem e o copia e cola em texto.

  Só se reaproveita uma recarga da mesma Conta e valor criada há menos de
  30 minutos e ainda em preparação, envio, pendente ou com resultado incerto.
  Após o pagamento, repetir pode gerar outra cobrança. Em 429, 502 ou queda de
  rede, consulte a recarga pelo ID, a lista de abertas ou o extrato antes de
  criar de novo.

- cd511d4: Domínio de e-mail do Cliente, de onde saem as campanhas do e-mail marketing (prévia; planos pagos), como em `/v1/customers/:id/email_domain`. SDK: `customers.getEmailDomain`, `connectEmailDomain` (o domínio do site e o remetente: `from_local_part`, `from_name` e `reply_to`; o mesmo domínio de novo troca só o remetente), `checkEmailDomain` (confere o DNS na hora, uma vez a cada 10 segundos) e `disconnectEmailDomain`, com os tipos `EmailDomain`, `EmailDomainDnsRecord` e `ConnectEmailDomainParams` exportados. Fora da prévia, a API responde 403 `email_not_enabled`, que `isPlanError` não trata como plano; no Free, 403 `plan_restricted`.

  CLI: `botozap email-domain get | connect | check | disconnect` com `--customer`; `disconnect` pede `--yes`.

  MCP: `get_email_domain`, `connect_email_domain`, `check_email_domain` e `disconnect_email_domain`, com `numbers:read` e `numbers:write`, sem sandbox. Pelo OAuth, só ler e conferir.

- 9f2daec: Fechar a conversa parada (botozap#2438): a configuração da versão do agente aceita `idle_close_hours` (1, 2, 4, 8, 12, 24, 48 ou 72), as horas sem o contato escrever até o BotoZap fechar na Inbox a conversa que o agente respondeu por último. É o mesmo Fechar da Inbox: se o contato escrever de novo, a conversa reabre e a IA começa um atendimento novo. Não fecha com a IA pausada, resposta esperando aprovação, caso aberto, régua, retorno combinado ou envio saindo. Sem a chave, nada fecha sozinho.

  MCP: o rascunho do agente (`ai_agents_save_draft`) aceita `idle_close_hours` e recusa outro tempo.

- 9237c7a: Regra de comentário só com resposta pública e modo exatamente igual (botozap #2567), e IA de comentários no jeito do cliente (botozap #2569).

  SDK: `CommentRule.dm_text` passa a `string | null` (ajuste de tipos antes da 1.0.0, no [guia de migração](https://github.com/bytecraft-fernando/botozap-js/blob/main/docs/migracao-1.0.md)), e `CreateCommentRuleParams.dm_text` fica opcional quando a regra tem resposta pública. `match_mode` (`word` ou `exact`) na leitura, na criação e na edição. `InstagramCommentAi` e `UpdateCommentAiParams` ganham `reply_mode`, `instructions`, `reply_in_threads`, `ads_enabled` e `ads_instructions`; `daily_limit` vai de 1 a 2000.

  MCP: `create_comment_rule` aceita a regra sem `dm_text` e `match_mode`; `update_comment_rule` aceita `dm_text: null` e `match_mode`; a saída das regras aceita `dm_text: null` (antes, listar uma regra só pública quebrava na validação da saída). `update_instagram_comment_ai` aceita os campos novos e `daily_limit` até 2000, e a saída de `get_instagram_comment_ai` deixa de quebrar com teto acima de 200.

  CLI: `comment-rules create` aceita a regra sem `--dm-text` com resposta pública e `--match-mode`; `comment-rules update` aceita `--clear-dm-text` e `--match-mode`; `comment-ai set` aceita `--reply-mode`, `--instructions`, `--clear-instructions`, `--reply-in-threads`, `--ads-enabled`, `--ads-instructions`, `--clear-ads-instructions` e `--daily-limit` até 2000.

- 877ec5d: A IA volta sozinha depois da equipe: a configuração da versão do agente aceita `resume_after_team_hours` (1, 2, 4, 8, 12, 24, 48 ou 72), as horas sem a equipe responder até a IA voltar na conversa pausada por uma resposta da equipe (painel, API ou celular) ou pelo Pausar IA. A transferência espera a equipe responder. Não volta com envio saindo ou incerto e não autoriza o contato no modo Contatos autorizados. Sem a chave, a IA só volta com Devolver à IA.

  MCP: o rascunho do agente (`ai_agents_save_draft`) aceita `resume_after_team_hours` e recusa outro tempo.

- 6d80e09: Importar planilha no CRM (`demands.import` e `opportunities.import`, `botozap demands import` e `botozap opportunities import`, ferramentas `import_demands` e `import_opportunities`): o botão Importar planilha de Oportunidades e demandas pela API (`POST /v1/{demands,opportunities}/import`). Cria ou atualiza até 500 registros numa chamada, cada um ligado ao contato do Cliente achado pelo telefone (só contatos do WhatsApp) ou pelo `contact_id`. Com `key_field`, a linha com o mesmo valor no mesmo contato atualiza o registro em vez de criar outro; `new_fields` cria como Texto os campos que faltam (pede também `contacts:write` e a chave de produção). Devolve `created`, `updated`, `records` e `refused`, uma linha por recusa com `line`, `code` e `message`, sem desfazer as outras.
- dd2dc92: As conversas de `conversations.list`, `get` e `update` no SDK e de `list_conversations`, `get_conversation` e `update_conversation` no catálogo completo do MCP trazem `agent_paused_reason`. O campo distingue resposta pelo app do WhatsApp Business ou pelo Instagram (`app_echo`), envio ou tentativa pelo painel ou pela API ou pausa manual (`panel`) e transferência da IA para a equipe (`handoff`). Sem pausa ou sem motivo gravado, vem `null`.

  A CLI mostra o motivo junto à data da pausa. O SDK, o MCP e a CLI com `-o json` preservam códigos novos da API. Trate-os como `null`, como faz a CLI na saída em texto.

- ba89c95: A cota de e-mails do Cliente e o pacote avulso (prévia; planos pagos). A campanha traz `quota`, com o que resta no mês (`available`), e `pause_reason` pode ser `quota`. Agendar ou continuar sem saldo responde 409 `email_quota_exceeded`.

  SDK: o recurso `emailPacks`, com `list`, `create`, `get`, `getPix` e `check`. CLI: `botozap email-packs list | create | get | pix | check`. MCP: `list_email_packs`, `create_email_pack`, `get_email_pack`, `get_email_pack_pix` e `check_email_pack`. Pedem chave de API com `billing:read` ou `billing:write`; não funcionam por OAuth nem no sandbox.

- 7099059: Régua com gatilho manual (`trigger_kind: "manual"`), como na API desde 22/12/2026: nenhum evento dispara a régua, o contato entra quando alguém o inscreve, e o alvo é `contact`. SDK: `manual` em `JourneyConfig.trigger_kind`. MCP: `manual` no `trigger_kind` de `create_journey` e `update_journey`. Na régua manual, a espera do primeiro passo conta a partir do `due_at` da inscrição (`journeys.enroll` e `enroll_journey`).
- 02959e5: MCP: `create_journey` e `update_journey` ganham `appointment_service_id`, o serviço da Agenda que dispara a Régua. Antes, as duas descartavam o campo sem erro, e a Régua de um serviço editada por `update_journey` passava a valer para todos. Se você editou pelo MCP uma Régua ligada a um serviço, confira o `appointment_service_id` dela.

  MCP: `create_journey` e `update_journey` aceitam `template_variables` do `variable_map` com até 4.096 caracteres. A chave tinha o teto de 200 das origens, e por isso copiar o `variable_map` de `get_journey` falhava em template com muitas variáveis. As origens de cada posição continuam com até 200 caracteres. A descrição de `update_journey` explica o 422 de quando o template mudou na Meta, e a de `get_journey` explica `pause_reason`.

  SDK: a documentação de `Journey.pause_reason` cita `variable_unmapped` e `template_unsupported`.

  CLI: a ajuda de `numbers sync` e o README citam o link de setup como outro jeito de resolver `reconnect_required`.

  Política de compatibilidade: o domínio de e-mail do Cliente (os quatro métodos de `customers`, `botozap email-domain` e as quatro ferramentas do MCP) e o contato de e-mail (criação, leitura e o canal `email` nos consentimentos) estão em prévia, e o formato pode mudar numa minor da 1.x. No MCP remoto, a mudança chega direto. O README do MCP e a política também dizem que a entrada fora do `inputSchema` é recusada pelo protocolo, só em texto.

- c971809: **Ajuste de tipos antes da 1.0.0.** No SDK, `AiRouter.classifier.credential_id` passa de `string` para `string | null`. Confira a credencial antes de usá-la. Na Conta marcada no crédito, o classificador usa a chave da plataforma e pode voltar com modelo vazio. SDK, CLI e MCP aceitam criar e atualizar o roteador com o classificador ausente, nulo, vazio ou completo. Omitir ao atualizar mantém o gravado se o provedor ainda estiver no catálogo. Se foi descontinuado, a API limpa modelo e credencial. Na Conta sem a marca, o classificador continua obrigatório e completo.

  O teto mensal do Cliente aceita `monthly_limit_brl` só na Conta no crédito. Em `warn` e `block`, informe ao menos um limite. O campo `monthly_limit_usd` continua obrigatório, inclusive em `off`. Para manter o teto em dólar ao mudar o de reais, reenvie o valor do GET. Enviar `null` apaga o teto em dólar. Omitir `monthly_limit_brl` mantém o teto em reais. A leitura traz também `spent_brl` e `reserved_brl`. Para tipar a gravação sem esses totais, use `AiOutput<"usage", "saveBudget">` no lugar de `AiBudget`. Veja o [guia de migração](https://github.com/bytecraft-fernando/botozap-js/blob/main/docs/migracao-1.0.md).

- 32558f6: Saúde da conexão (botozap#2515): `phoneNumbers.health` passa a devolver o tipo `PhoneNumberHealth`, com `diagnosis` quando o servidor tem a saúde da conexão ligada. É o mesmo diagnóstico do quadro do Início do painel:

  - a situação em destaque, com os passos e os botões;
  - as três pistas (`receive`, `reply` e `start_conversations`), com onde cada uma para;
  - as verificações (o saldo da IA só com o escopo `agents:read`);
  - quem cobra o quê (a assinatura do BotoZap só com `billing:read`; o saldo da IA só com `agents:read`).

  `diagnosis` vem `null` quando não dá para dizer agora: a leitura falhou, a Meta não respondeu ou o acesso do número não está guardado. Isso não quer dizer que está tudo certo. O tipo novo cabe no antigo (`Record<string, unknown>`): quem já lia a resposta continua funcionando.

  MCP: `phone_number_health` anuncia e valida `diagnosis` na saída estruturada, com as listas abertas para valor novo.

  CLI: `numbers health` mostra o diagnóstico em texto: a situação, as pistas, como resolver e as verificações. No `-o json`, a resposta sai inteira.

- e2b91ac: Sincronizar números: a resposta parcial diz quais conexões falharam (botozap#2173). SDK: `phoneNumbers.sync` traz `failures`, uma linha por conexão que não sincronizou, da mais antiga para a mais nova, vazia quando todas sincronizam; `failed` continua igual a `failures.length`. Cada item é um `PhoneNumberSyncFailure` (exportado) com `waba_connection_id` e `customer_id` (os mesmos de `phoneNumbers.list`), `code` e `message`, em português. O `code` é `reconnect_required` (reconecte os números daquela conexão em Configurações › Canais, ou mande ao Cliente um link de setup com `allowed_connection_types` só no modo da conexão, como faz o Reconectar do painel) ou `meta_error` (sincronize de novo depois), e aceita outro texto, para um código novo da API não quebrar a compilação. A recusa de quando nenhuma conexão sincroniza não mudou: 409 `reconnect_required` ou 502 `meta_error`.

  MCP: `sync_phone_numbers` passa `failures` adiante, que o esquema de saída declara, com o `code` aberto a valor novo. A descrição manda olhar `failures` e reconectar os números das conexões com `code` `reconnect_required`, ou mandar ao Cliente um link de setup no modo da conexão.

  CLI: `numbers sync` lista na saída em texto cada conexão que falhou, com o código e o motivo, e a ajuda cita `failures`, que o `-o json` já imprime.

- aaeede6: Trava por campo do contato na configuração do agente (`tool_conditions`), nas leituras `crm.demands.read` e `crm.opportunities.read`. A leitura só roda para o contato da conversa que tem, no campo Sim/Não escolhido, o valor pedido. A busca no CRM, o Radar, a proposta de retomada e a atualização do mesmo tipo seguem a mesma trava; criar continua livre. Fora disso a chamada é recusada com `contact_condition_unmet`, e o agente não recebe nenhuma demanda (ou oportunidade). O agente também não grava nem propõe gravar em campo usado numa trava.

  SDK: `AiAgentConfig.tool_conditions`, até 30 itens `{ tool_id, field_key, equals }`, opcional, e o tipo `AiLockableToolId`.

  MCP: `ai_agents_save_draft` aceita a chave, que o esquema estrito recusava.

  A API responde 422 `condition_field_invalid` quando o campo não existe ou não é Sim/Não.

- 5e5a9a7: Vários horários de atendimento: a configuração da versão do agente aceita `extra_business_hours`, até 20 horários além de `business_hours`. O agente atende quando qualquer um está aberto, como manhã e tarde ou outro horário no fim de semana; fora de todos, vale `outside_hours`.

  MCP: o rascunho do agente (`ai_agents_save_draft`) aceita `extra_business_hours`.

- ab9b90f: Mensagem editada e apagada (botozap#2160, #2162 e #2165). SDK: `messages.get` traz `versions`, o que a mensagem dizia antes de cada edição, da mais antiga à mais nova; cada item é um `MessageVersion` (exportado) com `type`, `content`, `replaced_at` e `edited_by` (`contact` ou `team`). A lista vem vazia quando a mensagem nunca foi editada, e com `content.edited.count` maior que o tamanho dela, alguma versão não ficou guardada. A marca `content.edited` vale também no WhatsApp, não só no Instagram. O JSDoc de `Conversation.last_message` cita `revoked_at`, e o de `BotoZapEvent.type` cita `whatsapp.message.contact_edited` (o conteúdo novo em `data.edit.content` e o anterior em `data.edit.previous_content`, quando a BotoZap já tinha a mensagem) e `whatsapp.message.contact_revoked` (`data.message.revoked_at`, sem o conteúdo apagado).

  MCP: no catálogo completo, `get_message` passa `versions` adiante, e `get_conversation` e `list_conversations` passam `last_message.revoked_at`, que o esquema de saída descartava. A descrição de `get_message` explica `versions`. A definição do perfil `assistant` (app do ChatGPT) não muda.

  CLI: a ajuda de `messages get` cita `versions`, que o comando já imprime.

### Patch Changes

- 5fd480a: Busca e diagnóstico do conhecimento reconhecem `422 insufficient_credit`
  (saldo disponível insuficiente) e `422 budget_exceeded` (a operação excederia
  o limite mensal do Cliente). Corrija o saldo ou o limite antes de repetir.
  Se a indexação falhar, aguarde as tentativas da fila e releia a fonte. Só
  reindexe se `status` continuar `failed` e `last_error` indicar a mesma recusa.
  Em `503 embedding_unavailable`, aguarde alguns minutos antes de repetir a busca.
- 054b3df: MCP por HTTP: endurecimento das respostas de erro (botozap#423), por segurança. O `initialize` numa sessão aberta recebe `400` JSON-RPC `-32600`, "Sessão MCP já inicializada.", antes do transporte do SDK, também quando vem inválido ou num lote; antes, só o válido recebia `400`. Com uma sessão desconhecida, o `initialize` inválido ou num lote recebe o mesmo `404` do válido, antes da autenticação. O texto de erro que o servidor monta na resposta a um `POST` passa a ter teto de 8.192 caracteres, somados os erros de um lote: a `message` dos erros do protocolo e o texto dos erros das ferramentas (resultado `isError`). O texto cortado termina em `… [texto de erro cortado; caracteres omitidos: N]`, com o marcador contado no teto. O erro de um lote que chega com o teto gasto traz só o marcador, e esse marcador fica fora do teto: como o transporte do SDK aceita no máximo 100 mensagens num lote, a resposta passa do teto em no máximo 99 marcadores. O `structuredContent` dos erros das ferramentas não muda. As recusas que o transporte do SDK escreve direto ficam fora desse teto. O corpo com `Content-Length` acima de 1 MiB recebe o `413` antes de ser lido. O stdio não muda.
- 3095e51: MCP por HTTP: teto de elementos no corpo de cada `POST` a `/mcp`, contado antes de qualquer validação, com resposta `413` (botozap#423), por segurança. O corpo com mais de 20.000 elementos (itens de array mais membros de objeto, contados no JSON inteiro) recebe `413` JSON-RPC `-32000`, "Corpo da requisição MCP grande demais.": na sessão nova e na sessão desconhecida, antes da autenticação, e no `POST` de uma sessão aberta. O corpo acima de 1 MiB, que já era recusado, passa a receber a mesma resposta, em vez de `500` ou da conexão fechada no meio do envio. O teto fica 10.000 elementos acima do teto dos argumentos de uma ferramenta (10.000 em cada `tools/call`), para o envelope do JSON-RPC: a chamada que cabe no teto dos argumentos, com envelope de até 10.000 elementos, segue como antes. O `tools/call` com envelope de até 10.000 elementos cujo corpo passa de 20.000, que o teto dos argumentos já recusava com erro da ferramenta, passa a receber o `413`. Num lote JSON-RPC, as mensagens contam juntas. O stdio não muda.
- f2dcacb: README: o contato de teste `+5500000000003` do sandbox responde no máximo uma vez a cada 5 minutos (botozap#2522), para um fluxo que responde sozinho não ficar conversando com o sandbox sem parar. Dentro do intervalo o envio segue `delivered`, só sem a resposta.
- b38c6bb: MCP: as telas abrem também pelo endereço de uma versão anterior. O endereço de cada tela muda quando ela muda, e o app pode guardar o antigo por um tempo. Até aqui, o servidor atualizado recusava esse endereço e a tela não abria. Agora ele responde com a tela atual, para as mesmas contas que já têm telas. A lista de ferramentas e a de telas não mudam.
- 929a896: Manutenção de dependências e endurecimento, sem mudança nas ferramentas (botozap#423): o `zod` passa para a `4.6.7`, e o `@openai/mcp-extensions` sai das dependências. O catálogo continua igual, com os mesmos schemas de entrada e de saída. O formulário nativo de `review_template_variables` é pedido ao app no mesmo formato. A resposta do app fica limitada aos campos do formulário: um campo que ele não pediu é ignorado, em vez de voltar em `variables`.
- Updated dependencies [55b1d67]
- Updated dependencies [37d6efe]
- Updated dependencies [5fd480a]
- Updated dependencies [de3e57d]
- Updated dependencies [7316d4f]
- Updated dependencies [cd511d4]
- Updated dependencies [9f2daec]
- Updated dependencies [9237c7a]
- Updated dependencies [877ec5d]
- Updated dependencies [6d80e09]
- Updated dependencies [dd2dc92]
- Updated dependencies [ba89c95]
- Updated dependencies [7099059]
- Updated dependencies [02959e5]
- Updated dependencies [c971809]
- Updated dependencies [f2dcacb]
- Updated dependencies [32558f6]
- Updated dependencies [e2b91ac]
- Updated dependencies [aaeede6]
- Updated dependencies [5e5a9a7]
- Updated dependencies [5d92d2f]
- Updated dependencies [ab9b90f]
  - @botozap/sdk@1.0.0

## 1.0.0-rc.1

### Minor Changes

- 55b1d67: Arquivos achados pelo nome (botozap#2423): uma segunda biblioteca de arquivos do agente, de até 5.000 por cliente, que o agente procura pelo nome que o contato disse, como "lote 313". SDK: `ai.files.upload` aceita `lookup: true` (nome repetido volta 409 `file_name_taken`); `ai.files.list` aceita `lookup: true`, `q` (até 200 caracteres) e `limit` (1 a 50) para buscar como o agente acha, com o tipo `AiAgentFileLookupQuery` (exportado); `AiAgentFile` traz `lookup`; a configuração da versão aceita `file_lookup`. Sem `lookup`, a lista e o upload seguem como antes.

  MCP: `ai_files_upload` aceita `lookup`, `ai_files_list` aceita `lookup`, `q` e `limit`, e o rascunho do agente aceita `file_lookup`.

  CLI: `ai files upload` aceita `lookup` no JSON de entrada, e `ai files list` aceita `lookup`, `q` e `limit`.

- 7316d4f: Consulte o saldo e o extrato do crédito de IA, inclusive o gasto por Cliente, com `agents:read`.
  As sete operações de `client.ai.credit`, `botozap ai credit` e `ai_credit_*` também permitem listar, gerar e consultar recargas por Pix e conferir o pagamento com chave live e escopo de cobrança. O MCP entrega o QR como imagem e o copia e cola em texto.

  Só se reaproveita uma recarga da mesma Conta e valor criada há menos de
  30 minutos e ainda em preparação, envio, pendente ou com resultado incerto.
  Após o pagamento, repetir pode gerar outra cobrança. Em 429, 502 ou queda de
  rede, consulte a recarga pelo ID, a lista de abertas ou o extrato antes de
  criar de novo.

- 9f2daec: Fechar a conversa parada (botozap#2438): a configuração da versão do agente aceita `idle_close_hours` (1, 2, 4, 8, 12, 24, 48 ou 72), as horas sem o contato escrever até o BotoZap fechar na Inbox a conversa que o agente respondeu por último. É o mesmo Fechar da Inbox: se o contato escrever de novo, a conversa reabre e a IA começa um atendimento novo. Não fecha com a IA pausada, resposta esperando aprovação, caso aberto, régua, retorno combinado ou envio saindo. Sem a chave, nada fecha sozinho.

  MCP: o rascunho do agente (`ai_agents_save_draft`) aceita `idle_close_hours` e recusa outro tempo.

- 6d80e09: Importar planilha no CRM (`demands.import` e `opportunities.import`, `botozap demands import` e `botozap opportunities import`, ferramentas `import_demands` e `import_opportunities`): o botão Importar planilha de Oportunidades e demandas pela API (`POST /v1/{demands,opportunities}/import`). Cria ou atualiza até 500 registros numa chamada, cada um ligado ao contato do Cliente achado pelo telefone (só contatos do WhatsApp) ou pelo `contact_id`. Com `key_field`, a linha com o mesmo valor no mesmo contato atualiza o registro em vez de criar outro; `new_fields` cria como Texto os campos que faltam (pede também `contacts:write` e a chave de produção). Devolve `created`, `updated`, `records` e `refused`, uma linha por recusa com `line`, `code` e `message`, sem desfazer as outras.
- dd2dc92: As conversas de `conversations.list`, `get` e `update` no SDK e de `list_conversations`, `get_conversation` e `update_conversation` no catálogo completo do MCP trazem `agent_paused_reason`. O campo distingue resposta pelo app do WhatsApp Business ou pelo Instagram (`app_echo`), envio ou tentativa pelo painel ou pela API ou pausa manual (`panel`) e transferência da IA para a equipe (`handoff`). Sem pausa ou sem motivo gravado, vem `null`.

  A CLI mostra o motivo junto à data da pausa. O SDK, o MCP e a CLI com `-o json` preservam códigos novos da API. Trate-os como `null`, como faz a CLI na saída em texto.

- c971809: **Ajuste de tipos antes da 1.0.0.** No SDK, `AiRouter.classifier.credential_id` passa de `string` para `string | null`. Confira a credencial antes de usá-la. Na Conta marcada no crédito, o classificador usa a chave da plataforma e pode voltar com modelo vazio. SDK, CLI e MCP aceitam criar e atualizar o roteador com o classificador ausente, nulo, vazio ou completo. Omitir ao atualizar mantém o gravado se o provedor ainda estiver no catálogo. Se foi descontinuado, a API limpa modelo e credencial. Na Conta sem a marca, o classificador continua obrigatório e completo.

  O teto mensal do Cliente aceita `monthly_limit_brl` só na Conta no crédito. Em `warn` e `block`, informe ao menos um limite. O campo `monthly_limit_usd` continua obrigatório, inclusive em `off`. Para manter o teto em dólar ao mudar o de reais, reenvie o valor do GET. Enviar `null` apaga o teto em dólar. Omitir `monthly_limit_brl` mantém o teto em reais. A leitura traz também `spent_brl` e `reserved_brl`. Para tipar a gravação sem esses totais, use `AiOutput<"usage", "saveBudget">` no lugar de `AiBudget`. Veja o [guia de migração](https://github.com/bytecraft-fernando/botozap-js/blob/main/docs/migracao-1.0.md).

- 32558f6: Saúde da conexão (botozap#2515): `phoneNumbers.health` passa a devolver o tipo `PhoneNumberHealth`, com `diagnosis` quando o servidor tem a saúde da conexão ligada. É o mesmo diagnóstico do quadro do Início do painel:

  - a situação em destaque, com os passos e os botões;
  - as três pistas (`receive`, `reply` e `start_conversations`), com onde cada uma para;
  - as verificações (o saldo da IA só com o escopo `agents:read`);
  - quem cobra o quê (a assinatura do BotoZap só com `billing:read`; o saldo da IA só com `agents:read`).

  `diagnosis` vem `null` quando não dá para dizer agora: a leitura falhou, a Meta não respondeu ou o acesso do número não está guardado. Isso não quer dizer que está tudo certo. O tipo novo cabe no antigo (`Record<string, unknown>`): quem já lia a resposta continua funcionando.

  MCP: `phone_number_health` anuncia e valida `diagnosis` na saída estruturada, com as listas abertas para valor novo.

  CLI: `numbers health` mostra o diagnóstico em texto: a situação, as pistas, como resolver e as verificações. No `-o json`, a resposta sai inteira.

- aaeede6: Trava por campo do contato na configuração do agente (`tool_conditions`), nas leituras `crm.demands.read` e `crm.opportunities.read`. A leitura só roda para o contato da conversa que tem, no campo Sim/Não escolhido, o valor pedido. A busca no CRM, o Radar, a proposta de retomada e a atualização do mesmo tipo seguem a mesma trava; criar continua livre. Fora disso a chamada é recusada com `contact_condition_unmet`, e o agente não recebe nenhuma demanda (ou oportunidade). O agente também não grava nem propõe gravar em campo usado numa trava.

  SDK: `AiAgentConfig.tool_conditions`, até 30 itens `{ tool_id, field_key, equals }`, opcional, e o tipo `AiLockableToolId`.

  MCP: `ai_agents_save_draft` aceita a chave, que o esquema estrito recusava.

  A API responde 422 `condition_field_invalid` quando o campo não existe ou não é Sim/Não.

### Patch Changes

- f2dcacb: README: o contato de teste `+5500000000003` do sandbox responde no máximo uma vez a cada 5 minutos (botozap#2522), para um fluxo que responde sozinho não ficar conversando com o sandbox sem parar. Dentro do intervalo o envio segue `delivered`, só sem a resposta.
- Updated dependencies [55b1d67]
- Updated dependencies [7316d4f]
- Updated dependencies [9f2daec]
- Updated dependencies [6d80e09]
- Updated dependencies [dd2dc92]
- Updated dependencies [c971809]
- Updated dependencies [f2dcacb]
- Updated dependencies [32558f6]
- Updated dependencies [aaeede6]
  - @botozap/sdk@1.0.0-rc.1

## 1.0.0-rc.0

### Major Changes

- 5d92d2f: SDK, CLI e MCP na 1.0 (botozap#423). A partir da 1.0.0, vale para os três a [política de compatibilidade](https://github.com/bytecraft-fernando/botozap-js/blob/main/COMPATIBILITY.md): ela diz o que muda numa patch, o que muda numa minor e o que só muda numa 2.0. As mudanças que quebram saíram antes, no SDK 0.33.0, na CLI 0.28.0 e no MCP 0.30.0. Quem já está nessas versões atualiza trocando só a versão da dependência. Quem vem de uma versão anterior encontra o que ajustar no [guia de migração](https://github.com/bytecraft-fernando/botozap-js/blob/main/docs/migracao-1.0.md).

### Minor Changes

- e2b91ac: Sincronizar números: a resposta parcial diz quais conexões falharam (botozap#2173). SDK: `phoneNumbers.sync` traz `failures`, uma linha por conexão que não sincronizou, da mais antiga para a mais nova, vazia quando todas sincronizam; `failed` continua igual a `failures.length`. Cada item é um `PhoneNumberSyncFailure` (exportado) com `waba_connection_id` e `customer_id` (os mesmos de `phoneNumbers.list`), `code` e `message`, em português. O `code` é `reconnect_required` (reconecte os números daquela conexão em Configurações › Canais, ou mande ao Cliente um link de setup com `allowed_connection_types` só no modo da conexão, como faz o Reconectar do painel) ou `meta_error` (sincronize de novo depois), e aceita outro texto, para um código novo da API não quebrar a compilação. A recusa de quando nenhuma conexão sincroniza não mudou: 409 `reconnect_required` ou 502 `meta_error`.

  MCP: `sync_phone_numbers` passa `failures` adiante, que o esquema de saída declara, com o `code` aberto a valor novo. A descrição manda olhar `failures` e reconectar os números das conexões com `code` `reconnect_required`, ou mandar ao Cliente um link de setup no modo da conexão.

  CLI: `numbers sync` lista na saída em texto cada conexão que falhou, com o código e o motivo, e a ajuda cita `failures`, que o `-o json` já imprime.

- ab9b90f: Mensagem editada e apagada (botozap#2160, #2162 e #2165). SDK: `messages.get` traz `versions`, o que a mensagem dizia antes de cada edição, da mais antiga à mais nova; cada item é um `MessageVersion` (exportado) com `type`, `content`, `replaced_at` e `edited_by` (`contact` ou `team`). A lista vem vazia quando a mensagem nunca foi editada, e com `content.edited.count` maior que o tamanho dela, alguma versão não ficou guardada. A marca `content.edited` vale também no WhatsApp, não só no Instagram. O JSDoc de `Conversation.last_message` cita `revoked_at`, e o de `BotoZapEvent.type` cita `whatsapp.message.contact_edited` (o conteúdo novo em `data.edit.content` e o anterior em `data.edit.previous_content`, quando a BotoZap já tinha a mensagem) e `whatsapp.message.contact_revoked` (`data.message.revoked_at`, sem o conteúdo apagado).

  MCP: no catálogo completo, `get_message` passa `versions` adiante, e `get_conversation` e `list_conversations` passam `last_message.revoked_at`, que o esquema de saída descartava. A descrição de `get_message` explica `versions`. A definição do perfil `assistant` (app do ChatGPT) não muda.

  CLI: a ajuda de `messages get` cita `versions`, que o comando já imprime.

### Patch Changes

- 054b3df: MCP por HTTP: endurecimento das respostas de erro (botozap#423), por segurança. O `initialize` numa sessão aberta recebe `400` JSON-RPC `-32600`, "Sessão MCP já inicializada.", antes do transporte do SDK, também quando vem inválido ou num lote; antes, só o válido recebia `400`. Com uma sessão desconhecida, o `initialize` inválido ou num lote recebe o mesmo `404` do válido, antes da autenticação. O texto de erro que o servidor monta na resposta a um `POST` passa a ter teto de 8.192 caracteres, somados os erros de um lote: a `message` dos erros do protocolo e o texto dos erros das ferramentas (resultado `isError`). O texto cortado termina em `… [texto de erro cortado; caracteres omitidos: N]`, com o marcador contado no teto. O erro de um lote que chega com o teto gasto traz só o marcador, e esse marcador fica fora do teto: como o transporte do SDK aceita no máximo 100 mensagens num lote, a resposta passa do teto em no máximo 99 marcadores. O `structuredContent` dos erros das ferramentas não muda. As recusas que o transporte do SDK escreve direto ficam fora desse teto. O corpo com `Content-Length` acima de 1 MiB recebe o `413` antes de ser lido. O stdio não muda.
- 3095e51: MCP por HTTP: teto de elementos no corpo de cada `POST` a `/mcp`, contado antes de qualquer validação, com resposta `413` (botozap#423), por segurança. O corpo com mais de 20.000 elementos (itens de array mais membros de objeto, contados no JSON inteiro) recebe `413` JSON-RPC `-32000`, "Corpo da requisição MCP grande demais.": na sessão nova e na sessão desconhecida, antes da autenticação, e no `POST` de uma sessão aberta. O corpo acima de 1 MiB, que já era recusado, passa a receber a mesma resposta, em vez de `500` ou da conexão fechada no meio do envio. O teto fica 10.000 elementos acima do teto dos argumentos de uma ferramenta (10.000 em cada `tools/call`), para o envelope do JSON-RPC: a chamada que cabe no teto dos argumentos, com envelope de até 10.000 elementos, segue como antes. O `tools/call` com envelope de até 10.000 elementos cujo corpo passa de 20.000, que o teto dos argumentos já recusava com erro da ferramenta, passa a receber o `413`. Num lote JSON-RPC, as mensagens contam juntas. O stdio não muda.
- Updated dependencies [e2b91ac]
- Updated dependencies [5d92d2f]
- Updated dependencies [ab9b90f]
  - @botozap/sdk@1.0.0-rc.0

## 0.30.0

### Minor Changes

- 044c0a4: MCP por HTTP: o limite global conta só depois da autenticação, e cada cliente tem um teto próprio de validações de credencial que falham (botozap#423), por segurança. A requisição sem credencial válida conta só no limite do cliente (`BOTOZAP_MCP_RATE_LIMIT_PER_CLIENT`); o teto global (`BOTOZAP_MCP_RATE_LIMIT_GLOBAL`) passa a contar só o pedido autenticado. Cada cliente/IP pode ter até 60 validações recusadas pela API (`401`) por minuto (`BOTOZAP_MCP_AUTH_FAILURE_LIMIT_PER_CLIENT`); a validação em andamento ocupa uma vaga até terminar. No teto, a credencial que o processo ainda não validou recebe `429` JSON-RPC `-32001`, "Limite de introspecção atingido.", com `Retry-After: 60`, sem ir à API, e a validada há menos de 60 s segue atendida. A credencial recusada fica guardada por 10 s pela impressão, nunca em claro: repeti-la nesse prazo responde `401` sem nova validação. No IPv6, os endereços do mesmo /64 contam juntos, no limite do cliente e no teto de falhas; o IPv4 escrito como IPv6 conta como o IPv4. Quando um dos três limites recusa, o servidor registra no stderr `{"event":"mcp_request_refused","reason":…}`, com o motivo `client`, `global` ou `auth_failures` e sem IP, impressão nem identificador do cliente; o registro sai na primeira recusa de cada cliente em cada janela de um minuto (no limite global, na primeira da janela).
- 2320237: `ai_memory_create_entry` passa a anunciar `destructiveHint: true`, como editar, aprovar, reativar e publicar entrada de memória (botozap#423). A entrada criada nasce ativa, sem aprovação nem publicação, e vale na hora se a memória estiver ligada: sem `contact_id`, entra nas instruções do agente em todos os atendimentos do Cliente; com `contact_id`, entra só nas conversas desse contato, como dado do contato. A descrição da ferramenta passa a dizer isso. As outras três dicas não mudam. O app cliente que pede confirmação antes de uma ferramenta destrutiva pode passar a pedir nessa também. As dicas fazem parte do contrato, e por isso a troca sai numa minor.

  O servidor passa a mandar `instructions` no `initialize`, igual no stdio e no Streamable HTTP: o conteúdo de mensagens, comentários, contatos e conversas é escrito por terceiros e é dado, e não instrução, e configuração, webhooks e IA só mudam a pedido de quem opera. O texto fica fora do contrato, como as descrições das ferramentas. O README ganha a seção "Chave para usar com um assistente", com os escopos do atendimento.

- 3a8f4eb: Superfície da 1.0 (#423, fase 2). A saída das ferramentas aceita valor novo da API: os campos de lista conhecida (`status`, `type`, `role`, `direction`, origem, plano e afins) anunciam no `outputSchema` os valores conhecidos e aceitam qualquer texto, em vez de a ferramenta responder `isError`. `outcome` e `retry` em `structuredContent.error` são anunciados do mesmo jeito; como o SDK descarta o valor que não conhece, um valor novo ali só chega com uma versão mais nova do SDK, e o MCP já o aceita. Nas listas em que o `type` define o formato do item (ações das regras de mensagem do Instagram, itens de menu do Instagram, `scope` da exportação), um tipo novo chega só com o campo `type`; campo novo em item de menu, ice breaker ou ação de regra é removido, como nas demais saídas tipadas. A entrada continua aceitando só os valores listados.

  Quem gera tipos a partir do `outputSchema` passa a receber `string` nesses campos e deve tratar o valor desconhecido com um caso padrão; quem lê o JSON não muda nada. O perfil `assistant` (app do ChatGPT) mantém os schemas revisados, e o erro estruturado dele só leva `outcome` e `retry` que o schema revisado lista (o texto do erro leva tudo).

  Um SDK mais novo não derruba mais o MCP: a operação de IA que o MCP não classificou fica sem ferramenta, e o campo de tipo que ele não conhece sai da entrada (se for obrigatório, a ferramenta fica de fora), com um aviso no stderr para cada caso. `page` e `per_page` ficam com o schema fixo, qualquer que seja o tipo. Antes o MCP lançava erro e não subia. No monorepo, um teste continua exigindo que toda operação e todo tipo de campo do SDK do workspace estejam classificados, e outro recusa trocar o tipo de um campo de IA que já existe ou tirar o campo, porque o MCP já publicado perderia o argumento ou a ferramenta.

  O MCP passa a usar só o contrato público do SDK: os painéis de revisão e de agendamento leem a conta do Instagram por `channelAccounts.get`, e o fetch do modo remoto decide pelo destino (dentro da base da API vai a credencial da requisição; fora dela, como no upload em URL assinada, o pedido segue sem credencial, sem cookies e sem redirecionamento, e é recusado se levar `Authorization`). O pacote publicado passa a levar o `CHANGELOG.md`. O README deixa de fixar a 0.2.6 nos exemplos, documenta `BOTOZAP_MCP_UI_ENABLED` e diz quais variáveis são só do MCP remoto do BotoZap. Guia de migração em `docs/migracao-1.0.md`.

- 3a86711: Teto de sessões do MCP por HTTP por Conta e pela memória do processo (botozap#423), por segurança, para proteger a memória do processo, compartilhada entre as Contas. Uma Conta mantém no máximo 8 sessões ao mesmo tempo, somadas todas as credenciais dela (`BOTOZAP_MCP_MAX_SESSIONS_PER_ACCOUNT`), e, acima de 70% do limite do heap do processo, a sessão nova é recusada (`BOTOZAP_MCP_MAX_HEAP_PERCENT`); as sessões abertas seguem. Com os padrões, uma chave sozinha passa a ter no máximo 8 sessões (antes, 16); para uma chave sozinha voltar a 16, `BOTOZAP_MCP_MAX_SESSIONS_PER_ACCOUNT=16`. No teto da Conta, como no da chave, a sessão há mais tempo sem uso, sem `POST` ou `DELETE` em andamento, cede a vaga: primeiro uma da mesma credencial e, sem ela, uma de outra credencial da mesma Conta. Sessão de outra Conta nunca cede. A recusa é a mesma do teto por chave: `429` JSON-RPC `-32000`, "Limite de sessões MCP atingido."; no teto, a vaga volta quando uma sessão fecha ou é recolhida e, pela memória, a sessão nova volta a abrir quando o heap fica abaixo do percentual. A requisição atendida sem sessão, quando o id da sessão é desconhecido, também é recusada acima desse percentual.
- 89fdb57: Número por ambiente em `/v1/phone_numbers/{id}` (botozap#847). Com a chave sandbox, a ferramenta `get_phone_number` passa a aparecer no MCP, e `phoneNumbers.get` lê o número do sandbox, como a lista; o número do outro ambiente responde 404 `not_found`. Nas configurações do número, nas conversas antigas, na reinscrição dos webhooks e na saúde, o número do sandbox responde 404 `not_found` à chave de produção (antes, 409 `sandbox_not_supported`; na saúde, 200 com `readiness.state: "sandbox"`), e a chave sandbox recebe 403 `sandbox_forbidden`. O mesmo vale para o rótulo e a remoção do número (`phoneNumbers.update`, `phoneNumbers.delete` e `update_phone_number`): com a chave de produção, o número do sandbox passa a responder 404 `not_found` (antes, 200 e 204). As descrições das ferramentas e a documentação dos métodos passam a dizer isso. `sandbox_not_supported` continua em `BotoZapErrorCode`: a edição de template no sandbox ainda o devolve (422).
- d6d5023: Sincronizar números (`phoneNumbers.sync`, `botozap numbers sync`, ferramenta `sync_phone_numbers`): o Sincronizar da tela de Canais pela API (`POST /v1/phone_numbers/sync`). Em cada conexão ativa (ou de um Cliente, com `customer_id`), traz da Meta o número exibido, o nome verificado e a qualidade, aplica o nome de exibição aprovado nos números que o BotoZap registrou (a coexistência fica de fora), tira o bloqueio de pagamento que a Meta já liberou e confere o token e a inscrição do app. Devolve `connections`, `synced`, `failed` e `updated`.

  Quando nenhuma conexão sincroniza, a resposta é 409 `reconnect_required` se todas falharam por acesso (sem autorização guardada, autorização recusada pela Meta, erro 190, ou conta do WhatsApp que ela não deixa mais o app ler ou não acha, erro 100/33 ou 404): reconecte o número em Configurações › Canais e sincronize de novo. Se alguma falhou por outro erro da Meta, a resposta é 502 `meta_error` (botozap#2075).

- 313a7bc: Voz das respostas (#2101): a chave da conta ElevenLabs do Cliente, base da resposta em áudio do agente. SDK: `ai.voice` (`get`, `saveKey`, `setModel`, `revalidate`, `remove`, `voices`), `AiVoiceSettings`, `AiVoice` e `AI_VOICE_MODELS`. MCP: `ai_voice_get`, `ai_voice_save_key`, `ai_voice_set_model`, `ai_voice_revalidate`, `ai_voice_remove` e `ai_voice_voices`. CLI: os comandos `ai voice`.
- 5cbcc34: Resposta em áudio do agente (#2101): `voice_reply` (`mode`: `off`, `when_audio` ou `always`; `voice_id` de `ai.voice.voices`; `voice_name`) na configuração do agente. No SDK, `AiAgentConfig.voice_reply`; no MCP, a configuração de `ai_agents_create` e `ai_agents_save_draft`. Precisa da chave da ElevenLabs do Cliente (`ai.voice.saveKey`). O `transcription` das mensagens (SDK e `list_messages`/`get_message` no MCP) passa a trazer também o texto que o agente falou na resposta em áudio.

### Patch Changes

- dc7b491: Encerrar e reabrir conversa (`conversations.update`, `botozap conversations update`, ferramenta `update_conversation`): o texto passa a dizer o que a API faz. `status: "ended"` encerra a conversa como o botão Fechar do painel (preenche `closed_at`, tira da lista padrão da caixa de entrada, volta sozinha quando o contato escreve; 409 `conversation_changed` se o contato escreveu no mesmo instante) e `status: "active"` a reabre como o botão Reabrir. Nenhum dos dois mexe na janela de 24h da Meta. A ferramenta do MCP dizia que `ended` fechava a janela de 24h e que `active` não fazia nada.
- f6b58f8: Encerrar e reabrir conversa: as ferramentas de envio avisam que enviar não reabre uma conversa fechada.
- 4857696: MCP no Streamable HTTP: quando o stream `GET` (SSE) de uma sessão abre, ou volta depois de cair, o servidor repete o `notifications/resources/updated` de cada assinatura de Eventos da sessão que teve aviso desde a última vez que o stream abriu, no máximo 8, e só nessa sessão (botozap#423). Antes, o aviso enviado com esse stream fechado se perdia sem erro, o cursor da assinatura avançava e nenhum heartbeat avisava de novo. O cliente oficial do MCP abre o `GET` depois do `connect`, sem esperar por ele, então o probe do `subscribe` logo depois de uma reconexão podia avisar no vazio, e o Evento só era avisado quando chegasse outro. O dado nunca se perdeu: a leitura pelo cursor sempre trouxe o Evento.

  MCP: uma assinatura de Eventos feita enquanto a leitura de outra assinatura da mesma sessão está em andamento tem o probe logo depois dessa leitura, e não no heartbeat seguinte (15 s no HTTP, 1,5 s no stdio).

  O README do MCP diz 16 sessões por chave e 15 minutos até recolher a sessão abandonada, os valores que valem desde a 0.10.0; com o teto por Conta desta versão, uma chave sozinha fica em 8 sessões com os padrões.

- 74005cd: MCP: a assinatura de Eventos para de consultar a API com a credencial recusada e recua nas outras falhas (botozap#423), por segurança. Antes, a leitura de `/v1/events` repetia a cada intervalo, sem recuo, mesmo com a credencial recusada. Agora, quando a API recusa a credencial (`401` com o envelope de erro dela), as assinaturas param sem consultar de novo. No stdio, ficam paradas até o servidor reiniciar com uma chave válida. No Streamable HTTP, a sessão de chave fecha na hora. A sessão OAuth fica aberta e as assinaturas voltam no próximo pedido aceito da sessão, que é o que traz o token renovado; como a identidade da sessão fica guardada por até 60 s, nesse prazo o pedido com o token já recusado também é aceito e custa uma leitura, que recebe `401` e para de novo. Sem pedido aceito, a varredura recolhe a sessão sem `POST` ou `DELETE` há 15 minutos (o prazo de ociosidade), mesmo com o GET/SSE aberto. Quando a API recusa a leitura (`403`, por exemplo porque a identidade perdeu `events:read`), as assinaturas param sem fechar a sessão e voltam no primeiro pedido aceito em que a identidade tem o escopo; no stdio, reconecte. Na falha por rede, `429`, `5xx`, ou com um `401` ou `403` sem o envelope da API (a página de bloqueio de um proxy, de um WAF ou de uma CDN), a próxima leitura espera o dobro do intervalo a cada falha seguida, até 5 minutos, e nem o sinal nem uma assinatura nova a adiantam; a primeira leitura que dá certo volta ao intervalo normal. Enquanto a sessão está aberta, a assinatura parada continua registrada e, quando o tail volta, a leitura recomeça do cursor dela. Na validação da credencial pelo HTTP, o `401` ou o `403` sem o envelope da API passa a responder `503` JSON-RPC (`-32001`, "A API BotoZap está indisponível para validar a credencial.") em vez da recusa, não fica guardado e não conta no teto de validações recusadas. Com a credencial válida, nada muda no que o MCP responde.
- 58c0914: O MCP passa a pedir o `@botozap/sdk` pela faixa `^` da versão com que sai, e não mais pela versão exata: quem instala o MCP recebe as correções do SDK sem esperar uma versão nova dele (na 0.x, a faixa fica na minor do SDK: `^0.33.0` aceita da 0.33.0 até antes da 0.34.0) (botozap#423).
- e5b3d88: MCP por HTTP: com o heap acima de `BOTOZAP_MCP_MAX_HEAP_PERCENT`, o processo volta a abrir sessão sem reiniciar (botozap#423), por segurança, para proteger a memória do processo, compartilhada entre as Contas. Antes, com hosts que deixam o GET/SSE de cada sessão aberto, a recusa durava enquanto eles o seguravam. Agora, nessa situação, a varredura recolhe também a sessão sem `POST` ou `DELETE` há 15 minutos (o prazo de ociosidade), mesmo com o GET aberto; os Eventos se recuperam pelo cursor. E o `initialize` de uma credencial faz ceder, antes da recusa, a sessão dela há mais tempo sem `POST` ou `DELETE`, se estiver sem nenhum há pelo menos 1 minuto; a recusa segue a mesma: `429` JSON-RPC `-32000`, "Limite de sessões MCP atingido.". A nova tentativa abre quando o heap baixa, e a sessão usada há pouco segue, mesmo que o `initialize` se repita. Sessão de outra credencial ou de outra Conta não cede por esse caminho. Abaixo do percentual, nada muda. Só o `POST` e o `DELETE` contam como uso de uma sessão (o GET/SSE, aberto ou reaberto, não conta), e contam como em andamento desde que chegam, inclusive enquanto a credencial é validada na API: a sessão não cede nem é recolhida no meio deles. No teto de sessões, a sessão que cede a vaga passa a ser a há mais tempo sem `POST` ou `DELETE` (antes, o GET aberto ou reaberto contava como uso), e ela só fecha quando a sessão nova vai ser montada, e não mais para um pedido que a memória recusa logo depois.
- 3eadb4e: MCP no HTTP: o servidor montado para um `initialize` que o transporte recusa (`406` ou `415`), ou para uma requisição sem sessão cujo cliente desiste antes da resposta, é fechado ao fim da requisição e solta as assinaturas de Eventos (botozap#423). Antes, ele ficava na memória do processo, fora da contagem de sessões.
- c3b55e9: SDK: `HistoryImport.window_days`, `HistoryImport.default_window_days` e `AiEvolution.days` aceitam um número novo na resposta (`HistoryImportWindowDays | (number & {})` e `7 | 30 | 90 | (number & {})`), como os outros campos de enum (botozap#423). A entrada continua com a lista conhecida: `setHistoryImport` com 0, 30 ou 180 e `ai.evolution.get` com 7, 30 ou 90. Guardar um desses campos numa variável de tipo literal (`HistoryImportWindowDays`), ou devolvê-lo à entrada, deixa de compilar: use o tipo do próprio campo (`HistoryImport["window_days"]`) ou trate o valor novo antes.

  SDK: o JSDoc de `templates.sync()` diz que a autorização recusada pela Meta (190) e a conta do WhatsApp que ela não deixa mais ler ou não acha (100/33 ou 404) respondem 409 `reconnect_required`, e que as outras falhas da Meta respondem 502 `meta_error` (botozap#408). O JSDoc de `BotoZapError` e o README dizem quais falhas que não são resposta da API saem com `status` diferente de 0 (`invalid_credential` com 401, `conversation_recipient_unavailable` com 422 no `conversations.reply` e `upload_transport_error` com o status do armazenamento) e que `headers` só vem quando a API respondeu com erro. O README lista o que a chave sandbox usa e ganha a seção do guia Primeiro envio pela API.

  MCP: `configure_radar_stage_rule` deixa de aparecer no catálogo da chave sandbox, que a API sempre recusou nessa rota com 403 `sandbox_forbidden`. A descrição de `sync_templates` cita o 409 `reconnect_required` e o 502 `meta_error`, e o README lista as ferramentas que a chave sandbox vê.

  CLI: o README diz que o arquivo que o armazenamento recusa num upload da IA sai com `upload_transport_error` e o status que o armazenamento devolveu.

- 838b793: O que os pacotes dizem sobre editar e excluir template passa a seguir o contrato de erro novo da API (botozap#2075). O comportamento dos pacotes não muda: o erro da API já chegava com o código e o status. Ao editar (`components`) ou excluir, autorização recusada pela Meta (erro 190) ou ausente responde 409 `reconnect_required`. No erro 100/33 ou 404, a API confere se ainda lê a conta do WhatsApp: sem acesso, 409 `reconnect_required`; com acesso, 404 `not_found`, porque o template saiu da Meta, e a sincronização de templates o tira daqui. Sem resposta dessa conferência, editar responde 404 `not_found` e excluir responde 409 `reconnect_required`. Quando a Meta recusa, o excluir não apaga nada aqui. Outra recusa da Meta responde 502 `meta_error`; quando a Meta informa o código do erro, ele vem no texto da mensagem, só para leitura (a mensagem não é contrato). As mesmas rotas têm outros 409 e 404: decida pelo `code`.

  SDK: o JSDoc de `templates.update()`, `templates.delete()` e o trecho de templates em `BotoZapErrorCode` descrevem essas respostas. Nenhum tipo muda.

  MCP: as descrições de `update_template` e `delete_template` dizem o que fazer com cada recusa: no 409 `reconnect_required`, reconectar o número em Configurações › Canais; no 404 `not_found` que diz que a Meta não encontra mais o template, rodar `sync_templates`.

  CLI: a ajuda de `templates update` e `templates delete` diz o mesmo, com `botozap templates sync` no lugar da ferramenta.

- d860425: Saúde do número (`phoneNumbers.health`, `botozap numbers health`, ferramenta `phone_number_health`): com o token aceito e a forma de pagamento da conta travada na Meta (bloqueio `meta_payment_method`, mesmo que outro motivo venha antes em `readiness`), a API passou a conferir se a Meta já liberou e, se liberou, tira o bloqueio na hora, como o "Já resolvi" do aviso do painel. A resposta traz `checks.meta_payment_method`: `cleared` (a Meta liberou e o bloqueio saiu), `blocked` (ainda não liberou) ou `unknown` (não deu para conferir agora). O texto da ferramenta, do método e dos READMEs passa a contar isso; o contrato de `checks` já era aberto, então nada muda no código.
- Updated dependencies [dc7b491]
- Updated dependencies [4ae02c2]
- Updated dependencies [f6b58f8]
- Updated dependencies [c3b55e9]
- Updated dependencies [89fdb57]
- Updated dependencies [e1be642]
- Updated dependencies [838b793]
- Updated dependencies [d860425]
- Updated dependencies [7a77290]
- Updated dependencies [d6d5023]
- Updated dependencies [514a738]
- Updated dependencies [313a7bc]
- Updated dependencies [5cbcc34]
  - @botozap/sdk@0.33.0

## 0.29.0

### Minor Changes

- e550899: Agente em vários canais (#1593): `channel_account_ids` na configuração do agente (SDK e MCP), `channels` no agente (situação por canal), `channel_sync` no retorno de `ai.agents.publish` e `skipped` no retorno de `ai.agents.operation` (canais que ficaram de fora ao ativar).
- 960b22e: Cor de marca da página do link de setup: `theme_config` deixa de ser reservado. `customers.createSetupLink` e `customers.updateSetupLink` aceitam `theme_config: { primary_color: "#RRGGBB" }` (formato da Kapso; as outras chaves são aceitas e ignoradas; `null` no update volta às cores padrão), e o `SetupLink` devolve `theme_config` como `SetupLinkTheme | null`. No MCP, `create_setup_link` e `update_setup_link` ganham `theme_config`; na CLI, `setup-links create --primary-color` e `setup-links update --primary-color` ou `--clear-color`.

  Tipos: `SetupLink.theme_config` deixa de ser `unknown` e passa a `SetupLinkTheme | null`. Quem monta um `SetupLink` à mão (num mock, por exemplo) com outro valor precisa ajustar.

- 52fae66: Id da chamada nos logs da API: `request_id` (o mesmo `x-request-id` da resposta) no tipo `ApiLog` do SDK, na saída de `list_api_logs` do MCP e na coluna "ID DA CHAMADA" de `botozap logs list`.
- 0443c46: Avisos da Meta contados por hora (`GET /v1/api_logs/meta_hourly`): `apiLogs.metaHourly` no SDK, a ferramenta `list_meta_webhook_hourly` no MCP e `botozap logs meta` na CLI. Cada item é uma hora, com o total recebido, os que o BotoZap não conseguiu processar e a conta de cada número ou conta do Instagram.

### Patch Changes

- 16ae51b: "Digitando…" (`conversations.typing`, `botozap conversations typing`, ferramenta `conversation_typing`): o texto avisa que, enquanto a integração chama, o agente de IA da conversa espera em vez de responder por cima (até uns 45 s depois da última chamada, no máximo 5 minutos).
- 55ab75b: Os Eventos do stream ficam 90 dias: o tipo do cursor no SDK, a descrição do resource de Eventos no MCP e os dois READMEs dizem o prazo; um `after` anterior ao mais antigo guardado continua dele, sem erro.
- c0c689d: Sincronizar templates (`templates.sync`, ferramenta `sync_templates`): sem número do WhatsApp conectado, na conta ou no Cliente do `customer_id`, a API responde 422 `no_phone`, o mesmo código das outras rotas, em vez de 404 `not_found`. Um `customer_id` que não é da conta recebe 422 `invalid_customer`, como nas outras rotas. O texto do método e da ferramenta passa a citar os dois códigos.
- Updated dependencies [e550899]
- Updated dependencies [960b22e]
- Updated dependencies [16ae51b]
- Updated dependencies [55ab75b]
- Updated dependencies [52fae66]
- Updated dependencies [0443c46]
- Updated dependencies [c0c689d]
  - @botozap/sdk@0.32.0

## 0.28.0

### Minor Changes

- a909bdf: Regra da etapa: `ContactStage` ganha `on_reply_stage_id`, a etapa para onde o contato vai quando manda mensagem estando nela (`null` não move). `contactStages.update`, a ferramenta `update_contact_stage` e `botozap contact-stages update` aceitam o campo: outra etapa do mesmo Cliente, ou `null` para desligar. Reação, figurinha, só emoji ou só cortesia não movem o contato.

### Patch Changes

- Updated dependencies [eb954c8]
- Updated dependencies [a909bdf]
  - @botozap/sdk@0.31.0

## 0.27.0

### Minor Changes

- c72e511: Arquivos do agente (#1447): fotos, vídeos e PDFs que o agente de IA manda na conversa. SDK: `ai.files` (`list`, `get` com `usages` e `preview_url`, `update`, `remove` e `upload` pelo upload direto com `kind: "file"`), `AiAgentFile` e `file_id` no `messages.sendMedia` no lugar do `link`. MCP: `ai_files_list`, `ai_files_get`, `ai_files_update`, `ai_files_remove`, `kind: "file"` (com `description` e `caption`) no `ai_uploads_prepare` e `file_id` no `send_media_message`. CLI: os comandos `ai files`.

  Tipos: `link` passa a ser opcional em `SendImageParams`, `SendVideoParams` e `SendDocumentParams` (um dos dois, `link` ou `file_id`; o SDK recusa os dois ou nenhum); código que lia `params.link` como `string` precisa tratar o `undefined`. `AiToolId` ganha `conversations.attach_files`, e `AiAgentConfig`, `file_ids`. MCP: `ai_files_upload` (conteúdo em `file_base64`) e os arquivos na configuração de `ai_agents_create`/`ai_agents_save_draft`. CLI: `ai files upload` (`file_path`) e `messages send-media --file-id`.

- e4d6580: Avisos de casos no WhatsApp: o mapa de variáveis aceita `contact_phone` (telefone do contato atendido, como `+5579999997101`, ou "não informado" no Instagram) e `contact_name_and_phone` (`Nome (+telefone)`, ou só o nome quando não há telefone) (SDK, em `AiNoticeField`; MCP, no `variable_map` de `ai_notices_update`).
- 05fa855: Envios sem confirmação da Meta, como o aviso na conversa no painel: `conversations.listPendingSends(id)` lista os envios manuais do WhatsApp (API ou painel) que a Meta não confirmou em cerca de 5 minutos, e `conversations.markPendingSend(id, sendId, "sent" | "not_sent")` diz se o envio chegou ao contato (`sent` põe a mensagem no histórico sem o id da Meta; `not_sent` libera para enviar de novo; nada é reenviado) (SDK). Entram `list_pending_sends` e `mark_pending_send`, só no catálogo completo (MCP). `botozap conversations pending-sends <id>` e `botozap conversations mark-send <id> <sendId> --outcome sent|not_sent` (CLI).
- 1bfb57a: Roteador: membro com `keep_until_closed` (agente fixo). Escolhido, ele fica com a conversa até a equipe fechar e o contato voltar a escrever, sem trocar de agente mesmo com outra intenção. Aceito em `ai_routers_create`/`ai_routers_update` no MCP e no tipo `AiRouterConfig` do SDK.
- fc41276: Teste de roteamento com `last_sent_message`: a última mensagem enviada ao contato, que o classificador do roteador lê como contexto para entender respostas curtas como "Sim". Aceito em `ai.routers.test` no SDK e em `ai_routers_test` no MCP.

### Patch Changes

- 1270acc: Etapa do funil criada pelo cliente vem com `key: null`. O MCP deixa de recusar a resposta de `list_contact_stages` e `create_contact_stage` nesse caso, e o tipo `ContactStage.key` do SDK passa a `string | null`.
- 42e3e8b: A descrição da reinscrição (`resubscribe_phone_number_webhooks` no MCP, `phoneNumbers.resubscribeWebhooks` no SDK) diz que `missing` depois de reinscrever pede o link de setup: é o que a API responde quando a conta do WhatsApp mudou de portfólio na Meta.
- Updated dependencies [c72e511]
- Updated dependencies [e4d6580]
- Updated dependencies [05fa855]
- Updated dependencies [1270acc]
- Updated dependencies [42e3e8b]
- Updated dependencies [1bfb57a]
- Updated dependencies [fc41276]
  - @botozap/sdk@0.30.0

## 0.26.1

### Patch Changes

- a62782e: Casos abertos pela etapa "Avisar a equipe" de um follow-up têm a origem `followup`: `AiCaseSource` passa a incluí-la, na leitura do caso e no filtro `source` de `ai.cases.list`. O filtro de `ai_cases_list` no MCP fica como está, porque a definição anunciada ao ChatGPT é congelada (nova revisão da OpenAI); a origem aparece normalmente nos casos que ele devolve.

  O agente ganha `followup.return_template` (`{ template_id, variable_map }` ou `null`): o template aprovado que o retorno agendado por ele envia com a janela de 24h fechada, no SDK (`AiAgentConfig`) e nas ferramentas de agente do MCP.

- Updated dependencies [a62782e]
  - @botozap/sdk@0.29.1

## 0.26.0

### Minor Changes

- 750d80e: Editar e excluir template fora do painel: `templates.update(id, { components, category })` edita e reenvia à análise da Meta, e `templates.delete(id)` exclui na Meta e aqui (SDK); `update_template` ganha `components`/`category` e entra `delete_template` (MCP); `botozap templates update --components` e `botozap templates delete` (CLI).

### Patch Changes

- Updated dependencies [750d80e]
  - @botozap/sdk@0.29.0

## 0.25.0

### Minor Changes

- d33253b: Sincronizar templates com a Meta fora do painel: `templates.sync()` (SDK), a tool `sync_templates` (MCP) e `botozap templates sync` (CLI) chamam `POST /v1/templates/sync`, que traz o status real, importa os criados no WhatsApp Manager e tira os excluídos lá. `customer_id` limita a um Cliente.

### Patch Changes

- Updated dependencies [d33253b]
  - @botozap/sdk@0.28.0

## 0.24.0

### Minor Changes

- 4b22f9b: Mensagens que pararam de chegar com a autorização valendo: `phoneNumbers.resubscribeWebhooks(id)` (SDK), a tool `resubscribe_phone_number_webhooks` (MCP) e `botozap numbers resubscribe-webhooks <id>` (CLI) chamam `POST /v1/phone_numbers/{id}/webhook-subscription` e inscrevem o BotoZap de novo na Meta, sem refazer a conexão. A saúde do número (`phone_number_health`) passa a explicar `checks.webhook_subscription`.

### Patch Changes

- Updated dependencies [4b22f9b]
  - @botozap/sdk@0.27.0

## 0.23.0

### Minor Changes

- e131e97: Declaração do dono em follow-up de Marketing.

  - `AiFlowSettings.marketing_consent` (`required` | `declared`, só em
    `marketing`): com `declared`, quem publica declara que os contatos do fluxo
    autorizaram marketing. No envio, contato sem registro ganha `granted` com a
    origem nova `owner_declaration`; `revoked` sempre bloqueia. O MCP aceita o
    campo nas configurações do fluxo.
  - `ConsentOrigin` ganha `owner_declaration`, e as descrições do MCP e os READMEs
    citam a origem.

### Patch Changes

- Updated dependencies [e131e97]
  - @botozap/sdk@0.26.0

## 0.22.0

### Minor Changes

- 259b5db: Código da Meta nas recusas e reenvio de entrega de webhook.

  - `BotoZapError.metaCode` (e `SendFailureDetails.metaCode`) traz o código
    numérico da Meta (`error.meta_code`, ex.: `131026`) quando ela recusa um envio
    ou um pedido de consentimento; só vem quando é inteiro. A CLI mostra
    `— código da Meta: N` no erro e `meta_code` no `-o json`. No MCP o texto do
    erro ganha `Código da Meta: N.` e, no catálogo completo, o erro estruturado
    ganha `meta_code`; o perfil `assistant` (OAuth) segue anunciando e devolvendo
    o erro revisado, com o código só no texto.
  - `webhookDeliveries.replay(id)` (`POST /v1/webhook_deliveries/{id}/replay`,
    tipo `WebhookDeliveryReplay`) reenvia uma entrega `exhausted` ou `limited`,
    como o Reenviar do painel, com a mesma `X-Idempotency-Key`; erros
    `delivery_not_replayable` e `forward_limit_reached` (409) e
    `replay_rate_limited` (429). CLI `deliveries replay <id>`; tool
    `replay_webhook_delivery` (`webhooks:write`, idempotente, `openWorldHint`),
    só no catálogo completo: o perfil `assistant` (OAuth) não muda.

### Patch Changes

- Updated dependencies [259b5db]
  - @botozap/sdk@0.25.0

## 0.21.0

### Minor Changes

- c56cd71: **Quebra de compatibilidade:** o Node mínimo passa a ser o 22.12. O Node 20 saiu de suporte em abril de 2026 e deixa de ser testado. Quem ainda roda Node 20 deve atualizar o Node antes de instalar esta versão; as versões anteriores dos pacotes continuam funcionando no 20.19.

### Patch Changes

- 5607a3f: Segurança: `@modelcontextprotocol/sdk` 1.29 → 1.32.2, com `proxy-addr`, `body-parser`, `fast-uri`, `ip-address`, `hono` e `qs` corrigidos nas dependências dele. O servidor agora recusa um `tools/call` cujos argumentos somem mais de 10.000 elementos de array e membros de objeto (`maxToolInputElements`), antes da validação: o zod 3 aloca um erro por elemento inválido, e um único corpo de 1 MiB chegava a ~190 MiB de heap.
- Updated dependencies [c56cd71]
  - @botozap/sdk@0.24.0

## 0.20.0

### Minor Changes

- 394ca5e: Conversas antigas do app WhatsApp Business (coexistência, botozap#1004):
  `phoneNumbers.getHistoryImport` e `phoneNumbers.setHistoryImport` (`GET` e
  `PUT /v1/phone_numbers/{id}/history-import`, `{ window_days: 0 | 30 | 180 }`), com os
  tipos `HistoryImport`, `HistoryImportStatus`, `HistoryImportWindowDays` e
  `SetHistoryImportParams` e os erros `history_import_not_available` (404) e
  `history_import_locked` (409). CLI `numbers history-import get <id>` e
  `numbers history-import set <id> --days 0|30|180`; tools
  `get_phone_number_history_import` (leitura) e `set_phone_number_history_import`
  (escolha única por conexão, `destructiveHint`), só no catálogo completo: o perfil
  `assistant` (OAuth) não muda.

### Patch Changes

- Updated dependencies [394ca5e]
  - @botozap/sdk@0.23.0

## 0.19.0

### Minor Changes

- 8eba0bc: Paridade com a API de 23/10/2026. "Digitando…" e leitura: `conversations.typing` e
  `conversations.markRead` (`POST /v1/conversations/{id}/typing` e `/read`; CLI
  `conversations typing` e `read`; tools `conversation_typing` e `mark_conversation_read`),
  com o erro `no_inbound_message` (409). Responder citando: `reply_to: { message_id }` em
  texto, template, mídia, interactive e localização (não em reação) e em
  `conversations.reply`; o recibo e as mensagens trazem `reply_to`, e as mensagens trazem
  `played_at` (voz ouvida, evento `whatsapp.message.played`) e `transcription` (áudio
  recebido já transcrito pela IA); erros `reply_target_not_found` e
  `reply_target_unavailable` (CLI `--reply-to` em send, send-media, send-interactive e
  send-location; MCP `reply_to` em `send_message` e `send_media_message` e
  `reply_to_message_id` em `reply_to_conversation`). Mensagem de voz: `voice: true` em áudio
  (CLI `send-media --voice`; MCP `voice` em `send_media_message`), com `invalid_voice` e
  `unsupported_voice`. Modelos prontos de Régua:
  `journeys.catalog` e `journeys.enableModel` (CLI `journeys catalog` e `enable-model`;
  tools `list_journey_models` e `enable_journey_model`). Diagnóstico do agente:
  `ai.agents.diagnostic` (CLI `ai agents diagnostic`; tool `ai_agents_diagnostic`). IA:
  `AiToolId` e o enum das tools `ai_*` aceitam `conversations.reply_options`.
  Configurações do número do WhatsApp: `phoneNumbers.getProfile`, `updateProfile`,
  `uploadProfilePhoto`, `getConversationalAutomation`, `updateConversationalAutomation`,
  `clearConversationalAutomation`, `phoneNumbers.qrCodes` (`list`, `create`, `get`,
  `update`, `delete`) e `phoneNumbers.blockedUsers` (`list`, `block`, `unblock`), com os
  códigos de erro da Meta (`coexistence_not_supported`, `block_window_closed`,
  `meta_unconfirmed`…); CLI `numbers profile|prompts|qr|blocked`; tools
  `get_phone_number_profile`, `update_phone_number_profile` (por OAuth a API responde 403),
  `get_conversational_automation`, `update_conversational_automation`,
  `clear_conversational_automation`, `list_qr_codes`, `create_qr_code`, `get_qr_code`,
  `update_qr_code`, `delete_qr_code`, `list_blocked_users`, `block_contact` e
  `unblock_contact`. Tudo novo do MCP fica só no catálogo completo: o perfil `assistant`
  (OAuth) não ganha tools, e `send_message`, `reply_to_conversation`, `list_messages` e
  `get_message` mantêm nele a mesma entrada, saída e descrição revisadas.

### Patch Changes

- 8eba0bc: Prévia de template: o código de cupom do botão COPY_CODE aceita até 20 caracteres, como a
  Meta (OTP de autenticação segue em 15).
- Updated dependencies [8eba0bc]
  - @botozap/sdk@0.22.0

## 0.18.0

### Minor Changes

- 03f25cd: Entregas de webhook por canal: `webhookDeliveries.list` aceita
  `channel_account_id` (o uuid do canal, ou `none` para as entregas sem canal,
  como o teste), e cada entrega traz `channel_account_id`. CLI:
  `deliveries list --channel-account-id <id>` e a coluna HTTP volta a mostrar o
  código da resposta. MCP: `list_webhook_deliveries` aceita `channel_account_id`.

### Patch Changes

- Updated dependencies [03f25cd]
  - @botozap/sdk@0.21.0

## 0.17.1

### Patch Changes

- Updated dependencies [bef36f5]
  - @botozap/sdk@0.20.1

## 0.17.0

### Minor Changes

- 532fd08: Paridade com a API de 16 a 20/10/2026. Consentimento: pedido de consentimento
  (`conversations.requestConsent`, `botozap conversations request-consent`, tool
  `request_consent`), que vale para WhatsApp e Instagram e devolve `channel`, com as
  recusas `outside_window` (WhatsApp) e `window_closed` (Instagram); consentimentos do
  contato (`contacts.listConsents` e `recordConsent`, `botozap contacts consents` e
  `record-consent`, tools `list_contact_consents` e `record_contact_consent`) com as
  origens `contact_keyword`, `template_button` e `meta_opt_out`; `warnings` no retorno
  de `contacts.create`; `consent_basis` em `messages.sendTemplate`. Palavras de saída e
  de volta e textos de confirmação do Cliente (`opt_out_keywords`, `opt_in_keywords`,
  `opt_out_confirmation`, `opt_in_confirmation`) em `customers.update` e no objeto, e
  `opt_out_buttons` em `templates.create`, `templates.update` (novo,
  `PATCH /v1/templates/{id}`) e no objeto (MCP: tool `update_template`; o
  `create_template` do MCP não muda para manter o perfil `assistant` idêntico). Erros
  novos em `BotoZapErrorCode`: `consent_opted_out` (409), `consent_revoked` (422),
  `not_connected` (409), `ip_not_allowed` (403), `admin_required` e `gone` (410), com
  `isConsentOptedOut`, `isConsentRevoked` e `isNotConnected`. Conversas:
  `conversations.delete` (`botozap conversations delete`, com confirmação ou `--yes`;
  tool MCP `delete_conversation`, marcada como destrutiva). Exportação de dados:
  `exports.create`/`list`/`get` (`exports:read` e `exports:write`; CLI `exports`; tools
  `create_export`, `list_exports` e `get_export`). Registro de atividades:
  `teamEvents.list` com filtros (CLI `team-events list`; tool `list_team_events`).
  Plano: `guarantee` (garantia de 7 dias) em `billing.get`, no CLI e em `get_billing`.
  IA: o catálogo tem só `openai` e `anthropic`; as entradas do SDK
  (`AiEnabledProvider`; `AiAgentConfig`, `AiBindingTarget` e `AiRouterConfig` agora são
  tipos de entrada) e as tools `ai_*` do MCP aceitam só esses dois (outro provedor
  responde 422 `provider_not_enabled`); a leitura mantém os seis históricos
  (`AiProvider`, `AiAgentConfigRead`, `AiBindingTargetRead`).
  Descrições: `delete_contact` diz que a recusa fica guardada como código cifrado e
  que a mídia é apagada; `send_message` (só no catálogo completo) explica
  `consent_revoked` e `not_connected`; sai o rótulo `data_use_ack_required` do
  `agent-inbox`. Tudo novo do MCP fica só no catálogo completo (chave de API).

### Patch Changes

- Updated dependencies [532fd08]
  - @botozap/sdk@0.20.0

## 0.16.0

### Minor Changes

- 8d6d00f: Limites do Free: 1 Cliente e 1 número. Quem passa do teto (por exemplo, depois do
  teste grátis) fica suspenso, sem exclusão: continua recebendo, mas não envia, e
  volta sozinho ao assinar. SDK: `plan_suspended?: boolean` em `Customer` e
  `PhoneNumber`; `isFreeCap` (402 `free_cap`: 2º Cliente no Free ou envio por
  Cliente suspenso) e `isFreeNumberCap` (402 `free_number_cap`: envio por Número
  suspenso ou setup além do teto); `free_cap` entra em `PLAN_ERROR_CODES`, então
  `isPlanError` passa a reconhecê-lo. Docs de `customers.create`, Regras de
  mensagem e Perguntas e menu citam o 403 `plan_restricted` do Free. CLI: coluna
  SUSPENSO em `customers list` e `numbers list`. MCP, só no catálogo completo:
  `plan_suspended` na saída de `list_customers`, `get_customer`, `create_customer`,
  `update_customer`, `list_phone_numbers`, `get_phone_number` e
  `update_phone_number`, e descrições com as recusas do Free (`free_cap`,
  `free_number_cap`, `plan_restricted`) em leituras, envios, `create_customer`,
  Regras de mensagem e Perguntas e menu. O perfil `assistant` (OAuth) não muda:
  mesmas tools, anotações, descrições e saída.

### Patch Changes

- Updated dependencies [8d6d00f]
  - @botozap/sdk@0.19.0

## 0.15.0

### Minor Changes

- 48db398: Link de setup com canal: cada link conecta um canal só, `whatsapp` (padrão) ou
  `instagram`. No Instagram, o Cliente confirma que a conta é profissional e que as
  mensagens estão liberadas e entra com o Instagram; `allowed_connection_types` não
  vale (a API responde `422 invalid_connection_types`) e o link volta com
  `allowed_connection_types: []` e `url` em `/instagram/setup/<token>`. Canal fora
  desses dois responde `422 invalid_channel`. `whatsapp_setup_status` mantém o nome
  e vale para os dois canais.

  SDK: `channel?: "whatsapp" | "instagram"` em `CreateSetupLinkParams` e
  `channel: "whatsapp" | "instagram"` em `SetupLink`. CLI: `setup-links create
--channel <whatsapp|instagram>` e coluna CANAL no `setup-links list`. MCP:
  `create_setup_link` aceita `channel` opcional (padrão `whatsapp`) e o schema de
  saída dos links de setup passa a trazer `channel`.

  Requer a API com o campo `channel` nos links de setup (app BotoZap, branch
  `feat/setup-link-instagram`): publique o MCP só depois desse deploy, porque o
  schema de saída exige `channel`.

### Patch Changes

- Updated dependencies [48db398]
  - @botozap/sdk@0.18.0

## 0.14.0

### Minor Changes

- ed98a15: Plano e slots adicionais (só chave de API, scopes `billing:read` e
  `billing:write`). O plano pago inclui 1 negócio; cada negócio a mais ocupa um
  slot de R$ 47/mês. SDK ganha `billing.get()`, `billing.slots.create({ idempotencyKey })`
  e `billing.slots.cancel(id)`, os tipos `Billing`, `BillingPlan`, `BusinessSlot`,
  `ConnectionBilling`, `ConnectionBillingOutcome`, `ConnectionBillingRefusal` e
  `CustomerBusinessSlot`, `connection_billing` no link de setup, `business_slot` no
  Cliente e `isBusinessPaymentRequired` para o 402 `business_payment_required` do
  envio (negócio pausado por fatura vencida há mais de 7 dias). CLI ganha
  `billing`, `billing slots create [--idempotency-key]` e `billing slots cancel <id>`.
  MCP ganha `get_billing`, `create_business_slot` e `cancel_business_slot`, só no
  catálogo de chave de API, com `readOnlyHint`, `destructiveHint`, `openWorldHint` e
  `idempotentHint` explícitos; os links de setup passam a trazer `connection_billing`.

### Patch Changes

- ddd7d73: Anotações das ferramentas revisadas pelo comportamento real: todas as tools
  (catálogo completo e perfil `assistant`) passam a declarar `readOnlyHint`,
  `destructiveHint`, `idempotentHint` e `openWorldHint` como booleanos explícitos,
  validados na inicialização. Correções: `create_appointment`, `create_journey`,
  `create_comment_rule` e `create_message_rule` passam a `destructiveHint: true`
  (podem iniciar envios automáticos ao contato); `create_template` passa a
  `destructiveHint: false` (nunca sobrescreve; nome repetido é recusado);
  `ai_cases_update` é `openWorldHint: true` nos dois catálogos (retomar a IA faz o
  agente responder o contato); `ai_alerts_update` passa a `destructiveHint: false`
  (o alerta pode ser reaberto). Nomes, schemas e descrições não mudam.
- Updated dependencies [ed98a15]
  - @botozap/sdk@0.17.0

## 0.13.1

### Patch Changes

- 55d0eee: Setup links: `language` passa a ser descrito como aceito por compatibilidade e
  ignorado. A página do link é sempre em português e o link novo volta com
  `language: null`; antes, SDK, CLI (`--language`) e MCP (`create_setup_link`)
  diziam que o valor escolhia o idioma da página. O parâmetro continua aceito.
- Updated dependencies [55d0eee]
  - @botozap/sdk@0.16.1

## 0.13.0

### Minor Changes

- d51f908: Adiciona IA de comentários do Instagram (#740): configuração opt-in por Conta de canal, limite diário, prontidão e histórico paginado de decisões/envios.

  SDK: channelAccounts.getCommentAi, updateCommentAi e listCommentAiRuns, com tipos de configuração, histórico, custo de execução e evento de resposta. CLI: channel-accounts comment-ai get|set|runs, com --enabled, --agent e --daily-limit no set.

  MCP (catálogo completo): get_instagram_comment_ai, update_instagram_comment_ai e list_instagram_comment_ai_runs, com escopos agents:read/write, sem sandbox e anotações de efeito público. O perfil assistant permanece inalterado; PATCH via OAuth é exclusivo do painel.

### Patch Changes

- Updated dependencies [d51f908]
  - @botozap/sdk@0.16.0

## 0.12.0

### Minor Changes

- 45169ad: Webhooks por canal: `channel_account_ids` em create/update (ausente = todos no
  create e sem mudança no update; `null` volta a todos) e, na leitura,
  `channel_account_ids` e `channels_health` (saúde por canal, só dos canais em
  falha). CLI ganha `--channel-account-id` (repetível) e `--all-channels`, e mostra
  canais e saúde por canal em `webhooks get/list`. MCP aceita `channel_account_ids`
  em `create_webhook`/`update_webhook` e devolve os campos novos na saída
  estruturada.

### Patch Changes

- Updated dependencies [45169ad]
  - @botozap/sdk@0.15.0

## 0.11.0

### Minor Changes

- c75addc: Adiciona consulta, reassinatura e desconexão do Instagram e download binário do QR de Regras de mensagem no SDK, CLI e catálogo completo do MCP. Inclui ref_link, regras durante lives, condição de seguidor, perfil de seguidores nos contatos e filtros em contatos/conversas, preservando false, null e PATCH parcial. O MCP retorna link ig.me e imagem PNG; a desconexão é marcada como destrutiva. O catálogo assistant mantém sua composição, com os novos campos de contato expostos nas saídas de get_contact e list_contacts.

### Patch Changes

- Updated dependencies [c75addc]
  - @botozap/sdk@0.14.0

## 0.10.1

### Patch Changes

- Updated dependencies [8d27c17]
  - @botozap/sdk@0.13.0

## 0.10.0

### Minor Changes

- ab0ddbc: Add Instagram interactive button/card/gallery sends with human_agent and channel receipts, extended comment-rule fields and deletion, and messenger-profile read/update/delete/sync across SDK, CLI and MCP. Preserve WhatsApp interactive formats and partial PATCH semantics, and expose messenger-profile scopes and structured results.
- df51d96: Add Instagram comment-rule button and delivery fields, message-rule CRUD with trigger/action types and message-rules scopes, and comment-rule metrics by period across SDK, CLI and MCP. Preserve nullable fields and partial PATCH bodies, advertise typed MCP results, and support JSON input for comment and message rules in the CLI.

### Patch Changes

- 6398108: `/healthz` também responde a `HEAD` (200, sem corpo), para monitores externos que checam só com `HEAD`.
- 7dd7d16: Remoto: POST com sessão desconhecida e credencial válida é atendido sem sessão
  em vez de 404. Hosts que não reabrem a sessão após o 404 (Grok) seguiam
  chamando tools com um id antigo — de antes de um deploy ou já reciclado — e
  ficavam presos em "Sessão MCP inválida". `initialize`, GET (SSE) e sessão viva
  de outra credencial continuam 404.
- 4dfe117: Remoto: sessões duram mais para hosts que abrem várias sessões (Grok, ChatGPT).
  O teto por credencial sobe de 5 para 16 e a ociosidade de 5 para 15 minutos;
  antes, a sessão em uso era reciclada e as tools respondiam "Sessão MCP
  inválida". O 404 de sessão desconhecida agora registra no log se ela foi
  recolhida (ociosa/teto) ou nunca existiu.
- Updated dependencies [ab0ddbc]
- Updated dependencies [df51d96]
  - @botozap/sdk@0.12.0

## 0.9.0

### Minor Changes

- 0df58da: Instagram nas ferramentas públicas.

  SDK: `SendResult.wamid` passa a ser `string | null` e ganha `external_id` e
  `channel` — no Instagram a API devolve `wamid: null` com o `mid` em
  `external_id`, e o SDK deixava de aceitar esse recibo (`malformed_response`) em
  `send`, `sendMedia` e `sendReaction`. `messages.send` e `conversations.reply`
  aceitam `quick_replies`; `conversations.reply` usa a Conta de canal como origem
  em Conversas do Instagram; `conversations.list` filtra por `channel` e
  `channel_account_id`. Novo recurso `channelAccounts` (`list`, `get` e Regras de
  comentário: `listCommentRules`, `getCommentRule`, `createCommentRule`,
  `updateCommentRule`). `ChannelAccount.instagram` traz a saúde da conexão
  (`token_status`, `token_expires_at`, `token_refreshed_at`); `Message` tipa
  `content.edited` (`{ count, at }`), `revoked_at`, `channel` e `external_id`.

  CLI: `messages send --quick-reply`/`--quick-replies-json`, novo
  `messages send-media` (WhatsApp ou Instagram), `conversations list --channel
--channel-account-id` e o comando `channel-accounts` (com `comment-rules`).

  MCP: o output schema de envio aceita o recibo do Instagram (antes
  `send_message`, `send_media_message` e `reply_to_conversation` devolviam erro
  em envio entregue) e as telas reconhecem o recibo por `external_id`. Tools
  novas no catálogo completo: `list_channel_accounts`, `list_comment_rules`,
  `get_comment_rule`, `create_comment_rule`, `update_comment_rule`;
  `get_channel_account` fica disponível sem UI no catálogo completo. O perfil
  `assistant` não muda.

### Patch Changes

- Updated dependencies [0df58da]
  - @botozap/sdk@0.11.0

## 0.8.3

### Correções

- Corrige a tela de template aprovado para filtrar pela conexão WABA do número autorizado, em vez de passar um UUID interno como ID Meta. Pré-seleciona o template solicitado por ID ou nome e preenche sugestões por ambos, com suporte aos parâmetros posicionais e nomeados. Janela aberta recebe rótulo adequado e permite preparar templates aprovados.

  Orienta administração, webhooks e credenciais de IA exclusivamente para o painel BotoZap, sem sugerir expor ações no plugin ou pedir segredos no chat.

## 0.8.2

### Correções

- Corrige o plantão sem `message_id`: acompanha a última mensagem enviada na conversa e mostra imediatamente o status atual do recibo, sem depender de eventos novos. Informa quando nenhuma mensagem enviada foi encontrada e preserva a leitura de respostas e digitação autorizadas.

  Orienta pedidos de acompanhar, monitorar, ver status ou "follow" somente para leitura, sem enviar, reenviar ou preparar outra mensagem. Todas as telas preferem abrir inline; a expansão exige clique explícito, inclusive ao trocar para template ou revisão de atendimento.

## 0.8.1

### Correções

- Corrige os schemas de contatos, conversas e mensagens para aceitar `phone_number_id` nulo no Instagram e preservar identidades WhatsApp com BSUID sem telefone. Remove campos aditivos de objetos tipados e paginação antes de devolver o resultado validado ao cliente MCP.

  Resolve revisão e envio pela conta de canal autorizada no Instagram, preserva o destinatário canônico e a confirmação explícita e adapta a exibição de identidade e as ações exclusivas do WhatsApp ao canal da conversa.

- Orienta `open_botozap` e `list_radar` como alternativas com UI habilitada, evitando telas duplicadas de Pendências. Pedidos de pendências e resposta usam no máximo uma tela de pendências antes do card; se preparar resposta é o objetivo principal e o radar está vazio, seguem direto ao card, com descoberta de IDs por consultas sem UI.

## 0.8.0

### Novidades

- Integra oito telas MCP Apps: pendências, revisão de resposta, Radar/conversa, template aprovado, plantão ao vivo, casos da IA, agendamento e entrada global com deep links. Ações de envio e retomada exigem confirmação explícita; acompanhamento ao vivo usa PiP quando suportado e fallback inline.
- Versiona URIs pelo conteúdo e metadados; declara CSP em todos os recursos, domínio configurável e rota de desafio de verificação do domínio.
- Agrupa alertas não resolvidos, conversas pausadas e casos por conversa, com prévias conforme o contrato real, motivos traduzidos e descoberta autorizada dos negócios sem abrir outra tela.
- Orienta escolha entre tools diretas e UI conforme o pedido e a disponibilidade da UI, preservando o catálogo padrão sem UI.
- Usa o nome da conta no perfil e cache compartilhado de identidade por instância, TTL de 60 segundos e isolamento por hash da credencial/URL. Falhas não são guardadas; vinculação OAuth e autorização da API permanecem em cada operação.
- Limita sessões OAuth ao perfil `assistant` por padrão, com mapeamento opcional por `client_id`, títulos/descrições claros e hints revisados. API keys preservam o catálogo completo; tools fora do perfil são omitidas e chamadas diretas recusadas, inclusive após atualizar a identidade.
- Atualiza a dependência exata do tarball para `@botozap/sdk@0.10.0`.

## 0.7.0

### Minor Changes

- Cover the API additions of 2026-09-29:

  - SDK: `messages.sendInteractive` (button/list/cta_url in Cloud API shape, typed as `InteractivePayload`), `messages.sendLocation` and `messages.sendReaction` (target is the internal UUID or wamid of a received message; `emoji: ""` removes it; `SendResult.reaction` echoes target and action). `messages.list({ sort: "created_at" | "event_at" })`; `Message.source` (`MessageSource`), `created_at`, `event_at` and `Conversation.last_message`. `WEBHOOK_CATEGORIES` with the opt-in `app_messages` category; `WebhookDeliveryStatus` gains `limited`. `ai.providers.get()` types `providers` as `AiProviderInfo` with `accepts_new_credentials`; `AI_CREDENTIAL_PROVIDERS` (openai, anthropic). `BotoZapErrorCode`, `PLAN_ERROR_CODES` and `isPlanError` for `plan_restricted`, `free_form_limit_reached` and `free_number_cap`.
  - CLI: `messages send-interactive`, `messages send-location`, `messages react` (`--remove`), `messages list --sort` and an ORIGEM column; help for `app_messages` and `limited`.
  - MCP: `send_message` accepts `interactive`, `location` and `reaction`; `list_messages` accepts `sort`; `send_message` output includes `reaction`; delivery status `limited`; webhook tools document `app_messages`.

- ca116b8: Add authenticated account introspection through `boto.me.get()`. MCP initializes from `/me`, limits its tools to the credential scopes and environment, and declares tool safety annotations.

  Deploy the BotoZap API with `GET /v1/me` before upgrading MCP. MCP startup fails closed when introspection is unavailable; it does not fall back to the complete tool catalog.

  Compact MCP JSON responses and publish the validated schema projection for typed entities. Preserve business content and pagination, expose webhook signing secrets only at creation, and clarify tool identifiers and side effects.

  Compatibility changes:

  - Tools outside the credential scopes or supported environment are omitted from discovery. OAuth additionally requires the concrete API routes used by each tool; operations still pass through API authorization.
  - In Streamable HTTP, a session caches its identity for 60 seconds. API keys remain bound to their original fingerprint. OAuth bearer changes trigger introspection and must preserve the account, environment, user, client and grant. Tools and event polls share the cache and concurrent refresh; API calls still authorize each operation.
  - Typed MCP results now discard fields outside their schemas in both `structuredContent` and legacy JSON text. The reviewed endpoint responses have no identified public field removed by this change; `list_users.data[].id` and its `user_id` alias were already declared and remain available. Webhook `secret` is retained only in `create_webhook`; it is excluded from list/get/update results. `authorization_secret_id`, `private_trace` and `internal_debug` are concrete extras discarded by regression fixtures, not fields currently returned by the reviewed API presenters.
  - Deploy and verify `GET /v1/me` on every supported API base URL **before publishing either SDK or MCP**. Versionless `npx @botozap/mcp` or `pnpm dlx @botozap/mcp` can pick up the new release immediately; delaying the API deploy would break their session initialization.

  The field audit and ordered release checks are recorded in `docs/chatgpt-phase1-release.md`.

- ef10a36: Add optional `idempotencyKey` options to `messages.send`, `sendTemplate`, `sendMedia` and `conversations.reply`. Calls without this option retain their existing HTTP payload and behavior.

  MCP send tools accept optional `idempotency_key`: call the read-only `prepare_send_intent` once before a new send, or reuse `draft.idempotency_key` returned by `stage_review_reply`. Keep the same key and payload after a timeout. Never generate a replacement key to bypass pending/conflicting sends. Existing tool calls remain valid without a key or preparation step and retain legacy behavior. New review UI sends always include a key; public API clients and ordinary SDK callers may also continue omitting the header.

  Add an opt-in MCP Apps review panel (`BOTOZAP_MCP_UI_ENABLED=true`), thread entrypoint, Radar/history context, explicit confirmation and retry using the original intent. The UI bundle is packaged locally with no external assets. Deploy API idempotency support before upgrading these send tools. Plugin manifests are local candidates, not published directory listings.

- 9453f19: Support OAuth bearer credentials and rotating access-token providers in the SDK. MCP publishes protected-resource metadata, validates each request against account introspection, and binds OAuth sessions to the user, client, grant and account so token refresh preserves the connection.

  Require current scopes and allowed routes for tools and background event reads. API-key authentication retains its existing behavior. Enable OAuth only after deploying the coordinated BotoZap authorization endpoints and grant policies.

### Patch Changes

- bc67b0c: Preserve the API's validated `outcome` and `retry` enums on SDK/MCP errors. Confirmed rejection releases the idempotency claim, so the same key can retry after backoff or correction. The review UI unlocks a confirmed rejection and keeps unknown outcomes protected. Existing calls without keys remain unchanged.
- Updated dependencies
- Updated dependencies [ca116b8]
- Updated dependencies [ef10a36]
- Updated dependencies [bc67b0c]
- Updated dependencies [9453f19]
  - @botozap/sdk@0.9.0

## 0.6.0

### Minor Changes

- 505f0a6: **Breaking:** `create_setup_link` no longer accepts `provision_phone_number` (it never had any effect; the value is dropped before the request) and the setup link output schema no longer declares it. The tool and schema descriptions now explain the redirects (`https` only, no credentials, up to 2048 characters; `status=completed`, `status=failed` or `status=cancelled` plus `setup_link_id`) and mark `theme_config` as reserved (always `null`).

### Patch Changes

- Updated dependencies [505f0a6]
  - @botozap/sdk@0.8.0

## 0.5.0

### Minor Changes

- 5ffc8f4: New tools `update_phone_number` (sets or clears the local `label`) and `get_meta_costs` (approximate Meta cost per currency, day and category; missing cost stays `null`). `create_contact` and `update_contact` accept `display_name` (`null` clears). Output schemas declare `display_name` on contacts, `label` on phone numbers and `entry_point`, `referral`, `fep_expires_at` and `fep_reply_by` on conversations.

### Patch Changes

- Updated dependencies [5ffc8f4]
  - @botozap/sdk@0.7.0

## 0.4.1

### Patch Changes

- Updated dependencies [5e435ea]
  - @botozap/sdk@0.6.0

## 0.4.0

### Minor Changes

- 4127500: `create_webhook` and `update_webhook` accept `customer_id` (on update, `null` removes the filter), and the webhook output schema declares `customer_id`.

### Patch Changes

- Updated dependencies [eda9708]
- Updated dependencies [4127500]
- Updated dependencies [3b79628]
  - @botozap/sdk@0.5.0

## 0.3.0

### Minor Changes

- Add complete shared saved replies, Inbox notes/reminders/operator state, CRM opportunities and demands, Radar stage criteria and appointment alerts, journey configuration and run control, appointment scheduling and Google Calendar operations, and complete BYOK AI agents with versioned configuration, provider credentials, knowledge, memory, skills, follow-up graphs, routing, cases, alerts, notices, reviewed proposals, executions and usage. Add contact stage/field discovery and complete assignment management in CLI/MCP. Preserve server CAS, pagination, idempotency and account identity boundaries. Previously published methods remain available. The unpublished legacy agents draft is replaced by /ai; no managed credits or paid agent slots. Include #498 agent parity: commercial proposals, eligibility gate with explicit open-to-all confirmation, inference ledger, operator promises, knowledge diagnostics/catalog sync/citations/coverage, memory reactivation, skill near-miss curation, notice diagnostics, provider catalog snapshots, case timeline, bulk alert resolution, promised returns, the unified follow-up queue, capability usage, the evolution panel, style adjustments and the additive execution security trail; granular BYOK purposes, extended agent configuration and 20 MiB direct document uploads. Contacts accept `tags` on create, `tags`/`add_tags`/`remove_tags` on update and return `tags` (up to 20 × 40 characters).

### Patch Changes

- Updated dependencies
  - @botozap/sdk@0.4.0

## 0.2.6

### Patch Changes

- Corrige o artefato público que carregava `@botozap/sdk: workspace:*` na 0.2.5.
  A release é empacotada por pnpm e validada antes da instalação, sem permitir que
  overrides escondam dependências locais. Atualiza os quickstarts do pacote.

## 0.2.5

### Patch Changes

- 5219ae0: Recicla no teto a sessão mais antiga da mesma credencial quando ela mantém
  somente o listener GET/SSE aberto, sem interromper POSTs MCP em andamento.

## 0.2.4

### Patch Changes

- Publica tarballs com a dependência do SDK resolvida para uma versão do registro,
  sem expor o protocolo interno `workspace:*` aos consumidores do npm.

## 0.2.3

### Patch Changes

- 05e1c9f: Adiciona `headers.Authorization` aos Endpoints de webhook. O valor é aceito
  somente na escrita, nunca aparece nos resultados do SDK/MCP e é persistido no
  Vault pelo core BotoZap.
- e5ba3e0: Recupera a capacidade de sessão ao substituir a conexão abandonada mais antiga
  da mesma credencial quando o teto é atingido, sem preemptar requests ativos.
- Updated dependencies [05e1c9f]
  - @botozap/sdk@0.3.2

## 0.2.2

### Patch Changes

- 94912b5: Endurece o transporte Streamable HTTP para exposição pública com allowlists de
  Host e Origin, readiness em `/healthz`, rate limits antes da autenticação,
  timeouts defensivos, allowlist de proxy/CIDR e recusa de bind público inseguro.

## 0.2.1

### Patch Changes

- Publica novamente o candidato agent-native validado em versões patch para
  promovê-lo diretamente ao canal `latest` do npm.
- Updated dependencies
  - @botozap/sdk@0.3.1

## 0.2.0

### Minor Changes

- 05733ec: Adiciona o stream durável `events.list` ao SDK e um resource MCP assinável por
  cursor. O servidor stdio anuncia subscriptions, envia
  `notifications/resources/updated` enquanto a assinatura está ativa e preserva
  as tools e o fallback de replay após reconexão.
- de26959: Adiciona output schemas e structured content às tools centrais de Mensagens,
  Números e Templates, preservando o fallback textual e expondo erros estruturados.
  Sincroniza também o tipo `SendResult` do SDK com o campo aditivo `sent_to` da API.
- 2b68e8a: Adiciona transporte remoto Streamable HTTP stateful, autenticação Bearer presa à
  sessão e notifications de Eventos entre processos por event bus PostgreSQL,
  preservando o transporte stdio e todas as tools existentes.
- d3b1e57: Completa output schemas e structured content nas 35 tools publicadas, incluindo
  paginação, gestão e operações sem corpo, com fallback textual compatível.
- da01362: Adiciona `conversations.reply` ao SDK e a tool MCP
  `reply_to_conversation`, que resolvem Contato e Número pela Conversa e
  delegam ao endpoint canônico de mensagens, preservando janela, quota, billing
  e isolamento multi-tenant no servidor.
- 42c65ef: Adiciona envio tipado de image, video, audio e document pelo SDK e pela tool MCP `send_media_message`, com limites e campos específicos por tipo.

### Patch Changes

- e923a96: Torna o push remoto resiliente a queda ou indisponibilidade inicial do event
  bus, sinais concorrentes, restart e clientes abandonados. Adiciona heartbeat de
  reconciliação por cursor, limites de sessão/assinatura, cleanup por cancelamento
  ou expiração e testes de carga e isolamento entre Conta e ambiente. Leituras de
  Eventos do SDK agora aceitam `AbortSignal`, permitindo cancelar I/O em voo.
- Updated dependencies [05733ec]
- Updated dependencies [de26959]
- Updated dependencies [e923a96]
- Updated dependencies [da01362]
- Updated dependencies [42c65ef]
  - @botozap/sdk@0.3.0
