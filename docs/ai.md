# IA no SDK, na CLI e no MCP

Este guia acompanha a API `/api/v1/ai`. A Conta pode usar credenciais próprias
do Cliente (BYOK) ou estar marcada para usar crédito de IA em reais. A API identifica a
Conta pela chave. Consulte o saldo em `client.ai.credit.get()`. As estimativas de
`ai.usage` e os limites locais são separados desse saldo. Os exemplos de roteamento
e de teto abaixo usam IDs fictícios.

SDK: `client.ai.<módulo>.<método>({customer_id, ...})`. CLI:
`botozap ai <módulo-em-kebab-case> <método-em-kebab-case> --input-file dados.json`.
MCP: `ai_<módulo_em_snake_case>_<método_em_snake_case>`. Todos os IDs de caminho
são campos do objeto de entrada. O SDK codifica cada segmento antes de enviar.

As operações usam `agents:read` ou `agents:write`, exceto as recargas, que usam
`billing:read` ou `billing:write`. A API recusa chaves de sandbox. O `customer_id` deve pertencer à Conta da chave. Nunca
inclua `account_id`, `actor_id` ou tokens de canal. Aprovar ações, memória ou
propostas usa a identidade da chave autenticada, cujo criador deve continuar
owner/admin da Conta; a API confirma isso novamente na transação.

## Crédito de IA

O saldo é da Conta. Com `agents:read`, uma chave live ou OAuth de membro pode
ler o saldo e o extrato, inclusive o gasto por Cliente. Na chave própria do
provedor, `enabled` vem falso e `state` vale `own`. A carteira `wallet` mostra
o saldo guardado ou vem nula. Nesse caso `month`, `estimate` e `exchange` vêm
nulos e as listas `packs` e `prices` vêm vazias.

| SDK em `client.ai.credit` | CLI em `botozap ai credit` | MCP no catálogo completo | Escopo |
| --- | --- | --- | --- |
| `get()` | `get` | `ai_credit_get` | `agents:read` |
| `entries(filtros)` | `entries` | `ai_credit_entries` | `agents:read` |
| `listTopups()` | `list-topups` | `ai_credit_list_topups` | `billing:read` |
| `createTopup(pedido)` | `create-topup` | `ai_credit_create_topup` | `billing:write` |
| `getTopup({ id })` | `get-topup` | `ai_credit_get_topup` | `billing:read` |
| `getTopupPix({ id })` | `get-topup-pix` | `ai_credit_get_topup_pix` | `billing:read` |
| `checkTopup({ id })` | `check-topup` | `ai_credit_check_topup` | `billing:write` |

O extrato aceita `month` de `2000-01` a `2999-12` (padrão do mês atual em Brasília),
`type` como `in`, `out` ou `all` (padrão) e `customer_id` opcional, um UUID da
Conta. Se `truncated` for verdadeiro, só vieram as 500 linhas mais recentes.
Uma falha de leitura (`503 unavailable`) deixa o saldo ou o extrato desconhecido.

```ts
const credit = client.ai.credit;
const saldo = await credit.get();
const saidas = await credit.entries({ month: "2026-01", type: "out" });
const abertos = await credit.listTopups();
```

As cinco operações de recarga exigem chave live. A API recusa sandbox com
`403 sandbox_forbidden`. No OAuth, verifica primeiro o escopo de cobrança.
Se faltar `billing:read` ou `billing:write`, conforme a operação, responde
`403 forbidden_scope`. Mesmo com o escopo, a política de acesso recusa a
ação com `403 forbidden_oauth_action`.

Para esperar o pagamento, use `getTopup`, que funciona em qualquer plano e traz `balance_brl`
nulo até a confirmação. As outras quatro operações exigem IA no plano
(`403 plan_restricted`). Um ID de outra Conta recebe `404 not_found`.

**Pedir o Pix gera uma cobrança sem movimentar dinheiro.** A Conta precisa estar
no crédito de IA (`409 credit_not_enabled` na chave própria). Escolha `pack`
como texto, `"20"`, `"50"` ou `"100"`. Se já houver cadastro no Asaas, use
apenas o pacote. O exemplo abaixo gera o Pix de R$ 50 quando executado.

```ts
const recarga = await client.ai.credit.createTopup({ pack: "50" });
const copiaECola = recarga.pix?.payload;
const estado = await client.ai.credit.getTopup({ id: recarga.id });
```

Só na primeira cobrança, informe também `cpf_cnpj` (até 32 caracteres) e
`email` (até 254) de quem paga para o cadastro no Asaas. Os formatos só são
conferidos nessa etapa (`422 invalid_document` ou `invalid_email`). Não registre
esses dados em logs. Proteja os arquivos de entrada da CLI e o Pix recebido.

**Repetir o pedido pode gerar outra cobrança**, mesmo em poucos minutos.
A API só reaproveita uma recarga da mesma Conta e valor criada há menos de
30 minutos, ainda em preparação (`preparing`), envio (`submitting`), pendente
(`pending`) ou com resultado incerto (`uncertain`). Esses estados são internos.
Se a recarga já consta como paga, o próximo pedido pode criar outro Pix. Se
o Asaas já recebeu o pagamento e a API ainda encontrou a recarga aberta, o
pedido pode voltar com `pix: null`.

A lista traz apenas os Pix ainda pagáveis, do mais novo ao mais antigo. `getTopupPix`
mostra o código de novo enquanto aberto. O MCP entrega `pix.payload` no texto
e no JSON estruturado e o QR em um bloco de imagem PNG. O SDK e a CLI com
`-o json` trazem o PNG em base64 em `pix.encoded_image`. `checkTopup` consulta o
Asaas e credita o Pix recebido. O SDK usa o ID no caminho e envia o POST sem corpo.

Cada Conta pode pedir até cinco recargas em dez minutos. Mostrar o código de
novo e conferir o pagamento dividem outro limite de cinco consultas em dez
minutos. O SDK faz uma tentativa por chamada. Em `429 rate_limited`, respeite
os segundos de `erro.headers?.["retry-after"]`. A espera não reinicia os 30
minutos. Em `502 provider_error`, o Pix pode já ter sido criado. Se houver
dúvida após um 429, um 502 ou uma queda de rede, consulte a recarga pelo ID
com `getTopup`, a lista de abertas com `listTopups` ou o extrato com `entries`
antes de criar de novo. A ausência na lista de abertas também pode significar
que a recarga foi paga.

