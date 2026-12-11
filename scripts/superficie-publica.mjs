// Inventário da superfície pública do SDK, da CLI e do MCP, lido dos pacotes
// construídos. Gera o docs/superficie-publica.md que acompanha o COMPATIBILITY.md.
//
//   pnpm build
//   node scripts/superficie-publica.mjs > docs/superficie-publica.md
//   node scripts/superficie-publica.mjs --json   # o mesmo levantamento em JSON
//
// Nada aqui chama a API: o MCP é montado em memória com uma identidade que tem
// todos os escopos e um fetch que recusa qualquer requisição.
import { createRequire } from "node:module";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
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
  const exports = Object.fromEntries(kinds.map(([label]) => [label, []]));
  let client;
  for (const exported of checker.getExportsOfModule(checker.getSymbolAtLocation(program.getSourceFile(entry)))) {
    const symbol = exported.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported;
    const kind = kinds.find(([, flag]) => symbol.flags & flag);
    if (kind) exports[kind[0]].push(exported.name);
    if (exported.name === "BotoZap") client = symbol;
  }
  for (const names of Object.values(exports)) names.sort();
  if (!client) throw new Error("o SDK não exporta BotoZap");

  const hidden = (property) =>
    property.name.startsWith("#") ||
    (property.declarations ?? []).some(
      (declaration) =>
        (ts.getCombinedModifierFlags(declaration) & (ts.ModifierFlags.Private | ts.ModifierFlags.Protected)) !== 0,
    );
  const resources = [];
  const visit = (type, path, depth) => {
    const methods = [];
    const children = [];
    for (const property of checker.getPropertiesOfType(type)) {
      if (hidden(property)) continue;
      const declaration = property.valueDeclaration ?? property.declarations?.[0];
      const propertyType = checker.getTypeOfSymbolAtLocation(property, declaration);
      const signatures = propertyType.getCallSignatures();
      if (signatures.length > 0) {
        for (const signature of signatures) {
          const text = checker.signatureToString(signature, undefined, ts.TypeFormatFlags.NoTruncation);
          methods.push(`${property.name}${text}`);
        }
      } else if (depth < 3 && propertyType.getSymbol()?.flags & ts.SymbolFlags.Class) {
        children.push([propertyType, `${path}.${property.name}`]);
      }
    }
    resources.push({ path, methods });
    for (const [childType, childPath] of children) visit(childType, childPath, depth + 1);
  };
  visit(checker.getDeclaredTypeOfSymbol(client), "client", 0);
  return { manifest: manifest("sdk"), exports, resources };
}

async function cliSurface() {
  const { Command } = requireFrom("cli")("commander");
  // Mesmas opções globais do src/index.ts, que roda a CLI ao ser importado.
  const program = new Command("botozap")
    .option("-v, --version")
    .option("--api-key <chave>")
    .option("--api-url <url>")
    .option("-o, --output <formato>", "", "human");
  const folder = join(ROOT, "packages/cli/dist/commands");
  for (const file of readdirSync(folder).filter((name) => name.endsWith(".js")).sort()) {
    const module = await load(`packages/cli/dist/commands/${file}`);
    for (const [name, register] of Object.entries(module)) {
      if (name.startsWith("register") && typeof register === "function") register(program);
    }
  }
  const commands = [];
  const walk = (command, path) => {
    for (const child of command.commands) {
      const words = [...path, child.name()];
      if (child.commands.length === 0 || child._actionHandler) {
        commands.push({
          command: words.join(" "),
          args: child.registeredArguments.map(
            (argument) => (argument.required ? `<${argument.name()}>` : `[${argument.name()}]`) + (argument.variadic ? "..." : ""),
          ),
          options: child.options.map((option) =>
            option.defaultValue === undefined ? option.flags : `${option.flags} (padrão: ${option.defaultValue})`),
        });
      }
      walk(child, words);
    }
  };
  walk(program, ["botozap"]);
  return {
    manifest: manifest("cli"),
    globalOptions: program.options.map((option) =>
      option.defaultValue === undefined ? option.flags : `${option.flags} (padrão: ${option.defaultValue})`),
    commands,
  };
}

async function mcpSurface() {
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

  const env = new Set();
  const source = join(ROOT, "packages/mcp/src");
  for (const file of readdirSync(source, { recursive: true })) {
    if (!String(file).endsWith(".ts")) continue;
    const text = readFileSync(join(source, String(file)), "utf8");
    for (const match of text.matchAll(/process\.env\.([A-Z0-9_]+)|process\.env\[["']([A-Z0-9_]+)["']\]/g)) {
      env.add(match[1] ?? match[2]);
    }
  }

  return {
    manifest: manifest("mcp"),
    protocolVersions: SUPPORTED_PROTOCOL_VERSIONS,
    capabilities: plain.capabilities,
    env: [...env].sort(),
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
    "(`pnpm build`). Não edite à mão: rode o script de novo. O que desta lista é",
    "contrato, e o que não é, está no [COMPATIBILITY.md](../COMPATIBILITY.md).",
    "",
    "| Pacote | Versão lida | Superfície |",
    "| --- | --- | --- |",
    `| \`${sdk.manifest.name}\` | ${sdk.manifest.version} | ${exportCount} exports, ${sdk.resources.length - 1} recursos, ${methodCount} métodos |`,
    `| \`${cli.manifest.name}\` | ${cli.manifest.version} | ${cli.commands.length} comandos, ${cli.globalOptions.length} opções globais |`,
    `| \`${mcp.manifest.name}\` | ${mcp.manifest.version} | ${mcp.counts.plain} ferramentas no catálogo completo (${mcp.counts.withUi} com MCP Apps, ${mcp.counts.assistant} no perfil \`assistant\`), ${mcp.templates.length} template de resource, ${mcp.uiResources.length} resources de UI |`,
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
    `Opções globais: ${list(cli.globalOptions)}.`,
    "",
    "| Comando | Argumentos | Opções |",
    "| --- | --- | --- |",
  );
  for (const command of cli.commands) {
    lines.push(`| ${code(command.command)} | ${list(command.args)} | ${list(command.options)} |`);
  }
  lines.push(
    "",
    "## MCP",
    "",
    `Node \`${mcp.manifest.engines?.node}\`. Binário: ${list(Object.keys(mcp.manifest.bin ?? {}))}. O pacote não declara \`exports\` nem \`main\`.`,
    "",
    `- **Versões do protocolo aceitas:** ${list(mcp.protocolVersions)}.`,
    `- **Capacidades anunciadas (catálogo completo):** ${code(JSON.stringify(mcp.capabilities))}.`,
    `- **Variáveis de ambiente lidas:** ${list(mcp.env)}.`,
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

const surface = { sdk: sdkSurface(), cli: await cliSurface(), mcp: await mcpSurface() };
if (!surface.sdk.resources.length || !surface.cli.commands.length || !surface.mcp.tools.length) {
  throw new Error("inventário vazio: rode `pnpm build` antes");
}
const output = process.argv.includes("--json") ? JSON.stringify(surface, null, 2) + "\n" : markdown(surface);
// O servidor MCP deixa timers da sessão em memória, então o processo sai à força,
// mas só depois de o stdout esvaziar: num pipe a escrita é assíncrona.
process.stdout.write(output, () => process.exit(0));
