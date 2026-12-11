#!/usr/bin/env bash
# Ensaio da publicação num registro local (botozap#423, fase 4). Roda o
# preparar, o publicar e o verificar do scripts/publicar.mjs, os mesmos do
# docs/publicacao.md, contra um Verdaccio só desta rodada, por dois caminhos:
#
#   - latest: as versões que a main vai publicar. O ensaio trabalha numa cópia do
#     commit atual, uma worktree na pasta da rodada, e o checkout de quem roda não
#     muda. Se houver changeset pendente, a cópia roda o `pnpm changeset version`
#     e grava o resultado num commit local, como o PR chore(release) vai fazer;
#   - next: um rc sintético, feito na mesma cópia depois do caminho latest, pelo
#     modo pre do Changesets (`pre enter rc`, um changeset major dos três e o
#     `version`), como o roteiro manda fazer para a 1.0. O pre.json, o changeset
#     e as versões existem só num commit local da cópia. Com a main já no modo
#     pre, o caminho latest publica o rc dela, e o next, o rc seguinte;
#   - depois de cada caminho, o ensaio lê as dist-tags do Verdaccio e confere, por
#     fora do publicar, que a versão estável está na latest e o rc na next, sem
#     mudar a latest. Confere também que cada passo do gate deixou a marca dele
#     no log: um passo que sai com 0 sem conferir reprova o ensaio;
#   - o Verdaccio escuta só em 127.0.0.1, sem uplink: o @botozap/* existe só
#     nele, e ele não fala com nenhum outro registro;
#   - o npm e o pnpm usam um npmrc da rodada (NPM_CONFIG_USERCONFIG), com o
#     escopo @botozap apontando para o Verdaccio e o token de um usuário de teste
#     criado na hora. O npmrc de quem roda não é lido, então nenhuma credencial
#     de outro registro entra no ensaio;
#   - o publicar e as leituras das dist-tags rodam com a guarda de rede do
#     cliente de referência da CLI (scripts/cliente-cli-rede.cjs), que barra no
#     npm qualquer conexão para fora da máquina; uma conexão barrada reprova o
#     ensaio. Antes, o ensaio prova que a guarda pega o npm e que o publicar
#     recusa um registro que não é da máquina sem tentar conexão nenhuma. O
#     registro de fora é um domínio .invalid, que não existe;
#   - o NODE_ENV e a cor do ambiente de quem roda não mudam o resultado: o
#     ensaio tira o NODE_ENV, lê a porta sem cor e tira os códigos de cor antes
#     de contar no log;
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
# Com NODE_ENV=production, o logger do Verdaccio grava o log em JSON, e a lista
# dos pedidos de publicação sairia vazia.
unset NODE_ENV

VERDACCIO=7.1.3
RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [[ -n "$(git -C "$RAIZ" status --porcelain)" ]]; then
  echo "a árvore tem alterações: o ensaio publica o commit atual, rode de um checkout limpo" >&2
  exit 1
fi
ENSAIO="$(mktemp -d "${TMPDIR:-/tmp}/botozap-ensaio.XXXXXX")"
COPIA="$ENSAIO/copia"
# O registro que não é da máquina, para a prova da guarda e da recusa. O .invalid
# é reservado (RFC 2606): mesmo sem a guarda, o pedido não chegaria a registro
# nenhum.
EXTERNO="https://registro-externo.invalid/"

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

# A porta vai pelo stdout cru: com FORCE_COLOR, o console.log colore o número, e
# o Verdaccio recusaria o endereço.
PORTA="$(node -e 'const s = require("node:net").createServer(); s.listen(0, "127.0.0.1", () => { process.stdout.write(String(s.address().port)); s.close(); })')"
if [[ ! "$PORTA" =~ ^[0-9]+$ ]]; then
  echo "porta inválida para o Verdaccio: $PORTA" >&2
  exit 1
fi
REGISTRO="http://127.0.0.1:$PORTA/"

# Roda um passo em segundo plano e espera por ele: o bash só atende um sinal
# depois que o comando em primeiro plano termina, e o `wait` é interrompido na
# hora. A entrada vem do /dev/null: o ensaio não pergunta nada.
passo() {
  "$@" </dev/null &
  PASSO_PID=$!
  wait "$PASSO_PID"
  PASSO_PID=""
}

