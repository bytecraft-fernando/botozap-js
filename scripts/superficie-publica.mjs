// Inventário da superfície pública do SDK, da CLI e do MCP, lido dos pacotes
// construídos, e a trava que impede essa superfície de perder ou mudar algo.
//
//   pnpm build
//   node scripts/superficie-publica.mjs                 # o docs/superficie-publica.md
//   node scripts/superficie-publica.mjs --json          # o mesmo levantamento em JSON
//   node scripts/superficie-publica.mjs --conferir      # a trava (pnpm gate:superficie)
//   node scripts/superficie-publica.mjs --acrescentar   # leva o que entrou para a base
//   node scripts/superficie-publica.mjs --regerar --motivo "…"   # só quebra de propósito
//
// A base fica em scripts/superficie/: base.json (os nomes; veja superficie-base.mjs)
// e sdk.d.ts (a forma dos tipos do SDK; veja superficie-tipos-sdk.mjs). Ela só
// acrescenta: `--acrescentar` recusa gravar se algo da base sumiu ou mudou, e
// também regrava o docs/superficie-publica.md. Ramo novo que o COMPATIBILITY.md
// deixa entrar numa minor (valor de enum de resposta, formato novo escolhido por
// um campo como `kind`, valor novo no fim de uma tupla exportada como o
// `PLAN_ERROR_CODES`, com os tipos que derivam dela) passa com `--acrescentar`.
//
// `--regerar` grava a superfície de hoje por cima, inclusive o que saiu, e só com
// `--motivo`, que fica em scripts/superficie/regeneracoes.md com o que saiu ou
// mudou. Entre candidatas da 1.0, registra uma quebra documentada no guia de
// migração e no changeset. A partir da 1.0.0 estável, só cabe numa nova major.
// Antes da primeira candidata, também serviu para as remoções da fase 2 e para
// registrar limites que o código já aplicava.
//
// Nada aqui chama a API: o MCP é montado em memória com uma identidade que tem
// todos os escopos e um fetch que recusa qualquer requisição.
import { createRequire } from "node:module";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { acrescimos, compararBase, projetarBase, variaveisDoReadme, variaveisDoRemoto, variaveisLidas } from "./superficie-base.mjs";
import { conferirTiposSdk, normalizarDts } from "./superficie-tipos-sdk.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CAMINHO = {
  doc: join(ROOT, "docs/superficie-publica.md"),
  base: join(ROOT, "scripts/superficie/base.json"),
  baseSdk: join(ROOT, "scripts/superficie/sdk.d.ts"),
  dtsSdk: join(ROOT, "packages/sdk/dist/index.d.ts"),
  readmeMcp: join(ROOT, "packages/mcp/README.md"),
  compatibilidade: join(ROOT, "COMPATIBILITY.md"),
  registro: join(ROOT, "scripts/superficie/regeneracoes.md"),
};
const manifest = (name) =>
  JSON.parse(readFileSync(join(ROOT, "packages", name, "package.json"), "utf8"));
const load = (relative) => import(pathToFileURL(join(ROOT, relative)).href);
const requireFrom = (name) => createRequire(join(ROOT, "packages", name, "package.json"));

