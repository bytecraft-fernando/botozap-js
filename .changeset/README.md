# Changesets

Este diretório é usado pelo [Changesets](https://github.com/changesets/changesets)
para versionar os pacotes públicos (`@botozap/sdk`, `@botozap/cli`, `@botozap/mcp`).

- Nova mudança que afeta um pacote publicável: `pnpm changeset` e descreva.
- Versões seguem `0.x` até decisão explícita de estabilidade (ver roadmap E3).
- A publicação no npm não é automatizada: quem mantém os pacotes publica à mão,
  depois do `pnpm changeset version`, pelo roteiro de
  [`docs/publicacao.md`](../docs/publicacao.md). A candidata (`X.Y.Z-rc.N`) sai do
  modo pre (`pnpm changeset pre enter rc`), na dist-tag `next`.
- O `pnpm changeset publish` não se usa: ele publica as pastas sem os gates, e o
  `prepublishOnly` dos pacotes o recusa.
