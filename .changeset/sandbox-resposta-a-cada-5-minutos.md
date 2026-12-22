---
"@botozap/sdk": patch
"@botozap/mcp": patch
---

README: o contato de teste `+5500000000003` do sandbox responde no máximo uma vez a cada 5 minutos (botozap#2522), para um fluxo que responde sozinho não ficar conversando com o sandbox sem parar. Dentro do intervalo o envio segue `delivered`, só sem a resposta.