function sdkSurface() {
  const ts = requireFrom("sdk")("typescript");
  const entry = join(ROOT, "packages/sdk/dist/index.d.ts");
  const program = ts.createProgram([entry], { strict: true, noEmit: true });
  const checker = program.getTypeChecker();
  const kinds = [
    ["Classes", ts.SymbolFlags.Class],
    ["Funções", ts.SymbolFlags.Function],
    ["Constantes", ts.SymbolFlags.Variable],
    ["Interfaces", ts.SymbolFlags.Interface],
    ["Tipos", ts.SymbolFlags.TypeAlias],
    ["Enums", ts.SymbolFlags.Enum],
  ];
  // O que é `@internal` fica fora do contrato (COMPATIBILITY.md), da lista e da base.
  const internal = (symbol) =>
    (symbol.declarations ?? []).some((declaration) => ts.getJSDocTags(declaration).some((tag) => tag.tagName.text === "internal"));
  const exports = Object.fromEntries(kinds.map(([label]) => [label, []]));
  let client;
  for (const exported of checker.getExportsOfModule(checker.getSymbolAtLocation(program.getSourceFile(entry)))) {
    const symbol = exported.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported;
    const kind = kinds.find(([, flag]) => symbol.flags & flag);
    if (kind && !internal(symbol)) exports[kind[0]].push(exported.name);
    if (exported.name === "BotoZap") client = symbol;
  }
  for (const names of Object.values(exports)) names.sort();
  if (!client) throw new Error("o SDK não exporta BotoZap");

  const hidden = (property) =>
    property.name.startsWith("#") ||
    internal(property) ||
    (property.declarations ?? []).some(
      (declaration) =>
        (ts.getCombinedModifierFlags(declaration) & (ts.ModifierFlags.Private | ts.ModifierFlags.Protected)) !== 0,
    );
  const resources = [];
  const visit = (type, path, depth) => {
    const methods = [];
    const names = [];
    const children = [];
    for (const property of checker.getPropertiesOfType(type)) {
      if (hidden(property)) continue;
      const declaration = property.valueDeclaration ?? property.declarations?.[0];
      const propertyType = checker.getTypeOfSymbolAtLocation(property, declaration);
      const signatures = propertyType.getCallSignatures();
      if (signatures.length > 0) {
        names.push(property.name);
        for (const signature of signatures) {
          const text = checker.signatureToString(signature, undefined, ts.TypeFormatFlags.NoTruncation);
          methods.push(`${property.name}${text}`);
        }
      } else if (depth < 3 && propertyType.getSymbol()?.flags & ts.SymbolFlags.Class) {
        children.push([propertyType, `${path}.${property.name}`]);
      }
    }
    resources.push({ path, methods, names });
    for (const [childType, childPath] of children) visit(childType, childPath, depth + 1);
  };
  visit(checker.getDeclaredTypeOfSymbol(client), "client", 0);
  return { manifest: manifest("sdk"), exports, resources };
}

/** O que a base e a lista precisam de uma flag do commander. */
const option = (o) => ({
  flags: o.flags,
  long: o.long,
  short: o.short,
  required: o.required,
  optional: o.optional,
  variadic: o.variadic,
  mandatory: o.mandatory,
  defaultValue: o.defaultValue,
  argChoices: o.argChoices,
});

async function cliSurface() {
  // A mesma árvore do binário: o `createProgram` que o `index.ts` roda.
  const { createProgram } = await load("packages/cli/dist/program.js");
  const program = createProgram();
  const commands = [];
  const groupAliases = {};
  const walk = (command, path) => {
    for (const child of command.commands) {
      const words = [...path, child.name()];
      if (child.commands.length === 0 || child._actionHandler) {
        commands.push({
          command: words.join(" "),
          aliases: child.aliases(),
          args: child.registeredArguments.map(
            (argument) => (argument.required ? `<${argument.name()}>` : `[${argument.name()}]`) + (argument.variadic ? "..." : ""),
          ),
          options: child.options.map(option),
        });
      } else if (child.aliases().length) {
        groupAliases[words.join(" ")] = child.aliases();
      }
      walk(child, words);
    }
  };
  walk(program, ["botozap"]);
  commands.sort((a, b) => (a.command < b.command ? -1 : a.command > b.command ? 1 : 0));
  return { manifest: manifest("cli"), globalOptions: program.options.map(option), commands, groupAliases };
}