# O preparar e o verificar, com a saída também no log do caminho, de onde saem as
# marcas dos passos do gate. O bash de fora é o líder do grupo do passo: o
# encerrar derruba o pipe inteiro, e o wait só volta depois que o tee gravou
# tudo.
passo_do_gate() {
  local log="$1"
  shift
  # shellcheck disable=SC2016 # o "$@" e o "$0" são do bash de dentro
  passo bash -o pipefail -c '"$@" 2>&1 | tee -a "$0"' "$log" "$@"
}

# O texto sem os códigos de cor (ANSI), para nenhuma contagem depender do ambiente.
sem_cor() {
  sed $'s/\x1b\\[[0-9;]*[A-Za-z]//g' "$@"
}

# Cada passo do gate deixa uma marca no log quando confere; o que sai com 0 sem
# conferir não deixa (foi o que a guarda de módulo principal fez numa pasta com
# link no caminho, como o TMPDIR do macOS). Por caminho, o preparar valida os
# três tarballs e roda o gate:tarballs e o gate:tipos-sdk, e o verificar roda o
# gate:tarballs no registro. Cada linha de MARCAS é "conta|passo|trecho": o passo
# é o script que imprime a linha, e um comentário junto dela avisa da marca.
conferir_gate() {
  local caminho="$1" esperado passo marca achado falhou=""
  echo "Passos do gate no caminho $caminho:"
  while IFS='|' read -r esperado passo marca; do
    achado="$(sem_cor "$ENSAIO/gate-$caminho.log" | grep -cF -- "$marca" || true)"
    echo "  $achado de $esperado: $marca"
    (( achado == esperado )) && continue
    falhou+=$'\n'"  $passo ($achado de $esperado, \"$marca\"): "
    if (( achado < esperado )); then
      falhou+="ele saiu sem conferir, ou a frase dele mudou e a marca daqui não"
    else
      falhou+="ele rodou a mais, ou outra linha do log tem o mesmo trecho"
    fi
  done <<'MARCAS'
3|scripts/verify-package.mjs|tarball validado: @botozap/
2|scripts/verify-exports.mjs|: todo export de valor dos tipos existe no JS
2|scripts/cliente-cli.mjs|Cliente de referência da CLI:
2|scripts/packed-tools-only.mjs|clean tarball tools-only: ok
1|scripts/consumidores-sdk.sh|Tipos do SDK compilam em
1|scripts/publicar.mjs (conferir-instalacao)|O consumidor do registro instalou os bytes validados
1|scripts/publicar.mjs (verificar)|Verificado no registro.
MARCAS
  if [[ -n "$falhou" ]]; then
    echo "a conta das marcas do gate não bate no caminho $caminho:$falhou" >&2
    exit 1
  fi
}

# Roda um comando com a guarda de rede: a conexão para fora da máquina é
# barrada, e o destino vai para o arquivo do primeiro argumento.
com_guarda() {
  local log="$1"
  shift
  env CLIENTE_CLI_REDE="$log" NODE_OPTIONS="--require $COPIA/scripts/cliente-cli-rede.cjs" "$@"
}

# Grava na cópia o que o Changesets mudou, num commit que só existe nela.
commit_na_copia() {
  passo git add --all
  passo git -c user.name=ensaio -c user.email=ensaio@127.0.0.1 -c commit.gpgsign=false \
    commit --quiet --message "$1"
}

# As dist-tags dos três no Verdaccio, num objeto por pacote, lidas com a guarda.
dist_tags() {
  com_guarda "$ENSAIO/rede.log" node - <<'JS'
const { execFileSync } = require("node:child_process");
const tags = {};
for (const nome of ["@botozap/sdk", "@botozap/cli", "@botozap/mcp"]) {
  tags[nome] = JSON.parse(execFileSync("npm", ["view", nome, "dist-tags", "--json"], { encoding: "utf8" }));
}
console.log(JSON.stringify(tags));
JS
}

