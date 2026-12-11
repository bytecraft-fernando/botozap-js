#!/usr/bin/env bash
# Gate de tipos do @botozap/sdk em projetos consumidores (botozap#423, fase 3).
#
# Empacota o SDK como o npm publicaria e compila os usos típicos de
# packages/sdk/tests/consumidores/usos.ts em três projetos pequenos, que
# instalam o tarball, não o código-fonte:
#
#   esm-nodenext  "type": "module", module e moduleResolution nodenext, @types/node,
#                 emitindo `.d.ts` como uma biblioteca
#   cjs-node16    "type": "commonjs", module e moduleResolution node16, @types/node,
#                 emitindo `.d.ts`, e também `import = require`
#   esm-bundler   module esnext, moduleResolution bundler, lib DOM sem @types/node,
#                 isolatedModules e verbatimModuleSyntax, como um app
#
# Cada projeto compila com o TypeScript mínimo da política (COMPATIBILITY.md,
# seção TypeScript) e com o atual, sempre com `skipLibCheck: false`, para o d.ts
# do SDK também passar pelo compilador de cada versão. O ESM tem de resolver
# `dist/index.d.ts`, e o CJS, `dist/index.d.cts` (a condição `require` do
# `exports`).
#
# Uso: pnpm build && pnpm gate:tipos-sdk
set -euo pipefail

# Versão do TypeScript e a @types/node 22 (o Node mínimo dos pacotes) que vai com
# ela. A do mínimo é a da dist-tag `ts5.0` da @types/node. Subir o mínimo segue o
# COMPATIBILITY.md; o atual acompanha a versão estável do TypeScript.
TYPESCRIPT_VERSOES=(
  "5.0.4 22.13.14"
  "7.0.2 22.20.7"
)
CONSUMIDORES=(esm-nodenext cjs-node16 esm-bundler)

GATE_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FONTE="$GATE_ROOT/packages/sdk/tests/consumidores"
GATE_TMP="$(mktemp -d "${TMPDIR:-/tmp}/botozap-consumidores-sdk.XXXXXX")"
trap 'rm -rf "$GATE_TMP"' EXIT

if [[ ! -f "$GATE_ROOT/packages/sdk/dist/index.d.cts" ]]; then
  echo "o SDK não foi construído: rode \`pnpm build\` antes" >&2
  exit 1
fi
(cd "$GATE_ROOT/packages/sdk" && pnpm pack --out "$GATE_TMP/sdk.tgz" >/dev/null)

falhas=()
for par in "${TYPESCRIPT_VERSOES[@]}"; do
  read -r typescript types_node <<<"$par"
  raiz="$GATE_TMP/typescript-$typescript"
  mkdir -p "$raiz"
  printf '{ "name": "botozap-consumidores", "private": true }\n' >"$raiz/package.json"
  (cd "$raiz" && pnpm add "$GATE_TMP/sdk.tgz" "typescript@$typescript" "@types/node@$types_node")
  tsc=(node "$raiz/node_modules/typescript/bin/tsc")

  for consumidor in "${CONSUMIDORES[@]}"; do
    projeto="$raiz/$consumidor"
    cp -R "$FONTE/$consumidor" "$projeto"
    cp "$FONTE/usos.ts" "$projeto/"
    echo "==> $consumidor, TypeScript $typescript"
    if ! (cd "$projeto" && "${tsc[@]}" -p .); then
      falhas+=("$consumidor, TypeScript $typescript: não compila")
      continue
    fi
    esperado="index.d.ts"
    [[ "$consumidor" == cjs-* ]] && esperado="index.d.cts"
    resolvido="$(cd "$projeto" && "${tsc[@]}" -p . --listFilesOnly | grep -oE '/@botozap/sdk/dist/[^/]+$' | sort -u | tr '\n' ' ' || true)"
    if [[ "$resolvido" != "/@botozap/sdk/dist/$esperado " ]]; then
      falhas+=("$consumidor, TypeScript $typescript: resolveu ${resolvido:-nada} em vez de dist/$esperado")
    fi
  done
done

if ((${#falhas[@]} > 0)); then
  printf '\nO SDK empacotado quebrou consumidores:\n' >&2
  printf '  - %s\n' "${falhas[@]}" >&2
  exit 1
fi
echo "Tipos do SDK compilam em ${#CONSUMIDORES[@]} consumidores com TypeScript $(printf '%s ' "${TYPESCRIPT_VERSOES[@]%% *}" | sed 's/ $//; s/ / e /')."