async function mcpSurface() {
  // Variáveis do MCP remoto do BotoZap mudam o catálogo (contas com as telas,
  // perfis OAuth). O inventário é o do pacote, então elas não valem aqui, mesmo
  // que estejam no shell de quem roda.
  for (const name of ["BOTOZAP_MCP_UI_ACCOUNTS", "BOTOZAP_MCP_OAUTH_CLIENT_PROFILES", "BOTOZAP_MCP_UI_DOMAIN"]) {
    delete process.env[name];
  }
  const require = requireFrom("mcp");
  const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
  const { InMemoryTransport } = require("@modelcontextprotocol/sdk/inMemory.js");
  const { SUPPORTED_PROTOCOL_VERSIONS } = require("@modelcontextprotocol/sdk/types.js");
  const { buildServer } = await load("packages/mcp/dist/server.js");
  const { EVENT_RESOURCE_POLICY, MCP_TOOL_POLICIES } = await load("packages/mcp/dist/permissions.js");
  const policies = [...Object.values(MCP_TOOL_POLICIES), EVENT_RESOURCE_POLICY];
  const identity = {
    account_id: "00000000-0000-4000-8000-000000000001",
    environment: "live",
    scopes: [...new Set(policies.flatMap((policy) => policy.requiredScopes))].sort(),
  };
  const oauthClient = "00000000-0000-4000-8000-0000000000aa";
  const assistantIdentity = {
    ...identity,
    auth_type: "oauth",
    client_id: oauthClient,
    user_id: "inventario",
    grant_id: "inventario",
    allowed_routes: [...new Set(policies.flatMap((policy) => policy.requiredRoutes ?? []))],
  };

  async function catalog(ui, who, env = {}) {
    const previous = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
    Object.assign(process.env, env);
    try {
      const server = await buildServer(
        {
          apiKey: "bz_live_inventario",
          uiEnabled: ui,
          fetch: async () => {
            throw new Error("o inventário não chama a API");
          },
        },
        who,
      );
      const capabilities = ui
        ? { extensions: { "io.modelcontextprotocol/ui": { mimeTypes: ["text/html;profile=mcp-app"] } } }
        : {};
      const client = new Client({ name: "inventario", version: "1" }, { capabilities });
      const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
      await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
      const declared = client.getServerCapabilities() ?? {};
      const result = {
        capabilities: declared,
        tools: (await client.listTools()).tools,
        resources: declared.resources ? (await client.listResources()).resources : [],
        templates: declared.resources ? (await client.listResourceTemplates()).resourceTemplates : [],
        prompts: declared.prompts ? (await client.listPrompts()).prompts : [],
      };
      await client.close();
      return result;
    } finally {
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  }

  const plain = await catalog(false, identity);
  const withUi = await catalog(true, identity);
  const assistant = await catalog(true, assistantIdentity, {
    BOTOZAP_MCP_OAUTH_CLIENT_PROFILES: `${oauthClient}:assistant`,
  });
  const inPlain = new Set(plain.tools.map((tool) => tool.name));
  const inAssistant = new Set(assistant.tools.map((tool) => tool.name));
  const tools = withUi.tools
    .map((tool) => ({
      name: tool.name,
      required: tool.inputSchema?.required ?? [],
      optional: Object.keys(tool.inputSchema?.properties ?? {}).filter(
        (key) => !(tool.inputSchema?.required ?? []).includes(key),
      ),
      output: Object.keys(tool.outputSchema?.properties ?? {}),
      outputUnion: Boolean(tool.outputSchema?.anyOf ?? tool.outputSchema?.oneOf),
      annotations: tool.annotations ?? {},
      catalogs: [inPlain.has(tool.name) ? "completo" : "só com UI", inAssistant.has(tool.name) ? "assistant" : null].filter(Boolean),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const source = join(ROOT, "packages/mcp/src");
  const env = variaveisLidas(requireFrom("sdk")("typescript"), readdirSync(source, { recursive: true })
    .filter((file) => String(file).endsWith(".ts"))
    .map((file) => readFileSync(join(source, String(file)), "utf8")));
  // As variáveis do contrato são as da tabela do README; as do MCP remoto, fora do
  // contrato, as que o COMPATIBILITY.md lista. Cada uma tem de ser lida pelo código,
  // e o código não lê nenhuma outra: renomear num lado só cai.
  const contractEnv = variaveisDoReadme(readFileSync(CAMINHO.readmeMcp, "utf8"));
  const remoteEnv = variaveisDoRemoto(readFileSync(CAMINHO.compatibilidade, "utf8"));

  return {
    manifest: manifest("mcp"),
    protocolVersions: SUPPORTED_PROTOCOL_VERSIONS,
    capabilities: plain.capabilities,
    env: [...env].sort(),
    contractEnv,
    remoteEnv,
    unreadEnv: [...contractEnv, ...remoteEnv].filter((name) => !env.has(name)),
    undocumentedEnv: [...env].filter((name) => !contractEnv.includes(name) && !remoteEnv.includes(name)).sort(),
    counts: { plain: plain.tools.length, withUi: withUi.tools.length, assistant: assistant.tools.length },
    templates: plain.templates.map((template) => ({
      uriTemplate: template.uriTemplate,
      mimeType: template.mimeType,
      name: template.name,
    })),
    uiResources: withUi.resources
      .map((resource) => ({ uri: resource.uri.replace(/\/[0-9a-f]{10}\.html$/, "/<hash>.html"), mimeType: resource.mimeType }))
      .sort((a, b) => a.uri.localeCompare(b.uri)),
    prompts: plain.prompts.map((prompt) => prompt.name),
    tools,
  };
}

const code = (text) => `\`${String(text).replaceAll("|", "\\|")}\``;
const list = (items) => (items.length ? items.map(code).join(", ") : "—");
const flag = (option) => [
  option.flags,
  option.defaultValue === undefined ? null : `(padrão: ${option.defaultValue})`,
  option.argChoices ? `(valores: ${option.argChoices.join(", ")})` : null,
  option.mandatory ? "(obrigatória)" : null,
].filter(Boolean).join(" ");
const hints = (annotations) =>
  [
    annotations.readOnlyHint ? "leitura" : null,
    annotations.destructiveHint ? "destrutiva" : null,
    annotations.idempotentHint ? "idempotente" : null,
    annotations.openWorldHint ? "fora da Conta" : null,
  ].filter(Boolean).join(", ") || "—";

function markdown({ sdk, cli, mcp }) {
  const methodCount = sdk.resources.reduce((total, resource) => total + resource.methods.length, 0);
  const exportCount = Object.values(sdk.exports).reduce((total, names) => total + names.length, 0);
  const lines = [
    "# Superfície pública dos pacotes",
    "",
    "Gerado por `node scripts/superficie-publica.mjs` a partir dos pacotes construídos",
    "(`pnpm build`). Não edite à mão: `node scripts/superficie-publica.mjs --acrescentar`",
    "regrava esta lista junto com a base congelada (`scripts/superficie/`), e o",
    "`pnpm gate:superficie` falha se ela estiver velha. O que desta lista é contrato, e o",
    "que não é, está no [COMPATIBILITY.md](../COMPATIBILITY.md). O que é `@internal` no",
    "SDK fica fora. A versão de cada pacote fica de fora: subir a versão não mexe nesta lista.",
    "",
    "| Pacote | Superfície |",
    "| --- | --- |",
    `| \`${sdk.manifest.name}\` | ${exportCount} exports, ${sdk.resources.length - 1} recursos, ${methodCount} métodos |`,
    `| \`${cli.manifest.name}\` | ${cli.commands.length} comandos, ${cli.globalOptions.length} opções globais |`,
    `| \`${mcp.manifest.name}\` | ${mcp.counts.plain} ferramentas no catálogo completo (${mcp.counts.withUi} com MCP Apps, ${mcp.counts.assistant} no perfil \`assistant\`), ${mcp.templates.length} template de resource, ${mcp.uiResources.length} resources de UI |`,
    "",
    "## SDK",
    "",
    `Node \`${sdk.manifest.engines?.node}\`. Entrada única \`${sdk.manifest.name}\`, em ESM e CJS, com tipos:`,
    "",
    "```json",
    JSON.stringify(sdk.manifest.exports, null, 2),
    "```",
    "",
    "### Exports",
    "",
  ];
  for (const [label, names] of Object.entries(sdk.exports)) {
    if (names.length) lines.push(`- **${label} (${names.length}):** ${list(names)}`);
  }
  lines.push("", "### Métodos", "");
  for (const resource of sdk.resources) {
    if (!resource.methods.length) continue;
    lines.push(`#### \`${resource.path}\``, "");
    for (const method of resource.methods) lines.push(`- ${code(method)}`);
    lines.push("");
  }
  lines.push(
    "## CLI",
    "",
    `Node \`${cli.manifest.engines?.node}\`. Binário: ${list(Object.keys(cli.manifest.bin ?? {}))}.`,
    "",
    `Opções globais: ${list(cli.globalOptions.map(flag))}.`,
    "",
    "| Comando | Argumentos | Opções |",
    "| --- | --- | --- |",
  );
  for (const command of cli.commands) {
    lines.push(`| ${code(command.command)} | ${list(command.args)} | ${list(command.options.map(flag))} |`);
  }
  const apelidos = [
    ...cli.commands.filter((command) => command.aliases.length).map((command) => [command.command, command.aliases]),
    ...Object.entries(cli.groupAliases),
  ].map(([nome, lista]) => `${code(nome)}: ${list(lista)}`);
  if (apelidos.length) lines.push("", `Apelidos: ${apelidos.join("; ")}.`);
  lines.push(
    "",
    "## MCP",
    "",
    `Node \`${mcp.manifest.engines?.node}\`. Binário: ${list(Object.keys(mcp.manifest.bin ?? {}))}. O pacote não declara \`exports\` nem \`main\`.`,
    "",
    `- **Versões do protocolo aceitas:** ${list(mcp.protocolVersions)}.`,
    `- **Capacidades anunciadas (catálogo completo):** ${code(JSON.stringify(mcp.capabilities))}.`,
    `- **Variáveis de ambiente do contrato (a tabela do README do pacote):** ${list(mcp.contractEnv)}.`,
    `- **Variáveis lidas só pelo MCP remoto do BotoZap, fora do contrato (COMPATIBILITY.md):** ${list([...mcp.remoteEnv].sort())}.`,
    `- **Templates de resource:** ${mcp.templates.map((t) => `${code(t.uriTemplate)} (${code(t.mimeType)})`).join(", ") || "—"}.`,
    `- **Resources de UI (só com MCP Apps):** ${mcp.uiResources.map((r) => code(r.uri)).join(", ") || "—"}; o \`<hash>\` muda com o conteúdo da tela.`,
    `- **Prompts:** ${list(mcp.prompts)}.`,
    "",
    "Catálogo: `completo` = chave de API, sem MCP Apps; `só com UI` = aparece quando o",
    "cliente negocia MCP Apps; `assistant` = perfil OAuth do app no ChatGPT. Cada credencial",
    "só vê as ferramentas dos seus escopos.",
    "",
    "| Ferramenta | Obrigatórios | Opcionais | Saída (`structuredContent`) | Dicas | Catálogo |",
    "| --- | --- | --- | --- | --- | --- |",
  );
  for (const tool of mcp.tools) {
    const output = tool.outputUnion ? "união de formatos" : list(tool.output);
    lines.push(
      `| ${code(tool.name)} | ${list(tool.required)} | ${list(tool.optional)} | ${output} | ${hints(tool.annotations)} | ${tool.catalogs.join(", ")} |`,
    );
  }
  return lines.join("\n") + "\n";
}

/** Pacote cujo `src` mudou depois do último build: a trava leria o código velho. */
function distAtrasado() {
  const marcos = { sdk: "dist/index.d.ts", cli: "dist/program.js", mcp: "dist/server.js" };
  return Object.entries(marcos).flatMap(([pacote, marco]) => {
    const dist = statSync(join(ROOT, "packages", pacote, marco), { throwIfNoEntry: false });
    if (!dist) return [`packages/${pacote}/${marco} não existe`];
    const fonte = join(ROOT, "packages", pacote, "src");
    const novo = readdirSync(fonte, { recursive: true })
      .map((arquivo) => join(fonte, String(arquivo)))
      .find((arquivo) => statSync(arquivo).isFile() && statSync(arquivo).mtimeMs > dist.mtimeMs);
    return novo ? [`packages/${pacote}/${marco} é mais velho que ${relative(ROOT, novo)}`] : [];
  });
}

/** Compara a superfície de hoje com a base; devolve o que falhou, o que entrou e o que gravar. */
function conferir(surface) {
  const ts = requireFrom("sdk")("typescript");
  const atual = projetarBase(surface);
  const dtsAtual = normalizarDts(ts, readFileSync(CAMINHO.dtsSdk, "utf8"));
  const doc = markdown(surface);
  const incoerencias = [
    ...surface.mcp.unreadEnv.map((name) => `mcp: ${name} está ${surface.mcp.contractEnv.includes(name)
      ? "na tabela de variáveis do README" : "na lista do MCP remoto do COMPATIBILITY.md"}, mas o código do MCP não lê process.env.${name}`),
    ...surface.mcp.undocumentedEnv.map((name) =>
      `mcp: o código lê process.env.${name}, que não está na tabela do README (contrato) nem na lista do MCP remoto do COMPATIBILITY.md`),
  ];
  const gravar = () => {
    writeFileSync(CAMINHO.base, `${JSON.stringify(atual, null, 2)}\n`);
    writeFileSync(CAMINHO.baseSdk, dtsAtual);
    writeFileSync(CAMINHO.doc, doc);
  };
  if (!existsSync(CAMINHO.base) || !existsSync(CAMINHO.baseSdk)) {
    return { incoerencias, semBase: true, falhas: [], novidades: ["a base inteira"], gravar };
  }
  const base = JSON.parse(readFileSync(CAMINHO.base, "utf8"));
  const dtsBase = readFileSync(CAMINHO.baseSdk, "utf8");
  const novidades = [
    ...acrescimos(base, atual),
    ...(dtsBase === dtsAtual ? [] : ["sdk: a forma dos tipos, que mudou sem quebrar (scripts/superficie/sdk.d.ts)"]),
    ...(readFileSync(CAMINHO.doc, "utf8") === doc ? [] : ["docs/superficie-publica.md, o inventário legível"]),
  ];
  return {
    incoerencias,
    falhas: [...compararBase(base, atual), ...conferirTiposSdk(ts, { base: dtsBase, atual: dtsAtual })],
    novidades,
    gravar,
  };
}

const lista = (titulo, itens) => (itens.length ? `${titulo}\n${itens.map((item) => `  - ${item}`).join("\n")}\n` : "");
const COMO_ACRESCENTAR = [
  "Na 1.x, nada da superfície sai nem muda (COMPATIBILITY.md): deixe o que existe e acrescente",
  "ao lado um campo, um método, um valor, uma flag ou uma ferramenta nova; depois rode",
  "`node scripts/superficie-publica.mjs --acrescentar`. Tirar ou mudar o que existe é 2.0.",
  "Para quebras documentadas entre candidatas da 1.0, veja o cabeçalho deste script.",
].join("\n");
const CABECALHO_DO_REGISTRO = [
  "# Regenerações da base da superfície",
  "",
  "Cada `node scripts/superficie-publica.mjs --regerar --motivo \"…\"` acrescenta uma entrada",
  "aqui, com o motivo e o que saiu ou mudou da base. Entre candidatas da 1.0, registre assim",
  "uma quebra documentada no guia de migração e no changeset. A partir da 1.0.0 estável,",
  "a regeneração só cabe numa nova major. Antes da primeira candidata, também serviu para",
  "as remoções da fase 2 e para registrar limites que o código já aplicava.",
  "",
].join("\n");

/** O valor de `--nome valor` ou `--nome=valor` na linha de comando. */
function argumento(nome) {
  const indice = process.argv.indexOf(nome);
  if (indice >= 0) return process.argv[indice + 1];
  return process.argv.find((item) => item.startsWith(`${nome}=`))?.slice(nome.length + 1);
}

/** Acrescenta a regeneração ao registro: data, motivo e o que saiu ou mudou. */
function registrarRegeneracao(motivo, falhas) {
  const anterior = existsSync(CAMINHO.registro) ? readFileSync(CAMINHO.registro, "utf8") : CABECALHO_DO_REGISTRO;
  const saiu = falhas.length ? falhas.map((falha) => `- ${falha.split("\n")[0]}`) : ["- nada: a base foi criada"];
  const entrada = [`## ${new Date().toISOString().slice(0, 10)}`, "", motivo, "", "Saiu ou mudou:", "", ...saiu, ""];
  writeFileSync(CAMINHO.registro, `${anterior}\n${entrada.join("\n")}`);
}

/**
 * `--regerar`: grava a superfície de hoje por cima da base, inclusive o que saiu,
 * só com `--motivo`, que vai para o registro junto com o que saiu ou mudou. Sem
 * nada saindo, recusa: o caminho é `--acrescentar`.
 */
function regerar(semBase, falhas, gravar) {
  const motivo = argumento("--motivo")?.trim();
  if (!motivo) {
    return { texto: "Nada foi gravado: `--regerar` pede `--motivo \"…\"`, que fica em scripts/superficie/regeneracoes.md.\n", codigo: 1 };
  }
  if (!semBase && !falhas.length) {
    return { texto: "Nada foi gravado: nada saiu nem mudou da base. Para levar o que entrou, rode `--acrescentar`.\n", codigo: 1 };
  }
  gravar();
  registrarRegeneracao(motivo, falhas);
  return {
    texto: `${lista("Base refeita. Saiu ou mudou:", falhas)}Gravados a base (scripts/superficie/), o docs/superficie-publica.md e o motivo em scripts/superficie/regeneracoes.md.\n`,
    codigo: 0,
  };
}

/** Os modos da trava. Devolve o texto e o código de saída. */
function trava(modo, surface) {
  const { incoerencias, semBase, falhas, novidades, gravar } = conferir(surface);
  if (incoerencias.length) return { texto: lista("A superfície de hoje não fecha:", incoerencias), codigo: 1 };
  if (semBase && modo !== "--regerar") {
    return { texto: "Não há base em scripts/superficie/: rode `node scripts/superficie-publica.mjs --regerar --motivo \"…\"` uma vez.\n", codigo: 1 };
  }
  if (modo === "--regerar") return regerar(semBase, falhas, gravar);
  if (falhas.length) {
    const recusa = modo === "--acrescentar" ? "Nada foi gravado. " : "";
    return { texto: `${lista("Saiu ou mudou da superfície congelada:", falhas)}\n${recusa}${COMO_ACRESCENTAR}\n`, codigo: 1 };
  }
  if (modo === "--acrescentar") {
    if (novidades.length) gravar();
    return { texto: lista("Acrescentado à base:", novidades) || "A base já estava em dia.\n", codigo: 0 };
  }
  if (novidades.length) {
    return {
      texto: `${lista("Falta acrescentar à base:", novidades)}\nRode \`node scripts/superficie-publica.mjs --acrescentar\` e versione o resultado.\n`,
      codigo: 1,
    };
  }
  return { texto: "Superfície congelada: nada saiu nem mudou, e a base e o docs/superficie-publica.md estão em dia.\n", codigo: 0 };
}

async function inventario() {
  const surface = { sdk: sdkSurface(), cli: await cliSurface(), mcp: await mcpSurface() };
  if (!surface.sdk.resources.length || !surface.cli.commands.length || !surface.mcp.tools.length) {
    throw new Error("inventário vazio: rode `pnpm build` antes");
  }
  return surface;
}

async function principal() {
  const modo = ["--conferir", "--acrescentar", "--regerar"].find((opcao) => process.argv.includes(opcao));
  if (!modo) {
    const surface = await inventario();
    return { texto: process.argv.includes("--json") ? JSON.stringify(surface, null, 2) + "\n" : markdown(surface), codigo: 0 };
  }
  // Antes do inventário, que lê o dist: sem build, ele cairia com outro erro.
  const atrasado = distAtrasado();
  if (atrasado.length) return { texto: lista("Rode `pnpm build` antes:", atrasado), codigo: 1 };
  return trava(modo, await inventario());
}

const { texto, codigo } = await principal();
// O servidor MCP deixa timers da sessão em memória, então o processo sai à força,
// mas só depois de a saída esvaziar: num pipe a escrita é assíncrona.
const saida = codigo === 0 ? process.stdout : process.stderr;
saida.write(texto, () => process.exit(codigo));