## Criar, conferir e publicar um agente

```ts
import { BotoZap } from '@botozap/sdk';
const bz = new BotoZap({ apiKey: process.env.BOTOZAP_API_KEY! });
const credential = await bz.ai.credentials.create({
  customer_id: customerId, provider: 'openai', label: 'Atendimento',
  key: process.env.MY_OPENAI_KEY!,
});
const draft = await bz.ai.agents.create({
  customer_id: customerId, name: 'Recepção',
  config: {
    system_prompt: 'Atenda com base nas informações verificadas do negócio.',
    provider: 'openai', model: 'gpt-4.1-mini', credential_id: credential.id,
    channel_account_id: channelId, tool_ids: ['knowledge.search'],
    knowledge_source_ids: [sourceId],
  },
});
const attempt = crypto.randomUUID(); // persista antes da chamada
const preview = await bz.ai.agents.preview({
  customer_id: customerId, id: draft.agent_id, version_id: draft.version_id,
  operation_key: attempt, messages: [{role: 'user', content: 'Como funciona?'}],
});
// Confira resposta e tool_trace. Preview simula efeitos, sem enviar ao WhatsApp.
await bz.ai.agents.publish({
  customer_id: customerId, id: draft.agent_id,
  version_id: draft.version_id, expected_revision: draft.revision,
});
// A operação usa outra revisão: releia o agente antes de ativar.
const current = await bz.ai.agents.get({customer_id: customerId, id: draft.agent_id});
await bz.ai.agents.operation({
  customer_id: customerId, id: draft.agent_id,
  expected_revision: current.agent.operation_revision, mode: 'assisted', paused: false,
});
```

Publicação fixa uma versão. Modo assistido exige revisão explícita de cada plano;
`executions.decide` aprova exatamente o conteúdo registrado e pode enviar a resposta.
O operador é uma execução separada que executa ações sem enviar mensagem.
O runtime exige a confirmação literal `CONFIRMAR XXXXXXXX` do compromisso proposto;
a integração não deve produzir essa confirmação em nome do contato.

`proposals.decide` com `apply` em playbook **publica nova versão atomicamente**,
validando a versão base e ausência de rascunho concorrente. Revise texto/evidência
antes da decisão. Propostas de memória inserem entrada aprovada na memória.

## Credenciais e seleção de modelos

Os provedores do catálogo são Anthropic e OpenAI (os antigos Google, OpenRouter, DeepSeek e xAI foram descontinuados).
`credentials` permite criar, consultar, renomear, rotacionar mantendo ID,
revalidar, inativar e excluir quando não estiver em uso. As respostas contêm apenas
metadados, últimos quatro caracteres e estado de validação; nunca a chave.

O catálogo de provedores tem só `openai` e `anthropic` (`AI_CREDENTIAL_PROVIDERS`).
Com um provedor descontinuado, a API responde `422 provider_not_enabled` ao criar
uma credencial, salvar um vínculo ou salvar o rascunho de um agente. Em
`routers.create` e `routers.update`, enviar esse provedor em `classifier` resulta
em `422 invalid`. O MCP recusa o provedor fora do catálogo antes de chamar a API.
`providers.get` lista só os dois provedores ativos. Credenciais, vínculos e agentes
antigos podem continuar guardados, desativados, com o provedor descontinuado.
As rotas de confirmação de uso de dados por credencial (`/ai/credentials/:id/data-use`)
foram removidas e respondem `410 gone`.

`providers.models` lista modelos obtidos para uma credencial e capacidades do
adapter. `providers.saveBinding` aceita as finalidades de `AI_CONFIGURABLE_PURPOSES`:
`default`, `followup`, `proposal`, `transcription`, `embedding` e as finalidades
granulares `guard`, `evaluator`, `classification`, `compaction`, `case_chat`,
`learning_judge`, `learning_distiller`, `vision` e `commercial_proposal`. Sem
vínculo próprio, as granulares herdam o padrão do Cliente (judge/distiller passam
antes por `proposal`). `agent_turn` e `agent_operator` são configurados na
versão do agente; `router`, no roteador. Fallback exige outra credencial própria
explícita. Não há fallback para uma chave de plataforma.

## Roteador na Conta no crédito

Na Conta marcada no crédito, o classificador roda com a chave da plataforma.
Em `config`, use uma destas opções ao criar ou atualizar o roteador.

| `classifier` | Efeito |
| --- | --- |
| Campo ausente | Cria sem credencial própria. Na atualização, mantém o classificador se o provedor ainda estiver no catálogo. Se foi descontinuado, a API trata a omissão como `null` e limpa modelo e credencial. |
| `null` | Limpa modelo e credencial. |
| `{"provider":"openai","model":"","credential_id":null}` | Equivale a `null`. Também aceita `credential_id: ""`. |
| `{"provider":"openai","model":"gpt-4.1-mini","credential_id":"44444444-4444-4444-8444-444444444444"}` | Grava o classificador completo. |

Na Conta sem a marca, a API exige o classificador completo, inclusive na atualização.
Um classificador incompleto fora das formas acima recebe `422 invalid`.
Na leitura, `classifier` é sempre um objeto. Sem credencial própria, ele traz
`model: ""` e `credential_id: null`.

Salve este exemplo como `roteador.json` para a CLI ou passe o objeto como
argumentos de `ai_routers_create` no MCP.

```json
{
  "customer_id": "11111111-1111-4111-8111-111111111111",
  "config": {
    "name": "Entrada",
    "channel_account_id": "22222222-2222-4222-8222-222222222222",
    "members": [{
      "agent_id": "33333333-3333-4333-8333-333333333333",
      "intent_name": "vendas",
      "intent_description": "Quer comprar"
    }]
  }
}
```

No SDK, use o mesmo objeto como `entrada`. Para atualizar, inclua o `id` do
roteador e a revisão recebida como string. A edição de um roteador ativo vale na hora.

```ts
const criado = await bz.ai.routers.create(entrada);
const roteador = await bz.ai.routers.get({ customer_id: entrada.customer_id, id: criado.id });
await bz.ai.routers.update({
  ...entrada, id: roteador.id, expected_revision: roteador.revision,
  config: { ...entrada.config, name: "Recepção" },
});
```

Na CLI, use `botozap ai routers create --input-file roteador.json -o json`.
Para alterar, acrescente `id` e `expected_revision` ao JSON e use `ai routers update`
ou a ferramenta `ai_routers_update`. Para consultar, passe `customer_id` e `id`
a `ai routers get` ou `ai_routers_get`.

