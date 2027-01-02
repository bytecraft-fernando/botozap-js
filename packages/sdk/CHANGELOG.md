# @botozap/sdk

## 1.3.0

### Minor Changes

- 5ed9217: Messenger (a Página do Facebook do Cliente) ao lado do WhatsApp e do Instagram. Link de conexão com `channel: "messenger"`, filtro por canal nas contas de canal e nas conversas, e consentimento do contato no canal. SDK: `conversations.reply` responde numa conversa do Messenger, que antes falhava com `malformed_response`. `ConsentChannel` é um tipo fechado e ganhou `messenger`: o código que cobre todos os casos dele precisa do novo. CLI: `setup-links create --channel messenger`, e as mensagens de "digitando", pedido de consentimento e pausa da IA dizem o canal certo. MCP: `reply_to_conversation` responde no Messenger, e as telas mostram o nome do canal e deixam de oferecer template fora do WhatsApp.

## 1.2.0

### Minor Changes

- cd5008e: Resposta rápida com várias mensagens e com imagem, vídeo ou PDF: `messages` no lugar de `body`, com até 10 mensagens.

## 1.1.0

### Minor Changes

- Campanha de e-mail (prévia; planos pagos): duas formas novas de escolher o público em `audience`. `{ kind: "all", except_tags }` envia a todos, menos a quem tem uma das tags. `{ kind: "selection", tags, contact_ids }` envia a quem tem uma das tags e aos contatos escolhidos (até 500), sem repetir. Só recebe quem deu o aceite de Marketing no e-mail.

  SDK: os dois formatos nos tipos, em `EmailCampaignAudience`. Um `switch` que confere com `never` todos os valores de `audience.kind` passa a pedir o caso `selection`. CLI: o README descreve os dois formatos no `audience` do `--input-file` de `botozap email-campaigns create` e `update`; a 1.0.0 já os enviava. MCP: os dois formatos em `create_email_campaign` e `update_email_campaign`, e na saída das ferramentas de campanha.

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

- 5fd480a: Busca e diagnóstico do conhecimento reconhecem `422 insufficient_credit`
  (saldo disponível insuficiente) e `422 budget_exceeded` (a operação excederia
  o limite mensal do Cliente). Corrija o saldo ou o limite antes de repetir.
  Se a indexação falhar, aguarde as tentativas da fila e releia a fonte. Só
  reindexe se `status` continuar `failed` e `last_error` indicar a mesma recusa.
  Em `503 embedding_unavailable`, aguarde alguns minutos antes de repetir a busca.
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

- 02959e5: MCP: `create_journey` e `update_journey` ganham `appointment_service_id`, o serviço da Agenda que dispara a Régua. Antes, as duas descartavam o campo sem erro, e a Régua de um serviço editada por `update_journey` passava a valer para todos. Se você editou pelo MCP uma Régua ligada a um serviço, confira o `appointment_service_id` dela.

  MCP: `create_journey` e `update_journey` aceitam `template_variables` do `variable_map` com até 4.096 caracteres. A chave tinha o teto de 200 das origens, e por isso copiar o `variable_map` de `get_journey` falhava em template com muitas variáveis. As origens de cada posição continuam com até 200 caracteres. A descrição de `update_journey` explica o 422 de quando o template mudou na Meta, e a de `get_journey` explica `pause_reason`.

  SDK: a documentação de `Journey.pause_reason` cita `variable_unmapped` e `template_unsupported`.

  CLI: a ajuda de `numbers sync` e o README citam o link de setup como outro jeito de resolver `reconnect_required`.

  Política de compatibilidade: o domínio de e-mail do Cliente (os quatro métodos de `customers`, `botozap email-domain` e as quatro ferramentas do MCP) e o contato de e-mail (criação, leitura e o canal `email` nos consentimentos) estão em prévia, e o formato pode mudar numa minor da 1.x. No MCP remoto, a mudança chega direto. O README do MCP e a política também dizem que a entrada fora do `inputSchema` é recusada pelo protocolo, só em texto.

