# Bases das versões publicadas do MCP

## `mcp-publicado.json`: a última versão publicada

O `tools/list` do `@botozap/mcp` publicado, coletado em memória a partir do tarball do npm,
sem chamar a API. Hoje é a **1.1.0** (sha256
`16704a133f12bd9fbc9d705c8bb8f88277cb28fc89334f636c1b91b621d29975`), a última no npm.

O arquivo guarda:

- `provenance`: a versão, o endereço, o sha256 e a integridade do tarball, e as versões do
  `@botozap/sdk`, do SDK oficial do MCP, do zod e do zod-to-json-schema usadas na coleta.
- `perfis`: como cada catálogo foi montado (identidade, telas negociadas e variáveis de
  ambiente). São seis: a chave de produção (`completo`), a chave sandbox (`sandbox`) e a
  sessão OAuth do perfil `assistant`, cada uma sem e com as telas (`_com_telas`). Todas com
  todos os escopos. A coleta apaga do ambiente as variáveis do MCP remoto que mudam o
  catálogo (`BOTOZAP_MCP_UI_ACCOUNTS`, `BOTOZAP_MCP_OAUTH_CLIENT_PROFILES` e
  `BOTOZAP_MCP_UI_DOMAIN`) e aplica só as do perfil: o shell de quem roda não muda a base.
- `tools`: cada ferramenta do catálogo mais largo (`completo_com_telas`), uma por linha, com
  os perfis em que aparece, o `inputSchema`, o `outputSchema` e as quatro dicas. Os schemas
  e as dicas são iguais nos perfis da chave de produção e da sandbox, com e sem telas: a
  coleta confere isso, dos dois lados. O perfil `assistant` tem schemas próprios, revisados
  à parte e fora do contrato do pacote: dele a base guarda só em que perfil cada ferramenta
  está.

O `release-compatibility.test.ts` monta os mesmos seis catálogos com o código de hoje (o
módulo `scripts/catalogo-por-perfil.mjs` serve aos dois lados) e compara as ferramentas que
existem nas duas versões:

- `inputSchema`: toda entrada que a versão publicada aceitava continua aceita;
- `outputSchema`: todo campo e tipo continua, e a saída pode crescer. Numa união, todo ramo
  de hoje mantém os campos e tipos de um ramo publicado, ou é formato novo: declara o `type`,
  obrigatório e com o mesmo tipo JSON, com um valor novo, como o ramo de reserva da fase 2.
  Só o `type` escolhe o formato; outro campo fechado, como `status` ou `deleted`, não;
- as quatro dicas (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`);
- o perfil: a ferramenta continua em cada catálogo em que estava.

A ferramenta que some do catálogo não cai aqui. Ela cai no gate de tarballs, que usa a
mesma base (abaixo), se for do catálogo sem telas, e na base da superfície congelada, que
olha todas, inclusive as 8 só de tela. Uma diferença de propósito entra na lista
`MUDANCAS_DE_PROPOSITO` do teste, uma por linha, com o motivo e onde está escrita.

O gate de tarballs (`scripts/packed-tools-only.mjs`, no `pnpm gate:tarballs` e no
`verificar` da publicação, em `docs/publicacao.md`) sobe o pacote empacotado pelo binário, com a
credencial do perfil `completo` da base, e confere os nomes: nenhuma ferramenta do
`completo` publicado sai, e as novas desde a versão da base são uma lista exata. A
credencial tem os escopos da versão da base: uma ferramenta nova que exige um escopo que
não existia nela não aparece no catálogo empacotado e não entra no `added`. Quem a trava,
até a base subir, é a base da superfície congelada, que coleta com os escopos de hoje.

### Gerar de novo

```sh
node packages/mcp/scripts/base-publicada.mjs          # a dist-tag latest do npm
node packages/mcp/scripts/base-publicada.mjs 1.0.0    # uma versão exata
```

O script só baixa e lê: nada é publicado. Ele confere o tarball contra a integridade do
registry, instala num projeto temporário e fixa o SDK oficial do MCP e o zod-to-json-schema
nas versões do lockfile deste repositório, para a comparação medir as mudanças do pacote e
não as do gerador de JSON Schema. Depois de gerar, no `release-compatibility.test.ts`:

1. troque `PUBLICADA` pela versão e pelo sha256 que o script imprimiu;
2. tire de `MUDANCAS_DE_PROPOSITO` o que a versão nova já publicou;
3. no `scripts/packed-tools-only.mjs`, tire da lista `added` as ferramentas que a versão
   nova já publicou.

### Quando sobe

A base sobe a cada versão publicada do MCP, num PR próprio, depois do `release:verificar`.
Entre uma versão e a outra, a lista `MUDANCAS_DE_PROPOSITO` do teste guarda cada diferença de
propósito contra a base, e a lista `added` do gate de tarballs, cada ferramenta nova desde ela.
Na base 1.1.0, as duas continuam vazias: contra a 1.0.0, ela só acrescentou campos e valores ao
público das campanhas de e-mail, sem ferramenta nova.

## `release-0.6.0-tools.json`: a base antiga

O `tools/list` do 0.6.0, só com o nome e o `inputSchema` de cada ferramenta. Os gates do
pacote não a usam mais: a comparação de entrada saiu do `release-compatibility.test.ts` (a
0.30.0 publicada aceita toda entrada que o 0.6.0 aceitava, menos os provedores de IA
retirados na botozap#787, que já saíram publicados), e o gate de tarballs passou para o
`mcp-publicado.json`. Ela fica só para o empacotamento do plugin do ChatGPT
(`plugins/botozap/scripts/package.py` e o teste dele), que junta os nomes dela aos do
`src`.
