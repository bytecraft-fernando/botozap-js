# botozap-js

Monorepo das ferramentas públicas do [BotoZap](https://botozap.com.br) — a
plataforma dev-first multi-tenant sobre a WhatsApp Cloud API oficial. O core da
plataforma é fechado; o que vive aqui é a camada que ajuda quem integra.

> **Status: candidata da `1.0`.** Os pacotes estão publicados no npm: a
> `latest` é a última `0.x`, e a candidata (`1.0.0-rc.N`) sai na `next`.
> A [API REST](https://botozap.com.br/docs) continua sendo a interface oficial
> e estável, e tudo aqui é um envelope fino sobre ela. Até a `1.0.0`, candidatas
> incluídas, **não há promessa de estabilidade de API**; se algo faltar ou
> quebrar nos pacotes, o fallback é sempre a API REST direto. O que vale a
> partir da `1.0.0` está na [política de compatibilidade](./COMPATIBILITY.md).

**Node suportado:** `>=22.12`, validado em CI no 22.12 e na versão mais
recente das linhas 22, 24 e 26 (typecheck, testes, build, imports ESM/CJS,
smokes de CLI/MCP e instalação dos tarballs reais num projeto limpo). A matriz
contratual completa também está verde contra os handlers reais no repositório
privado do core.

**Bugs:** [issues deste repositório](https://github.com/bytecraft-fernando/botozap-js/issues)
— nunca inclua sua chave de API no relato.

## Pacotes

| Pacote | O que é |
| --- | --- |
| [`@botozap/sdk`](./packages/sdk) | SDK Node.js — cliente tipado da API `/api/v1`, sem dependências de runtime |
| [`@botozap/cli`](./packages/cli) | CLI `botozap` — a API no terminal e em scripts |
| [`@botozap/mcp`](./packages/mcp) | Servidor MCP — tools + Eventos assináveis por stdio ou Streamable HTTP stateful |

O SDK é a única implementação do cliente HTTP: CLI e MCP consomem
`@botozap/sdk` (workspace) — autenticação, envelopes, paginação, erros e tipos
vivem num lugar só.

## Exemplos

Em [`examples/`](./examples): envio sandbox em JavaScript e TypeScript,
receptor de webhook (HMAC + idempotência transacional), configuração do MCP
com chave sandbox e o [`agent-endpoint`](./examples/agent-endpoint), com fila
PostgreSQL e worker orientado a Eventos que responde sem polling.

## Desenvolvimento

Requer Node ≥ 22.12 e [pnpm](https://pnpm.io) (exclusivamente — nunca
npm/yarn/bun).

```bash
pnpm install
pnpm build
pnpm typecheck
pnpm test
pnpm gate:tarballs
pnpm gate:tipos-sdk
```

`gate:tarballs` empacota SDK, CLI e MCP, instala os três em um projeto temporário
limpo e prova imports ESM/CJS, tipos, bins e um cliente MCP tools-only real. Também
roda o cliente de referência da CLI (`scripts/cliente-cli.mjs`): o `botozap`
instalado, em script, contra uma API falsa local e sem sair da máquina (uma
guarda barra qualquer outra conexão), com todo comando em `-o json`,
os erros de API, de rede, de configuração e de uso, o `config.json` com 0600 e a
chave fora de toda saída. Os uploads da IA mandam o arquivo a um armazenamento
falso por https, com um certificado gerado na rodada pelo `openssl`. Cada comando roda com a linha dele congelada em
`scripts/cliente-cli-entradas.json` (os argumentos e o JSON de entrada), que só
acrescenta: comando novo entra com `node scripts/cliente-cli.mjs --acrescentar`,
depois do `pnpm build`, e a linha de um comando que já existia não muda. O
diretório temporário é removido ao final e nenhuma credencial live é usada.

`gate:tipos-sdk` instala o SDK empacotado em três projetos consumidores (ESM
`nodenext`, CJS `node16` e `bundler`) e compila os usos típicos de
`packages/sdk/tests/consumidores` com o TypeScript mínimo da política e com o
atual. Nos projetos ESM e CJS, também executa os contratos de runtime (erros,
`{ data }`, paginação, rede, cancelamento e prazo) contra o `dist/index.js` e o
`dist/index.cjs`, com `fetch` falso e sem rede. Os dois gates usam o `dist`:
rode depois do `pnpm build`.

Versionamento com [Changesets](./.changeset), no modo pre enquanto durar a
candidata da `1.0`. A publicação continua sendo uma ação manual posterior
aos gates; o CI nunca recebe token npm. O roteiro está em
[`docs/publicacao.md`](./docs/publicacao.md): `pnpm release:preparar` empacota os
três pacotes uma vez e roda os gates nesses arquivos, `pnpm release:publicar`
publica esses mesmos arquivos, na ordem SDK, CLI e MCP, e `pnpm
release:verificar` os instala de volta do registro, sem overrides. O canal sai da
versão: `X.Y.Z` na `latest`, `X.Y.Z-rc.N` na `next`. `pnpm release:ensaio` roda os
três contra um registro local (Verdaccio), sem publicar nada no npm.

O que é contrato a partir da `1.0`, e o que exige major, está no
[COMPATIBILITY.md](./COMPATIBILITY.md). A lista do que os pacotes expõem sai de
`node scripts/superficie-publica.mjs` depois do `pnpm build` e fica em
[`docs/superficie-publica.md`](./docs/superficie-publica.md). O `pnpm test` termina
com o `gate:superficie`, que confere essa superfície contra a base de
`scripts/superficie/`: nada sai nem muda, inclusive a forma dos tipos do SDK e os
valores que cada flag aceita. Nas quatro rodadas do CI medidas em dezembro de 2026, ele
levou de 3,9 a 7,4 s por perna. O que entra vai para a base com
`node scripts/superficie-publica.mjs --acrescentar`. Entre candidatas da 1.0,
documente uma quebra deliberada no guia de migração e no changeset e registre-a
com `node scripts/superficie-publica.mjs --regerar --motivo "…"`. O motivo e as
diferenças ficam em `scripts/superficie/regeneracoes.md`. A trava da série estável
continua igual. A partir da 1.0.0, a regeneração só cabe numa nova major.

### Apps MCP contra uma API local

Para ver o que um app faz com o MCP stdio (se assina o recurso de Eventos, se relê depois do
aviso, quantas ferramentas mostra) sem nenhuma Conta do BotoZap, rode depois do `pnpm build`:

```bash
node packages/mcp/scripts/api-local.mjs --pasta "$(mktemp -d)"
```

A API local escuta só em `127.0.0.1:4319` (`--porta` troca) e responde o `/v1/me` e o
`/v1/events` com valores fictícios. A chave `bz_live_api_local` abre o catálogo de produção, e a
`bz_sandbox_api_local`, o do sandbox; cada uma lê só os Eventos do seu ambiente. O
`curl -X POST -H 'Authorization: Bearer bz_live_api_local' http://127.0.0.1:4319/local/eventos`
acrescenta um Evento, e o MCP com a assinatura avisa o app. Com um Evento acrescentado antes,
o app que assina `botozap://events?after=0` recebe o aviso já no primeiro probe.

Na pasta, que fica fora de repositório git, a API grava a configuração do MCP do Claude Code e do
Cursor e imprime o comando inteiro de cada app. O do Codex leva a configuração em `-c`:

| App | Comando |
| --- | --- |
| Cliente de referência | `pnpm --filter @botozap/mcp exec vitest run tests/api-local.test.ts` |
| Claude Code | `cd <pasta> && claude -p --no-session-persistence --strict-mcp-config --mcp-config <pasta>/claude-code.json '<pedido>'` |
| Codex CLI | `codex exec --ephemeral --ignore-user-config --skip-git-repo-check --sandbox read-only -c 'mcp_servers.botozap.command=…' -c 'mcp_servers.botozap.args=…' -c 'mcp_servers.botozap.env=…' '<pedido>'` |
| Cursor | `cd <pasta>/cursor && CURSOR_DATA_DIR=<pasta>/cursor-dados cursor-agent -p --trust --approve-mcps '<pedido>'` |

O que de quem roda ainda entra na sessão:

- **Claude Code:** só o MCP da pasta sobe, mas o CLAUDE.md, as skills e os hooks de quem roda
  continuam valendo;
- **Cursor:** a confiança na pasta e a aprovação dos MCP ficam em `<pasta>/cursor-dados`, mas o
  `~/.cursor/mcp.json` de quem roda entra na sessão, e os servidores dele sobem junto com o da
  pasta.

Cada app sobe o `packages/mcp/scripts/registro-stdio.mjs` no lugar do bin. Ele repassa os bytes
sem mudar nada e grava em `<pasta>/registro/<app>/`, um arquivo por processo, só quem mandou
cada mensagem, o nome do método e, no `initialize`, a versão do protocolo e as capacidades dos
dois lados. Nunca grava argumento, resultado, chave nem conteúdo. Para medir o pacote do npm, o
comando vai depois do `--`: `registro-stdio.mjs --pasta <pasta> -- pnpm dlx @botozap/mcp@<versão>`.

## Licença

[MIT](./LICENSE)