# Confere, pelas dist-tags lidas antes ($1) e depois ($2) de um caminho, que cada
# pacote da cópia está no canal da versão dele: a estável na latest; o rc na next,
# sem mudar a latest. Com "rc" no terceiro argumento, os três têm de ser rc, e a
# latest de antes tem de existir.
conferir_canais() {
  node - "$1" "$2" "${3:-}" <<'JS'
const { readFileSync } = require("node:fs");
const [antes, depois] = [process.argv[2], process.argv[3]].map((arquivo) => JSON.parse(readFileSync(arquivo, "utf8")));
const soRc = process.argv[4] === "rc";
const falhas = [];
for (const chave of ["sdk", "cli", "mcp"]) {
  const { name, version } = JSON.parse(readFileSync(`packages/${chave}/package.json`, "utf8"));
  const [a, d] = [antes[name] ?? {}, depois[name] ?? {}];
  const rc = /-rc\.\d+$/.test(version);
  console.log(`  ${name}@${version}: latest ${d.latest ?? "nenhuma"}, next ${d.next ?? "nenhuma"} (antes: latest ${a.latest ?? "nenhuma"})`);
  if (soRc && !rc) falhas.push(`${name}@${version} não é um rc`);
  if (soRc && a.latest === undefined) falhas.push(`${name} não tinha latest antes do rc: o ensaio não prova que ela fica`);
  if (!rc && d.latest !== version) falhas.push(`${name}@${version} é estável, e a latest aponta para ${d.latest ?? "nada"}`);
  if (rc && d.next !== version) falhas.push(`${name}@${version} é rc, e a next aponta para ${d.next ?? "nada"}`);
  if (rc && a.latest !== undefined && d.latest !== a.latest) falhas.push(`${name}: o rc mudou a latest de ${a.latest} para ${d.latest ?? "nada"}`);
}
if (falhas.length > 0) {
  console.error(`as dist-tags do Verdaccio não batem com as versões:\n  - ${falhas.join("\n  - ")}`);
  process.exit(1);
}
JS
}

# O publicar recusa um registro que não é da máquina antes de qualquer conexão:
# com o @botozap apontando para o EXTERNO, sem credencial, ele sai com erro, sem
# tentar conexão e sem gravar nada na pasta.
recusa_externo() {
  local pasta="$1" saida
  printf '@botozap:registry=%s\n' "$EXTERNO" >"$ENSAIO/npmrc-externo"
  cp "$pasta/publicacao.json" "$ENSAIO/publicacao-antes-da-recusa.json"
  if saida="$(com_guarda "$ENSAIO/rede-recusa.log" env NPM_CONFIG_USERCONFIG="$ENSAIO/npmrc-externo" \
    node scripts/publicar.mjs publicar "$pasta" </dev/null 2>&1)"; then
    printf 'o publicar aceitou o registro %s:\n%s\n' "$EXTERNO" "$saida" >&2
    exit 1
  fi
  if [[ "$saida" != *"só se publica num registro da própria máquina"* ]]; then
    printf 'o publicar falhou em %s por outro motivo:\n%s\n' "$EXTERNO" "$saida" >&2
    exit 1
  fi
  if [[ -s "$ENSAIO/rede-recusa.log" ]] || ! cmp -s "$pasta/publicacao.json" "$ENSAIO/publicacao-antes-da-recusa.json"; then
    echo "o publicar recusou $EXTERNO, mas tentou conexão ou mexeu na pasta" >&2
    exit 1
  fi
  echo "O publicar recusou $EXTERNO sem tentar conexão:${saida}"
}

# Publica a pasta do caminho no Verdaccio, com a guarda, e instala de volta pelo
# verificar.
publicar_e_verificar() {
  passo com_guarda "$ENSAIO/rede.log" node scripts/publicar.mjs publicar "$ENSAIO/$1"
  passo_do_gate "$ENSAIO/gate-$1.log" node scripts/publicar.mjs verificar "$ENSAIO/$1"
}

# Caminhos absolutos: o Verdaccio lê o do log a partir da pasta de quem o roda.
# O log sai sem cor, pela config e pelo ambiente do processo: com CI ou
# FORCE_COLOR, o Verdaccio colore, e a contagem dos pedidos de publicação no fim
# não acharia as linhas.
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
log: { type: file, path: $VERDACCIO_DIR/verdaccio.log, level: http, colors: false }
YAML

inicio=$SECONDS
env -u FORCE_COLOR NO_COLOR=1 pnpm dlx "verdaccio@$VERDACCIO" --config "$VERDACCIO_DIR/config.yaml" --listen "127.0.0.1:$PORTA" \
  >"$VERDACCIO_DIR/saida.log" 2>&1 </dev/null &
VERDACCIO_PID=$!
for _ in $(seq 1 120); do
  curl -fsS "${REGISTRO}-/ping" >/dev/null 2>&1 && break
  # O Verdaccio que já parou não sobe mais: reprova na hora, com o log dele.
  kill -0 "$VERDACCIO_PID" 2>/dev/null || break
  sleep 1
done
if ! curl -fsS "${REGISTRO}-/ping" >/dev/null 2>&1; then
  echo "o Verdaccio não subiu em $REGISTRO:" >&2
  tail -20 "$VERDACCIO_DIR/saida.log" >&2
  exit 1