## Teto mensal de IA por Cliente

Só a Conta no crédito aceita `monthly_limit_brl`. O valor em reais deve ser
positivo, com até duas casas decimais e no máximo 1.000.000.000. Omitir o campo
mantém o limite em reais. Enviar `null` remove esse limite. Fora do crédito,
enviar o campo, mesmo com `null`, resulta em `422 invalid`.

A API exige ao menos um valor em `warn` ou `block`. Se houver os dois, vale o
limite em reais na Conta no crédito. **O campo `monthly_limit_usd` é obrigatório
no `PATCH`, inclusive em `off`.** Para alterar só o teto em reais, reenvie o valor
em dólar lido no `GET` junto com a revisão correspondente. Enviar
`monthly_limit_usd: null` apaga o teto em dólar. Se a API responder
`409 revision_conflict`, consulte o teto de novo antes de decidir o que mudar.

Consulte a revisão antes de gravar. Na leitura, `monthly_limit_brl` é o teto,
`spent_brl` é o gasto do mês e `reserved_brl` é o total em reservas abertas.
Os três vêm nulos fora do crédito. A gravação devolve a configuração, sem os dois totais.

```ts
const cliente = { customer_id: "11111111-1111-4111-8111-111111111111" };
const atual = await bz.ai.usage.budget(cliente);
await bz.ai.usage.saveBudget({
  ...cliente, expected_revision: atual.revision, mode: "block",
  monthly_limit_usd: atual.monthly_limit_usd, monthly_limit_brl: 125.50, alarm_threshold_pct: 80,
});
const { monthly_limit_brl, spent_brl, reserved_brl } = await bz.ai.usage.budget(cliente);
```

Na CLI, consulte com `botozap ai usage budget --input-file cliente.json -o json`.
No MCP, use `ai_usage_budget`. Ambos recebem apenas
`{"customer_id":"11111111-1111-4111-8111-111111111111"}`.
No exemplo, o `GET` devolveu a revisão `1` e um limite de US$ 5. Copie `revision`
para `expected_revision` e mantenha o `monthly_limit_usd` que recebeu.
Salve o JSON como `teto.json`
para `botozap ai usage save-budget --input-file teto.json -o json` ou passe o
objeto a `ai_usage_save_budget`.

```json
{
  "customer_id": "11111111-1111-4111-8111-111111111111",
  "expected_revision": 1,
  "mode": "block",
  "monthly_limit_usd": 5,
  "monthly_limit_brl": 125.50,
  "alarm_threshold_pct": 80
}
```

## Voz das respostas

