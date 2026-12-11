// Base congelada da superfície pública (scripts/superficie/base.json): o que
// entra nela, como se compara com o código de hoje e as variáveis do MCP.
//
// Na base, nada sai e nada muda; acrescentar vale. As regras de cada parte:
//
// - listas (exports, métodos, ferramentas, variáveis, valores de uma flag): todo
//   item da base continua na lista atual;
// - comando da CLI: continua existindo, com os mesmos apelidos, os argumentos na
//   mesma posição e as mesmas flags; flag nova num comando que já existia não pode
//   ser obrigatória; apelido de grupo de comandos também não sai;
// - argumento da CLI: conta a posição, se é obrigatório e se aceita vários valores;
//   o nome só aparece na ajuda e pode mudar, e o obrigatório pode passar a opcional
//   (aceita mais); argumento novo só no fim e opcional;
// - flag: a mesma forma curta, o mesmo tipo de valor, o mesmo padrão; a lista de
//   valores aceitos só cresce, e uma flag livre não passa a ter lista.

/** Tira o que só serve para leitura e deixa o que a base congela. */
export function projetarBase({ sdk, cli, mcp }) {
  const ordenar = (lista) => [...new Set(lista)].sort();
  return {
    sdk: {
      exports: {
        classes: ordenar(sdk.exports.Classes),
        funcoes: ordenar(sdk.exports["Funções"]),
        constantes: ordenar(sdk.exports.Constantes),
        // Interface e alias se usam do mesmo jeito: trocar um pelo outro não quebra.
        tipos: ordenar([...sdk.exports.Interfaces, ...sdk.exports.Tipos, ...sdk.exports.Enums]),
      },
      metodos: Object.fromEntries(sdk.resources
        .filter((recurso) => recurso.names.length > 0)
        .map((recurso) => [recurso.path, ordenar(recurso.names)])),
    },
    cli: {
      binarios: ordenar(Object.keys(cli.manifest.bin ?? {})),
      opcoesGlobais: opcoes(cli.globalOptions),
      comandos: Object.fromEntries(cli.commands.map((comando) => [comando.command, {
        ...(comando.aliases.length ? { apelidos: ordenar(comando.aliases) } : {}),
        argumentos: comando.args,
        opcoes: opcoes(comando.options),
      }])),
      apelidosDeGrupo: Object.fromEntries(Object.entries(cli.groupAliases ?? {}).map(([grupo, apelidos]) => [grupo, ordenar(apelidos)])),
    },
    mcp: {
      binarios: ordenar(Object.keys(mcp.manifest.bin ?? {})),
      ferramentas: ordenar(mcp.tools.filter((tool) => tool.catalogs.includes("completo")).map((tool) => tool.name)),
      ferramentasComUi: ordenar(mcp.tools.filter((tool) => tool.catalogs.includes("só com UI")).map((tool) => tool.name)),
      templates: ordenar(mcp.templates.map((template) => template.uriTemplate)),
      variaveis: ordenar(mcp.contractEnv),
    },
  };
}

