# Migração para a 1.0

O que muda entre as versões `0.x` atuais e a `1.0` de cada pacote, e o que fazer na sua
integração. As mudanças que quebram saem ainda na série `0.x`, antes da `1.0`; a partir dela
vale a [política de compatibilidade](../COMPATIBILITY.md).

## MCP (`@botozap/mcp`)

Tudo abaixo sai numa minor da série `0.x`, depois da `0.29.0`; o
[CHANGELOG](../packages/mcp/CHANGELOG.md) diz qual. Nenhuma ferramenta, argumento ou campo
de saída sai. Quem usa o catálogo completo (chave de API) continua funcionando sem mudar
nada; o ajuste, quando existe, é em código que gera tipos a partir do `outputSchema`.

### Valor novo num campo de enum chega na resposta

Antes, quando a API mandava um valor fora da lista conhecida (um `status` de conversa novo,
um papel de usuário novo), o MCP recusava a própria saída e a ferramenta respondia `isError`,
mesmo com a chamada feita na API. Agora o valor passa.

O `outputSchema` anuncia os valores conhecidos e aceita qualquer texto. No `get_conversation`,
por exemplo:

```jsonc
// Antes
"status": { "type": "string", "enum": ["active", "ended"] }
// Agora
"status": { "anyOf": [{ "type": "string", "enum": ["active", "ended"] }, { "type": "string" }] }
```

Vale para os campos de lista conhecida das saídas (`status`, `type`, `role`, `direction`,
`channel`, `purpose`, `state`, origem, plano e afins). `outcome` e `retry` em
`structuredContent.error` passam a ser anunciados do mesmo jeito, mas chegam por outro
caminho: o SDK repassa só os valores que conhece e descarta os outros. Um valor novo ali
aparece quando uma versão mais nova do SDK, dentro da mesma major, passar a conhecê-lo, e o
MCP já o aceita. A entrada não muda: os argumentos continuam aceitando só os valores
listados.

**O que fazer:** se você gera tipos a partir do `outputSchema` (com `json-schema-to-typescript`,
por exemplo), esses campos passam a sair como `string`, ou como a lista conhecida unida a
`string`. Trate o valor desconhecido com um caso padrão:

```ts
switch (conversa.status) {
  case "active": return "Em andamento";
  case "ended": return "Encerrada";
  default: return conversa.status; // valor novo da API
}
```

Quem lê o JSON sem gerar tipos não precisa mudar nada.

### Tipo novo nas listas com `type`

Nas listas em que o `type` define o formato do item (as ações das regras de mensagem do
Instagram, como em `list_message_rules`, os itens de menu de
`get_instagram_messenger_profile` e o `scope` de `get_export`), um tipo que a API passar a
mandar chega só com o campo `type`, sem os outros campos. Antes a ferramenta respondia
`isError`. Um tipo conhecido em formato errado continua recusado.

**O que fazer:** ignore o item cujo `type` você não conhece.

### Campo novo em objeto de resposta é removido, não recusado

Os itens de menu, os ice breakers e as ações de regra do Instagram eram validados como
objetos fechados na saída: um campo novo na API virava `isError`. Agora o campo novo é
removido, como nas demais saídas tipadas. **O que fazer:** nada.

### Operação de IA nova no SDK não derruba o MCP

As ferramentas `ai_*` vêm do catálogo de operações de IA do SDK instalado. Antes, se esse SDK
trouxesse uma operação que o MCP não tinha classificado, ou um campo de um tipo que ele não
conhecia, o MCP não subia. Isso acontece quando o SDK é mais novo que o MCP, por exemplo com
`npx`, que resolve as dependências sem lockfile. Agora a operação não classificada fica sem
ferramenta, e o campo de tipo desconhecido sai da entrada; se o campo for obrigatório, a
ferramenta fica de fora. Cada caso gera um aviso no stderr, e as demais ferramentas seguem
iguais. **O que fazer:** nada. Para ter a ferramenta nova, atualize o MCP.

### O pacote publicado leva o `CHANGELOG.md`

O `CHANGELOG.md` passa a ir no pacote do npm, ao lado do `README.md` e da `LICENSE`.
**O que fazer:** nada.

### Modo remoto: o upload em URL assinada é reconhecido pelo destino

Só para quem opera o transporte Streamable HTTP (`BOTOZAP_MCP_TRANSPORT=streamable-http`).
Nesse modo, o MCP põe a credencial de cada requisição nas chamadas à API. Antes, ele
reconhecia o envio de arquivo da IA para a URL assinada (arquivos, conhecimento e skills)
pela forma do pedido que o SDK montava. Agora decide pelo endereço: o que vai para a base da
API (`BOTOZAP_API_URL`) leva a credencial, depois da conferência de rota; o que vai para fora
dela segue sem credencial, sem cookies e sem redirecionamento, e é recusado com
`invalid_api_target` se levar `Authorization`. **O que fazer:** nada; o comportamento visto
pelo cliente MCP é o mesmo.

### Perfil `assistant` sem mudança

As sessões OAuth do app do BotoZap no ChatGPT (perfil `assistant`) mantêm os schemas
revisados no diretório da OpenAI. Esse perfil é do serviço, fora do contrato do pacote
(veja a [política](../COMPATIBILITY.md#mcp-botozapmcp)).
