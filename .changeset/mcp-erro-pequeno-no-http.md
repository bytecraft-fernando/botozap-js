---
"@botozap/mcp": patch
---

MCP por HTTP: endurecimento das respostas de erro (botozap#423), por segurança. O `initialize` numa sessão aberta recebe `400` JSON-RPC `-32600`, "Sessão MCP já inicializada.", antes do transporte do SDK, também quando vem inválido ou num lote; antes, só o válido recebia `400`. Com uma sessão desconhecida, o `initialize` inválido ou num lote recebe o mesmo `404` do válido, antes da autenticação. O texto de erro da resposta a um `POST` passa a ter teto de 8.192 caracteres, somadas as mensagens de um lote: a `message` de cada erro JSON-RPC e o texto de cada resultado `isError`. O que passa disso é cortado e termina em `…`; o `structuredContent` dos erros das ferramentas não muda. O corpo com `Content-Length` acima de 1 MiB recebe o `413` antes de ser lido. O stdio não muda.
