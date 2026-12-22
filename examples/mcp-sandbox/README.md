# Exemplo — MCP + sandbox

Configuração mínima do servidor MCP do BotoZap (`@botozap/mcp`) usando uma
**chave sandbox** (`bz_sandbox_…`) — nenhuma credencial real, nenhum custo,
nenhum número de WhatsApp de verdade.

O pacote está publicado no npm. Os exemplos abaixo usam a versão mais recente;
para uma configuração reproduzível, fixe a versão exata (`@botozap/mcp@<versão>`,
a lista está no [CHANGELOG](../../packages/mcp/CHANGELOG.md)).

## 1. Verifique o pacote

```bash
pnpm dlx @botozap/mcp
```

## 2. Configuração no cliente MCP

A chave entra **só por variável de ambiente** — nunca como argumento de tool,
nunca em arquivo commitado. Gere uma chave sandbox em `/chaves` no painel.

Claude Code (`.mcp.json` do seu projeto):

```json
{
  "mcpServers": {
    "botozap": {
      "command": "pnpm",
      "args": ["dlx", "@botozap/mcp"],
      "env": {
        "BOTOZAP_API_KEY": "bz_sandbox_SUA_CHAVE_AQUI"
      }
    }
  }
}
```

Cursor e Codex usam o mesmo shape (`command`/`args`/`env`).

## 3. O que uma chave sandbox pode fazer

A chave sandbox só vê os dados do sandbox, e o servidor tem uma lista do que ela
pode usar: mensagens (`send_message`, `send_media_message`, `list_messages`,
`get_message`), conversas, a lista de contatos, templates, os números e as Contas
de canal do sandbox, as Regras do Instagram, oportunidades, demandas e a leitura
do Radar. O catálogo do MCP traz só essas ferramentas; a lista completa está em
[Chaves de sandbox](../../packages/mcp/README.md#chaves-de-sandbox), no README do
pacote. O resto, como clientes, webhooks e as configurações do número, fica fora:
a API recusa a chave sandbox com `403 sandbox_forbidden`, e o MCP nem mostra a
ferramenta.

Números mágicos para testar `send_message`:

| Destinatário | Comportamento |
| --- | --- |
| `+5500000000001` | `sent → delivered → read`, janela de 24h sempre aberta |
| `+5500000000002` | falha simulada (erro Meta `131026`) |
| `+5500000000003` | `delivered` + resposta inbound (~2s) que abre a janela real, no máximo uma a cada 5 minutos |

Peça ao agente, por exemplo: *"envie 'olá' para +5500000000001 pelo BotoZap
e depois busque a mensagem pelo id para ver o status"*.