- f2dcacb: README: o contato de teste `+5500000000003` do sandbox responde no máximo uma vez a cada 5 minutos (botozap#2522), para um fluxo que responde sozinho não ficar conversando com o sandbox sem parar. Dentro do intervalo o envio segue `delivered`, só sem a resposta.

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

## 0.33.0

### Minor Changes

- 4ae02c2: SDK: os campos de enum da resposta que tinham um valor só também aceitam valor novo, como os outros (botozap#423). `AiStyleAdjustment.adjustment` passa a `AiStyleAdjustmentId | (string & {})`, `ConsentRequestResult.type` a `"interactive" | (string & {})`, `AiCatalogModel.pricing.source` a `"openrouter" | (string & {})` e o `data.channel` de `InstagramCommentAiRepliedEvent` a `"instagram" | (string & {})`. A entrada de `ai.styleAdjustments.save` continua aceitando só `AiStyleAdjustmentId`. Guardar um desses campos numa variável do tipo literal, ou devolvê-lo ao `ai.styleAdjustments.save`, deixa de compilar: use o tipo do próprio campo (`AiStyleAdjustment["adjustment"]`) ou trate o valor novo antes.

  SDK e CLI: o README diz que a chave com espaço ou com vírgula (e o token vazio do provider de `accessToken`) sai como `invalid_credential` com `status` 401, sem chegar à API, e não com `status` 0.

- c3b55e9: SDK: `HistoryImport.window_days`, `HistoryImport.default_window_days` e `AiEvolution.days` aceitam um número novo na resposta (`HistoryImportWindowDays | (number & {})` e `7 | 30 | 90 | (number & {})`), como os outros campos de enum (botozap#423). A entrada continua com a lista conhecida: `setHistoryImport` com 0, 30 ou 180 e `ai.evolution.get` com 7, 30 ou 90. Guardar um desses campos numa variável de tipo literal (`HistoryImportWindowDays`), ou devolvê-lo à entrada, deixa de compilar: use o tipo do próprio campo (`HistoryImport["window_days"]`) ou trate o valor novo antes.

  SDK: o JSDoc de `templates.sync()` diz que a autorização recusada pela Meta (190) e a conta do WhatsApp que ela não deixa mais ler ou não acha (100/33 ou 404) respondem 409 `reconnect_required`, e que as outras falhas da Meta respondem 502 `meta_error` (botozap#408). O JSDoc de `BotoZapError` e o README dizem quais falhas que não são resposta da API saem com `status` diferente de 0 (`invalid_credential` com 401, `conversation_recipient_unavailable` com 422 no `conversations.reply` e `upload_transport_error` com o status do armazenamento) e que `headers` só vem quando a API respondeu com erro. O README lista o que a chave sandbox usa e ganha a seção do guia Primeiro envio pela API.

  MCP: `configure_radar_stage_rule` deixa de aparecer no catálogo da chave sandbox, que a API sempre recusou nessa rota com 403 `sandbox_forbidden`. A descrição de `sync_templates` cita o 409 `reconnect_required` e o 502 `meta_error`, e o README lista as ferramentas que a chave sandbox vê.

  CLI: o README diz que o arquivo que o armazenamento recusa num upload da IA sai com `upload_transport_error` e o status que o armazenamento devolveu.

- e1be642: `isPlanError` passa a reconhecer `feature_unavailable`, que entra no fim de `PLAN_ERROR_CODES`. A API recusa o recurso fora do plano com `plan_restricted` (403 ou 422, conforme a rota) ou com `feature_unavailable`: 403 no CRM (`opportunities`, `demands`) e no Radar, leituras incluídas, e 422 nas propostas comerciais da IA, numa Conta que tem os agentes de IA e não tem o CRM. Até aqui, o 403 do CRM e do Radar não contava como recusa de plano. Um caso usa o mesmo código e não é plano: a regra de comentário com `live: true` responde 422 `feature_unavailable` enquanto as lives estão em liberação. Ali `isPlanError` passa a ser `true`, mas assinar não resolve. O `code` estreitado por `isPlanError` ganha o valor novo: um `switch` que cobre todos os valores precisa tratar `feature_unavailable`.
- 7a77290: Superfície da 1.0 (fase 2 da botozap#423). Muda o que pode pedir ajuste; o roteiro está em `docs/migracao-1.0.md`.

  - Toda falha de uma chamada sai como `BotoZapError`. Queda de conexão no meio da leitura da resposta é `network_error` (antes, `TypeError: terminated`). Cancelamento pelo `signal` é `aborted`, e o prazo vencido de um `AbortSignal.timeout` é `timeout`, antes ou depois dos headers (antes, `network_error` ou `AbortError` cru). Erro do provider de `accessToken` é `access_token_error`. Validação local (`sendMedia` sem `link` nem `file_id`, campos e arquivos da IA, `audio_pricing`, `ai.invoke` de operação desconhecida, corpo que não vira JSON, arquivo que não se deixa ler no upload) é `invalid_request` com `status` 0, e na IA rejeita a promessa em vez de lançar na hora.
  - `baseUrl` que não é URL `http(s)` absoluta lança `Error` no construtor, em vez de falhar na primeira chamada.
  - Todo campo de enum das respostas aceita valor novo além dos conhecidos (`Consent.state` é `ConsentState | (string & {})`). O tipo com nome continua a lista conhecida, a mesma da entrada, que segue fechada; a estrutura usada nos dois lados (`OpportunityFields`, `JourneyConfig`, `AiAgentConfig`…) ganha o parâmetro `V`, fechado por padrão e aberto na resposta. Devolver à entrada um campo lido da resposta pede conferir o valor antes. Ficam fechados os discriminantes de união e `outcome`/`retry` do `BotoZapError`. `MessageStatus` e `MediaUploadResult.target.kind` passam de `| string` para `| (string & {})`: aceitam o mesmo, e a lista conhecida volta ao autocompletar.
  - `Appointment.google_etag` e `google_base_data`, descontinuados desde a 0.6.0, saem do tipo.
  - `requestItem`, `requestObject`, `requestCursorList`, `requestOffsetList`, `requestBinary` e `putArtifact` ficam `@internal`; `request()` continua no contrato. O construtor de toda classe de recurso fica `@internal`, e as 19 classes que não eram exportadas (`Messages`, `Customers`…) passam a ser exportadas. `PhoneNumberQrCodes` e `PhoneNumberBlockedUsers`, que estavam nos tipos mas não no JS, passam a existir no JS.
  - `isPlanError` e as outras funções `is*` estreitam para o código exato: o ramo falso depois de `instanceof BotoZapError` deixa de virar `never`.
  - Novos `AiInput`, `AiOutput`, `AiResourceName` e `AiMethodName` para nomear a entrada e o resultado dos métodos de `client.ai`; `PendingSend` e `PendingSendMarkResult` exportados.
  - README: o exemplo de `me.get()` mostra o escopo `messages:send`, e a seção de idempotência diz o que fazer com `idempotency_pending`, como a API faz (a chave fica presa; concilie e, se a mensagem não saiu, use outra chave).

- d6d5023: Sincronizar números (`phoneNumbers.sync`, `botozap numbers sync`, ferramenta `sync_phone_numbers`): o Sincronizar da tela de Canais pela API (`POST /v1/phone_numbers/sync`). Em cada conexão ativa (ou de um Cliente, com `customer_id`), traz da Meta o número exibido, o nome verificado e a qualidade, aplica o nome de exibição aprovado nos números que o BotoZap registrou (a coexistência fica de fora), tira o bloqueio de pagamento que a Meta já liberou e confere o token e a inscrição do app. Devolve `connections`, `synced`, `failed` e `updated`.

  Quando nenhuma conexão sincroniza, a resposta é 409 `reconnect_required` se todas falharam por acesso (sem autorização guardada, autorização recusada pela Meta, erro 190, ou conta do WhatsApp que ela não deixa mais o app ler ou não acha, erro 100/33 ou 404): reconecte o número em Configurações › Canais e sincronize de novo. Se alguma falhou por outro erro da Meta, a resposta é 502 `meta_error` (botozap#2075).

- 313a7bc: Voz das respostas (#2101): a chave da conta ElevenLabs do Cliente, base da resposta em áudio do agente. SDK: `ai.voice` (`get`, `saveKey`, `setModel`, `revalidate`, `remove`, `voices`), `AiVoiceSettings`, `AiVoice` e `AI_VOICE_MODELS`. MCP: `ai_voice_get`, `ai_voice_save_key`, `ai_voice_set_model`, `ai_voice_revalidate`, `ai_voice_remove` e `ai_voice_voices`. CLI: os comandos `ai voice`.
- 5cbcc34: Resposta em áudio do agente (#2101): `voice_reply` (`mode`: `off`, `when_audio` ou `always`; `voice_id` de `ai.voice.voices`; `voice_name`) na configuração do agente. No SDK, `AiAgentConfig.voice_reply`; no MCP, a configuração de `ai_agents_create` e `ai_agents_save_draft`. Precisa da chave da ElevenLabs do Cliente (`ai.voice.saveKey`). O `transcription` das mensagens (SDK e `list_messages`/`get_message` no MCP) passa a trazer também o texto que o agente falou na resposta em áudio.

### Patch Changes

- dc7b491: Encerrar e reabrir conversa (`conversations.update`, `botozap conversations update`, ferramenta `update_conversation`): o texto passa a dizer o que a API faz. `status: "ended"` encerra a conversa como o botão Fechar do painel (preenche `closed_at`, tira da lista padrão da caixa de entrada, volta sozinha quando o contato escreve; 409 `conversation_changed` se o contato escreveu no mesmo instante) e `status: "active"` a reabre como o botão Reabrir. Nenhum dos dois mexe na janela de 24h da Meta. A ferramenta do MCP dizia que `ended` fechava a janela de 24h e que `active` não fazia nada.
- f6b58f8: Encerrar e reabrir conversa: o JSDoc de `conversations.update` diz que enviar mensagem não reabre a conversa fechada, que segue com `closed_at` até o contato responder ou até ser reaberta com `status: "active"`. No MCP, as ferramentas de envio avisam o mesmo.
- 89fdb57: Número por ambiente em `/v1/phone_numbers/{id}` (botozap#847). Com a chave sandbox, a ferramenta `get_phone_number` passa a aparecer no MCP, e `phoneNumbers.get` lê o número do sandbox, como a lista; o número do outro ambiente responde 404 `not_found`. Nas configurações do número, nas conversas antigas, na reinscrição dos webhooks e na saúde, o número do sandbox responde 404 `not_found` à chave de produção (antes, 409 `sandbox_not_supported`; na saúde, 200 com `readiness.state: "sandbox"`), e a chave sandbox recebe 403 `sandbox_forbidden`. O mesmo vale para o rótulo e a remoção do número (`phoneNumbers.update`, `phoneNumbers.delete` e `update_phone_number`): com a chave de produção, o número do sandbox passa a responder 404 `not_found` (antes, 200 e 204). As descrições das ferramentas e a documentação dos métodos passam a dizer isso. `sandbox_not_supported` continua em `BotoZapErrorCode`: a edição de template no sandbox ainda o devolve (422).
- 838b793: O que os pacotes dizem sobre editar e excluir template passa a seguir o contrato de erro novo da API (botozap#2075). O comportamento dos pacotes não muda: o erro da API já chegava com o código e o status. Ao editar (`components`) ou excluir, autorização recusada pela Meta (erro 190) ou ausente responde 409 `reconnect_required`. No erro 100/33 ou 404, a API confere se ainda lê a conta do WhatsApp: sem acesso, 409 `reconnect_required`; com acesso, 404 `not_found`, porque o template saiu da Meta, e a sincronização de templates o tira daqui. Sem resposta dessa conferência, editar responde 404 `not_found` e excluir responde 409 `reconnect_required`. Quando a Meta recusa, o excluir não apaga nada aqui. Outra recusa da Meta responde 502 `meta_error`; quando a Meta informa o código do erro, ele vem no texto da mensagem, só para leitura (a mensagem não é contrato). As mesmas rotas têm outros 409 e 404: decida pelo `code`.

  SDK: o JSDoc de `templates.update()`, `templates.delete()` e o trecho de templates em `BotoZapErrorCode` descrevem essas respostas. Nenhum tipo muda.

  MCP: as descrições de `update_template` e `delete_template` dizem o que fazer com cada recusa: no 409 `reconnect_required`, reconectar o número em Configurações › Canais; no 404 `not_found` que diz que a Meta não encontra mais o template, rodar `sync_templates`.

  CLI: a ajuda de `templates update` e `templates delete` diz o mesmo, com `botozap templates sync` no lugar da ferramenta.

- d860425: Saúde do número (`phoneNumbers.health`, `botozap numbers health`, ferramenta `phone_number_health`): com o token aceito e a forma de pagamento da conta travada na Meta (bloqueio `meta_payment_method`, mesmo que outro motivo venha antes em `readiness`), a API passou a conferir se a Meta já liberou e, se liberou, tira o bloqueio na hora, como o "Já resolvi" do aviso do painel. A resposta traz `checks.meta_payment_method`: `cleared` (a Meta liberou e o bloqueio saiu), `blocked` (ainda não liberou) ou `unknown` (não deu para conferir agora). O texto da ferramenta, do método e dos READMEs passa a contar isso; o contrato de `checks` já era aberto, então nada muda no código.
- 514a738: `client.ai.files.upload`, `client.ai.knowledge.upload` e `client.ai.skills.importZip` conferem o preparo do `POST /ai/uploads` antes de subir o arquivo. Sem `headers` (ou sem `headers["Content-Type"]` em texto), o upload caía com `TypeError`; sem `upload_id`, o arquivo subia e o `complete` recusava com `invalid_request`, como se o erro fosse de quem chamou; sem `upload_url`, ou com ela vazia ou sem formato de URL, saía `invalid_upload_url` depois de chamar o `onUploadPrepared`; e sem `expires_at` em data, um preparo guardado nunca vencia. Agora qualquer um desses casos sai como `BotoZapError` com `code: "malformed_response"` e `status: 0`, como o COMPATIBILITY.md promete para resposta fora do formato, sem PUT ao armazenamento, sem `complete` e sem chamar o `onUploadPrepared` (botozap#423). URL que não é https continua recusada com `invalid_upload_url`, sem PUT. A resposta da API não muda: ela sempre mandou os quatro campos.

## 0.32.0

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

## 0.31.0

### Minor Changes

- eb954c8: Avisos de casos no WhatsApp: `AiNoticeJob` ganha `meta_error_code`, o código da Meta quando ela recusou o aviso, na hora (`last_error: "meta_rejected"`) ou depois, pelo status da mensagem (`last_error: "meta_failed"`: a API agora fecha como `failed` o aviso que a Meta aceitou e não entregou). Um `pending` com `last_error` é um aviso adiado por recusa passageira, esperando a hora de tentar de novo.
- a909bdf: Regra da etapa: `ContactStage` ganha `on_reply_stage_id`, a etapa para onde o contato vai quando manda mensagem estando nela (`null` não move). `contactStages.update`, a ferramenta `update_contact_stage` e `botozap contact-stages update` aceitam o campo: outra etapa do mesmo Cliente, ou `null` para desligar. Reação, figurinha, só emoji ou só cortesia não movem o contato.

## 0.30.0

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

## 0.29.1

### Patch Changes

- a62782e: Casos abertos pela etapa "Avisar a equipe" de um follow-up têm a origem `followup`: `AiCaseSource` passa a incluí-la, na leitura do caso e no filtro `source` de `ai.cases.list`. O filtro de `ai_cases_list` no MCP fica como está, porque a definição anunciada ao ChatGPT é congelada (nova revisão da OpenAI); a origem aparece normalmente nos casos que ele devolve.

  O agente ganha `followup.return_template` (`{ template_id, variable_map }` ou `null`): o template aprovado que o retorno agendado por ele envia com a janela de 24h fechada, no SDK (`AiAgentConfig`) e nas ferramentas de agente do MCP.

## 0.29.0

### Minor Changes

- 750d80e: Editar e excluir template fora do painel: `templates.update(id, { components, category })` edita e reenvia à análise da Meta, e `templates.delete(id)` exclui na Meta e aqui (SDK); `update_template` ganha `components`/`category` e entra `delete_template` (MCP); `botozap templates update --components` e `botozap templates delete` (CLI).

## 0.28.0

### Minor Changes

- d33253b: Sincronizar templates com a Meta fora do painel: `templates.sync()` (SDK), a tool `sync_templates` (MCP) e `botozap templates sync` (CLI) chamam `POST /v1/templates/sync`, que traz o status real, importa os criados no WhatsApp Manager e tira os excluídos lá. `customer_id` limita a um Cliente.

## 0.27.0

### Minor Changes

- 4b22f9b: Mensagens que pararam de chegar com a autorização valendo: `phoneNumbers.resubscribeWebhooks(id)` (SDK), a tool `resubscribe_phone_number_webhooks` (MCP) e `botozap numbers resubscribe-webhooks <id>` (CLI) chamam `POST /v1/phone_numbers/{id}/webhook-subscription` e inscrevem o BotoZap de novo na Meta, sem refazer a conexão. A saúde do número (`phone_number_health`) passa a explicar `checks.webhook_subscription`.

## 0.26.0

### Minor Changes

- e131e97: Declaração do dono em follow-up de Marketing.

  - `AiFlowSettings.marketing_consent` (`required` | `declared`, só em
    `marketing`): com `declared`, quem publica declara que os contatos do fluxo
    autorizaram marketing. No envio, contato sem registro ganha `granted` com a
    origem nova `owner_declaration`; `revoked` sempre bloqueia. O MCP aceita o
    campo nas configurações do fluxo.
  - `ConsentOrigin` ganha `owner_declaration`, e as descrições do MCP e os READMEs
    citam a origem.

## 0.25.0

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

## 0.24.0

### Minor Changes

- c56cd71: **Quebra de compatibilidade:** o Node mínimo passa a ser o 22.12. O Node 20 saiu de suporte em abril de 2026 e deixa de ser testado. Quem ainda roda Node 20 deve atualizar o Node antes de instalar esta versão; as versões anteriores dos pacotes continuam funcionando no 20.19.

## 0.23.0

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

## 0.22.0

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

## 0.21.0

### Minor Changes

- 03f25cd: Entregas de webhook por canal: `webhookDeliveries.list` aceita
  `channel_account_id` (o uuid do canal, ou `none` para as entregas sem canal,
  como o teste), e cada entrega traz `channel_account_id`. CLI:
  `deliveries list --channel-account-id <id>` e a coluna HTTP volta a mostrar o
  código da resposta. MCP: `list_webhook_deliveries` aceita `channel_account_id`.

## 0.20.1

### Patch Changes

- bef36f5: CLI: `--idempotency-key` em `messages send` (inclusive `--input`/`--stdin`), `send-media`, `send-interactive`, `send-location` e `react`, enviado no header `Idempotency-Key`. SDK: o README orienta derivar a chave do evento e lista todos os métodos de envio que aceitam `idempotencyKey`.

## 0.20.0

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

## 0.19.0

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

## 0.18.0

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

## 0.17.0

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

## 0.16.1

### Patch Changes

- 55d0eee: Setup links: `language` passa a ser descrito como aceito por compatibilidade e
  ignorado. A página do link é sempre em português e o link novo volta com
  `language: null`; antes, SDK, CLI (`--language`) e MCP (`create_setup_link`)
  diziam que o valor escolhia o idioma da página. O parâmetro continua aceito.

## 0.16.0

### Minor Changes

- d51f908: Adiciona IA de comentários do Instagram (#740): configuração opt-in por Conta de canal, limite diário, prontidão e histórico paginado de decisões/envios.

  SDK: channelAccounts.getCommentAi, updateCommentAi e listCommentAiRuns, com tipos de configuração, histórico, custo de execução e evento de resposta. CLI: channel-accounts comment-ai get|set|runs, com --enabled, --agent e --daily-limit no set.

  MCP (catálogo completo): get_instagram_comment_ai, update_instagram_comment_ai e list_instagram_comment_ai_runs, com escopos agents:read/write, sem sandbox e anotações de efeito público. O perfil assistant permanece inalterado; PATCH via OAuth é exclusivo do painel.

## 0.15.0

### Minor Changes

- 45169ad: Webhooks por canal: `channel_account_ids` em create/update (ausente = todos no
  create e sem mudança no update; `null` volta a todos) e, na leitura,
  `channel_account_ids` e `channels_health` (saúde por canal, só dos canais em
  falha). CLI ganha `--channel-account-id` (repetível) e `--all-channels`, e mostra
  canais e saúde por canal em `webhooks get/list`. MCP aceita `channel_account_ids`
  em `create_webhook`/`update_webhook` e devolve os campos novos na saída
  estruturada.

## 0.14.0

### Minor Changes

- c75addc: Adiciona consulta, reassinatura e desconexão do Instagram e download binário do QR de Regras de mensagem no SDK, CLI e catálogo completo do MCP. Inclui ref_link, regras durante lives, condição de seguidor, perfil de seguidores nos contatos e filtros em contatos/conversas, preservando false, null e PATCH parcial. O MCP retorna link ig.me e imagem PNG; a desconexão é marcada como destrutiva. O catálogo assistant mantém sua composição, com os novos campos de contato expostos nas saídas de get_contact e list_contacts.

## 0.13.0

### Minor Changes

- 8d27c17: Busca de conhecimento híbrida: `AiKnowledgeHit` ganha `score` (fusão vetorial +
  textual), `vector_rank` e `text_rank`; `similarity` passa a ser `number | null`
  (nula quando o trecho veio só da busca por palavras).

## 0.12.0

### Minor Changes

- ab0ddbc: Add Instagram interactive button/card/gallery sends with human_agent and channel receipts, extended comment-rule fields and deletion, and messenger-profile read/update/delete/sync across SDK, CLI and MCP. Preserve WhatsApp interactive formats and partial PATCH semantics, and expose messenger-profile scopes and structured results.
- df51d96: Add Instagram comment-rule button and delivery fields, message-rule CRUD with trigger/action types and message-rules scopes, and comment-rule metrics by period across SDK, CLI and MCP. Preserve nullable fields and partial PATCH bodies, advertise typed MCP results, and support JSON input for comment and message rules in the CLI.

## 0.11.0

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

## 0.10.0

### Novidades

- Adiciona `customer_id` e `agent_paused` aos filtros de conversas e tipa `agent_paused_at`, para consultar atendimentos que aguardam intervenção humana.
- Adiciona `account_name` opcional à introspecção `boto.me.get()`, compatível com APIs que ainda não enviam esse campo.
- Tipa `pricing.source` em `AiCatalogModel`: `openrouter` identifica preço de referência do catálogo público; sem esse campo, o preço veio do próprio provedor.

## 0.9.0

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

## 0.8.0

### Minor Changes

- 505f0a6: **Breaking (types only):** remove `provision_phone_number` from `CreateSetupLinkParams` and `SetupLink`. Number provisioning is not offered: the option never had any effect and the API ignores it and stops returning it. Code that still passes it gets a TypeScript error; just drop the field. No runtime change.

  Document the setup link redirects as the API ships them: `success_redirect_url`/`failure_redirect_url` must be `https://`, without credentials and up to 2048 characters (otherwise `422 invalid_redirect_url`). After a final state the customer goes to the success URL with `setup_link_id` and `status=completed`, to the failure URL with `status=failed` when the link is exhausted, or with `status=cancelled` when they choose to go back on a retryable error (the link stays valid). The partner's query string is preserved and the link token is never sent. `theme_config` is documented as reserved (always `null`).

## 0.7.0

### Minor Changes

- 5ffc8f4: Cover the API additions of 2026-09-25:

  - `Contact.display_name` (the name the business gives the contact, 1–200 characters; `null` when unset) and `display_name` on `CreateContactParams`/`UpdateContactParams` (`null` or `""` clears it). It is independent from `profile_name`, which comes from the channel.
  - `phoneNumbers.update(id, { label })` is back: `PATCH /v1/phone_numbers/:id` now accepts the local `label` (up to 100 characters, no control characters; `null` or `""` clears). `PhoneNumber.label` is typed and `UpdatePhoneNumberParams` is exported.
  - New `usage.metaCosts({ customer_id?, from?, to? })` for `GET /v1/usage/meta-costs` (scope `customers:read`), fully typed as `MetaCostReport` (per-currency `totals`, `by_day`, `by_category` with `cost`, `estimated_cost` and `cost_source`; `unavailable`/`unavailable_reason`, `estimate` and `sync`). Missing Meta cost stays `null`, never `0`.
  - `Conversation` declares `entry_point` (`"ctwa" | "organic" | null`), `referral` (`ConversationReferral`: `source_id`, `source_url`, `headline`, `ctwa_clid`, `received_at`), `fep_expires_at` and `fep_reply_by`.

## 0.6.0

### Minor Changes

- 5e435ea: `Appointment.google_etag` and `Appointment.google_base_data` become optional and deprecated: they are internal Google Calendar sync data and the API stops sending them on 2026-10-26.

## 0.5.0

### Minor Changes

- eda9708: `AiAgent` gains `lifecycle`, `serving`, `serving_via` and `channel_account_id`, returned by `ai.agents.list` and `ai.agents.get`.
- 4127500: **Breaking:** remove WhatsApp Flows (`client.flows`, the `Flow`/`FlowVersion` types and the `CreateFlowParams`/`ListFlowsParams`/`FlowPhoneParams`/`CreateFlowVersionParams`/`SetFlowDataEndpointParams` exports). The API no longer serves `/v1/flows/*`; every call already failed with 404. AI follow-up flows (`ai.followupFlows`) are unaffected.

  Align three types with the API:

  - `CreateWebhookParams`/`UpdateWebhookParams` accept `customer_id` (limits deliveries to one Customer of the account; `null` on update removes the filter) and `Webhook` declares `customer_id`.
  - **Breaking (types only):** `broadcasts.addRecipients` takes `BroadcastRecipientInput[]` (`{ to_recipient, components? }`) instead of `unknown[]`; plain strings were always rejected per item by the API. `AddRecipientsResult.errors` is typed as `AddRecipientsError[]` (`{ index, to_recipient?, reason }`).
  - **Breaking (types only):** `BotoZapEvent.message_id` is `string | null` (the WhatsApp `wamid`, `null` outside WhatsApp) and the event declares `external_id` (channel message id: `wamid` on WhatsApp, `mid` on Instagram).

- 3b79628: `webhooks.update` accepts `secret` to rotate the signing secret (`PATCH /v1/webhooks/:id`).

## 0.4.1

### Patch Changes

- Fix types that diverged from the API, found by the core's SDK contract matrix: `ai.routers.activateMember` now takes `expected_agent_revision` (the typed call used to send `expected_revision` and always got 422; CLI/MCP were not affected); `JourneyConfig`/`Journey` accept `appointment_service_id` for appointment-triggered journeys; `StageRule.account_id` is optional because `radar.configureStageRule` does not return it; `ConversationNote` declares `author_agent_id` for notes written by an AI agent. No runtime change.

## 0.4.0

### Minor Changes

- Add complete shared saved replies, Inbox notes/reminders/operator state, CRM opportunities and demands, Radar stage criteria and appointment alerts, journey configuration and run control, appointment scheduling and Google Calendar operations, and complete BYOK AI agents with versioned configuration, provider credentials, knowledge, memory, skills, follow-up graphs, routing, cases, alerts, notices, reviewed proposals, executions and usage. Add contact stage/field discovery and complete assignment management in CLI/MCP. Preserve server CAS, pagination, idempotency and account identity boundaries. Previously published methods remain available. The unpublished legacy agents draft is replaced by /ai; no managed credits or paid agent slots. Include #498 agent parity: commercial proposals, eligibility gate with explicit open-to-all confirmation, inference ledger, operator promises, knowledge diagnostics/catalog sync/citations/coverage, memory reactivation, skill near-miss curation, notice diagnostics, provider catalog snapshots, case timeline, bulk alert resolution, promised returns, the unified follow-up queue, capability usage, the evolution panel, style adjustments and the additive execution security trail; granular BYOK purposes, extended agent configuration and 20 MiB direct document uploads. Contacts accept `tags` on create, `tags`/`add_tags`/`remove_tags` on update and return `tags` (up to 20 × 40 characters).

## 0.3.2

### Patch Changes

- 05e1c9f: Adiciona `headers.Authorization` aos Endpoints de webhook. O valor é aceito
  somente na escrita, nunca aparece nos resultados do SDK/MCP e é persistido no
  Vault pelo core BotoZap.

## 0.3.1

### Patch Changes

- Publica novamente o candidato agent-native validado em versões patch para
  promovê-lo diretamente ao canal `latest` do npm.

## 0.3.0

### Minor Changes

- 05733ec: Adiciona o stream durável `events.list` ao SDK e um resource MCP assinável por
  cursor. O servidor stdio anuncia subscriptions, envia
  `notifications/resources/updated` enquanto a assinatura está ativa e preserva
  as tools e o fallback de replay após reconexão.
- da01362: Adiciona `conversations.reply` ao SDK e a tool MCP
  `reply_to_conversation`, que resolvem Contato e Número pela Conversa e
  delegam ao endpoint canônico de mensagens, preservando janela, quota, billing
  e isolamento multi-tenant no servidor.
- 42c65ef: Adiciona envio tipado de image, video, audio e document pelo SDK e pela tool MCP `send_media_message`, com limites e campos específicos por tipo.

### Patch Changes

- de26959: Adiciona output schemas e structured content às tools centrais de Mensagens,
  Números e Templates, preservando o fallback textual e expondo erros estruturados.
  Sincroniza também o tipo `SendResult` do SDK com o campo aditivo `sent_to` da API.
- e923a96: Torna o push remoto resiliente a queda ou indisponibilidade inicial do event
  bus, sinais concorrentes, restart e clientes abandonados. Adiciona heartbeat de
  reconciliação por cursor, limites de sessão/assinatura, cleanup por cancelamento
  ou expiração e testes de carga e isolamento entre Conta e ambiente. Leituras de
  Eventos do SDK agora aceitam `AbortSignal`, permitindo cancelar I/O em voo.

## 0.2.0 (2026-08-13)

### Novidades

- **`media.get(id)`** — busca os metadados de uma mídia RECEBIDA pelo `media_id`
  da Cloud API (`GET /v1/media/:id`), incluindo `download_url` (URL assinada e
  efêmera, válida até `expires_at`). Novo tipo exportado: `MediaAsset`.
- **Erro distinguível em 2xx** — um corpo `{ error }` agora lança `BotoZapError`
  mesmo com status 2xx. Caso concreto: o 202 `media_not_ready` de `media.get`
  (mídia ainda sendo espelhada) vira um erro com `code: "media_not_ready"` e o
  segundo que falta em `err.headers["retry-after"]`, em vez de passar como
  sucesso malformado.

### Notas

- `GET /v1/media/:id/download` (302 para a mesma URL assinada) não ganha método
  dedicado de propósito: `download_url` já entrega a URL sem o hop de redirect.

## 0.1.0 (2026-07-15)

Primeira versão pública: `messages`, `customers`, `templates`, `broadcasts`,
`contacts`, `conversations`, `webhooks`, `phoneNumbers`, `flows`, `media.upload`,
`users`, `apiLogs`, `webhookDeliveries`; desempacote de `{ data }`, paginação por
cursor/offset e `BotoZapError` com headers da resposta.
