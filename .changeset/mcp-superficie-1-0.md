---
"@botozap/mcp": minor
---

Superfície da 1.0 (#423, fase 2). A saída das ferramentas aceita valor novo da API: os campos de lista conhecida (`status`, `type`, `role`, `direction`, origem, plano e afins, e `outcome` e `retry` em `structuredContent.error`) anunciam no `outputSchema` os valores conhecidos e aceitam qualquer texto, em vez de a ferramenta responder `isError`. Nas listas em que o `type` define o formato do item (ações das regras de mensagem do Instagram, itens de menu do Instagram, `scope` da exportação), um tipo novo chega só com o campo `type`; campo novo em item de menu, ice breaker ou ação de regra é removido, como nas demais saídas tipadas. A entrada continua aceitando só os valores listados.

Quem gera tipos a partir do `outputSchema` passa a receber `string` nesses campos e deve tratar o valor desconhecido com um caso padrão; quem lê o JSON não muda nada. O perfil `assistant` (app do ChatGPT) mantém os schemas revisados, e o erro estruturado dele só leva `outcome` e `retry` que o schema revisado lista (o texto do erro leva tudo).

O MCP passa a usar só o contrato público do SDK: os painéis de revisão e de agendamento leem a conta do Instagram por `channelAccounts.get`, e o fetch do modo remoto decide pelo destino (dentro da base da API vai a credencial da requisição; fora dela, como no upload em URL assinada, o pedido segue sem credencial, sem cookies e sem redirecionamento, e é recusado se levar `Authorization`). O pacote publicado passa a levar o `CHANGELOG.md`. O README deixa de fixar a 0.2.6 nos exemplos, documenta `BOTOZAP_MCP_UI_ENABLED` e diz quais variáveis são só do MCP remoto do BotoZap. Guia de migração em `docs/migracao-1.0.md`.
