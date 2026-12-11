import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { acrescimos, compararBase, projetarBase, variaveisDoReadme, variaveisDoRemoto, variaveisLidas } from "./superficie-base.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ts = createRequire(path.join(ROOT, "packages/sdk/package.json"))("typescript");

/** Flag como o commander guarda, só com o que a base lê. */
const flag = (flags, extra = {}) => {
  const [, short, long] = /^(?:(-\w), )?(--[\w-]+)?/.exec(flags);
  return {
    flags,
    short: short ?? (long ? undefined : flags.split(" ")[0]),
    long,
    required: flags.includes("<"),
    optional: flags.includes("["),
    variadic: flags.includes("..."),
    mandatory: false,
    defaultValue: undefined,
    argChoices: undefined,
    ...extra,
  };
};

/** Uma superfície pequena como a do inventário, com trocas por cima. */
function superficie({ comandos, ferramentas, variaveis, metodos, apelidosDeGrupo } = {}) {
  return {
    sdk: {
      exports: { Classes: ["BotoZap"], "Funções": ["isPlanError"], Constantes: ["AI_PURPOSES"], Interfaces: ["Conversation"], Tipos: ["MessageStatus"], Enums: [] },
      resources: [
        { path: "client", names: ["request"] },
        { path: "client.ai", names: [] },
        { path: "client.conversations", names: metodos ?? ["get", "list"] },
      ],
    },
    cli: {
      manifest: { bin: { botozap: "dist/index.js" } },
      globalOptions: [flag("-v, --version"), flag("-o, --output <formato>", { defaultValue: "human" })],
      commands: comandos ?? [
        { command: "botozap conversations get", aliases: [], args: ["<id>"], options: [] },
        {
          command: "botozap exports create",
          aliases: [],
          args: [],
          options: [
            flag("--format <formato>", { defaultValue: "json", argChoices: ["json", "csv"] }),
            flag("--scope <escopo>", { mandatory: true }),
            flag("--yes"),
          ],
        },
      ],
      groupAliases: apelidosDeGrupo ?? { "botozap conversations": ["conv"] },
    },
    mcp: {
      manifest: { bin: { "botozap-mcp": "dist/index.js" } },
      tools: ferramentas ?? [
        { name: "list_conversations", catalogs: ["completo"] },
        { name: "send_message", catalogs: ["completo", "assistant"] },
        { name: "open_review_panel", catalogs: ["só com UI"] },
      ],
      templates: [{ uriTemplate: "botozap://events{?after,limit}" }],
      contractEnv: variaveis ?? ["BOTOZAP_API_KEY", "BOTOZAP_MCP_HOST"],
    },
  };
}

const BASE = projetarBase(superficie());
const comando = (nome, mudar) => superficie().cli.commands.map((c) => (c.command === nome ? mudar(structuredClone(c)) : c));

test("a projeção guarda o que a base congela", () => {
  assert.deepEqual(BASE.sdk.exports.tipos, ["Conversation", "MessageStatus"]);
  assert.deepEqual(BASE.sdk.metodos, { client: ["request"], "client.conversations": ["get", "list"] });
  assert.deepEqual(BASE.cli.opcoesGlobais, {
    "--output": { curta: "-o", valor: "obrigatório", padrao: "human" },
    "--version": { curta: "-v" },
  });
  assert.deepEqual(BASE.cli.comandos["botozap exports create"].opcoes, {
    "--format": { valor: "obrigatório", padrao: "json", valores: ["json", "csv"] },
    "--scope": { valor: "obrigatório", exigida: true },
    "--yes": {},
  });
  assert.deepEqual(BASE.mcp.ferramentas, ["list_conversations", "send_message"]);
  assert.deepEqual(BASE.mcp.ferramentasComUi, ["open_review_panel"]);
  assert.deepEqual(BASE.mcp.variaveis, ["BOTOZAP_API_KEY", "BOTOZAP_MCP_HOST"]);
});

test("a mesma superfície não tem falha nem acréscimo", () => {
  assert.deepEqual(compararBase(BASE, projetarBase(superficie())), []);
  assert.deepEqual(acrescimos(BASE, projetarBase(superficie())), []);
});