`voice` guarda a chave da conta ElevenLabs do Cliente (#2101), base da resposta em
áudio do agente (`voice_reply`, abaixo). A ElevenLabs cobra o uso direto na conta dela. Uma configuração por
Cliente: `get` (ou `null`), `saveKey` (grava ou troca a chave e valida na hora),
`setModel`, `revalidate`, `remove` e `voices` (as vozes da conta, lidas com a chave
dele). As respostas trazem só `last4`, o estado da validação (`pending`, `valid`,
`invalid`), `last_error` e `last_error_message`, nunca a chave. `pending` quer dizer
que a ElevenLabs não respondeu: valide de novo com `revalidate`. No `revalidate` sem
resposta, o estado fica como estava e `last_error` diz o porquê: a validação só valeu
com `valid` e `last_error` nulo. `valid` confirma a chave pela leitura das vozes; a
permissão de fala é conferida quando o agente fala. Vale a última gravação (sem
`expected_revision`): se outra gravação ou a remoção chegar durante a validação de
`saveKey` ou `revalidate`, a resposta é 409 `revision_conflict`; leia com `get` antes de
repetir. Cliente de outra Conta responde 404. Na lista de vozes, a recusa da ElevenLabs chega
como 422 (`auth_failed`, `missing_permissions`, `voice_quota_exceeded`,
`voice_not_found`, `voice_request_refused`) ou 429 `voice_rate_limited`, sem
`Retry-After`; ElevenLabs fora do ar, 502 `provider_unavailable` ou `invalid_response`,
e demora, 504 `timeout`. Modelos:
`eleven_flash_v2_5` (padrão), `eleven_multilingual_v2`, `eleven_v4_turbo` e
`eleven_v4` (`AI_VOICE_MODELS`). Gravar e remover a chave não passam pelo OAuth: só
pelo painel ou por chave de API. A chave precisa da fala (Text to Speech) e da
leitura das vozes (Voices) liberadas na ElevenLabs.

```ts
const voz = await boto.ai.voice.saveKey({ customer_id, key: process.env.ELEVENLABS_KEY! });
if (voz.validation_status !== "valid" || voz.last_error) console.log(voz.last_error_message);
await boto.ai.voice.setModel({ customer_id, model: "eleven_v4" });
const vozes = await boto.ai.voice.voices({ customer_id });
```

Cada agente liga a resposta em áudio na própria configuração, com `voice_reply`:
- `mode`: `off`, `when_audio` (quando a última mensagem do contato é áudio) ou `always`;
- `voice_id`: o de `voices`;
- `voice_name`: o nome, só para mostrar.

Com o áudio ligado e sem `voice_id`, o rascunho salva, mas a publicação pede a voz. A
resposta sai como mensagem de voz só no WhatsApp. Saem por escrito:
- o que o contato precisa copiar (link, e-mail, telefone, número longo, código);
- a parte com mais de 1.200 caracteres;
- a parte com botões ou lista;
- tudo, quando a chave falta ou a ElevenLabs recusa.

Na conversa, o áudio do agente vem com o texto falado em `transcription` (`messages.list`).

```ts
await boto.ai.agents.saveDraft({ customer_id, id: agentId, name: "Mari", expected_revision,
  config: { ...config, voice_reply: { mode: "when_audio", voice_id: vozes[0].voice_id, voice_name: vozes[0].name } } });
```

## Concorrência, tentativas e paginação

- Preserve `expected_revision` opaco como string integral. Não use `Number` em
  revisões de agentes, bibliotecas, credenciais, roteadores e follow-ups.
- Casos, alertas, propostas, avisos, orçamento e tarifas usam revisão numérica.
- `operation_key` e `request_key` são UUIDs persistidos pelo chamador; não gere
  outra chave para consultar/repetir uma tentativa incerta. SDK não faz retry automático.
- `unknown` não significa falha confirmada. Concilie evidências antes de avançar.
  `followups.resolveEffect` não reenvia; enviado exige `wamid`. Sem recibo de envio,
  inferência incerta só pode ser encerrada com `cancelled`.
- Agentes, execuções, casos/mensagens, alertas, propostas e avisos/jobs retornam
  `OffsetList` com `data` e `meta` (`page`, `per_page`). Bibliotecas e catálogos
  retornam arrays. Inscrições de follow-up usam `limit` até 200, sem offset fictício.
- Medição de tokens pode ser parcial ou indisponível. Ausência não equivale a zero.

## Arquivos do agente

Fotos (JPG, PNG), vídeos (MP4, MOV) e PDFs de até 25 MiB que o agente manda na conversa. Cada
arquivo tem um nome, o "quando mandar" (`description`, que o agente lê) e uma legenda opcional.

```ts
const file = await bz.ai.files.upload({customer_id: customerId, name: 'Anel solitário',
  description: 'Quando perguntarem pelo anel solitário ou pelo preço dele.', caption: 'Ouro 18k',
  file: new Blob([bytes], {type:'image/jpeg'}), file_name:'anel.jpg'});
await bz.ai.agents.saveDraft({customer_id: customerId, id: agentId, name: 'Mari', expected_revision,
  config: {...config, file_ids: [file.id], tool_ids: [...(config.tool_ids ?? []), 'conversations.attach_files']}});
await bz.messages.sendMedia({to: '5511999999999', type: 'image', file_id: file.id});
```

O upload é o direto (`kind: "file"`). Vídeo do iPhone e foto grande voltam `processing` e ficam
`ready` depois da conversão; se não der, `failed` com o motivo em `last_error`. `ai.files.update`
muda nome, "quando mandar", legenda e `active` com `expected_revision`, e vale na hora para os
agentes publicados; arquivar (`active: false`) e `ai.files.remove` (apagar de vez) voltam 409
`in_use` se o arquivo está numa versão publicada. Para retomar o upload entre processos, use
`onUploadPrepared`, como no Conhecimento.
O agente só manda os arquivos de `file_ids` com `conversations.attach_files` em `tool_ids`. Fora
do agente, `sendMedia` aceita `file_id` no lugar do `link` (foto, vídeo e PDF; a chave sandbox
recebe 403). No MCP: `ai_files_list`, `ai_files_get`, `ai_files_update`, `ai_files_remove`, o
`ai_files_upload` (o conteúdo em `file_base64`), o `ai_uploads_prepare` com `kind: "file"` e o
`send_media_message` com `file_id`. Na CLI: `botozap ai files list|get|update|remove|upload`
(`file_path` no JSON do upload) e `botozap messages send-media --file-id`.

## Busca e indexação do conhecimento

| Operação | SDK em `client.ai.knowledge` | CLI em `botozap ai knowledge` | MCP |
| --- | --- | --- | --- |
| Buscar | `search` | `search` | `ai_knowledge_search` |
| Diagnosticar a busca | `searchDiagnostics` | `search-diagnostics` | `ai_knowledge_search_diagnostics` |
| Listar fontes | `list` | `list` | `ai_knowledge_list` |
| Ler uma fonte | `get` | `get` | `ai_knowledge_get` |
| Reindexar | `reindex` | `reindex` | `ai_knowledge_reindex` |

A busca e o diagnóstico recusam a operação por saldo ou limite antes de chamar
a OpenAI. O SDK faz uma tentativa por chamada. Use o código do erro para decidir
quando repetir.

| HTTP | Código | Como proceder |
| --- | --- | --- |
| 422 | `insufficient_credit` | Saldo disponível insuficiente no BotoZap. Mesmo um saldo positivo pode ficar abaixo do custo estimado da operação. Adicione saldo antes de repetir. |
| 422 | `budget_exceeded` | A operação excederia o limite mensal de gasto de IA do Cliente, inclusive com chave própria. Peça ao Administrador que aumente o limite antes de repetir. |
| 422 | `embedding_key_rejected` | Revalide a chave própria do Cliente em Configurações › Provedores e chaves. |
| 422 | `embedding_quota_exhausted` | A chave própria do Cliente está sem cota. Adicione crédito na OpenAI ou troque a chave. |
| 422 | `invalid` | Corrija os dados de entrada antes de repetir. |
| 503 | `embedding_unavailable` | Tente de novo em alguns minutos. Na Conta no crédito, a chave do BotoZap pode ter sido recusada ou ficado sem cota. |
| 503 | `unavailable` | Tente de novo em alguns minutos. Na Conta no crédito, pode faltar a chave no ambiente do BotoZap. |

Na Conta no crédito, os dois 503 são problemas do BotoZap. Não há chave a trocar.

**Na indexação**, a fonte espera na fila sem consumir tentativas apenas com
`awaiting_embedding_key` ou `embedding_key_rejected`. Nesses dois casos, o
preparo volta sozinho quando a chave fica disponível e válida. A falta de cota
na OpenAI (`embedding_quota_exhausted`) consome tentativas mesmo na Conta no crédito.
Se elas se esgotarem, a fonte pode continuar em falha após a reposição da cota.

Em `insufficient_credit`, `budget_exceeded` ou `embedding_quota_exhausted`, a
fonte já mostra `status: "failed"` e o código em `last_error` na primeira recusa,
mesmo com o trabalho pendente. O servidor faz até cinco tentativas ao todo,
com esperas de 30, 60, 90 e 120 segundos entre elas. Se a causa for resolvida
nesse intervalo, a fila pode concluir a indexação.

Depois de corrigir o saldo ou o limite, aguarde as tentativas da fila e releia
a fonte. Só chame `reindex` se a falha persistir. Reindexar uma fonte pronta
cria outra versão. O `reindex` recusa três fontes: a importada de conversa
(`422 conversation_review_required`; revise e importe a conversa de novo), o
catálogo que a sincronização esvaziou (`422 invalid_import`; envie os produtos de
novo) e a da Agenda sem serviço ativo (`422 catalog_empty`; ative um serviço
antes). Confira também `last_error`, que pode ser nulo ou trazer outro código.
Neste exemplo, a recusa anterior foi `insufficient_credit`.

```ts
const knowledge = client.ai.knowledge;
const { source } = await knowledge.get({ customer_id: customerId, id: sourceId });
if (source.status === "failed" && source.last_error === "insufficient_credit") {
  await knowledge.reindex({
    customer_id: customerId, id: source.id, expected_revision: source.revision,
  });
}
```

## Trava por campo do contato

As leituras `crm.demands.read` e `crm.opportunities.read` podem exigir que a equipe tenha marcado
campos Sim/Não do contato antes. Com a trava abaixo, `crm.demands.read` só lê as demandas de quem tem
os dois campos em Sim; para os outros, a chamada é recusada com `contact_condition_unmet` e o agente
não recebe nenhuma demanda. Seguem a trava da leitura do mesmo tipo: `crm.search`, `radar.read` (sem
`kind`, as duas), `radar.propose_reactivation` e a atualização (`crm.demands.write` com `id`). Criar
uma demanda nova continua liberado. A trava confere o contato da conversa: com
`data_access.other_contacts` ligado, a busca e o Radar trazem também demandas de outros contatos.

```ts
await bz.ai.agents.saveDraft({customer_id: customerId, id: agentId, name: 'Atendente', expected_revision,
  config: {...config, tool_conditions: [
    {tool_id: 'crm.demands.read', field_key: 'identidade_verificada', equals: true},
    {tool_id: 'crm.demands.read', field_key: 'autorizacao_de_consulta', equals: true},
  ]}});
```

O campo tem de existir em `contactFields` com `type: "boolean"`; se não, o rascunho volta 422
`condition_field_invalid`. Só o booleano cumpre: campo vazio, apagado ou gravado como texto
(`"true"`, `"Sim"`) não cumpre, então marque com `true` ou `false`. O agente não grava nem propõe
gravar em campo usado numa trava (`contacts.update` e `contacts.propose_update` recusam com
`condition_field_locked`): quem marca é a equipe, pelo painel, pela importação ou por
`contacts.update` da API. As ferramentas do operador não têm trava, mas ele também não grava nesses
campos. No MCP, a mesma chave em `ai_agents_save_draft`.

## Documentos e pacotes de skill

```ts
await bz.ai.knowledge.upload({customer_id: customerId, name: 'Catálogo',
  file: new Blob([documentBytes], {type:'application/pdf'}), file_name:'catalogo.pdf'});
await bz.ai.skills.importZip({customer_id: customerId,
  file:new Blob([zipBytes], {type:'application/zip'}), file_name:'atendimento.zip'});
```

O SDK usa upload direto (abaixo). Documento: até 20 MiB; ZIP: até 5 MiB. A CLI lê o arquivo
explicitamente indicado por `file_path` no JSON e aceita `file_name` e `mime_type`.
O MCP recebe `file_base64` e `file_name`; nunca lê caminhos do servidor. Substituir
skill exige `id` e `expected_revision` juntos. Fontes/skills em versões publicadas
não podem ser removidas enquanto estiverem em uso.

## Operação

Roteadores ativos aplicam edições imediatamente, com CAS. Assumir canal ocupado
por agente direto exige `replace_current:true` e `expected_owner_agent_id` da
confirmação. Ativar um membro não toma o canal. Arquivar preserva histórico.

Follow-ups publicam um grafo validado; `rollback` restaura e publica atomicamente.
Templates e variáveis são aprovados antes do envio. Assistido exige aprovação do
snapshot. Consentimento, janela WhatsApp e horários continuam verificados pelo servidor.

Avisos usam contato autorizado do Cliente e template Utility aprovado.
`notices.test` envia mensagem real: requer `confirm_send:true` após confirmação.
`notices.retry` aceita somente falha confirmada, nunca `unknown`.

Pausa humana da conversa permanece em `bz.conversations.controlAgent(id, 'pause')`,
CLI `botozap ai conversation-control <id>` com `action` no JSON e MCP
`control_conversation_agent`. Retomar pode permitir novas respostas automáticas.

## Inventário de operações

A tabela corresponde às rotas existentes. As ferramentas ainda precisam ser
publicadas após os gates de release; nenhum comando abaixo publica pacotes.

| SDK (`ai.`) | Método | Rota |
| --- | --- | --- |
| `agents.list` | GET | `/ai/agents` |
| `agents.get` | GET | `/ai/agents/:id` |
| `agents.create` | POST | `/ai/agents` |
| `agents.saveDraft` | PUT | `/ai/agents/:id` |
| `agents.publish` | POST | `/ai/agents/:id/publish` |
| `agents.restore` | POST | `/ai/agents/:id/restore` |
| `agents.duplicate` | POST | `/ai/agents/:id/duplicate` |
| `agents.operation` | POST | `/ai/agents/:id/operation` |
| `agents.archive` | POST | `/ai/agents/:id/archive` |
| `agents.preview` | POST | `/ai/agents/:id/preview` |
| `voice.get` | GET | `/ai/voice` |
| `voice.saveKey` | PUT | `/ai/voice` |
| `voice.setModel` | PATCH | `/ai/voice` |
| `voice.revalidate` | POST | `/ai/voice/revalidate` |
| `voice.remove` | DELETE | `/ai/voice` |
| `voice.voices` | GET | `/ai/voice/voices` |
| `credentials.list` | GET | `/ai/credentials` |
| `credentials.get` | GET | `/ai/credentials/:id` |
| `credentials.create` | POST | `/ai/credentials` |
| `credentials.update` | PATCH | `/ai/credentials/:id` |
| `credentials.revalidate` | POST | `/ai/credentials/:id/revalidate` |
| `credentials.remove` | DELETE | `/ai/credentials/:id` |
| `providers.get` | GET | `/ai/providers` |
| `providers.saveBinding` | PUT | `/ai/providers` |
| `providers.removeBinding` | DELETE | `/ai/providers` |
| `providers.models` | GET | `/ai/providers/:provider/models` |
| `executions.list` | GET | `/ai/executions` |
| `executions.get` | GET | `/ai/executions/:id` |
| `executions.decide` | POST | `/ai/executions/:id/decision` |
| `files.list` | GET | `/ai/files` |
| `files.get` | GET | `/ai/files/:id` |
| `files.update` | PATCH | `/ai/files/:id` |
| `files.remove` | DELETE | `/ai/files/:id` |
| `knowledge.list` | GET | `/ai/knowledge` |
| `knowledge.get` | GET | `/ai/knowledge/:id` |
| `knowledge.create` | POST | `/ai/knowledge` |
| `knowledge.update` | PATCH | `/ai/knowledge/:id` |
| `knowledge.remove` | DELETE | `/ai/knowledge/:id` |
| `knowledge.reindex` | POST | `/ai/knowledge/:id/reindex` |
| `knowledge.chunks` | GET | `/ai/knowledge/:id/chunks` |
| `knowledge.search` | POST | `/ai/knowledge/search` |
| `knowledge.upload` | POST | `/ai/knowledge/upload` |
| `memory.get` | GET | `/ai/memory` |
| `memory.publish` | PUT | `/ai/memory` |
| `memory.setEnabled` | PATCH | `/ai/memory` |
| `memory.versions` | GET | `/ai/memory/versions` |
| `memory.entries` | GET | `/ai/memory/entries` |
| `memory.createEntry` | POST | `/ai/memory/entries` |
| `memory.updateEntry` | PATCH | `/ai/memory/entries/:id` |
| `memory.archiveEntry` | DELETE | `/ai/memory/entries/:id` |
| `memory.approveEntry` | POST | `/ai/memory/entries/:id/approve` |
| `skills.list` | GET | `/ai/skills` |
| `skills.get` | GET | `/ai/skills/:id` |
| `skills.create` | POST | `/ai/skills` |
| `skills.update` | PATCH | `/ai/skills/:id` |
| `skills.remove` | DELETE | `/ai/skills/:id` |
| `skills.versions` | GET | `/ai/skills/:id/versions` |
| `skills.reference` | GET | `/ai/skills/:id/references` |
| `skills.importZip` | POST | `/ai/skills/import` |
| `followupFlows.list` | GET | `/ai/followup-flows` |
| `followupFlows.get` | GET | `/ai/followup-flows/:id` |
| `followupFlows.create` | POST | `/ai/followup-flows` |
| `followupFlows.update` | PUT | `/ai/followup-flows/:id` |
| `followupFlows.control` | PATCH | `/ai/followup-flows/:id` |
| `followupFlows.publish` | POST | `/ai/followup-flows/:id/publish` |
| `followupFlows.versions` | GET | `/ai/followup-flows/:id/versions` |
| `followupFlows.rollback` | POST | `/ai/followup-flows/:id/rollback` |
| `followupFlows.models` | GET | `/ai/followup-flows/from-model` |
| `followupFlows.installModel` | POST | `/ai/followup-flows/from-model` |
| `followups.list` | GET | `/ai/followups/enrollments` |
| `followups.get` | GET | `/ai/followups/enrollments/:id` |
| `followups.enroll` | POST | `/ai/followups/enrollments` |
| `followups.control` | POST | `/ai/followups/enrollments/:id/control` |
| `followups.decideEffect` | POST | `/ai/followups/effects/:id/decision` |
| `followups.resolveEffect` | POST | `/ai/followups/effects/:id/resolve` |
| `routers.list` | GET | `/ai/routers` |
| `routers.get` | GET | `/ai/routers/:id` |
| `routers.create` | POST | `/ai/routers` |
| `routers.update` | PUT | `/ai/routers/:id` |
| `routers.archive` | DELETE | `/ai/routers/:id` |
| `routers.operation` | POST | `/ai/routers/:id/operation` |
| `routers.test` | POST | `/ai/routers/:id/test` |
| `routers.activateMember` | POST | `/ai/routers/:id/members/:agent_id/activate` |
| `cases.list` | GET | `/ai/cases` |
| `cases.get` | GET | `/ai/cases/:id` |
| `cases.messages` | GET | `/ai/cases/:id/messages` |
| `cases.update` | PATCH | `/ai/cases/:id` |
| `alerts.list` | GET | `/ai/alerts` |
| `alerts.update` | PATCH | `/ai/alerts/:id` |
| `notices.get` | GET | `/ai/notices` |
| `notices.update` | PATCH | `/ai/notices` |
| `notices.options` | GET | `/ai/notices/options` |
| `notices.jobs` | GET | `/ai/notices/jobs` |
| `notices.test` | POST | `/ai/notices/test` |
| `notices.retry` | POST | `/ai/notices/jobs/:id/retry` |
| `proposals.list` | GET | `/ai/proposals` |
| `proposals.decide` | PATCH | `/ai/proposals/:id` |
| `proposals.analyze` | POST | `/ai/proposals/analyze` |
| `proposals.settings` | GET | `/ai/proposals/settings` |
| `proposals.saveSettings` | PATCH | `/ai/proposals/settings` |
| `usage.get` | GET | `/ai/usage` |
| `usage.budget` | GET | `/ai/usage/budget` |
| `usage.saveBudget` | PATCH | `/ai/usage/budget` |
| `usage.rates` | GET | `/ai/usage/rates` |
| `usage.saveRate` | PUT | `/ai/usage/rates` |
| `usage.reprice` | POST | `/ai/usage/rates/reprice` |
| `credit.get` | GET | `/ai/credit` |
| `credit.entries` | GET | `/ai/credit/entries` |
| `credit.listTopups` | GET | `/ai/credit/topups` |
| `credit.createTopup` | POST | `/ai/credit/topups` |
| `credit.getTopup` | GET | `/ai/credit/topups/:id` |
| `credit.getTopupPix` | GET | `/ai/credit/topups/:id/pix` |
| `credit.checkTopup` | POST | `/ai/credit/topups/:id/check` |


Casos: decisão humana e consulta interna
---------------------------------------
`ai.cases.reply` recebe `action: resolved | need_lead_info | escalate`, `expected_revision` numérica, `body` e `operation_key` UUID. As duas primeiras ações retomam o agente publicado para repassar a solução ou pedir informação; em modo assistido o envio aguarda aprovação. `escalate` mantém o atendimento humano. Confira `queued`, `queue_reason` e `service_stale`: decisão registrada não é prova de mensagem enviada. Um novo controle humano invalida a execução pendente.

`ai.cases.consult` usa a chave própria para uma consulta interna sem ferramentas nem envio. Retorna `status`, persona, consumo medido ou `null`. Se o agente estiver pausado/arquivado/sem publicação, usa a persona neutra e o provedor padrão do Cliente. Reutilize a UUID para consultar resultado incerto, sem iniciar outra inferência. `chatHistory` é paginado por offset.

Conhecimento a partir de operações reais
----------------------------------------
`knowledge.importSource` importa serviços ativos da Agenda, produtos informados (`price` decimal em texto) ou conversa encerrada. Para conversas: consulte `conversations`, obtenha autorização explícita via `conversationPermission`, mostre o texto anonimizado de `conversationPreview` à pessoa e só depois envie `permission_revision`, `preview_hash` e `reviewed:true`. Mudança da conversa ou da autorização exige nova revisão. O MCP não deve declarar autorização ou revisão sozinho.

`skills.catalog` lista versões disponíveis e a cópia instalada; `skills.install` instala uma versão específica no Cliente. IDs de versão e slug são enviados explicitamente.

Configuração de mídia: `config.media` permite `images_enabled`, `documents_enabled` e `video_frames_enabled`. Ativar não substitui suporte do modelo nem credencial própria. O resumo de uso expõe `input_audio_tokens`, `input_text_tokens` e `audio_seconds` como números ou `null`, sem inventar medição ausente.

| Método SDK | HTTP | Rota |
| --- | --- | --- |
| cases.reply | POST | /ai/cases/:id/reply |
| cases.consult | POST | /ai/cases/:id/chat |
| cases.chatHistory | GET | /ai/cases/:id/chat |
| knowledge.importSource | POST | /ai/knowledge/import |
| knowledge.conversations | GET | /ai/knowledge/conversations |
| knowledge.conversationPermission | PATCH | /ai/knowledge/conversations/:id/permission |
| knowledge.conversationPreview | GET | /ai/knowledge/conversations/:id/preview |
| skills.catalog | GET | /ai/skills/catalog |
| skills.install | POST | /ai/skills/catalog/:slug/install |

## Upload direto e retomada

`knowledge.upload` (20 MiB) e `skills.importZip` (5 MiB) calculam SHA-256, preparam a intenção, enviam bytes por PUT direto ao armazenamento e finalizam pelo mesmo `upload_id`. CLI e MCP usam esse transporte automaticamente. As rotas multipart anteriores permanecem para compatibilidade; arquivos grandes devem usar o transporte direto para não atravessar o limite HTTP da hospedagem.

Nenhum token BotoZap ou cookie é enviado ao armazenamento. O SDK preserva em memória a intenção para retries com os mesmos bytes: falha do PUT repete o PUT; falha ao finalizar repete apenas a finalização. `upload_expired` confirmado permite começar outra intenção. Para persistir a retomada entre processos, use `onUploadPrepared: ({upload_id}) => salvar(upload_id)`; após o PUT, `ai.uploads.complete({customer_id,id:upload_id})` devolve o mesmo recurso em caso de resposta anterior perdida. A API de baixo nível `ai.uploads.prepare` permite administrar também o PUT e seus headers exatos. Não registre nem compartilhe a URL assinada.

`memory.checkpoints` lista os resumos, evidências, fatos pendentes e estado de compactação das conversas. Pode filtrar `agent_id` e `conversation_id`; não devolve texto bruto usado na inferência.

| Método SDK | HTTP | Rota |
| --- | --- | --- |
| memory.checkpoints | GET | /ai/memory/checkpoints |
| uploads.prepare | POST | /ai/uploads |
| uploads.complete | POST | /ai/uploads/:id/complete |

## Paridade de agentes (#498)

Publicado no npm em 24/09/2026: SDK 0.4.0 (patch 0.4.1 corrige tipos), CLI 0.2.0 e
MCP 0.3.0 incluem as rotas abaixo. Os contratos seguem o código da API integrada; nada é inferido.

**Configuração do agente.** `config` aceita as ferramentas novas do catálogo
governado (`contacts.search`, `conversations.history`, `crm.search`, `radar.read`,
`cases.note`, `cases.close`, `followups.schedule`, `followups.list` e demais valores
de `AiToolId`), `platform_skills` (`none`/`all`), `data_access.other_contacts`
(opt-in obrigatório para publicar ferramentas que leem outros contatos),
`accountability` (declaração de promessas e sugestão de etapa; cada uma gera
inferência BYOK adicional) e, em `safety`, `additional_rules`, `disclosure_text`,
`commercial_limits`, `guard_sensitivity` e `semantic_evaluator`. A camada do
Cliente só acrescenta regras à política obrigatória da plataforma.

`conversations.reply_options` (out/2026) anexa opções para o contato tocar à
resposta final do turno: no WhatsApp, até 3 botões ou uma lista com até 10
opções; no Instagram, só botões (respostas rápidas). Só o agente (no operador a
ferramenta é recusada) e só com a janela de 24h aberta.

`agents.diagnostic` (out/2026) devolve o diagnóstico do agente, o mesmo do
painel, para o rascunho ou, sem rascunho, a versão publicada: `checks` com
`status` `ok`/`warning`/`blocked`/`unknown` e `action` (onde corrigir no painel),
`ready` (a mesma regra que recusa a publicação com `diagnostic_blocked`) e
`generation_proof` (a última prova registrada). Só lê: não faz prova nem chama
o provedor, e não gera custo.

**Confirmações que continuam com a pessoa.**

- `eligibility.saveChannel` substitui modo e lista inteira de telefones de teste
  com CAS (`expected_revision` string). Mudar um canal para `open` libera a IA
  para qualquer contato e exige `confirm_open_to_all: true`; sem isso a API
  responde `open_confirmation_required`. O SDK/CLI/MCP não preenchem esse campo.
- `eligibility.revokeAuthorization` revoga imediatamente (204); resposta ainda
  não admitida para envio não sai mais.
- `commercialProposals.decide` usa `seq` como lock: `409 proposal_changed` exige
  reler a proposta; `409 next_step_changed` indica que o próximo passo do negócio
  mudou (aprove sem efeito ou gere outra proposta). `approve` aplica o efeito no CRM atomicamente;
  `apply_effect: false` aprova sem efeito. Repetir a mesma decisão devolve
  `replayed: true` sem reaplicar. `request` exige `request_key` estável
  (`[A-Za-z0-9_.:-]{1,200}`); responde 202 quando enfileira. Gerar propostas e
  alterar `settings` exigem chave criada por owner/admin ainda autorizado.
- `eligibility.authorizations` só devolve nome e telefone completos quando a chave
  também tem `contacts:read`; com apenas `agents:read`, `contact_name` é `null` e
  `contact_phone` vem mascarado (`••••1234`).
- `styleAdjustments.save` liga/desliga um ajuste da lista fechada
  (`sem_travessao_longo`) com CAS por item; `expected_revision` é `"0"` quando
  nunca foi salvo.
- `memory.reactivateEntry` e `skills.decideNearMiss` são novas aprovações e
  exigem chave criada por owner/admin ainda autorizado.
- `alerts.resolveBulk` resolve só alertas criados até `created_before` que casam
  com `filters`, até 500 por chamada; `remaining` indica o restante.
- `followups.schedulePromise` reabre a conversa pelo agente no horário ajustado à
  janela publicada e pode enviar mensagem. Preserve `operation_key` UUID: repetir
  devolve o mesmo retorno (200 em vez de 201). `outside_window: "template"` envia
  template fora da janela. `resolvePromise` concilia resultado incerto com
  evidência e nunca reenvia.
- `providers.syncCatalog` lê o catálogo com a chave própria na revisão informada;
  nunca altera tarifas. Falha do provedor responde `502 provider_*` sem alteração.

**Leitura e diagnóstico.** `knowledge.searchDiagnostics` e `knowledge.coverage`
são POST com escopo `agents:read`. `knowledge.citations` exige exatamente um de
`execution_id` ou `conversation_id`; citações são dado interno da equipe.
`inferences.list` é paginado por offset e traz `meta.summary` com falhas e pontos
do período (padrão 7 dias, máximo 366). `followups.queue`/`followups.promises`
usam cursor: repita com `cursor = next_cursor` até `null`. `usage.get` aceita
`agent_id` e `purpose`; `agents`, `handoff` e p50/p95 diários são adicionais.
Execuções (`executions.list/get`) e a prévia (`agents.preview`) trazem `security`
aditivo: resumo, eventos de proteção sem texto nem chaves e `events_unavailable`
quando a trilha não pôde ser lida (nunca significa "sem eventos").
`agents.capabilityUsage` e `evolution.get` devolvem erro explícito por fonte em vez
de zero. `cases.reply` pode responder `queued: false` com `queue_reason`; decisão
registrada não é prova de envio. Alertas trazem `resolved_by_api_key` quando
resolvidos por chave. `cases.list` filtra `kind`/`source`; `alerts.list` filtra `kind`/`severity` e cada
linha traz `kind_label`, `guidance` e `links` calculados pelo servidor.

| SDK (`ai.`) | Método | Rota | Scope |
| --- | --- | --- | --- |
| `alerts.resolveBulk` | POST | `/ai/alerts/resolve` | write |
| `cases.events` | GET | `/ai/cases/:id/events` | read |
| `commercialProposals.list` | GET | `/ai/commercial-proposals` | read |
| `commercialProposals.request` | POST | `/ai/commercial-proposals` | write |
| `commercialProposals.decide` | POST | `/ai/commercial-proposals/:id/decision` | write |
| `commercialProposals.jobs` | GET | `/ai/commercial-proposals/jobs` | read |
| `commercialProposals.settings` | GET | `/ai/commercial-proposals/settings` | read |
| `commercialProposals.saveSettings` | PATCH | `/ai/commercial-proposals/settings` | write |
| `eligibility.get` | GET | `/ai/eligibility` | read |
| `eligibility.saveSettings` | PUT | `/ai/eligibility/settings` | write |
| `eligibility.channel` | GET | `/ai/eligibility/channels/:id` | read |
| `eligibility.saveChannel` | PUT | `/ai/eligibility/channels/:id` | write |
| `eligibility.authorizations` | GET | `/ai/eligibility/authorizations` | read |
| `eligibility.revokeAuthorization` | POST | `/ai/eligibility/authorizations/:id/revoke` | write |
| `inferences.list` | GET | `/ai/inferences` | read |
| `knowledge.searchDiagnostics` | POST | `/ai/knowledge/search/diagnostics` | read |
| `knowledge.catalogItems` | GET | `/ai/knowledge/:id/catalog` | read |
| `knowledge.syncCatalog` | POST | `/ai/knowledge/:id/catalog` | write |
| `knowledge.citations` | GET | `/ai/knowledge/citations` | read |
| `knowledge.coverage` | POST | `/ai/knowledge/coverage` | read |
| `memory.entryEvents` | GET | `/ai/memory/entries/:id/events` | read |
| `memory.reactivateEntry` | POST | `/ai/memory/entries/:id/reactivate` | write |
| `notices.diagnostics` | GET | `/ai/notices/diagnostics` | read |
| `notices.effect` | GET | `/ai/notices/effect` | read |
| `operator.metrics` | GET | `/ai/operator-metrics` | read |
| `operator.promises` | GET | `/ai/promises` | read |
| `providers.catalog` | GET | `/ai/providers/catalog` | read |
| `providers.syncCatalog` | POST | `/ai/providers/catalog` | write |
| `skills.nearMisses` | GET | `/ai/skills/near-misses` | read |
| `skills.decideNearMiss` | POST | `/ai/skills/near-misses/:id` | write |
| `skills.composition` | GET | `/ai/skills/composition` | read |
| `followups.queue` | GET | `/ai/followups/queue` | read |
| `followups.promises` | GET | `/ai/followups/promises` | read |
| `followups.schedulePromise` | POST | `/ai/followups/promises` | write |
| `followups.getPromise` | GET | `/ai/followups/promises/:id` | read |
| `followups.cancelPromise` | POST | `/ai/followups/promises/:id/cancel` | write |
| `followups.resolvePromise` | POST | `/ai/followups/promises/:id/resolve` | write |
| `agents.capabilityUsage` | GET | `/ai/agents/:id/capability-usage` | read |
| `agents.diagnostic` | GET | `/ai/agents/:id/diagnostic` | read |
| `evolution.get` | GET | `/ai/evolution` | read |
| `styleAdjustments.list` | GET | `/ai/style-adjustments` | read |
| `styleAdjustments.save` | PUT | `/ai/style-adjustments` | write |
| `files.list` | GET | `/ai/files` | read |
| `files.get` | GET | `/ai/files/:id` | read |
| `files.update` | PATCH | `/ai/files/:id` | write |
| `files.remove` | DELETE | `/ai/files/:id` | write |

CLI: `botozap ai <módulo> <método>` em kebab-case (ex.: `botozap ai eligibility
save-channel --input-file gate.json`). MCP: `ai_<módulo>_<método>` em snake_case
(ex.: `ai_commercial_proposals_decide`). Chamadas de escrita não são repetidas
automaticamente em erro ou timeout.
