#!/usr/bin/env bash
# Ensaio da publicação num registro local (botozap#423, fase 4). Roda o
# preparar, o publicar e o verificar do scripts/publicar.mjs, os mesmos do
# docs/publicacao.md, contra um Verdaccio só desta rodada:
#
#   - ele trabalha numa cópia do commit atual, uma worktree na pasta da rodada,
#     e o checkout de quem roda não muda. Se houver changeset pendente, a cópia
#     roda o `pnpm changeset version` e grava o resultado num commit local, como
#     o PR chore(release) vai fazer: o ensaio publica as versões que vão sair;
#   - o Verdaccio escuta só em 127.0.0.1, sem uplink: o @botozap/* existe só
#     nele, e ele não fala com nenhum outro registro;
#   - o npm e o pnpm usam um npmrc da rodada (NPM_CONFIG_USERCONFIG), com o
#     escopo @botozap apontando para o Verdaccio e o token de um usuário de teste
#     criado na hora. O npmrc de quem roda não é lido, então nenhuma credencial
#     de outro registro entra no ensaio;
#   - o publicar roda com a guarda de rede do cliente de referência da CLI
#     (scripts/cliente-cli-rede.cjs), que barra no npm qualquer conexão para fora
#     da máquina; uma conexão barrada reprova o ensaio;
#   - no fim, ou se o ensaio for interrompido (Ctrl-C, SIGTERM, SIGHUP), o
#     Verdaccio e o passo em andamento param, com os processos filhos, e a
#     cópia e a pasta da rodada são apagadas.
#
# As dependências de terceiros do consumidor do verificar vêm do registro
# padrão, por leitura, como no gate:tarballs.
#
# Uso: pnpm release:ensaio   (de um checkout limpo; qualquer branch)
set -euo pipefail
# Cada processo em segundo plano ganha o próprio grupo: o encerrar derruba o
# grupo inteiro (o pnpm e o Verdaccio; o publicar e o build, os gates e o npm
# que ele chama), sem depender de o pai repassar o sinal.
set -m

VERDACCIO=7.1.3
RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [[ -n "$(git -C "$RAIZ" status --porcelain)" ]]; then
  echo "a árvore tem alterações: o ensaio publica o commit atual, rode de um checkout limpo" >&2
  exit 1
fi
ENSAIO="$(mktemp -d "${TMPDIR:-/tmp}/botozap-ensaio.XXXXXX")"
COPIA="$ENSAIO/copia"
PORTA="$(node -e 'const s = require("node:net").createServer(); s.listen(0, "127.0.0.1", () => { console.log(s.address().port); s.close(); })')"
REGISTRO="http://127.0.0.1:$PORTA/"

VERDACCIO_PID=""
PASSO_PID=""

encerrar() {
  # O pnpm repassa o Ctrl-C e o SIGTERM ao script: o segundo sinal chega aqui e
  # não pode interromper a limpeza.
  trap '' INT TERM HUP
  trap - EXIT
  local pid
  for pid in $PASSO_PID $VERDACCIO_PID; do
    kill -TERM -- "-$pid" 2>/dev/null || true
    wait "$pid" 2>/dev/null || true
  done
  cd "$RAIZ"
  git worktree remove --force "$COPIA" 2>/dev/null || true
  rm -rf "$ENSAIO"
}
trap encerrar EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP

# Roda um passo em segundo plano e espera por ele: o bash só atende um sinal
# depois que o comando em primeiro plano termina, e o `wait` é interrompido na
# hora. A entrada vem do /dev/null: o ensaio não pergunta nada.
passo() {
  "$@" </dev/null &
  PASSO_PID=$!
  wait "$PASSO_PID"
  PASSO_PID=""
}

