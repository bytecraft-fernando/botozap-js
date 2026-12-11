#!/usr/bin/env bash
# Gate de tipos e de runtime do @botozap/sdk em projetos consumidores
# (botozap#423, fase 3).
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
# Runtime: os dois consumidores do Node também compilam `runtime.ts` e executam o
# JS gerado, que confere os contratos de runtime do SDK com `fetch` injetado e
# sem rede. O ESM tem de carregar `dist/index.js`, e o CJS, `dist/index.cjs`.
#
# Uso: pnpm build && pnpm gate:tipos-sdk
#      bash scripts/consumidores-sdk.sh --tarball <sdk.tgz>   (o tarball já empacotado
#      que o preparar do scripts/publicar.mjs vai publicar)
set -euo pipefail

SDK_TGZ=""
if [[ $# -gt 0 ]]; then
  if [[ $# -ne 2 || "$1" != --tarball || ! -f "$2" ]]; then
    echo "uso: consumidores-sdk.sh [--tarball <sdk.tgz>]" >&2
    exit 2
  fi
  SDK_TGZ="$(cd "$(dirname "$2")" && pwd)/$(basename "$2")"
fi

# Cada perna: a versão do TypeScript e a da @types/node. O mínimo vai com a
# dist-tag `ts5.0` da @types/node, da linha 22 (o Node mínimo dos pacotes). O
# atual vai com a @types/node de cada linha do Node com suporte, porque num
# consumidor sem lib DOM o `fetch`, o `Blob`, os `Headers` e o `AbortSignal` do
# d.ts do SDK vêm dela: a mais nova publicada há mais de um dia, para o pnpm não
# abrir exceção ao `minimumReleaseAge`. Subir o mínimo segue o COMPATIBILITY.md;
# o atual acompanha a versão estável do TypeScript e as linhas do Node.
PERNAS=(
  "5.0.4 22.13.14"
  "7.0.2 22.20.7"
  "7.0.2 24.19.4"
  "7.0.2 26.6.11"
)
# Cada consumidor e o JS do SDK que o runtime dele tem de carregar ("-": só tipos).
CONSUMIDORES=(
  "esm-nodenext index.js"
  "cjs-node16 index.cjs"
  "esm-bundler -"
)

GATE_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SDK="$GATE_ROOT/packages/sdk"
FONTE="$SDK/tests/consumidores"
GATE_TMP="$(mktemp -d "${TMPDIR:-/tmp}/botozap-consumidores-sdk.XXXXXX")"
trap 'rm -rf "$GATE_TMP"' EXIT

# O gate testa o dist: sem build, ou com um src mais novo que ele, testaria
# outro código que não o do checkout. O tsconfig.json conta porque os `.d.ts`
# saem dele. Com --tarball, o que se testa é o arquivo dado.
if [[ -z "$SDK_TGZ" ]]; then
  for artefato in index.js index.cjs index.d.ts index.d.cts; do
    if [[ ! -f "$SDK/dist/$artefato" ]]; then
      echo "o SDK não foi construído: rode \`pnpm build\` antes" >&2
      exit 1
    fi
    mais_novo="$(find "$SDK/src" "$SDK/tsup.config.ts" "$SDK/tsconfig.json" -type f -newer "$SDK/dist/$artefato" -print -quit)"
    if [[ -n "$mais_novo" ]]; then
      echo "o dist do SDK é mais velho que ${mais_novo#"$GATE_ROOT/"}: rode \`pnpm build\` antes" >&2
      exit 1
    fi
  done
  SDK_TGZ="$GATE_TMP/sdk.tgz"
  (cd "$SDK" && pnpm pack --out "$SDK_TGZ" >/dev/null)
fi

falhas=()
for perna in "${PERNAS[@]}"; do
  read -r typescript types_node <<<"$perna"
  rotulo="TypeScript $typescript, @types/node $types_node"
  raiz="$GATE_TMP/typescript-$typescript-node-$types_node"
  mkdir -p "$raiz"
  printf '{ "name": "botozap-consumidores", "private": true }\n' >"$raiz/package.json"
  (cd "$raiz" && pnpm add "$SDK_TGZ" "typescript@$typescript" "@types/node@$types_node")
  tsc=(node "$raiz/node_modules/typescript/bin/tsc")

  for item in "${CONSUMIDORES[@]}"; do
    read -r consumidor dist_js <<<"$item"
    projeto="$raiz/$consumidor"
    cp -R "$FONTE/$consumidor" "$projeto"
    cp "$FONTE/usos.ts" "$projeto/"
    [[ "$dist_js" == - ]] || cp "$FONTE/runtime.ts" "$projeto/"
    echo "==> $consumidor, $rotulo"
    if ! (cd "$projeto" && "${tsc[@]}" -p .); then
      falhas+=("$consumidor, $rotulo: não compila")
      continue
    fi
    esperado="index.d.ts"
    [[ "$consumidor" == cjs-* ]] && esperado="index.d.cts"
    resolvido="$(cd "$projeto" && "${tsc[@]}" -p . --listFilesOnly | grep -oE '/@botozap/sdk/dist/[^/]+$' | sort -u | tr '\n' ' ' || true)"
    if [[ "$resolvido" != "/@botozap/sdk/dist/$esperado " ]]; then
      falhas+=("$consumidor, $rotulo: resolveu ${resolvido:-nada} em vez de dist/$esperado")
    fi
    if [[ "$dist_js" != - ]] && ! (cd "$projeto" && BOTOZAP_SDK_DIST="$dist_js" node saida/runtime.js); then
      falhas+=("$consumidor, $rotulo: contratos de runtime falharam no dist/$dist_js")
    fi
  done
done

if ((${#falhas[@]} > 0)); then
  printf '\nO SDK empacotado quebrou consumidores:\n' >&2
  printf '  - %s\n' "${falhas[@]}" >&2
  exit 1
fi
resumo=""
for perna in "${PERNAS[@]}"; do
  read -r typescript types_node <<<"$perna"
  resumo+="${resumo:+; }$typescript com @types/node $types_node"
done
# Marca do ensaio: o scripts/ensaio-publicacao.sh conta as linhas com "Tipos do SDK compilam em" para
# saber que este passo conferiu. Quem mudar a frase muda também a linha dela no MARCAS de lá.
echo "Tipos do SDK compilam em ${#CONSUMIDORES[@]} consumidores, e o runtime passa no ESM e no CJS, com TypeScript $resumo."