/** Flag do commander → o que a base guarda dela, pela forma longa. */
function opcoes(lista) {
  const resultado = {};
  for (const opcao of lista) {
    resultado[opcao.long ?? opcao.short] = {
      ...(opcao.long && opcao.short ? { curta: opcao.short } : {}),
      ...(opcao.required ? { valor: "obrigatório" } : opcao.optional ? { valor: "opcional" } : {}),
      ...(opcao.variadic ? { variadica: true } : {}),
      ...(opcao.defaultValue === undefined ? {} : { padrao: opcao.defaultValue }),
      ...(opcao.argChoices ? { valores: [...opcao.argChoices] } : {}),
      ...(opcao.mandatory ? { exigida: true } : {}),
    };
  }
  return Object.fromEntries(Object.entries(resultado).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

const texto = (valor) => JSON.stringify(valor);

/** Itens de `base` que faltam em `atual`, uma linha por item, escrita por `frase`. */
function itensQueSairam(base = [], atual = [], frase) {
  const agora = new Set(atual);
  return base.filter((item) => !agora.has(item)).map(frase);
}

function compararFlag(rotulo, base, atual) {
  if (!atual) return [`${rotulo}: a flag saiu`];
  const falhas = [];
  for (const campo of ["curta", "valor", "variadica", "padrao"]) {
    if (texto(base[campo]) !== texto(atual[campo])) {
      falhas.push(`${rotulo}: ${campo} era ${texto(base[campo]) ?? "—"} e virou ${texto(atual[campo]) ?? "—"}`);
    }
  }
  if (atual.valores && !base.valores) falhas.push(`${rotulo}: aceitava qualquer valor e passou a aceitar só ${atual.valores.join(", ")}`);
  falhas.push(...itensQueSairam(base.valores, atual.valores ?? base.valores, (valor) => `${rotulo}: o valor ${valor} saiu`));
  if (atual.exigida && !base.exigida) falhas.push(`${rotulo}: passou a ser obrigatória`);
  return falhas;
}

function compararFlags(rotulo, base = {}, atual = {}, { novasPodemSerExigidas = false } = {}) {
  const falhas = Object.entries(base).flatMap(([flag, forma]) => compararFlag(`${rotulo} ${flag}`, forma, atual[flag]));
  if (!novasPodemSerExigidas) {
    for (const [flag, forma] of Object.entries(atual)) {
      if (!(flag in base) && forma.exigida) falhas.push(`${rotulo} ${flag}: flag nova e obrigatória num comando que já existia`);
    }
  }
  return falhas;
}

/** `<id>` é obrigatório, `[id]` é opcional, `...` aceita vários valores. */
const formaDoArgumento = (argumento) => ({ opcional: argumento.startsWith("["), varios: argumento.includes("...") });

function compararArgumentos(rotulo, base, atual) {
  const falhas = base.flatMap((argumento, indice) => {
    const posicao = `${rotulo}: o argumento ${indice + 1} (${argumento})`;
    if (indice >= atual.length) return [`${posicao} saiu`];
    const [antes, agora] = [formaDoArgumento(argumento), formaDoArgumento(atual[indice])];
    return [
      ...(antes.opcional && !agora.opcional ? [`${posicao} era opcional e virou obrigatório: ${atual[indice]}`] : []),
      ...(antes.varios === agora.varios ? [] : [`${posicao} ${antes.varios ? "deixou de" : "passou a"} aceitar vários valores: ${atual[indice]}`]),
    ];
  });
  for (const argumento of atual.slice(base.length)) {
    if (!formaDoArgumento(argumento).opcional) falhas.push(`${rotulo}: argumento novo e obrigatório ${argumento}`);
  }
  return falhas;
}

function compararCli(base, atual) {
  const falhas = [
    ...itensQueSairam(base.binarios, atual.binarios, (nome) => `cli: o binário ${nome} saiu`),
    ...compararFlags("botozap (opção global)", base.opcoesGlobais, atual.opcoesGlobais),
  ];
  for (const [comando, forma] of Object.entries(base.comandos)) {
    const agora = atual.comandos[comando];
    if (!agora) {
      falhas.push(`${comando}: o comando saiu`);
      continue;
    }
    falhas.push(
      ...itensQueSairam(forma.apelidos, agora.apelidos, (apelido) => `${comando}: o apelido ${apelido} saiu`),
      ...compararArgumentos(comando, forma.argumentos, agora.argumentos),
      ...compararFlags(comando, forma.opcoes, agora.opcoes),
    );
  }
  for (const [grupo, apelidos] of Object.entries(base.apelidosDeGrupo ?? {})) {
    // O grupo que ganha ação vira comando, e o apelido vai junto.
    const agora = atual.apelidosDeGrupo?.[grupo] ?? atual.comandos[grupo]?.apelidos;
    falhas.push(...itensQueSairam(apelidos, agora, (apelido) => `${grupo}: o apelido ${apelido} do grupo saiu`));
  }
  return falhas;
}

const EXPORT = { classes: "a classe", funcoes: "a função", constantes: "a constante", tipos: "o tipo" };

function compararSdk(base, atual) {
  const falhas = Object.entries(base.exports)
    .flatMap(([tipo, nomes]) => itensQueSairam(nomes, atual.exports[tipo], (nome) => `sdk: ${EXPORT[tipo]} ${nome} saiu`));
  for (const [recurso, metodos] of Object.entries(base.metodos)) {
    if (!atual.metodos[recurso]) falhas.push(`sdk: o recurso ${recurso} saiu`);
    else falhas.push(...itensQueSairam(metodos, atual.metodos[recurso], (nome) => `sdk: o método ${recurso}.${nome} saiu`));
  }
  return falhas;
}

function compararMcp(base, atual) {
  return [
    ...itensQueSairam(base.binarios, atual.binarios, (nome) => `mcp: o binário ${nome} saiu`),
    ...itensQueSairam(base.ferramentas, atual.ferramentas, (nome) => `mcp: a ferramenta ${nome} saiu do catálogo completo`),
    ...itensQueSairam(base.ferramentasComUi, atual.ferramentasComUi, (nome) => `mcp: a ferramenta ${nome} saiu do catálogo com MCP Apps`),
    ...itensQueSairam(base.templates, atual.templates, (uri) => `mcp: o template de resource ${uri} saiu`),
    ...itensQueSairam(base.variaveis, atual.variaveis, (nome) => `mcp: a variável ${nome} saiu da tabela do README`),
  ];
}

/** O que sumiu ou mudou da base no código de hoje. Vazio quando só houve acréscimo. */
export function compararBase(base, atual) {
  return [...compararSdk(base.sdk, atual.sdk), ...compararCli(base.cli, atual.cli), ...compararMcp(base.mcp, atual.mcp)];
}

/**
 * O que existe em `atual` e não na base, por caminho: `cli.comandos.botozap x`,
 * `sdk.metodos.client.messages: send`. Serve para dizer o que `--acrescentar` leva.
 */
export function acrescimos(base, atual, caminho = "") {
  if (Array.isArray(atual)) {
    const antes = new Set(Array.isArray(base) ? base.map(texto) : []);
    return atual.filter((item) => !antes.has(texto(item))).map((item) => `${caminho}: ${typeof item === "string" ? item : texto(item)}`);
  }
  if (atual && typeof atual === "object") {
    return Object.entries(atual).flatMap(([chave, valor]) => {
      const aqui = caminho ? `${caminho}.${chave}` : chave;
      return base && typeof base === "object" && chave in base ? acrescimos(base[chave], valor, aqui) : [aqui];
    });
  }
  return texto(base) === texto(atual) ? [] : [`${caminho}: ${texto(atual)}`];
}

/** Variáveis da tabela "Configuração (variáveis de ambiente)" do README do MCP. */
export function variaveisDoReadme(markdown) {
  const secao = markdown.split(/^## /m).find((parte) => parte.startsWith("Configuração (variáveis de ambiente)"));
  if (!secao) throw new Error("o README do MCP não tem a seção \"Configuração (variáveis de ambiente)\"");
  const nomes = [...secao.matchAll(/^\| `([A-Z][A-Z0-9_]*)` \|/gm)].map((linha) => linha[1]);
  if (nomes.length === 0) throw new Error("a tabela de variáveis do README do MCP está vazia");
  return nomes;
}

/**
 * Variáveis que o COMPATIBILITY.md diz que só o MCP remoto do BotoZap lê, fora do
 * contrato: as do item que fala delas, na lista do que não é contrato.
 */
export function variaveisDoRemoto(markdown) {
  const item = markdown.split(/\n- /).find((parte) => parte.includes("variáveis que só o MCP remoto"));
  if (!item) throw new Error("o COMPATIBILITY.md não tem o item das \"variáveis que só o MCP remoto\" usa");
  const nomes = [...item.matchAll(/`([A-Z][A-Z0-9_]*)`/g)].map((nome) => nome[1]);
  if (nomes.length === 0) throw new Error("o item das variáveis do MCP remoto, no COMPATIBILITY.md, não lista nenhuma");
  return nomes;
}

/**
 * Variáveis que o código lê por `process.env.X` ou `process.env["X"]`, pela árvore
 * do TypeScript: o nome citado num comentário ou num texto não conta.
 */
export function variaveisLidas(ts, textos) {
  const nomes = new Set();
  const ehEnv = (no) => ts.isPropertyAccessExpression(no) && no.name.text === "env"
    && ts.isIdentifier(no.expression) && no.expression.text === "process";
  const visitar = (no) => {
    if (ts.isPropertyAccessExpression(no) && ehEnv(no.expression)) nomes.add(no.name.text);
    if (ts.isElementAccessExpression(no) && ehEnv(no.expression) && ts.isStringLiteralLike(no.argumentExpression)) {
      nomes.add(no.argumentExpression.text);
    }
    ts.forEachChild(no, visitar);
  };
  for (const texto of textos) visitar(ts.createSourceFile("lido.ts", texto, ts.ScriptTarget.Latest));
  return nomes;
}