# Caminhos absolutos: o Verdaccio lê o do log a partir da pasta de quem o roda.
VERDACCIO_DIR="$ENSAIO/verdaccio"
mkdir -p "$VERDACCIO_DIR"
cat >"$VERDACCIO_DIR/config.yaml" <<YAML
storage: $VERDACCIO_DIR/storage
auth:
  htpasswd:
    file: $VERDACCIO_DIR/htpasswd
    max_users: 1
uplinks: {}
packages:
  '@botozap/*':
    access: \$all
    publish: \$authenticated
log: { type: file, path: $VERDACCIO_DIR/verdaccio.log, level: http }
YAML

pnpm dlx "verdaccio@$VERDACCIO" --config "$VERDACCIO_DIR/config.yaml" --listen "127.0.0.1:$PORTA" \
  >"$VERDACCIO_DIR/saida.log" 2>&1 </dev/null &
VERDACCIO_PID=$!
for _ in $(seq 1 120); do
  curl -fsS "${REGISTRO}-/ping" >/dev/null 2>&1 && break
  sleep 1
done
if ! curl -fsS "${REGISTRO}-/ping" >/dev/null 2>&1; then
  echo "o Verdaccio não subiu em $REGISTRO:" >&2
  tail -20 "$VERDACCIO_DIR/saida.log" >&2
  exit 1
fi

# Usuário de teste com senha da rodada; o Verdaccio devolve o token.
SENHA="$(node -p 'require("node:crypto").randomBytes(16).toString("hex")')"
TOKEN="$(curl -fsS -X PUT -H 'content-type: application/json' \
  -d "{\"name\":\"ensaio\",\"password\":\"$SENHA\"}" \
  "${REGISTRO}-/user/org.couchdb.user:ensaio" | node -p 'JSON.parse(require("node:fs").readFileSync(0, "utf8")).token')"
printf '@botozap:registry=%s\n//127.0.0.1:%s/:_authToken=%s\n' "$REGISTRO" "$PORTA" "$TOKEN" >"$ENSAIO/npmrc"
export NPM_CONFIG_USERCONFIG="$ENSAIO/npmrc"
# O aviso de versão nova do npm consulta o registro público; aqui ele seria
# uma conexão barrada sem relação com a publicação.
export NPM_CONFIG_UPDATE_NOTIFIER=false

# A cópia do commit atual. Com changeset pendente, ela faz o que o PR
# chore(release) vai fazer, num commit que só existe nela.
passo git -C "$RAIZ" worktree add --quiet --detach "$COPIA" HEAD
cd "$COPIA"
passo pnpm install --frozen-lockfile --prefer-offline
passo pnpm changeset version
if [[ -n "$(git status --porcelain)" ]]; then
  echo "Changesets pendentes: a cópia rodou o pnpm changeset version, como o PR chore(release) vai fazer."
  passo git add --all
  passo git -c user.name=ensaio -c user.email=ensaio@127.0.0.1 -c commit.gpgsign=false \
    commit --quiet --message "ensaio: pnpm changeset version"
fi

passo node scripts/publicar.mjs preparar --saida "$ENSAIO/pacotes"
passo env CLIENTE_CLI_REDE="$ENSAIO/rede.log" NODE_OPTIONS="--require $COPIA/scripts/cliente-cli-rede.cjs" \
  node scripts/publicar.mjs publicar "$ENSAIO/pacotes"
passo node scripts/publicar.mjs verificar "$ENSAIO/pacotes"

if [[ -s "$ENSAIO/rede.log" ]]; then
  echo "O publicar tentou conexões para fora da máquina:" >&2
  cat "$ENSAIO/rede.log" >&2
  exit 1
fi
echo
echo "Pedidos de publicação que o Verdaccio recebeu:"
grep -E "<-- 201.*'PUT /@botozap" "$VERDACCIO_DIR/verdaccio.log" || true
echo
cat "$ENSAIO/pacotes/publicacao.json"
echo
echo "Ensaio aprovado em $REGISTRO: nenhuma conexão para fora da máquina no publicar."
