# Changesets

Este diretório é usado pelo [Changesets](https://github.com/changesets/changesets)
para versionar os pacotes públicos (`@botozap/sdk`, `@botozap/cli`, `@botozap/mcp`).

- Nova mudança que afeta um pacote publicável: `pnpm changeset` e descreva.
- A `main` está no modo pre da 1.0 (`.changeset/pre.json`): cada `pnpm changeset version`
  com changeset novo gera o rc seguinte (`1.0.0-rc.1`, `1.0.0-rc.2`), e o
  `pnpm changeset pre exit`, seguido do `version`, leva à `1.0.0`. A partir dela, o número segue a
  [política de compatibilidade](../COMPATIBILITY.md#como-numeramos-as-versões): patch
  corrige, minor acrescenta e major quebra.
- A publicação no npm não é automatizada: quem mantém os pacotes publica à mão,
  depois do `pnpm changeset version`, pelo roteiro de
  [`docs/publicacao.md`](../docs/publicacao.md). A candidata (`X.Y.Z-rc.N`) sai do
  modo pre (`pnpm changeset pre enter rc`), na dist-tag `next`.
- O `pnpm changeset publish` não se usa: ele publica as pastas sem os gates, e o
  `prepublishOnly` dos pacotes o recusa.