fi
echo "Verdaccio $VERDACCIO no ar em $REGISTRO em $((SECONDS - inicio)) s, com o download pelo pnpm dlx."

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

# A cópia do commit atual.
passo git -C "$RAIZ" worktree add --quiet --detach "$COPIA" HEAD
cd "$COPIA"
passo pnpm install --frozen-lockfile --prefer-offline

# A guarda pega o npm: uma leitura no registro de fora, com a mesma guarda do
# publicar, é barrada antes de sair da máquina. Sem isso, a guarda vazia no fim
# não provaria nada.
com_guarda "$ENSAIO/rede-sentinela.log" npm view @botozap/sdk version "--@botozap:registry=$EXTERNO" \
  --fetch-retries=0 >/dev/null 2>&1 || true
if [[ ! -s "$ENSAIO/rede-sentinela.log" ]]; then
  echo "a guarda de rede não barrou o npm: o ensaio não provaria que o publicar fica na máquina" >&2
  exit 1
fi
echo "A guarda de rede pega o npm: barrou $(cut -d' ' -f1 "$ENSAIO/rede-sentinela.log")."

echo
echo "== Caminho latest: as versões da main =="
inicio=$SECONDS
# Com changeset pendente, a cópia faz o que o PR chore(release) vai fazer.
passo pnpm changeset version
if [[ -n "$(git status --porcelain)" ]]; then
  echo "Changesets pendentes: a cópia rodou o pnpm changeset version, como o PR chore(release) vai fazer."
  commit_na_copia "ensaio: pnpm changeset version"
fi
passo_do_gate "$ENSAIO/gate-latest.log" node scripts/publicar.mjs preparar --saida "$ENSAIO/latest"
recusa_externo "$ENSAIO/latest"
# O Verdaccio da rodada começa vazio.
echo '{}' >"$ENSAIO/tags-inicio.json"
publicar_e_verificar latest
dist_tags >"$ENSAIO/tags-latest.json"
echo "Dist-tags no Verdaccio depois do caminho latest:"
conferir_canais "$ENSAIO/tags-inicio.json" "$ENSAIO/tags-latest.json"
conferir_gate latest
echo "Caminho latest aprovado em $((SECONDS - inicio)) s."

echo
echo "== Caminho next: rc sintético pelo modo pre do Changesets =="
inicio=$SECONDS
[[ -f .changeset/pre.json ]] || passo pnpm changeset pre enter rc
printf '%s\n' '---' '"@botozap/sdk": major' '"@botozap/cli": major' '"@botozap/mcp": major' '---' '' \
  'Ensaio da publicação: rc sintético, só na cópia do ensaio.' >.changeset/ensaio-rc-sintetico.md
passo pnpm changeset version
commit_na_copia "ensaio: rc sintético pelo modo pre"
passo_do_gate "$ENSAIO/gate-next.log" node scripts/publicar.mjs preparar --saida "$ENSAIO/next"
publicar_e_verificar next
dist_tags >"$ENSAIO/tags-next.json"
echo "Dist-tags no Verdaccio depois do caminho next:"
conferir_canais "$ENSAIO/tags-latest.json" "$ENSAIO/tags-next.json" rc
conferir_gate next
echo "Caminho next aprovado em $((SECONDS - inicio)) s."

if [[ -s "$ENSAIO/rede.log" ]]; then
  echo "O publicar ou a leitura das dist-tags tentou conexões para fora da máquina:" >&2
  cat "$ENSAIO/rede.log" >&2
  exit 1
fi
# Cada caminho publica os três: o Verdaccio aceitou seis pedidos de publicação.
PUTS="$(sem_cor "$VERDACCIO_DIR/verdaccio.log" | grep -E "<-- 201, .*'PUT /@botozap%2f(sdk|cli|mcp)'" || true)"
echo
echo "Pedidos de publicação que o Verdaccio aceitou:"
echo "$PUTS"
if [[ "$(grep -c . <<<"$PUTS")" != 6 ]]; then
  echo "o Verdaccio devia ter aceitado seis pedidos de publicação, três por caminho" >&2
  exit 1
fi
for caminho in latest next; do
  echo
  echo "publicacao.json do caminho $caminho:"
  cat "$ENSAIO/$caminho/publicacao.json"
done
echo
echo "Ensaio aprovado em $REGISTRO, nos caminhos latest e next, em $SECONDS s: nenhuma conexão para fora da máquina no publicar."
