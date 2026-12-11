# Bases das versões publicadas do MCP

## `mcp-publicado.json`: a última versão publicada

O `tools/list` do `@botozap/mcp` publicado, coletado em memória a partir do tarball do npm,
sem chamar a API. Hoje é a **0.28.0** (sha256
`de72497531aa33d61acc34a72230d94ef2a12dcd68bf1ad01d587d3897061945`), a última no npm. A
0.29.0 foi versionada no repositório, mas não foi publicada.

O arquivo guarda:

- `provenance`: a versão, o endereço, o sha256 e a integridade do tarball, e as versões do
  `@botozap/sdk`, do SDK oficial do MCP, do zod e do zod-to-json-schema usadas na coleta.
- `perfis`: como cada catálogo foi montado (identidade, telas negociadas e variáveis de
  ambiente). São seis: a chave de produção (`completo`), a chave sandbox (`sandbox`) e a
  sessão OAuth do perfil `assistant`, cada uma sem e com as telas (`_com_telas`). Todas com
  todos os escopos.
- `tools`: cada ferramenta do catálogo mais largo (`completo_com_telas`), uma por linha, com
  os perfis em que aparece, o `inputSchema`, o `outputSchema` e as quatro dicas. Os schemas
  são iguais nos perfis da chave de produção e da sandbox, com e sem telas. O perfil
  `assistant` tem schemas próprios, revisados à parte e fora do contrato do pacote: dele a
  base guarda só em que perfil cada ferramenta está.

O `release-compatibility.test.ts` monta os mesmos seis catálogos com o código de hoje (o
módulo `scripts/catalogo-por-perfil.mjs` serve aos dois lados) e compara as ferramentas que
existem nas duas versões:

- `inputSchema`: toda entrada que a versão publicada aceitava continua aceita;
- `outputSchema`: todo campo e tipo continua, e a saída pode crescer;
- as quatro dicas (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`);
- o perfil: a ferramenta continua em cada catálogo em que estava.

A ferramenta que some do catálogo cai na base da superfície congelada, não aqui. Uma
diferença de propósito entra na lista `MUDANCAS_DE_PROPOSITO` do teste, uma por linha, com o
motivo e onde está escrita.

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
2. tire de `MUDANCAS_DE_PROPOSITO` o que a versão nova já publicou.

### Quando sobe

A base sobe para a **1.0.0** quando ela for publicada. A partir daí, a comparação é contra a
1.0.0, e as mudanças de propósito da fase 2 da botozap#423 saem da lista, porque já estarão
publicadas.

## `release-0.6.0-tools.json`: a base antiga

O `tools/list` do 0.6.0, só com o nome e o `inputSchema` de cada ferramenta. A comparação de
entrada contra ele saiu do `release-compatibility.test.ts`: a 0.28.0 publicada aceita toda
entrada que o 0.6.0 aceitava, menos os provedores de IA retirados (botozap#787), que já
saíram publicados. Hoje, só o gate de tarballs a usa: `scripts/packed-tools-only.mjs`
confere os nomes das ferramentas do pacote empacotado contra ela.