test("o que sai do SDK, da CLI ou do MCP cai, um por linha", () => {
  const atual = projetarBase(superficie({
    metodos: ["get"],
    comandos: superficie().cli.commands.filter((c) => c.command !== "botozap conversations get"),
    ferramentas: [{ name: "send_message", catalogs: ["completo"] }],
    variaveis: ["BOTOZAP_API_KEY"],
  }));
  atual.sdk.exports.tipos = ["Conversation"];
  atual.sdk.exports.constantes = [];
  assert.deepEqual(compararBase(BASE, atual), [
    "sdk: a constante AI_PURPOSES saiu",
    "sdk: o tipo MessageStatus saiu",
    "sdk: o método client.conversations.list saiu",
    "botozap conversations get: o comando saiu",
    "mcp: a ferramenta list_conversations saiu do catálogo completo",
    "mcp: a ferramenta open_review_panel saiu do catálogo com MCP Apps",
    "mcp: a variável BOTOZAP_MCP_HOST saiu da tabela do README",
  ]);
});

test("ferramenta que só aparece com MCP Apps sai do catálogo completo e cai", () => {
  const atual = projetarBase(superficie({
    ferramentas: [{ name: "list_conversations", catalogs: ["só com UI"] }, { name: "send_message", catalogs: ["completo"] }, { name: "open_review_panel", catalogs: ["só com UI"] }],
  }));
  assert.deepEqual(compararBase(BASE, atual), ["mcp: a ferramenta list_conversations saiu do catálogo completo"]);
});

test("flag que sai ou muda de forma cai", () => {
  const atual = projetarBase(superficie({
    comandos: comando("botozap exports create", (c) => ({
      ...c,
      options: [
        flag("-f, --format [formato]", { defaultValue: "csv", argChoices: ["json"] }),
        flag("--scope <escopo>", { mandatory: true }),
      ],
    })),
  }));
  assert.deepEqual(compararBase(BASE, atual), [
    'botozap exports create --format: curta era — e virou "-f"',
    'botozap exports create --format: valor era "obrigatório" e virou "opcional"',
    'botozap exports create --format: padrao era "json" e virou "csv"',
    "botozap exports create --format: o valor csv saiu",
    "botozap exports create --yes: a flag saiu",
  ]);
});

test("flag que passa a exigir valor de uma lista ou a ser obrigatória cai", () => {
  const atual = projetarBase(superficie({
    comandos: comando("botozap exports create", (c) => {
      c.options[1] = flag("--scope <escopo>", { mandatory: true, argChoices: ["account"] });
      c.options[2] = flag("--yes", { mandatory: true });
      return c;
    }),
  }));
  assert.deepEqual(compararBase(BASE, atual), [
    "botozap exports create --scope: aceitava qualquer valor e passou a aceitar só account",
    "botozap exports create --yes: passou a ser obrigatória",
  ]);
});

test("argumento: conta a posição, a obrigatoriedade e se aceita vários; o nome não", () => {
  const trocar = (args, base = BASE) =>
    compararBase(base, projetarBase(superficie({ comandos: comando("botozap conversations get", (c) => ({ ...c, args })) })));
  const opcional = projetarBase(superficie({ comandos: comando("botozap conversations get", (c) => ({ ...c, args: ["[id]"] })) }));
  // O nome só aparece na ajuda; obrigatório que vira opcional aceita mais.
  assert.deepEqual(trocar(["<identificador>"]), []);
  assert.deepEqual(trocar(["[id]"]), []);
  assert.deepEqual(trocar(["<id>", "[campo]"]), []);
  assert.deepEqual(trocar(["<id>"], opcional), ["botozap conversations get: o argumento 1 ([id]) era opcional e virou obrigatório: <id>"]);
  assert.deepEqual(trocar(["<id>..."]), ["botozap conversations get: o argumento 1 (<id>) passou a aceitar vários valores: <id>..."]);
  assert.deepEqual(trocar([]), ["botozap conversations get: o argumento 1 (<id>) saiu"]);
  assert.deepEqual(trocar(["<id>", "<campo>"]), ["botozap conversations get: argumento novo e obrigatório <campo>"]);
});

test("apelido de grupo de comandos não sai; o grupo que ganha ação leva o apelido", () => {
  assert.deepEqual(BASE.cli.apelidosDeGrupo, { "botozap conversations": ["conv"] });
  assert.deepEqual(compararBase(BASE, projetarBase(superficie({ apelidosDeGrupo: {} }))), [
    "botozap conversations: o apelido conv do grupo saiu",
  ]);
  const comAcao = superficie({ apelidosDeGrupo: {} });
  comAcao.cli.commands.push({ command: "botozap conversations", aliases: ["conv"], args: [], options: [] });
  assert.deepEqual(compararBase(BASE, projetarBase(comAcao)), []);
});

