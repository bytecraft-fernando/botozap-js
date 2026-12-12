---
"@botozap/mcp": patch
---

MCP por HTTP: teto de elementos no corpo de cada `POST` a `/mcp`, contado antes de qualquer validação, com resposta `413` (botozap#423), por segurança. O corpo com mais de 20.000 elementos (itens de array mais membros de objeto, contados no JSON inteiro) recebe `413` JSON-RPC `-32000`, "Corpo da requisição MCP grande demais.": na sessão nova e na sessão desconhecida, antes da autenticação, e no `POST` de uma sessão aberta. O corpo acima de 1 MiB, que já era recusado, passa a receber a mesma resposta, em vez de `500` ou da conexão fechada no meio do envio. O teto fica 10.000 elementos acima do teto dos argumentos de uma ferramenta (10.000 em cada `tools/call`), para o envelope do JSON-RPC: a chamada que cabe no teto dos argumentos segue como antes. O `tools/call` cujo corpo passa de 20.000 elementos, que o teto dos argumentos já recusava com erro da ferramenta, passa a receber o `413`. Num lote JSON-RPC, as mensagens contam juntas. O stdio não muda.
