---
"@botozap/mcp": patch
---

MCP no Streamable HTTP: quando o stream `GET` (SSE) de uma sessão abre, ou volta depois de cair, o servidor repete o `notifications/resources/updated` de cada assinatura de Eventos da sessão que teve aviso desde a última vez que o stream abriu, no máximo 8, e só nessa sessão (botozap#423). Antes, o aviso enviado com esse stream fechado se perdia sem erro, o cursor da assinatura avançava e nenhum heartbeat avisava de novo. O cliente oficial do MCP abre o `GET` depois do `connect`, sem esperar por ele, então o probe do `subscribe` logo depois de uma reconexão podia avisar no vazio, e o Evento só era avisado quando chegasse outro. O dado nunca se perdeu: a leitura pelo cursor sempre trouxe o Evento.

MCP: uma assinatura de Eventos feita enquanto a leitura de outra assinatura da mesma sessão está em andamento tem o probe logo depois dessa leitura, e não no heartbeat seguinte (15 s no HTTP, 1,5 s no stdio).

O README do MCP diz 16 sessões por chave e 15 minutos até recolher a sessão abandonada, os valores que valem desde a 0.10.0; com o teto por Conta desta versão, uma chave sozinha fica em 8 sessões com os padrões.
