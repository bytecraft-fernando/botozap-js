# @botozap/cli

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

- Updated dependencies
  - @botozap/sdk@1.1.0

## 1.0.0

### Major Changes

- 5d92d2f: SDK, CLI e MCP na 1.0 (botozap#423). A partir da 1.0.0, vale para os três a [política de compatibilidade](https://github.com/bytecraft-fernando/botozap-js/blob/main/COMPATIBILITY.md): ela diz o que muda numa patch, o que muda numa minor e o que só muda numa 2.0. A maior parte das mudanças que quebram saiu antes, no SDK 0.33.0, na CLI 0.28.0 e no MCP 0.30.0. Quem já está nessas versões confere estes tipos do SDK antes de atualizar: `AiRouter.classifier.credential_id` e `CommentRule.dm_text` podem vir `null`, e a resposta de `ai.usage.saveBudget` tem tipo próprio. Quatro tipos fechados ganharam valor, e o código que cobre todos os casos deles precisa do novo: `ConsentChannel` (`email`), `JourneyConfig.trigger_kind` (`manual`), `AiOperation.scope` (`billing:read` e `billing:write`) e `AiResourceName` (`credit`). Quem gera tipos a partir do `outputSchema` do MCP também passa a receber `null` em `dm_text`. O que ajustar, desde essas ou de versões anteriores, está no [guia de migração](https://github.com/bytecraft-fernando/botozap-js/blob/main/docs/migracao-1.0.md).

### Minor Changes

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

- 9237c7a: Regra de comentário só com resposta pública e modo exatamente igual (botozap #2567), e IA de comentários no jeito do cliente (botozap #2569).

  SDK: `CommentRule.dm_text` passa a `string | null` (ajuste de tipos antes da 1.0.0, no [guia de migração](https://github.com/bytecraft-fernando/botozap-js/blob/main/docs/migracao-1.0.md)), e `CreateCommentRuleParams.dm_text` fica opcional quando a regra tem resposta pública. `match_mode` (`word` ou `exact`) na leitura, na criação e na edição. `InstagramCommentAi` e `UpdateCommentAiParams` ganham `reply_mode`, `instructions`, `reply_in_threads`, `ads_enabled` e `ads_instructions`; `daily_limit` vai de 1 a 2000.

  MCP: `create_comment_rule` aceita a regra sem `dm_text` e `match_mode`; `update_comment_rule` aceita `dm_text: null` e `match_mode`; a saída das regras aceita `dm_text: null` (antes, listar uma regra só pública quebrava na validação da saída). `update_instagram_comment_ai` aceita os campos novos e `daily_limit` até 2000, e a saída de `get_instagram_comment_ai` deixa de quebrar com teto acima de 200.

  CLI: `comment-rules create` aceita a regra sem `--dm-text` com resposta pública e `--match-mode`; `comment-rules update` aceita `--clear-dm-text` e `--match-mode`; `comment-ai set` aceita `--reply-mode`, `--instructions`, `--clear-instructions`, `--reply-in-threads`, `--ads-enabled`, `--ads-instructions`, `--clear-ads-instructions` e `--daily-limit` até 2000.

- 6d80e09: Importar planilha no CRM (`demands.import` e `opportunities.import`, `botozap demands import` e `botozap opportunities import`, ferramentas `import_demands` e `import_opportunities`): o botão Importar planilha de Oportunidades e demandas pela API (`POST /v1/{demands,opportunities}/import`). Cria ou atualiza até 500 registros numa chamada, cada um ligado ao contato do Cliente achado pelo telefone (só contatos do WhatsApp) ou pelo `contact_id`. Com `key_field`, a linha com o mesmo valor no mesmo contato atualiza o registro em vez de criar outro; `new_fields` cria como Texto os campos que faltam (pede também `contacts:write` e a chave de produção). Devolve `created`, `updated`, `records` e `refused`, uma linha por recusa com `line`, `code` e `message`, sem desfazer as outras.
- ba89c95: A cota de e-mails do Cliente e o pacote avulso (prévia; planos pagos). A campanha traz `quota`, com o que resta no mês (`available`), e `pause_reason` pode ser `quota`. Agendar ou continuar sem saldo responde 409 `email_quota_exceeded`.

  SDK: o recurso `emailPacks`, com `list`, `create`, `get`, `getPix` e `check`. CLI: `botozap email-packs list | create | get | pix | check`. MCP: `list_email_packs`, `create_email_pack`, `get_email_pack`, `get_email_pack_pix` e `check_email_pack`. Pedem chave de API com `billing:read` ou `billing:write`; não funcionam por OAuth nem no sandbox.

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

### Patch Changes

- 55b1d67: Arquivos achados pelo nome (botozap#2423): uma segunda biblioteca de arquivos do agente, de até 5.000 por cliente, que o agente procura pelo nome que o contato disse, como "lote 313". SDK: `ai.files.upload` aceita `lookup: true` (nome repetido volta 409 `file_name_taken`); `ai.files.list` aceita `lookup: true`, `q` (até 200 caracteres) e `limit` (1 a 50) para buscar como o agente acha, com o tipo `AiAgentFileLookupQuery` (exportado); `AiAgentFile` traz `lookup`; a configuração da versão aceita `file_lookup`. Sem `lookup`, a lista e o upload seguem como antes.

  MCP: `ai_files_upload` aceita `lookup`, `ai_files_list` aceita `lookup`, `q` e `limit`, e o rascunho do agente aceita `file_lookup`.

  CLI: `ai files upload` aceita `lookup` no JSON de entrada, e `ai files list` aceita `lookup`, `q` e `limit`.

- 5fd480a: Busca e diagnóstico do conhecimento reconhecem `422 insufficient_credit`
  (saldo disponível insuficiente) e `422 budget_exceeded` (a operação excederia
  o limite mensal do Cliente). Corrija o saldo ou o limite antes de repetir.
  Se a indexação falhar, aguarde as tentativas da fila e releia a fonte. Só
  reindexe se `status` continuar `failed` e `last_error` indicar a mesma recusa.
  Em `503 embedding_unavailable`, aguarde alguns minutos antes de repetir a busca.
- dd2dc92: As conversas de `conversations.list`, `get` e `update` no SDK e de `list_conversations`, `get_conversation` e `update_conversation` no catálogo completo do MCP trazem `agent_paused_reason`. O campo distingue resposta pelo app do WhatsApp Business ou pelo Instagram (`app_echo`), envio ou tentativa pelo painel ou pela API ou pausa manual (`panel`) e transferência da IA para a equipe (`handoff`). Sem pausa ou sem motivo gravado, vem `null`.

  A CLI mostra o motivo junto à data da pausa. O SDK, o MCP e a CLI com `-o json` preservam códigos novos da API. Trate-os como `null`, como faz a CLI na saída em texto.

- 02959e5: MCP: `create_journey` e `update_journey` ganham `appointment_service_id`, o serviço da Agenda que dispara a Régua. Antes, as duas descartavam o campo sem erro, e a Régua de um serviço editada por `update_journey` passava a valer para todos. Se você editou pelo MCP uma Régua ligada a um serviço, confira o `appointment_service_id` dela.

  MCP: `create_journey` e `update_journey` aceitam `template_variables` do `variable_map` com até 4.096 caracteres. A chave tinha o teto de 200 das origens, e por isso copiar o `variable_map` de `get_journey` falhava em template com muitas variáveis. As origens de cada posição continuam com até 200 caracteres. A descrição de `update_journey` explica o 422 de quando o template mudou na Meta, e a de `get_journey` explica `pause_reason`.

  SDK: a documentação de `Journey.pause_reason` cita `variable_unmapped` e `template_unsupported`.

  CLI: a ajuda de `numbers sync` e o README citam o link de setup como outro jeito de resolver `reconnect_required`.

  Política de compatibilidade: o domínio de e-mail do Cliente (os quatro métodos de `customers`, `botozap email-domain` e as quatro ferramentas do MCP) e o contato de e-mail (criação, leitura e o canal `email` nos consentimentos) estão em prévia, e o formato pode mudar numa minor da 1.x. No MCP remoto, a mudança chega direto. O README do MCP e a política também dizem que a entrada fora do `inputSchema` é recusada pelo protocolo, só em texto.

- e2b91ac: Sincronizar números: a resposta parcial diz quais conexões falharam (botozap#2173). SDK: `phoneNumbers.sync` traz `failures`, uma linha por conexão que não sincronizou, da mais antiga para a mais nova, vazia quando todas sincronizam; `failed` continua igual a `failures.length`. Cada item é um `PhoneNumberSyncFailure` (exportado) com `waba_connection_id` e `customer_id` (os mesmos de `phoneNumbers.list`), `code` e `message`, em português. O `code` é `reconnect_required` (reconecte os números daquela conexão em Configurações › Canais, ou mande ao Cliente um link de setup com `allowed_connection_types` só no modo da conexão, como faz o Reconectar do painel) ou `meta_error` (sincronize de novo depois), e aceita outro texto, para um código novo da API não quebrar a compilação. A recusa de quando nenhuma conexão sincroniza não mudou: 409 `reconnect_required` ou 502 `meta_error`.

  MCP: `sync_phone_numbers` passa `failures` adiante, que o esquema de saída declara, com o `code` aberto a valor novo. A descrição manda olhar `failures` e reconectar os números das conexões com `code` `reconnect_required`, ou mandar ao Cliente um link de setup no modo da conexão.

  CLI: `numbers sync` lista na saída em texto cada conexão que falhou, com o código e o motivo, e a ajuda cita `failures`, que o `-o json` já imprime.

- ab9b90f: Mensagem editada e apagada (botozap#2160, #2162 e #2165). SDK: `messages.get` traz `versions`, o que a mensagem dizia antes de cada edição, da mais antiga à mais nova; cada item é um `MessageVersion` (exportado) com `type`, `content`, `replaced_at` e `edited_by` (`contact` ou `team`). A lista vem vazia quando a mensagem nunca foi editada, e com `content.edited.count` maior que o tamanho dela, alguma versão não ficou guardada. A marca `content.edited` vale também no WhatsApp, não só no Instagram. O JSDoc de `Conversation.last_message` cita `revoked_at`, e o de `BotoZapEvent.type` cita `whatsapp.message.contact_edited` (o conteúdo novo em `data.edit.content` e o anterior em `data.edit.previous_content`, quando a BotoZap já tinha a mensagem) e `whatsapp.message.contact_revoked` (`data.message.revoked_at`, sem o conteúdo apagado).

  MCP: no catálogo completo, `get_message` passa `versions` adiante, e `get_conversation` e `list_conversations` passam `last_message.revoked_at`, que o esquema de saída descartava. A descrição de `get_message` explica `versions`. A definição do perfil `assistant` (app do ChatGPT) não muda.

  CLI: a ajuda de `messages get` cita `versions`, que o comando já imprime.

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

- 7316d4f: Consulte o saldo e o extrato do crédito de IA, inclusive o gasto por Cliente, com `agents:read`.
  As sete operações de `client.ai.credit`, `botozap ai credit` e `ai_credit_*` também permitem listar, gerar e consultar recargas por Pix e conferir o pagamento com chave live e escopo de cobrança. O MCP entrega o QR como imagem e o copia e cola em texto.

  Só se reaproveita uma recarga da mesma Conta e valor criada há menos de
  30 minutos e ainda em preparação, envio, pendente ou com resultado incerto.
  Após o pagamento, repetir pode gerar outra cobrança. Em 429, 502 ou queda de
  rede, consulte a recarga pelo ID, a lista de abertas ou o extrato antes de
  criar de novo.

- 6d80e09: Importar planilha no CRM (`demands.import` e `opportunities.import`, `botozap demands import` e `botozap opportunities import`, ferramentas `import_demands` e `import_opportunities`): o botão Importar planilha de Oportunidades e demandas pela API (`POST /v1/{demands,opportunities}/import`). Cria ou atualiza até 500 registros numa chamada, cada um ligado ao contato do Cliente achado pelo telefone (só contatos do WhatsApp) ou pelo `contact_id`. Com `key_field`, a linha com o mesmo valor no mesmo contato atualiza o registro em vez de criar outro; `new_fields` cria como Texto os campos que faltam (pede também `contacts:write` e a chave de produção). Devolve `created`, `updated`, `records` e `refused`, uma linha por recusa com `line`, `code` e `message`, sem desfazer as outras.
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

### Patch Changes

- 55b1d67: Arquivos achados pelo nome (botozap#2423): uma segunda biblioteca de arquivos do agente, de até 5.000 por cliente, que o agente procura pelo nome que o contato disse, como "lote 313". SDK: `ai.files.upload` aceita `lookup: true` (nome repetido volta 409 `file_name_taken`); `ai.files.list` aceita `lookup: true`, `q` (até 200 caracteres) e `limit` (1 a 50) para buscar como o agente acha, com o tipo `AiAgentFileLookupQuery` (exportado); `AiAgentFile` traz `lookup`; a configuração da versão aceita `file_lookup`. Sem `lookup`, a lista e o upload seguem como antes.

  MCP: `ai_files_upload` aceita `lookup`, `ai_files_list` aceita `lookup`, `q` e `limit`, e o rascunho do agente aceita `file_lookup`.

  CLI: `ai files upload` aceita `lookup` no JSON de entrada, e `ai files list` aceita `lookup`, `q` e `limit`.

- dd2dc92: As conversas de `conversations.list`, `get` e `update` no SDK e de `list_conversations`, `get_conversation` e `update_conversation` no catálogo completo do MCP trazem `agent_paused_reason`. O campo distingue resposta pelo app do WhatsApp Business ou pelo Instagram (`app_echo`), envio ou tentativa pelo painel ou pela API ou pausa manual (`panel`) e transferência da IA para a equipe (`handoff`). Sem pausa ou sem motivo gravado, vem `null`.

  A CLI mostra o motivo junto à data da pausa. O SDK, o MCP e a CLI com `-o json` preservam códigos novos da API. Trate-os como `null`, como faz a CLI na saída em texto.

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

### Patch Changes

- e2b91ac: Sincronizar números: a resposta parcial diz quais conexões falharam (botozap#2173). SDK: `phoneNumbers.sync` traz `failures`, uma linha por conexão que não sincronizou, da mais antiga para a mais nova, vazia quando todas sincronizam; `failed` continua igual a `failures.length`. Cada item é um `PhoneNumberSyncFailure` (exportado) com `waba_connection_id` e `customer_id` (os mesmos de `phoneNumbers.list`), `code` e `message`, em português. O `code` é `reconnect_required` (reconecte os números daquela conexão em Configurações › Canais, ou mande ao Cliente um link de setup com `allowed_connection_types` só no modo da conexão, como faz o Reconectar do painel) ou `meta_error` (sincronize de novo depois), e aceita outro texto, para um código novo da API não quebrar a compilação. A recusa de quando nenhuma conexão sincroniza não mudou: 409 `reconnect_required` ou 502 `meta_error`.

  MCP: `sync_phone_numbers` passa `failures` adiante, que o esquema de saída declara, com o `code` aberto a valor novo. A descrição manda olhar `failures` e reconectar os números das conexões com `code` `reconnect_required`, ou mandar ao Cliente um link de setup no modo da conexão.

  CLI: `numbers sync` lista na saída em texto cada conexão que falhou, com o código e o motivo, e a ajuda cita `failures`, que o `-o json` já imprime.

- ab9b90f: Mensagem editada e apagada (botozap#2160, #2162 e #2165). SDK: `messages.get` traz `versions`, o que a mensagem dizia antes de cada edição, da mais antiga à mais nova; cada item é um `MessageVersion` (exportado) com `type`, `content`, `replaced_at` e `edited_by` (`contact` ou `team`). A lista vem vazia quando a mensagem nunca foi editada, e com `content.edited.count` maior que o tamanho dela, alguma versão não ficou guardada. A marca `content.edited` vale também no WhatsApp, não só no Instagram. O JSDoc de `Conversation.last_message` cita `revoked_at`, e o de `BotoZapEvent.type` cita `whatsapp.message.contact_edited` (o conteúdo novo em `data.edit.content` e o anterior em `data.edit.previous_content`, quando a BotoZap já tinha a mensagem) e `whatsapp.message.contact_revoked` (`data.message.revoked_at`, sem o conteúdo apagado).

  MCP: no catálogo completo, `get_message` passa `versions` adiante, e `get_conversation` e `list_conversations` passam `last_message.revoked_at`, que o esquema de saída descartava. A descrição de `get_message` explica `versions`. A definição do perfil `assistant` (app do ChatGPT) não muda.

  CLI: a ajuda de `messages get` cita `versions`, que o comando já imprime.

- Updated dependencies [e2b91ac]
- Updated dependencies [5d92d2f]
- Updated dependencies [ab9b90f]
  - @botozap/sdk@1.0.0-rc.0

## 0.28.0

### Minor Changes

- f419520: Superfície da 1.0 (botozap#423, fase 2), ainda na `0.x`. Algumas mudanças quebram; o que fazer em cada uma está no [guia de migração](https://github.com/bytecraft-fernando/botozap-js/blob/main/docs/migracao-1.0.md#cli-botozapcli).

  - Todo comando que apaga, remove, cancela, revoga, desconecta ou limpa pede `--yes`, e o `ai routers archive` também: 28 comandos, entre eles o `ai voice remove`, novo nesta versão, contra 3 antes. Num terminal a CLI pergunta; fora dele, recusa sem chamar a API, com o código `confirmation_required` (antes, `error`). Resposta negativa e Ctrl+D na pergunta também recusam com esse código; antes, o Ctrl+D saía como `error` ou, com o stderr redirecionado, terminava com código 0.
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

- d6d5023: Sincronizar números (`phoneNumbers.sync`, `botozap numbers sync`, ferramenta `sync_phone_numbers`): o Sincronizar da tela de Canais pela API (`POST /v1/phone_numbers/sync`). Em cada conexão ativa (ou de um Cliente, com `customer_id`), traz da Meta o número exibido, o nome verificado e a qualidade, aplica o nome de exibição aprovado nos números que o BotoZap registrou (a coexistência fica de fora), tira o bloqueio de pagamento que a Meta já liberou e confere o token e a inscrição do app. Devolve `connections`, `synced`, `failed` e `updated`.

  Quando nenhuma conexão sincroniza, a resposta é 409 `reconnect_required` se todas falharam por acesso (sem autorização guardada, autorização recusada pela Meta, erro 190, ou conta do WhatsApp que ela não deixa mais o app ler ou não acha, erro 100/33 ou 404): reconecte o número em Configurações › Canais e sincronize de novo. Se alguma falhou por outro erro da Meta, a resposta é 502 `meta_error` (botozap#2075).

- 313a7bc: Voz das respostas (#2101): a chave da conta ElevenLabs do Cliente, base da resposta em áudio do agente. SDK: `ai.voice` (`get`, `saveKey`, `setModel`, `revalidate`, `remove`, `voices`), `AiVoiceSettings`, `AiVoice` e `AI_VOICE_MODELS`. MCP: `ai_voice_get`, `ai_voice_save_key`, `ai_voice_set_model`, `ai_voice_revalidate`, `ai_voice_remove` e `ai_voice_voices`. CLI: os comandos `ai voice`.

### Patch Changes

- 576f9c0: `webhooks create --active`, `webhooks update --active` e `contacts list --has-customer` recusam valor que não é `true` nem `false` (botozap#423). Antes, a CLI descartava esse valor sem avisar: o `webhooks update --active ture` sozinho mandava a atualização sem campo nenhum e voltava 422 `no_fields` da API, como se nenhum campo tivesse sido informado; com outra flag, como `--url`, saía com 0, aplicava o resto e não mudava o `active`; o `webhooks create` saía com 0 e criava o webhook com o padrão da API; e o `contacts list` saía com 0 e listava sem o filtro. Agora o valor fora da lista é uma recusa local, como nas outras flags booleanas da CLI: código 1, sem chamar a API, e, com `-o json`, `{ "error": { "code", "message", "status": 0 } }` no stderr. A ajuda mostra os valores aceitos dessas três flags. `true` e `false` continuam como antes.
- d3899aa: A saída de texto da CLI (tabelas, detalhes, linhas e a mensagem de erro) mostra os caracteres de controle como visíveis (botozap#423). O C0 e o DEL viram o símbolo do Unicode para o caractere, como `␛` para o ESC e `␊` para a quebra de linha, e o C1 vira `�`. Uma sequência de escape que viesse num campo aparece como texto, sem mudar o terminal. O TAB continua como está. Na tabela, quebra de linha e TAB continuam virando espaço, como antes. No detalhe, um valor com várias linhas continua nas linhas de baixo, recuado até a coluna dos valores. Acento, emoji e o resto do texto saem iguais.

  No `-o json`, o JSON do resultado, no stdout, e o do erro, no stderr, passam a escapar também o DEL e o C1, de `\u007f` a `\u009f`, como o C0 já saía escapado. O JSON continua válido, e o `JSON.parse` devolve o mesmo valor de antes.

- 58c0914: A CLI passa a pedir o `@botozap/sdk` pela faixa `^` da versão com que sai, e não mais pela versão exata: quem instala a CLI recebe as correções do SDK sem esperar uma versão nova dela (na 0.x, a faixa fica na minor do SDK: `^0.33.0` aceita da 0.33.0 até antes da 0.34.0) (botozap#423).
- 540d119: A ajuda mostra os valores aceitos das flags que a CLI já validava sozinha: `-o, --output` (`human`, `json`), `messages send-media --type`, `messages send-interactive --tag`, `messages list --sort`, `conversations mark-send --outcome`, `conversations request-consent --purpose`, `numbers history-import set --days`, `numbers qr create`/`get --format` e as flags `true`/`false` de `channel-accounts` (`--enabled`, `--live`, `--require-follow`, `--next-post`, `--active`). Nada muda no que cada flag aceita nem nos erros: valor fora da lista continua saindo com a mesma mensagem e, com `-o json`, no JSON de erro.
- dc7b491: Encerrar e reabrir conversa (`conversations.update`, `botozap conversations update`, ferramenta `update_conversation`): o texto passa a dizer o que a API faz. `status: "ended"` encerra a conversa como o botão Fechar do painel (preenche `closed_at`, tira da lista padrão da caixa de entrada, volta sozinha quando o contato escreve; 409 `conversation_changed` se o contato escreveu no mesmo instante) e `status: "active"` a reabre como o botão Reabrir. Nenhum dos dois mexe na janela de 24h da Meta. A ferramenta do MCP dizia que `ended` fechava a janela de 24h e que `active` não fazia nada.
- 4ae02c2: SDK: os campos de enum da resposta que tinham um valor só também aceitam valor novo, como os outros (botozap#423). `AiStyleAdjustment.adjustment` passa a `AiStyleAdjustmentId | (string & {})`, `ConsentRequestResult.type` a `"interactive" | (string & {})`, `AiCatalogModel.pricing.source` a `"openrouter" | (string & {})` e o `data.channel` de `InstagramCommentAiRepliedEvent` a `"instagram" | (string & {})`. A entrada de `ai.styleAdjustments.save` continua aceitando só `AiStyleAdjustmentId`. Guardar um desses campos numa variável do tipo literal, ou devolvê-lo ao `ai.styleAdjustments.save`, deixa de compilar: use o tipo do próprio campo (`AiStyleAdjustment["adjustment"]`) ou trate o valor novo antes.

  SDK e CLI: o README diz que a chave com espaço ou com vírgula (e o token vazio do provider de `accessToken`) sai como `invalid_credential` com `status` 401, sem chegar à API, e não com `status` 0.

- f6b58f8: Encerrar e reabrir conversa: a ajuda de `conversations update` chama os botões do painel pelos nomes que eles têm, Fechar e Reabrir.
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

## 0.27.0

### Minor Changes

- 960b22e: Cor de marca da página do link de setup: `theme_config` deixa de ser reservado. `customers.createSetupLink` e `customers.updateSetupLink` aceitam `theme_config: { primary_color: "#RRGGBB" }` (formato da Kapso; as outras chaves são aceitas e ignoradas; `null` no update volta às cores padrão), e o `SetupLink` devolve `theme_config` como `SetupLinkTheme | null`. No MCP, `create_setup_link` e `update_setup_link` ganham `theme_config`; na CLI, `setup-links create --primary-color` e `setup-links update --primary-color` ou `--clear-color`.

  Tipos: `SetupLink.theme_config` deixa de ser `unknown` e passa a `SetupLinkTheme | null`. Quem monta um `SetupLink` à mão (num mock, por exemplo) com outro valor precisa ajustar.

- 52fae66: Id da chamada nos logs da API: `request_id` (o mesmo `x-request-id` da resposta) no tipo `ApiLog` do SDK, na saída de `list_api_logs` do MCP e na coluna "ID DA CHAMADA" de `botozap logs list`.
- 0443c46: Avisos da Meta contados por hora (`GET /v1/api_logs/meta_hourly`): `apiLogs.metaHourly` no SDK, a ferramenta `list_meta_webhook_hourly` no MCP e `botozap logs meta` na CLI. Cada item é uma hora, com o total recebido, os que o BotoZap não conseguiu processar e a conta de cada número ou conta do Instagram.

### Patch Changes

- 16ae51b: "Digitando…" (`conversations.typing`, `botozap conversations typing`, ferramenta `conversation_typing`): o texto avisa que, enquanto a integração chama, o agente de IA da conversa espera em vez de responder por cima (até uns 45 s depois da última chamada, no máximo 5 minutos).
- Updated dependencies [e550899]
- Updated dependencies [960b22e]
- Updated dependencies [16ae51b]
- Updated dependencies [55ab75b]
- Updated dependencies [52fae66]
- Updated dependencies [0443c46]
- Updated dependencies [c0c689d]
  - @botozap/sdk@0.32.0

## 0.26.0

### Minor Changes

- a909bdf: Regra da etapa: `ContactStage` ganha `on_reply_stage_id`, a etapa para onde o contato vai quando manda mensagem estando nela (`null` não move). `contactStages.update`, a ferramenta `update_contact_stage` e `botozap contact-stages update` aceitam o campo: outra etapa do mesmo Cliente, ou `null` para desligar. Reação, figurinha, só emoji ou só cortesia não movem o contato.

### Patch Changes

- Updated dependencies [eb954c8]
- Updated dependencies [a909bdf]
  - @botozap/sdk@0.31.0

## 0.25.0

### Minor Changes

- c72e511: Arquivos do agente (#1447): fotos, vídeos e PDFs que o agente de IA manda na conversa. SDK: `ai.files` (`list`, `get` com `usages` e `preview_url`, `update`, `remove` e `upload` pelo upload direto com `kind: "file"`), `AiAgentFile` e `file_id` no `messages.sendMedia` no lugar do `link`. MCP: `ai_files_list`, `ai_files_get`, `ai_files_update`, `ai_files_remove`, `kind: "file"` (com `description` e `caption`) no `ai_uploads_prepare` e `file_id` no `send_media_message`. CLI: os comandos `ai files`.

  Tipos: `link` passa a ser opcional em `SendImageParams`, `SendVideoParams` e `SendDocumentParams` (um dos dois, `link` ou `file_id`; o SDK recusa os dois ou nenhum); código que lia `params.link` como `string` precisa tratar o `undefined`. `AiToolId` ganha `conversations.attach_files`, e `AiAgentConfig`, `file_ids`. MCP: `ai_files_upload` (conteúdo em `file_base64`) e os arquivos na configuração de `ai_agents_create`/`ai_agents_save_draft`. CLI: `ai files upload` (`file_path`) e `messages send-media --file-id`.

- 05fa855: Envios sem confirmação da Meta, como o aviso na conversa no painel: `conversations.listPendingSends(id)` lista os envios manuais do WhatsApp (API ou painel) que a Meta não confirmou em cerca de 5 minutos, e `conversations.markPendingSend(id, sendId, "sent" | "not_sent")` diz se o envio chegou ao contato (`sent` põe a mensagem no histórico sem o id da Meta; `not_sent` libera para enviar de novo; nada é reenviado) (SDK). Entram `list_pending_sends` e `mark_pending_send`, só no catálogo completo (MCP). `botozap conversations pending-sends <id>` e `botozap conversations mark-send <id> <sendId> --outcome sent|not_sent` (CLI).

### Patch Changes

- Updated dependencies [c72e511]
- Updated dependencies [e4d6580]
- Updated dependencies [05fa855]
- Updated dependencies [1270acc]
- Updated dependencies [42e3e8b]
- Updated dependencies [1bfb57a]
- Updated dependencies [fc41276]
  - @botozap/sdk@0.30.0

## 0.24.1

### Patch Changes

- Updated dependencies [a62782e]
  - @botozap/sdk@0.29.1

## 0.24.0

### Minor Changes

- 750d80e: Editar e excluir template fora do painel: `templates.update(id, { components, category })` edita e reenvia à análise da Meta, e `templates.delete(id)` exclui na Meta e aqui (SDK); `update_template` ganha `components`/`category` e entra `delete_template` (MCP); `botozap templates update --components` e `botozap templates delete` (CLI).

### Patch Changes

- Updated dependencies [750d80e]
  - @botozap/sdk@0.29.0

## 0.23.0

### Minor Changes

- d33253b: Sincronizar templates com a Meta fora do painel: `templates.sync()` (SDK), a tool `sync_templates` (MCP) e `botozap templates sync` (CLI) chamam `POST /v1/templates/sync`, que traz o status real, importa os criados no WhatsApp Manager e tira os excluídos lá. `customer_id` limita a um Cliente.

### Patch Changes

- Updated dependencies [d33253b]
  - @botozap/sdk@0.28.0

## 0.22.0

### Minor Changes

- 4b22f9b: Mensagens que pararam de chegar com a autorização valendo: `phoneNumbers.resubscribeWebhooks(id)` (SDK), a tool `resubscribe_phone_number_webhooks` (MCP) e `botozap numbers resubscribe-webhooks <id>` (CLI) chamam `POST /v1/phone_numbers/{id}/webhook-subscription` e inscrevem o BotoZap de novo na Meta, sem refazer a conexão. A saúde do número (`phone_number_health`) passa a explicar `checks.webhook_subscription`.

### Patch Changes

- Updated dependencies [4b22f9b]
  - @botozap/sdk@0.27.0

## 0.21.1

### Patch Changes

- Updated dependencies [e131e97]
  - @botozap/sdk@0.26.0

## 0.21.0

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

## 0.20.0

### Minor Changes

- c56cd71: **Quebra de compatibilidade:** o Node mínimo passa a ser o 22.12. O Node 20 saiu de suporte em abril de 2026 e deixa de ser testado. Quem ainda roda Node 20 deve atualizar o Node antes de instalar esta versão; as versões anteriores dos pacotes continuam funcionando no 20.19.

### Patch Changes

- f6c6014: `BOTOZAP_CONFIG_DIR` define o diretório do `config.json` (padrão `~/.botozap/cli/`). Os testes da CLI usam um diretório temporário e não tocam mais o config real.
- Updated dependencies [c56cd71]
  - @botozap/sdk@0.24.0

## 0.19.0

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

## 0.18.0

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

- Updated dependencies [8eba0bc]
  - @botozap/sdk@0.22.0

## 0.17.0

### Minor Changes

- 03f25cd: Entregas de webhook por canal: `webhookDeliveries.list` aceita
  `channel_account_id` (o uuid do canal, ou `none` para as entregas sem canal,
  como o teste), e cada entrega traz `channel_account_id`. CLI:
  `deliveries list --channel-account-id <id>` e a coluna HTTP volta a mostrar o
  código da resposta. MCP: `list_webhook_deliveries` aceita `channel_account_id`.

### Patch Changes

- Updated dependencies [03f25cd]
  - @botozap/sdk@0.21.0

## 0.16.0

### Minor Changes

- bef36f5: CLI: `--idempotency-key` em `messages send` (inclusive `--input`/`--stdin`), `send-media`, `send-interactive`, `send-location` e `react`, enviado no header `Idempotency-Key`. SDK: o README orienta derivar a chave do evento e lista todos os métodos de envio que aceitam `idempotencyKey`.

### Patch Changes

- Updated dependencies [bef36f5]
  - @botozap/sdk@0.20.1

## 0.15.0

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

## 0.14.0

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

## 0.13.0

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

## 0.12.0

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

- Updated dependencies [ed98a15]
  - @botozap/sdk@0.17.0

## 0.11.1

### Patch Changes

- ed42fd4: Remove a comparação com a Kapso da descrição da CLI (`--help`) e do README.
- 55d0eee: Setup links: `language` passa a ser descrito como aceito por compatibilidade e
  ignorado. A página do link é sempre em português e o link novo volta com
  `language: null`; antes, SDK, CLI (`--language`) e MCP (`create_setup_link`)
  diziam que o valor escolhia o idioma da página. O parâmetro continua aceito.
- Updated dependencies [55d0eee]
  - @botozap/sdk@0.16.1

## 0.11.0

### Minor Changes

- d51f908: Adiciona IA de comentários do Instagram (#740): configuração opt-in por Conta de canal, limite diário, prontidão e histórico paginado de decisões/envios.

  SDK: channelAccounts.getCommentAi, updateCommentAi e listCommentAiRuns, com tipos de configuração, histórico, custo de execução e evento de resposta. CLI: channel-accounts comment-ai get|set|runs, com --enabled, --agent e --daily-limit no set.

  MCP (catálogo completo): get_instagram_comment_ai, update_instagram_comment_ai e list_instagram_comment_ai_runs, com escopos agents:read/write, sem sandbox e anotações de efeito público. O perfil assistant permanece inalterado; PATCH via OAuth é exclusivo do painel.

### Patch Changes

- Updated dependencies [d51f908]
  - @botozap/sdk@0.16.0

## 0.10.0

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

## 0.9.0

### Minor Changes

- c75addc: Adiciona consulta, reassinatura e desconexão do Instagram e download binário do QR de Regras de mensagem no SDK, CLI e catálogo completo do MCP. Inclui ref_link, regras durante lives, condição de seguidor, perfil de seguidores nos contatos e filtros em contatos/conversas, preservando false, null e PATCH parcial. O MCP retorna link ig.me e imagem PNG; a desconexão é marcada como destrutiva. O catálogo assistant mantém sua composição, com os novos campos de contato expostos nas saídas de get_contact e list_contacts.

### Patch Changes

- Updated dependencies [c75addc]
  - @botozap/sdk@0.14.0

## 0.8.1

### Patch Changes

- Updated dependencies [8d27c17]
  - @botozap/sdk@0.13.0

## 0.8.0

### Minor Changes

- ab0ddbc: Add Instagram interactive button/card/gallery sends with human_agent and channel receipts, extended comment-rule fields and deletion, and messenger-profile read/update/delete/sync across SDK, CLI and MCP. Preserve WhatsApp interactive formats and partial PATCH semantics, and expose messenger-profile scopes and structured results.
- df51d96: Add Instagram comment-rule button and delivery fields, message-rule CRUD with trigger/action types and message-rules scopes, and comment-rule metrics by period across SDK, CLI and MCP. Preserve nullable fields and partial PATCH bodies, advertise typed MCP results, and support JSON input for comment and message rules in the CLI.

### Patch Changes

- Updated dependencies [ab0ddbc]
- Updated dependencies [df51d96]
  - @botozap/sdk@0.12.0

## 0.7.0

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

## 0.6.1

### Correções

- Atualiza a dependência interna para `@botozap/sdk@0.10.0`. O especificador `workspace:*` vira versão exata no tarball, por isso a CLI recebe patch para distribuir a dependência atualizada. Sem mudanças de comandos.

## 0.6.0

### Minor Changes

- Cover the API additions of 2026-09-29:

  - SDK: `messages.sendInteractive` (button/list/cta_url in Cloud API shape, typed as `InteractivePayload`), `messages.sendLocation` and `messages.sendReaction` (target is the internal UUID or wamid of a received message; `emoji: ""` removes it; `SendResult.reaction` echoes target and action). `messages.list({ sort: "created_at" | "event_at" })`; `Message.source` (`MessageSource`), `created_at`, `event_at` and `Conversation.last_message`. `WEBHOOK_CATEGORIES` with the opt-in `app_messages` category; `WebhookDeliveryStatus` gains `limited`. `ai.providers.get()` types `providers` as `AiProviderInfo` with `accepts_new_credentials`; `AI_CREDENTIAL_PROVIDERS` (openai, anthropic). `BotoZapErrorCode`, `PLAN_ERROR_CODES` and `isPlanError` for `plan_restricted`, `free_form_limit_reached` and `free_number_cap`.
  - CLI: `messages send-interactive`, `messages send-location`, `messages react` (`--remove`), `messages list --sort` and an ORIGEM column; help for `app_messages` and `limited`.
  - MCP: `send_message` accepts `interactive`, `location` and `reaction`; `list_messages` accepts `sort`; `send_message` output includes `reaction`; delivery status `limited`; webhook tools document `app_messages`.

### Patch Changes

- Updated dependencies
- Updated dependencies [ca116b8]
- Updated dependencies [ef10a36]
- Updated dependencies [bc67b0c]
- Updated dependencies [9453f19]
  - @botozap/sdk@0.9.0

## 0.5.0

### Minor Changes

- 505f0a6: `setup-links create` accepts `--connection-types`, `--language`, `--success-redirect-url` and `--failure-redirect-url` (it used to send an empty body), and its help explains the redirects: `status=completed` on success, `status=failed` when the link is exhausted, `status=cancelled` when the customer goes back on a retryable error (the link stays valid), always with `setup_link_id`; URLs must be `https`, without credentials, up to 2048 characters. There is no number provisioning option.

### Patch Changes

- Updated dependencies [505f0a6]
  - @botozap/sdk@0.8.0

## 0.4.0

### Minor Changes

- 5ffc8f4: `contacts create`/`contacts update` accept `--display-name`, and `contacts update --clear-display-name` removes it. New `numbers update <id> --label <name>` (or `--clear-label`) and `usage meta-costs [--customer-id] [--from] [--to]`, which prints missing Meta cost as "indisponível", never 0. `numbers list` shows the label and the connection status (the status column used to read a field the API does not return), and `conversations list` shows contact, origin (`entry_point`) and last message time.

### Patch Changes

- Updated dependencies [5ffc8f4]
  - @botozap/sdk@0.7.0

## 0.3.1

### Patch Changes

- Updated dependencies [5e435ea]
  - @botozap/sdk@0.6.0

## 0.3.0

### Minor Changes

- 4127500: `webhooks create` and `webhooks update` accept `--customer-id <uuid>` to limit deliveries to one Customer of the account; `webhooks update --clear-customer` removes the filter. The README no longer mentions WhatsApp Flows, which the API removed.

### Patch Changes

- Updated dependencies [eda9708]
- Updated dependencies [4127500]
- Updated dependencies [3b79628]
  - @botozap/sdk@0.5.0

## 0.2.0

### Minor Changes

- Add complete shared saved replies, Inbox notes/reminders/operator state, CRM opportunities and demands, Radar stage criteria and appointment alerts, journey configuration and run control, appointment scheduling and Google Calendar operations, and complete BYOK AI agents with versioned configuration, provider credentials, knowledge, memory, skills, follow-up graphs, routing, cases, alerts, notices, reviewed proposals, executions and usage. Add contact stage/field discovery and complete assignment management in CLI/MCP. Preserve server CAS, pagination, idempotency and account identity boundaries. Previously published methods remain available. The unpublished legacy agents draft is replaced by /ai; no managed credits or paid agent slots. Include #498 agent parity: commercial proposals, eligibility gate with explicit open-to-all confirmation, inference ledger, operator promises, knowledge diagnostics/catalog sync/citations/coverage, memory reactivation, skill near-miss curation, notice diagnostics, provider catalog snapshots, case timeline, bulk alert resolution, promised returns, the unified follow-up queue, capability usage, the evolution panel, style adjustments and the additive execution security trail; granular BYOK purposes, extended agent configuration and 20 MiB direct document uploads. Contacts accept `tags` on create, `tags`/`add_tags`/`remove_tags` on update and return `tags` (up to 20 × 40 characters).

### Patch Changes

- Updated dependencies
  - @botozap/sdk@0.4.0

## 0.1.4

### Patch Changes

- Publica tarballs com a dependência do SDK resolvida para uma versão do registro,
  sem expor o protocolo interno `workspace:*` aos consumidores do npm.

## 0.1.3

### Patch Changes

- Updated dependencies [05e1c9f]
  - @botozap/sdk@0.3.2

## 0.1.2

### Patch Changes

- Publica novamente o candidato agent-native validado em versões patch para
  promovê-lo diretamente ao canal `latest` do npm.
- Updated dependencies
  - @botozap/sdk@0.3.1

## 0.1.1

### Patch Changes

- Updated dependencies [05733ec]
- Updated dependencies [de26959]
- Updated dependencies [e923a96]
- Updated dependencies [da01362]
- Updated dependencies [42c65ef]
  - @botozap/sdk@0.3.0
