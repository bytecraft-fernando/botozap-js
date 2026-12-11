#!/usr/bin/env bash
# Gate dos artefatos: instala o SDK, a CLI e o MCP num projeto vazio e prova os
# imports ESM e CJS, os tipos, os bins, a CLI em script e um cliente MCP real.
#
#   release-gate-tarballs.sh                      empacota os três agora (o CI)
#   release-gate-tarballs.sh --tarballs <pasta>   usa o sdk.tgz, o cli.tgz e o mcp.tgz
#                                                 da pasta (o preparar do publicar.mjs)
#   release-gate-tarballs.sh --registro <pasta>   instala do registro configurado as
#                                                 versões do publicacao.json da pasta,
#                                                 sem override (o verificar)
#
# Com tarballs, o manifesto de cada um é conferido antes do override que liga a
# CLI e o MCP ao SDK local. No registro não há override: o consumidor instala o
# que um usuário instalaria, e o publicar.mjs confere os bytes contra o
# publicacao.json.
set -euo pipefail

uso() {
  echo "uso: release-gate-tarballs.sh [--tarballs <pasta> | --registro <pasta da publicação>]" >&2
  exit 2
}
GATE_MODO=pacotes
case "${1:-}" in
  "") [[ $# -eq 0 ]] || uso ;;
  --tarballs | --registro)
    [[ $# -eq 2 && -d "$2" ]] || uso
    GATE_MODO="${1#--}"
    GATE_ORIGEM="$(cd "$2" && pwd)"
    ;;
  *) uso ;;
esac

# O caminho físico (-P). Numa pasta com link no caminho (o TMPDIR do macOS, onde
# o ensaio põe a cópia, é /var -> /private/var), o verify-package, o
# verify-exports, o cliente da CLI e o conferir-instalacao saíam com 0 sem
# conferir nada, porque a guarda deles comparava o caminho lógico com o
# `import.meta.url`, que o Node resolve sem link. A guarda agora compara o
# caminho real (scripts/principal.mjs); o -P fica como segunda proteção.
GATE_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
GATE_TMP="$(mktemp -d "${TMPDIR:-/tmp}/botozap-release-gate.XXXXXX")"
GATE_TARBALL_DIR="$GATE_TMP/tarballs"
GATE_CONSUMER_DIR="$GATE_TMP/consumer"

cleanup_release_gate() {
  rm -rf "$GATE_TMP"
}
trap cleanup_release_gate EXIT

mkdir -p "$GATE_TARBALL_DIR" "$GATE_CONSUMER_DIR"

if [[ "$GATE_MODO" == pacotes ]]; then
  (cd "$GATE_ROOT/packages/sdk" && pnpm pack --out "$GATE_TARBALL_DIR/sdk.tgz")
  (cd "$GATE_ROOT/packages/cli" && pnpm pack --out "$GATE_TARBALL_DIR/cli.tgz")
  (cd "$GATE_ROOT/packages/mcp" && pnpm pack --out "$GATE_TARBALL_DIR/mcp.tgz")
elif [[ "$GATE_MODO" == tarballs ]]; then
  GATE_TARBALL_DIR="$GATE_ORIGEM"
fi

if [[ "$GATE_MODO" != registro ]]; then
  for package_name in sdk cli mcp; do
    # Validar ANTES do override usado para testar candidatos ainda não publicados.
    # Caso contrário, workspace:* pode ser mascarado pelo SDK local (#209).
    node "$GATE_ROOT/scripts/verify-package.mjs" \
      "$GATE_TARBALL_DIR/$package_name.tgz" \
      "$GATE_ROOT/packages/$package_name/package.json" \
      "$GATE_ROOT/packages/sdk/package.json"
    if tar -tzf "$GATE_TARBALL_DIR/$package_name.tgz" \
      | grep -E '/(src|tests?|scripts)/|/\.env|node_modules/'; then
      echo "tarball $package_name contém arquivos que não devem ser publicados" >&2
      exit 1
    fi
  done
fi

cd "$GATE_CONSUMER_DIR"
printf '{ "name": "botozap-release-consumer", "private": true }\n' > package.json
if [[ "$GATE_MODO" == registro ]]; then
  # Sem override. A versão acabou de sair: o @botozap/* fica fora do
  # minimumReleaseAge, que continua valendo para as dependências de terceiros.
  printf 'minimumReleaseAgeExclude:\n  - "@botozap/*"\n' > pnpm-workspace.yaml
  # shellcheck disable=SC2016 # o trecho entre aspas simples é JavaScript, não shell
  read -r -a GATE_VERSOES < <(node -e '
    const r = JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8"));
    console.log(r.pacotes.map((p) => `${p.nome}@${p.versao}`).join(" "));
  ' "$GATE_ORIGEM/publicacao.json")
  pnpm add "${GATE_VERSOES[@]}"
  # Os bytes instalados são os validados, e a CLI e o MCP resolvem o SDK publicado junto.
  node "$GATE_ROOT/scripts/publicar.mjs" conferir-instalacao "$GATE_CONSUMER_DIR" "$GATE_ORIGEM"
else
  printf 'overrides:\n  "@botozap/sdk": "file:%s/sdk.tgz"\n' "$GATE_TARBALL_DIR" \
    > pnpm-workspace.yaml
  pnpm add \
    "$GATE_TARBALL_DIR/sdk.tgz" \
    "$GATE_TARBALL_DIR/cli.tgz" \
    "$GATE_TARBALL_DIR/mcp.tgz"
fi
pnpm add -D typescript@5.6 @modelcontextprotocol/sdk@1.32.2

node -e "import('@botozap/sdk').then(m => { if (typeof m.BotoZap !== 'function') process.exit(1) })"
node -e "if (typeof require('@botozap/sdk').BotoZap !== 'function') process.exit(1)"
# Todo valor que o d.ts anuncia precisa existir no JS, em ESM e em CJS.
node "$GATE_ROOT/scripts/verify-exports.mjs" "$GATE_CONSUMER_DIR" @botozap/sdk

printf '%s\n' \
  'import { BotoZap, type SendResult, type AiAgentConfig, type InstagramInteractivePayload, type UpdateMessengerProfileParams, type CreateMessageRuleParams, type CommentRuleMetrics, type InstagramCommentAi, type InstagramCommentAiRun, type InstagramCommentAiRepliedEvent } from "@botozap/sdk";' \
  'const boto = new BotoZap({ apiKey: "bz_sandbox_release_gate" });' \
  'export async function smoke(): Promise<SendResult> {' \
  '  return boto.messages.send({ to: "+5500000000001", text: "Olá 😀" });' \
  '}' \
  'const config: AiAgentConfig = { provider: "openai", system_prompt: "Atendimento" };' \
  'export const aiSmoke = () => boto.ai.agents.saveDraft({id:"agent",customer_id:"customer",name:"Agente",expected_revision:"9007199254740993",config});' \
  'const interactive: InstagramInteractivePayload = { type: "generic", elements: [{ title: "Produto", subtitle: "Disponível", buttons: [{ type: "postback", title: "Ver", payload: "produto" }] }] };' \
  'export const instagramSmoke = () => boto.messages.sendInteractive({ to: "17841400000000123", from: "channel", interactive, tag: "human_agent" });' \
  'const profilePatch: UpdateMessengerProfileParams = { ice_breakers: null, persistent_menu: [{ type: "web_url", title: "Loja", url: "https://example.com" }] };' \
  'export const profileSmoke = () => boto.channelAccounts.updateMessengerProfile("channel", profilePatch);' \
  'export const ruleSmoke = () => boto.channelAccounts.createCommentRule("channel", { dm_text: "Oi", keywords: ["preço"], excluded_keywords: [], reply_variations: [], next_post: true, dm_button_title: "Receber", delivery_text: "Aqui está", delivery_media: null });' \
  'const messageRule: CreateMessageRuleParams = { name: "Preço", trigger: "keyword", keywords: ["preço"], actions: [{type:"message",message:{type:"text",text:"Oi"}},{type:"agent",router_id:"router"},{type:"stage",stage_id:null},{type:"tags",add:["novo"]},{type:"assign",user_id:"user"}] };' \
  'export const messageRuleSmoke = () => boto.channelAccounts.createMessageRule("channel", messageRule);' \
  'export const metricsSmoke = (): Promise<CommentRuleMetrics> => boto.channelAccounts.getCommentRuleMetrics("channel", "rule", {from:"2026-10-01T00:00:00Z",to:"2026-11-01T00:00:00Z"});' \
  'export const commentAiSmoke = (): Promise<InstagramCommentAi> => boto.channelAccounts.getCommentAi("channel");' \
  'export const updateCommentAiSmoke = () => boto.channelAccounts.updateCommentAi("channel", {enabled:false,agent_id:null,daily_limit:50});' \
  'export const commentAiRunsSmoke = async (): Promise<InstagramCommentAiRun[]> => (await boto.channelAccounts.listCommentAiRuns("channel", {page:1,per_page:30})).data;' \
  'export const commentAiEventSmoke = (event: InstagramCommentAiRepliedEvent) => event.data.automation.execution_id;' \
  > index.ts
printf '%s\n' \
  '{ "compilerOptions": { "strict": true, "module": "nodenext", "moduleResolution": "nodenext", "target": "es2022", "noEmit": true } }' \
  > tsconfig.json
pnpm exec tsc -p tsconfig.json

./node_modules/.bin/botozap --version
./node_modules/.bin/botozap --help > /dev/null
# Cliente de referência: o bin instalado em script, com -o json, contra uma API falsa local.
node "$GATE_ROOT/scripts/cliente-cli.mjs" "$GATE_CONSUMER_DIR"

cp "$GATE_ROOT/scripts/packed-tools-only.mjs" ./packed-tools-only.mjs
cp "$GATE_ROOT/packages/mcp/tests/fixtures/mcp-publicado.json" ./mcp-publicado.json
node ./packed-tools-only.mjs