test("flag nova obrigatória cai num comando que já existia e passa num comando novo", () => {
  const comFlag = comando("botozap conversations get", (c) => ({ ...c, options: [flag("--fields <campos>", { mandatory: true })] }));
  assert.deepEqual(compararBase(BASE, projetarBase(superficie({ comandos: comFlag }))), [
    "botozap conversations get --fields: flag nova e obrigatória num comando que já existia",
  ]);
  const novo = [...superficie().cli.commands, { command: "botozap conversations close", aliases: [], args: ["<id>"], options: [flag("--reason <motivo>", { mandatory: true })] }];
  assert.deepEqual(compararBase(BASE, projetarBase(superficie({ comandos: novo }))), []);
});

test("acrescentar não falha e lista o que entrou", () => {
  const atual = projetarBase(superficie({
    metodos: ["get", "list", "close"],
    comandos: comando("botozap exports create", (c) => {
      c.options[0] = flag("--format <formato>", { defaultValue: "json", argChoices: ["json", "csv", "xlsx"] });
      c.options.push(flag("--since <data>"));
      return c;
    }),
    ferramentas: [...superficie().mcp.tools, { name: "close_conversation", catalogs: ["completo"] }],
  }));
  assert.deepEqual(compararBase(BASE, atual), []);
  assert.deepEqual(acrescimos(BASE, atual), [
    "sdk.metodos.client.conversations: close",
    "cli.comandos.botozap exports create.opcoes.--format.valores: xlsx",
    "cli.comandos.botozap exports create.opcoes.--since",
    "mcp.ferramentas: close_conversation",
  ]);
});

test("variáveis do README saem da tabela da seção certa", () => {
  const readme = [
    "## Configuração (variáveis de ambiente)",
    "",
    "| Variável | Quando | Default | Descrição |",
    "| --- | --- | --- | --- |",
    "| `BOTOZAP_API_KEY` | Obrigatória em stdio | — | Chave. |",
    "| `BOTOZAP_MCP_HOST` | Remoto | `127.0.0.1` | Interface. |",
    "",
    "`OAUTH_ENABLED` é só do MCP remoto.",
    "",
    "## Outra seção",
    "",
    "| `NAO_ENTRA` | x |",
  ].join("\n");
  assert.deepEqual(variaveisDoReadme(readme), ["BOTOZAP_API_KEY", "BOTOZAP_MCP_HOST"]);
  assert.throws(() => variaveisDoReadme("## Outra\n"), /não tem a seção/);
});

test("variáveis lidas pelo código, nos dois jeitos de ler; comentário e texto não contam", () => {
  const lidas = variaveisLidas(ts, [
    'const host = process.env.BOTOZAP_MCP_HOST?.trim();',
    "const key = process.env['BOTOZAP_API_KEY'];",
    "// antes: process.env.BOTOZAP_MCP_RATE_LIMIT_GLOBAL",
    "/* process.env.BOTOZAP_MCP_PORT */ const ajuda = 'use process.env.OAUTH_ENABLED';",
  ]);
  assert.deepEqual([...lidas].sort(), ["BOTOZAP_API_KEY", "BOTOZAP_MCP_HOST"]);
});

test("variáveis do MCP remoto saem do item do COMPATIBILITY.md que fala delas", () => {
  const compatibilidade = [
    "## O que não é contrato",
    "",
    "- As telas de MCP Apps (`BOTOZAP_MCP_UI_ENABLED` liga).",
    "- O perfil `assistant` e as variáveis que só o MCP remoto do",
    "  BotoZap usa: `OAUTH_ENABLED` e",
    "  `BOTOZAP_MCP_UI_DOMAIN`. Esse perfil é parte do serviço.",
    "- Importar o pacote como biblioteca (`NAO_ENTRA`).",
  ].join("\n");
  assert.deepEqual(variaveisDoRemoto(compatibilidade), ["OAUTH_ENABLED", "BOTOZAP_MCP_UI_DOMAIN"]);
  assert.throws(() => variaveisDoRemoto("- Outro item.\n"), /não tem o item/);
});
