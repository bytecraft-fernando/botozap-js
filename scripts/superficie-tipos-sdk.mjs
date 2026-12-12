// Forma dos tipos do SDK contra a base congelada (scripts/superficie/sdk.d.ts).
//
// A base é o `dist/index.d.ts` do SDK sem comentários e sem o que é `@internal`,
// que fica fora do contrato. A conferência monta um programa com a base, o d.ts
// atual e um arquivo de asserções gerado, e pede ao TypeScript do repo os erros
// desse arquivo. As regras são as do COMPATIBILITY.md:
//
// - tipo de resposta: o novo tem de caber no antigo;
// - tipo de entrada: o antigo tem de caber no novo;
// - tipo usado nos dois sentidos: as duas coisas;
// - lista de valores (união de literais): o antigo tem de caber no novo, ou seja,
//   valor só entra;
// - tupla de literais exportada (`PLAN_ERROR_CODES`): valor só entra, e no fim;
//   nenhum sai nem muda de lugar. Os tipos que derivam dela ganham o valor junto,
//   também onde a base os marca como resposta: o `code` que o `isPlanError`
//   estreita, e o `AiEnabledProvider` do `AI_CREDENTIAL_PROVIDERS` nas entradas de
//   IA que uma leitura reaproveita num `Omit` (veja `sentidos`). E não perdem
//   nenhum: o `code` que o `isPlanError` estreita continua cobrindo a tupla inteira;
// - método do cliente, função e construtor: a assinatura nova aceita a chamada
//   antiga e devolve o que cabia no retorno antigo, com parâmetros comparados no
//   sentido certo (sem a bivariância que o TypeScript dá aos métodos).
//
// O sentido de cada tipo sai do uso dele na base (veja `sentidos`), e não só do
// nome: `SendOptions` e `AppointmentQuery` são entrada sem terminar em `Params`.
// Tipo exportado que nenhum método, função, construtor ou constante alcança segue
// o nome (veja `sentidoDoTipo`).
//
// Numa minor, um campo de enum de resposta pode ganhar valor (`outcome` do
// `BotoZapError`), uma união escolhida por um campo como `kind` pode ganhar
// formato (`JourneyCatalogTrigger`), e uma tupla de literais exportada pode
// ganhar valor no fim (`PLAN_ERROR_CODES`), com os tipos que derivam dela:
// COMPATIBILITY.md, "Valores novos nas respostas". Para isso o alvo das
// asserções de resposta é a base com esses ramos e valores novos do atual (veja
// `baseLarga`); o que já existia continua conferido, e o que sai cai na presença.
// Qualquer outro tipo que cresce numa resposta (`number | null` que aceita
// `"timeout"`) é troca de tipo e cai. A base larga gerada com a sintaxe quebrada
// é erro da trava: ela não passa calada.
//
// Atribuição não pega campo opcional que some, nem campo de entrada que some,
// nem valor que sai de uma união aberta (`"a" | (string & {})`), nem a função que
// passa a estreitar para menos (`isPlanError` só para `"plan_restricted"`). Para
// isso a conferência também compara a presença: todo campo e todo valor literal da
// base, nos tipos exportados, nas classes exportadas fora do cliente
// (`BotoZapError`), nas assinaturas dos métodos e no tipo que uma função exportada
// estreita, continua no atual.

const PASTA = "/__superficie__";
const ARQUIVO = {
  base: `${PASTA}/sdk-base.d.ts`,
  larga: `${PASTA}/sdk-larga.d.ts`,
  atual: `${PASTA}/sdk-atual.d.ts`,
  conferencia: `${PASTA}/conferencia.ts`,
};
const RESPOSTA = 1;
const ENTRADA = -1;

/** O d.ts sem comentários e sem os membros `@internal`, impresso sempre do mesmo jeito. */
export function normalizarDts(ts, texto) {
  const arquivo = ts.createSourceFile("sdk.d.ts", texto, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const interno = (node) => ts.getJSDocTags(node).some((tag) => tag.tagName.text === "internal");
  const semInternos = (context) => (raiz) => {
    const visitar = (node) =>
      (ts.isClassElement(node) || ts.isTypeElement(node)) && interno(node)
        ? undefined
        : ts.visitEachChild(node, visitar, context);
    return ts.visitNode(raiz, visitar);
  };
  const [limpo] = ts.transform(arquivo, [semInternos]).transformed;
  return ts.createPrinter({ removeComments: true, newLine: ts.NewLineKind.LineFeed }).printFile(limpo);
}

/**
 * As libs do TypeScript, lidas uma vez por processo: cada conferência monta dois
 * programas com as mesmas opções, e ler e ligar a lib do DOM a cada um é a maior
 * parte do tempo dos testes. O TypeScript reaproveita o arquivo já ligado.
 */
const libsLidas = new Map();

/** Programa com os arquivos virtuais em memória e a lib do ES2022 com DOM, como o SDK compila. */
function programa(ts, arquivos, anterior) {
  const options = {
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    lib: ["lib.es2022.d.ts", "lib.dom.d.ts"],
    types: [],
  };
  const host = ts.createCompilerHost(options, true);
  const ler = host.getSourceFile.bind(host);
  host.getSourceFile = (nome, versao, ...resto) => {
    if (Object.hasOwn(arquivos, nome)) return ts.createSourceFile(nome, arquivos[nome], versao, true, ts.ScriptKind.TS);
    const chave = `${ts.version}:${nome}:${JSON.stringify(versao)}`;
    if (!libsLidas.has(chave)) libsLidas.set(chave, ler(nome, versao, ...resto));
    return libsLidas.get(chave);
  };
  const existe = host.fileExists.bind(host);
  host.fileExists = (nome) => Object.hasOwn(arquivos, nome) || existe(nome);
  const conteudo = host.readFile.bind(host);
  host.readFile = (nome) => (Object.hasOwn(arquivos, nome) ? arquivos[nome] : conteudo(nome));
  const pasta = host.directoryExists?.bind(host);
  host.directoryExists = (nome) => nome === PASTA || (pasta ? pasta(nome) : true);
  return ts.createProgram(Object.keys(arquivos), options, host, anterior);
}

/** Exportações do módulo: nome → símbolo resolvido. */
function exportacoes(ts, checker, arquivo) {
  const modulo = checker.getSymbolAtLocation(arquivo);
  if (!modulo) throw new Error(`${arquivo.fileName} não é um módulo`);
  return new Map(checker.getExportsOfModule(modulo).map((exportado) => [
    exportado.name,
    exportado.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exportado) : exportado,
  ]));
}

/** Membro privado, protegido ou `#campo`: fora da superfície. */
function oculto(ts, propriedade) {
  return propriedade.name.startsWith("#") ||
    (propriedade.declarations ?? []).some((declaracao) =>
      (ts.getCombinedModifierFlags(declaracao) & (ts.ModifierFlags.Private | ts.ModifierFlags.Protected)) !== 0);
}

function publicas(ts, checker, tipo) {
  return checker.getPropertiesOfType(tipo).filter((propriedade) => !oculto(ts, propriedade));
}

/** Métodos públicos do cliente, pelo caminho dos recursos: `[["messages"], "send"]`. */
function metodosDoCliente(ts, checker, cliente) {
  const metodos = [];
  const visitar = (tipo, caminho) => {
    for (const propriedade of publicas(ts, checker, tipo)) {
      const tipoDaPropriedade = checker.getTypeOfSymbol(propriedade);
      if (tipoDaPropriedade.getCallSignatures().length > 0) metodos.push([caminho, propriedade.name]);
      else if (caminho.length < 3 && tipoDaPropriedade.getSymbol()?.flags & ts.SymbolFlags.Class) {
        visitar(tipoDaPropriedade, [...caminho, propriedade.name]);
      }
    }
  };
  visitar(checker.getDeclaredTypeOfSymbol(cliente), []);
  return metodos;
}

/** Tipo declarado numa lib padrão (Promise, Array, Blob): só os argumentos dele contam. */
function daLib(program, simbolo) {
  return (simbolo?.declarations ?? []).some((declaracao) => program.isSourceFileDefaultLibrary(declaracao.getSourceFile()));
}

function nomeExportado(nomes, tipo) {
  return nomes.get(tipo.aliasSymbol) ?? nomes.get(tipo.getSymbol());
}

/** Os membros de uma união sem `undefined` e `null`. */
function semNulos(ts, uniao) {
  return uniao.types.filter((membro) => !(membro.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Null)));
}

/** Nome local → nome exportado, pelo `export { … }` do fim do d.ts. */
function nomesExportados(ts, arquivo) {
  const nomes = new Map();
  for (const declaracao of arquivo.statements) {
    if (!ts.isExportDeclaration(declaracao) || !declaracao.exportClause || !ts.isNamedExports(declaracao.exportClause)) continue;
    for (const item of declaracao.exportClause.elements) nomes.set((item.propertyName ?? item.name).text, item.name.text);
  }
  return nomes;
}

/** Declarações de topo do d.ts, pelo nome local. */
function declaracoesDeTopo(ts, arquivo) {
  const declaracoes = new Map();
  const guardar = (nome, node) => declaracoes.set(nome, [...(declaracoes.get(nome) ?? []), node]);
  for (const node of arquivo.statements) {
    if (ts.isVariableStatement(node)) {
      for (const variavel of node.declarationList.declarations) guardar(variavel.name.getText(), variavel);
    } else if (node.name && !ts.isModuleDeclaration(node)) guardar(node.name.text, node);
  }
  return declaracoes;
}

function membroOculto(ts, node) {
  const modificadores = ts.canHaveModifiers(node) ? ts.getModifiers(node) ?? [] : [];
  return modificadores.some((m) => m.kind === ts.SyntaxKind.PrivateKeyword || m.kind === ts.SyntaxKind.ProtectedKeyword) ||
    (node.name && ts.isPrivateIdentifier(node.name));
}

/**
 * Sentidos em que cada tipo exportado aparece na base, lidos do texto do d.ts:
 * parâmetro de método, função ou construtor é ENTRADA; retorno, campo de classe
 * e constante é RESPOSTA; o parâmetro de um callback inverte. O argumento de um
 * genérico nosso segue o uso que o genérico faz do parâmetro (`CursorList<T>` só
 * devolve `T`; `AgendaConfiguration<T, R>` recebe `T` e devolve `R`); o de um
 * genérico da lib (`Promise`, `Partial`, `Array`) mantém o sentido. Devolve
 * nome exportado → Set de RESPOSTA e ENTRADA.
 */
function sentidos(ts, arquivo) {
  const exportados = nomesExportados(ts, arquivo);
  const declaracoes = declaracoesDeTopo(ts, arquivo);
  const variancias = new Map();

  /** Anda pelo nó e chama `achou(nome, sinal)` em cada referência a um nome. */
  const percorrer = (node, sinal, achou) => {
    // `RadarEntry["bucket"]` usa o tipo de um campo, não o objeto: o objeto não
    // ganha o sentido daqui. A conferência dos métodos pega o campo nesse uso.
    if (!node || ts.isTypeParameterDeclaration(node) || ts.isIndexedAccessTypeNode(node) || membroOculto(ts, node)) return;
    const referencia = ts.isTypeReferenceNode(node) ? [node.typeName.getText(), node.typeArguments]
      : ts.isExpressionWithTypeArguments(node) ? [node.expression.getText(), node.typeArguments]
        : null;
    if (referencia) {
      const [nome, argumentos = []] = referencia;
      achou(nome, sinal);
      const usos = variancia(nome);
      argumentos.forEach((argumento, indice) => {
        for (const uso of usos?.[indice] ?? [RESPOSTA]) percorrer(argumento, sinal * uso, achou);
      });
      return;
    }
    if (ts.isFunctionLike(node)) {
      for (const parametro of node.parameters) percorrer(parametro.type, -sinal, achou);
      return percorrer(node.type, sinal, achou);
    }
    ts.forEachChild(node, (filho) => percorrer(filho, sinal, achou));
  };

  /**
   * Sentidos de cada parâmetro de tipo de um genérico do d.ts; `null` para o que
   * vem da lib. Um genérico que volta a si mesmo, ainda em cálculo, conta nos dois.
   */
  const variancia = (nome) => {
    const lista = declaracoes.get(nome);
    if (!lista) return null;
    const parametros = lista[0].typeParameters ?? [];
    if (variancias.has(nome)) return variancias.get(nome) ?? parametros.map(() => [RESPOSTA, ENTRADA]);
    variancias.set(nome, undefined);
    const indices = new Map(parametros.map((parametro, indice) => [parametro.name.text, indice]));
    const usos = parametros.map(() => new Set());
    for (const declaracao of lista) {
      percorrer(declaracao, RESPOSTA, (referido, sinal) => {
        if (indices.has(referido)) usos[indices.get(referido)].add(sinal);
      });
    }
    variancias.set(nome, usos);
    return usos;
  };

  const marcas = new Map();
  const vistos = new Set();
  const marcar = (nome, sinal) => {
    if (vistos.has(`${nome}:${sinal}`)) return;
    vistos.add(`${nome}:${sinal}`);
    const exportado = exportados.get(nome);
    if (exportado) marcas.set(exportado, (marcas.get(exportado) ?? new Set()).add(sinal));
    for (const declaracao of declaracoes.get(nome) ?? []) percorrer(declaracao, sinal, marcar);
  };
  const raiz = (declaracao) =>
    ts.isClassDeclaration(declaracao) || ts.isFunctionDeclaration(declaracao) || ts.isVariableDeclaration(declaracao);
  for (const local of exportados.keys()) {
    if ((declaracoes.get(local) ?? []).some(raiz)) marcar(local, RESPOSTA);
  }
  return marcas;
}

/**
 * Caminhos de campo, valores literais e ramos nomeados de união de cada tipo
 * exportado, de cada classe exportada fora do cliente, de cada assinatura de
 * método e do tipo que cada função exportada estreita: `Conversation.fep_expires_at`,
 * `Message.status="read"`, `InteractivePayload|ButtonPayload`, `BotoZapError.outcome`,
 * `client.ai.agents.list(0).status`, `isPlanError() is.code="free_cap"`. Tipo
 * exportado dentro de outro para no nome: ele tem os próprios caminhos. No tipo
 * estreitado é diferente (veja o fim). `doCliente` são as classes que o cliente monta
 * (`classesDoCliente`). Devolve `caminhos`, caminho → dono (o tipo, a classe, o método
 * ou a função); `via`, campo do tipo estreitado → caminho dele no tipo de onde vem; e
 * `dentro`, campo em `via` → os caminhos de dentro dele, como a raiz os anda.
 */
function presenca(ts, program, checker, simbolos, metodos, doCliente) {
  const nomes = new Map([...simbolos].map(([nome, simbolo]) => [simbolo, nome]));
  const unioes = [...simbolos.values()]
    .filter((simbolo) => simbolo.flags & ts.SymbolFlags.TypeAlias)
    .map((simbolo) => checker.getDeclaredTypeOfSymbol(simbolo))
    .filter((tipo) => tipo.isUnion())
    .map((tipo) => new Set(semNulos(ts, tipo)));
  // Num opcional, `Formato | undefined` perde o nome do alias: é o próprio alias,
  // e os valores dele contam nele, não em cada campo que o usa.
  const uniaoExportada = (tipo) => {
    if (!tipo.isUnion()) return false;
    const membros = semNulos(ts, tipo);
    return unioes.some((uniao) => uniao.size === membros.length && membros.every((membro) => uniao.has(membro)));
  };
  const noNome = (tipo) => nomeExportado(nomes, tipo) || uniaoExportada(tipo);
  const todos = (tipo) => publicas(ts, checker, tipo);
  const caminhos = new Map();
  const via = new Map();
  const dentro = new Map();
  /** `para` diz onde parar abaixo da raiz; `campos`, que campos da raiz contam; `em`, onde guardar. */
  const andar = (tipo, caminho, dono, profundidade, { para = noNome, campos = todos, em = caminhos } = {}) => {
    if (profundidade > 8 || profundidade > 0 && para(tipo)) return;
    const seguir = (filho, aqui) => andar(filho, aqui, dono, profundidade + 1, { para, em });
    if (tipo.isStringLiteral() || tipo.isNumberLiteral()) {
      em.set(`${caminho}=${JSON.stringify(tipo.value)}`, dono);
      return;
    }
    if (tipo.isUnion()) {
      // `X | undefined` de um opcional não é uma união de ramos: virar obrigatório
      // não tira ramo nenhum.
      const membros = semNulos(ts, tipo);
      for (const membro of membros) {
        const ramo = membros.length > 1 && nomeExportado(nomes, membro);
        if (ramo) em.set(`${caminho}|${ramo}`, dono);
        seguir(membro, caminho);
      }
      return;
    }
    if (!(tipo.flags & (ts.TypeFlags.Object | ts.TypeFlags.Intersection))) return;
    // `X[] & Y[]`, da raiz que repete um campo de lista, conta pelos elementos (`X & Y`), no
    // caminho do `X[]`. Revisão do #154, rodada 2, achado 2.
    if (tipo.isIntersection() && tipo.types.every((membro) => checker.isArrayType(membro))) {
      for (const indice of checker.getIndexInfosOfType(tipo)) seguir(indice.type, caminho);
      return;
    }
    // Da lib, `Promise<X>` e `X[]` contam pelo argumento, e `Partial<X>` e
    // `Record<K, X>` pelos campos que montam. `Blob` e afins não são nossos.
    if (daLib(program, tipo.getSymbol()) && !(tipo.objectFlags & ts.ObjectFlags.Mapped)) {
      const argumentos = tipo.objectFlags & ts.ObjectFlags.Reference ? checker.getTypeArguments(tipo) : [];
      for (const argumento of argumentos) seguir(argumento, caminho);
      return;
    }
    for (const propriedade of campos(tipo)) {
      const aqui = `${caminho}.${propriedade.name}`;
      em.set(aqui, dono);
      seguir(checker.getTypeOfSymbol(propriedade), aqui);
    }
    for (const indice of checker.getIndexInfosOfType(tipo)) seguir(indice.type, `${caminho}[]`);
  };
  // A classe fora do cliente (`BotoZapError`) conta os campos como uma interface: a
  // atribuição dos campos públicos não pega o opcional que some. As do cliente contam
  // pelos métodos.
  const comPresenca = (nome, simbolo) => simbolo.flags & (ts.SymbolFlags.Interface | ts.SymbolFlags.TypeAlias) ||
    (simbolo.flags & ts.SymbolFlags.Class && !doCliente.has(nome));
  const conferidos = new Set();
  for (const [nome, simbolo] of simbolos) {
    if (!comPresenca(nome, simbolo)) continue;
    conferidos.add(simbolo);
    andar(checker.getDeclaredTypeOfSymbol(simbolo), nome, nome, 0);
  }
  const cliente = checker.getDeclaredTypeOfSymbol(simbolos.get("BotoZap"));
  for (const [caminho, nome] of metodos) {
    const recurso = caminho.reduce((tipo, campo) => checker.getTypeOfSymbol(tipo.getProperty(campo)), cliente);
    const dono = ["client", ...caminho, nome].join(".");
    for (const assinatura of checker.getTypeOfSymbol(recurso.getProperty(nome)).getCallSignatures()) {
      assinatura.getParameters().forEach((parametro, indice) =>
        andar(checker.getTypeOfSymbol(parametro), `${dono}(${indice})`, dono, 1));
      andar(assinatura.getReturnType(), `${dono}()`, dono, 1);
    }
  }
  // O tipo que uma função exportada estreita (`isPlanError`), declarada como função ou
  // como constante (é assim que o tsup emite um `export const isX = (v): v is … =>`).
  // Perder um valor quebra o `case "free_cap"` depois dela, e a atribuição não pega,
  // porque estreitar para menos cabe no tipo antigo. Por isso, aqui, a união de
  // literais conta mesmo quando tem nome: exportar um `PlanErrorCode` igual não tira
  // valor nenhum, e estreitar de `AiPurpose` para `"default"` tira. Abaixo da raiz, a
  // andança só para num tipo de objeto ou numa classe exportada. A raiz se abre, com
  // nome ou sem (`BotoZapError & { … }` ou `interface PlanError extends BotoZapError`),
  // sem os campos que ficam na conferência de outro tipo (veja `deOutroTipo`).
  const noObjeto = (tipo) =>
    (tipo.flags & (ts.TypeFlags.Object | ts.TypeFlags.Intersection)) !== 0 && nomeExportado(nomes, tipo);
  /** As partes da raiz: os membros da interseção, ou as bases da interface ou da classe. */
  const partes = (tipo) => {
    if (tipo.isIntersection()) return tipo.types;
    return tipo.objectFlags & ts.ObjectFlags.ClassOrInterface ? checker.getBaseTypes(tipo) : [];
  };
  // O campo é de outro tipo quando uma parte só da raiz o traz, essa parte tem os
  // próprios caminhos (`conferidos`), e o campo tem na raiz o mesmo tipo que tem nela: o
  // `status` e os campos do `Error` da lib vêm do `BotoZapError`. Ele conta só pelo nome,
  // e o de dentro dele fica nos caminhos da parte; quando sai também dela, a falta sai só
  // lá (veja `ausentes`). O campo que duas partes trazem é a raiz que o refina, e conta
  // inteiro: o `code` de `BotoZapError & PlanErrorFields`, mesmo com o `PlanErrorFields`
  // exportado. O que nenhuma parte traz (o declarado só na raiz, ou o de um tipo mapeado
  // como `Record<"code", …>`) também conta inteiro. O tipo do campo na parte é o declarado
  // do dono: no `CursorList<AiPurpose>`, o `data` é `T[]` lá e conta inteiro, e estreitar
  // para `CursorList<"default">` cai. Devolve o caminho do campo na parte.
  const deOutroTipo = (propriedade, donasDaRaiz) => {
    const donas = donasDaRaiz.filter((parte) => checker.getPropertyOfType(parte, propriedade.name));
    const [unica] = donas.length === 1 ? donas : [];
    const dona = unica && [unica.aliasSymbol, unica.getSymbol()].find((simbolo) => conferidos.has(simbolo));
    const nela = dona && checker.getPropertyOfType(checker.getDeclaredTypeOfSymbol(dona), propriedade.name);
    const mesmoTipo = nela && checker.getTypeOfSymbol(nela) === checker.getTypeOfSymbol(propriedade);
    return mesmoTipo ? `${nomes.get(dona)}.${propriedade.name}` : undefined;
  };
  for (const [nome, simbolo] of simbolos) {
    if (!(simbolo.flags & (ts.SymbolFlags.Function | ts.SymbolFlags.Variable))) continue;
    for (const assinatura of checker.getTypeOfSymbol(simbolo).getCallSignatures()) {
      const estreitado = checker.getTypePredicateOfSignature(assinatura)?.type;
      if (!estreitado) continue;
      const donasDaRaiz = partes(estreitado);
      const proprios = (tipo) => todos(tipo).filter((propriedade) => !deOutroTipo(propriedade, donasDaRaiz));
      andar(estreitado, `${nome}() is`, nome, 0, { para: noObjeto, campos: proprios });
      for (const propriedade of todos(estreitado)) {
        const naParte = deOutroTipo(propriedade, donasDaRaiz);
        if (!naParte) continue;
        const aqui = `${nome}() is.${propriedade.name}`;
        caminhos.set(aqui, nome);
        via.set(aqui, naParte);
        // O de dentro, como a raiz o anda, à parte: conta quando o campo muda de onde vem
        // (veja `comOsDeDentro`).
        const deDentro = new Map();
        andar(checker.getTypeOfSymbol(propriedade), aqui, nome, 1, { para: noObjeto, em: deDentro });
        dentro.set(aqui, deDentro);
      }
    }
  }
  return { caminhos, via, dentro };
}

/**
 * Os caminhos a exigir da base e os achados no atual. O campo do tipo estreitado que muda
 * de onde vem entre a base e o atual (a parte de cada lado, ou a raiz) conta o de dentro
 * nos dois lados como a raiz o anda (`dentro`): quando a raiz passa a refinar o `outcome` do
 * `BotoZapError`, a parte não confere mais o campo da função, e o `"accepted"` que sai dele
 * cai em `isPlanError() is.outcome`. Também abaixo de uma união exportada, que a parte não
 * abre (o `header` do `InteractiveButtonPayload`). Revisão do #154, achados 1 e 2.
 */
function comOsDeDentro(antes, depois) {
  const exigidos = new Map(antes.caminhos);
  const achados = new Map(depois.caminhos);
  for (const caminho of new Set([...antes.via.keys(), ...depois.via.keys()])) {
    if (antes.via.get(caminho) === depois.via.get(caminho)) continue;
    for (const [aqui, dono] of antes.dentro.get(caminho) ?? []) exigidos.set(aqui, dono);
    for (const [aqui, dono] of depois.dentro.get(caminho) ?? []) achados.set(aqui, dono);
  }
  return { exigidos, achados };
}

/** O caminho logo acima: `X.a.b` → `X.a`, `X.a="v"` → `X.a`, `X|Y` → `X`. */
function acima(caminho) {
  const corte = Math.max(caminho.lastIndexOf("."), caminho.lastIndexOf("="), caminho.lastIndexOf("|"), caminho.lastIndexOf("["));
  return corte > 0 ? caminho.slice(0, corte) : "";
}

/**
 * Campos, valores e ramos da base que faltam no atual. Quando some um campo, os
 * de dentro dele não se repetem; quando some o dono (tipo ou método), a
 * conferência dos nomes já diz. O campo que o tipo estreitado tem por outro tipo
 * (`via`, o `stack` do `BotoZapError`) e que sai também dele sai só lá, uma vez.
 */
function ausentes(antes, depois, donosAtuais, via) {
  const falhas = [];
  for (const [caminho, dono] of [...antes].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    if (depois.has(caminho) || !donosAtuais.has(dono)) continue;
    if (via.has(caminho) && !depois.has(via.get(caminho))) continue;
    let pai = acima(caminho);
    while (pai && !antes.has(pai)) pai = acima(pai);
    if (pai && !depois.has(pai)) continue;
    const valor = caminho.indexOf("=");
    const ramo = caminho.lastIndexOf("|");
    if (valor > 0) falhas.push(`${caminho.slice(0, valor)}: o valor ${caminho.slice(valor + 1)} saiu`);
    else if (ramo > 0) falhas.push(`${caminho.slice(0, ramo)}: o ramo ${caminho.slice(ramo + 1)} saiu da união`);
    else falhas.push(`${caminho}: o campo saiu`);
  }
  return falhas;
}

/** Os valores de uma tupla de literais de texto ou de número (`readonly ["a", "b"]`), ou `null`. */
function valoresDaTupla(checker, tipo) {
  if (!checker.isTupleType(tipo)) return null;
  const elementos = checker.getTypeArguments(tipo);
  const literal = (elemento) => elemento.isStringLiteral() || elemento.isNumberLiteral();
  return elementos.every(literal) ? elementos.map((elemento) => JSON.stringify(elemento.value)) : null;
}

/** A tupla de hoje começa pela da base, na mesma ordem: o que ela tem a mais está no fim. */
function cresceNoFim(antes, depois) {
  return depois !== null && antes.every((valor, indice) => depois[indice] === valor);
}

/**
 * Tupla de literais exportada (`PLAN_ERROR_CODES`, `AI_PURPOSES`): a de hoje começa
 * pela da base, na mesma ordem. Valor que sai, que entra no meio ou que muda de
 * lugar cai aqui, porque a posição faz parte do tipo (`PLAN_ERROR_CODES[1]`). O
 * valor novo no fim passa e vai para a base larga (`tuplasQueCrescem`).
 */
function tuplasForaDoFim(ts, checker, simbolos, atuais) {
  const falhas = [];
  for (const [nome, simbolo] of simbolos) {
    const antes = simbolo.flags & ts.SymbolFlags.Variable && valoresDaTupla(checker, checker.getTypeOfSymbol(simbolo));
    if (!antes || !atuais.has(nome)) continue;
    const tipoAtual = checker.getTypeOfSymbol(atuais.get(nome));
    const depois = valoresDaTupla(checker, tipoAtual);
    if (cresceNoFim(antes, depois)) continue;
    falhas.push([
      `${nome} (lista de valores: nenhum valor sai nem muda de lugar, e o novo entra no fim)`,
      `    base: [${antes.join(", ")}]`,
      `    atual: ${depois ? `[${depois.join(", ")}]` : checker.typeToString(tipoAtual)}`,
    ].join("\n"));
  }
  return falhas;
}

/**
 * Os valores que o atual acrescentou no fim de uma tupla de literais exportada,
 * escritos na tupla da base larga: assim o tipo que deriva dela (o `code` que o
 * `isPlanError` estreita, `(typeof PLAN_ERROR_CODES)[number]`) aceita o valor
 * novo, e o `--acrescentar` o leva para a base. Devolve as inserções no texto.
 */
function tuplasQueCrescem(ts, checker, arquivo, atuais) {
  const exportados = nomesExportados(ts, arquivo);
  const insercoes = [];
  for (const [local, declaracoes] of declaracoesDeTopo(ts, arquivo)) {
    const nome = exportados.get(local);
    for (const declaracao of declaracoes) {
      const tipo = ts.isVariableDeclaration(declaracao) ? declaracao.type : undefined;
      const tupla = tipo && ts.isTypeOperatorNode(tipo) ? tipo.type : tipo;
      if (!nome || !atuais.has(nome) || !tupla || !ts.isTupleTypeNode(tupla)) continue;
      const antes = valoresDaTupla(checker, checker.getTypeFromTypeNode(tipo));
      const depois = valoresDaTupla(checker, checker.getTypeOfSymbol(atuais.get(nome)));
      if (!antes || !cresceNoFim(antes, depois) || depois.length === antes.length) continue;
      insercoes.push([tupla.elements.end, `${antes.length ? ", " : ""}${depois.slice(antes.length).join(", ")}`]);
    }
  }
  return insercoes;
}

/**
 * A base com os ramos que o atual acrescentou onde a política deixa: o alvo das
 * asserções de resposta. São três casos: valor novo no fim de uma tupla de
 * literais exportada (`tuplasQueCrescem`), valor novo num campo de enum (todo
 * membro da base é um literal de texto, ou todo é um literal de número, e o valor
 * novo é da mesma espécie; booleano não é enum) e formato novo numa união escolhida por um campo
 * de texto de valor único comum a todos os objetos da base (`kind`, `type`). Nos
 * dois últimos, os ramos se casam pelo valor ou pelo discriminante; o do atual sem par na base
 * entra. Vale para a união (ou o tipo único) de um alias exportado não genérico
 * e a de um campo dele, de campo em campo. Devolve `null` quando nada muda.
 */
function baseLarga(ts, checker, arquivo, atuais) {
  const exportados = nomesExportados(ts, arquivo);
  // As espécies de enum: texto ou número. `boolean | null` é `true | false | null`
  // para o TypeScript, mas não é enum: ganhar `"unknown"` é troca de tipo.
  const especies = [(tipo) => tipo.isStringLiteral(), (tipo) => tipo.isNumberLiteral()];
  const membros = (tipo) => (tipo.isUnion() ? semNulos(ts, tipo) : [tipo]);
  /** O valor de texto único de um campo (`kind: "tag"`), ou `null`. */
  const campoDeTexto = (tipo, campo) => {
    const propriedade = checker.getPropertyOfType(tipo, campo);
    const valor = propriedade && checker.getTypeOfSymbol(propriedade);
    return valor?.isStringLiteral() ? JSON.stringify(valor.value) : null;
  };

  /** Onde o nó está: o alias, a interface ou a classe exportada, e os campos até ele. */
  const raiz = (declaracao, campos) => {
    const nome = declaracao.name && !declaracao.typeParameters?.length && exportados.get(declaracao.name.text);
    return nome && atuais.has(nome) ? { nome, campos } : null;
  };
  const endereco = (node) => {
    const campos = [];
    for (let aqui = node; ;) {
      const pai = aqui.parent;
      if (ts.isTypeAliasDeclaration(pai) && pai.type === aqui) return raiz(pai, campos);
      const campo = (ts.isPropertySignature(pai) || ts.isPropertyDeclaration(pai)) && pai.type === aqui &&
        !membroOculto(ts, pai) && (ts.isIdentifier(pai.name) || ts.isStringLiteral(pai.name));
      if (!campo) return null;
      campos.unshift(pai.name.text);
      aqui = pai.parent;
      if (ts.isInterfaceDeclaration(aqui) || ts.isClassDeclaration(aqui)) return raiz(aqui, campos);
      if (!ts.isTypeLiteralNode(aqui)) return null;
    }
  };
  /**
   * O tipo do atual no mesmo lugar. Quando o caminho passa por uma união (o objeto
   * virou uma união de formatos), o campo de dentro não tem um tipo só: `null`.
   */
  const tipoAtual = ({ nome, campos }) => {
    let tipo = checker.getDeclaredTypeOfSymbol(atuais.get(nome));
    for (const campo of campos) {
      const objeto = checker.getNonNullableType(tipo);
      const propriedade = !objeto.isUnion() && checker.getPropertyOfType(objeto, campo);
      if (!propriedade) return null;
      tipo = checker.getTypeOfSymbol(propriedade);
    }
    return tipo;
  };

  /** Os ramos do atual sem par na base, escritos para a base larga. */
  const ramosNovos = (node, lugar) => {
    const atual = tipoAtual(lugar);
    if (!atual) return [];
    const antigos = membros(checker.getTypeFromTypeNode(node));
    // A política abre dois casos (COMPATIBILITY.md, "Valores novos nas respostas"):
    // valor novo num campo de enum, em que todo membro da base é um literal de
    // texto, ou todo é um literal de número, e o novo é da mesma espécie; e
    // formato novo numa união escolhida por um campo, em que todo membro da base
    // é um objeto com o mesmo campo de texto de valor único (`kind`, `type`). Fora
    // disso, nada entra: `number | null` que ganha `"timeout"` e `boolean | null`
    // que ganha `"unknown"` caem.
    const especie = especies.find((doTipo) => antigos.every(doTipo));
    const enumeracao = especie !== undefined;
    const objeto = (membro) => (membro.flags & ts.TypeFlags.Object) !== 0;
    const discriminante = enumeracao || !antigos.every(objeto) ? [] : checker.getPropertiesOfType(antigos[0])
      .map((propriedade) => propriedade.name)
      .filter((campo) => antigos.every((membro) => campoDeTexto(membro, campo) !== null));
    if (!enumeracao && discriminante.length === 0) return [];
    const chave = (membro) => {
      if (enumeracao) return especie(membro) ? `=${JSON.stringify(membro.value)}` : null;
      const valores = objeto(membro) ? discriminante.map((campo) => campoDeTexto(membro, campo)) : [null];
      return valores.every((valor) => valor !== null) ? `{${valores.join(",")}}` : null;
    };
    const conhecidas = new Set(antigos.map(chave));
    const referencia = lugar.campos.reduce((tipo, campo) => `NonNullable<${tipo}[${JSON.stringify(campo)}]>`, `import("./sdk-atual").${lugar.nome}`);
    const extras = [];
    for (const membro of membros(atual)) {
      const novo = chave(membro);
      if (novo === null || conhecidas.has(novo)) continue;
      conhecidas.add(novo);
      if (enumeracao) extras.push(novo.slice(1));
      else extras.push(`Extract<${referencia}, { ${discriminante.map((campo) => `${JSON.stringify(campo)}: ${campoDeTexto(membro, campo)}`).join("; ")} }>`);
    }
    return extras;
  };

  const insercoes = tuplasQueCrescem(ts, checker, arquivo, atuais);
  const visitar = (node) => {
    const candidato = ts.isUnionTypeNode(node) || ts.isTypeLiteralNode(node) ||
      (ts.isLiteralTypeNode(node) && node.literal.kind !== ts.SyntaxKind.NullKeyword);
    const lugar = candidato && endereco(node);
    const extras = lugar ? ramosNovos(node, lugar) : [];
    if (extras.length) insercoes.push([node.end, ` | ${extras.join(" | ")}`]);
    ts.forEachChild(node, visitar);
  };
  visitar(arquivo);
  if (!insercoes.length) return null;
  let texto = arquivo.text;
  for (const [posicao, trecho] of insercoes.sort(([a], [b]) => b - a)) texto = texto.slice(0, posicao) + trecho + texto.slice(posicao);
  return texto;
}

/** União de literais (aberta ou não) ou um literal só: a regra é valor só entrar. */
function listaDeValores(ts, checker, simbolo) {
  if (!(simbolo.flags & ts.SymbolFlags.TypeAlias)) return false;
  const tipo = checker.getDeclaredTypeOfSymbol(simbolo);
  const aberto = (membro) => membro.isIntersection() &&
    membro.types.some((parte) => parte.flags & (ts.TypeFlags.String | ts.TypeFlags.Number));
  const membros = tipo.isUnion() ? tipo.types : [tipo];
  return membros.every((membro) => membro.isLiteral() || aberto(membro));
}

/**
 * Argumentos de tipo para comparar um genérico: o padrão quando há, `Marca`
 * quando o parâmetro é livre. `null` quando um parâmetro tem restrição e não tem
 * padrão: esse tipo fica com a conferência dos métodos que o usam.
 */
function argumentosDeTipo(simbolo) {
  const parametros = simbolo.declarations?.[0]?.typeParameters ?? [];
  const argumentos = [];
  for (const parametro of parametros) {
    if (parametro.default) break;
    if (parametro.constraint) return null;
    argumentos.push("Marca");
  }
  return argumentos.length ? `<${argumentos.join(", ")}>` : "";
}

/**
 * Sentido do tipo pelo uso na base. O que nenhum método, função, construtor ou
 * constante alcança segue o nome: `*Params`, `*Input`, `*Options`, `*Query`,
 * `Create*` e `Update*` são entrada; o resto é resposta.
 */
function sentidoDoTipo(marcas, nome) {
  const marca = marcas.get(nome);
  if (!marca) return /(Params|Input|Options|Query)$|^(Create|Update)[A-Z]/.test(nome) ? [ENTRADA] : [RESPOSTA];
  return [...marca].sort();
}

/**
 * O arquivo de asserções e, para cada linha dele, o que ela confere. O que é
 * resposta mira `Larga`, a base com os ramos novos das uniões (`baseLarga`).
 */
function asercoes(ts, checker, { simbolos, atuais, marcas, metodos, metodosAtuais, classesDoCliente, larga }) {
  const linhas = [
    'import * as Antigo from "./sdk-base";',
    `import * as Larga from "./${larga ? "sdk-larga" : "sdk-base"}";`,
    'import * as Novo from "./sdk-atual";',
    "declare const marca: unique symbol;",
    "interface Marca { readonly [marca]: true }",
    "type Estrita<F> = F extends (...a: infer A) => infer R ? (...a: A) => R : never;",
    "type Publico<T> = { [K in keyof T]: T[K] };",
  ];
  const oQue = new Map();
  // Uma asserção por linha, com o número da linha no nome: o erro do TypeScript
  // volta para a descrição pela linha.
  const conferir = (descricao, alvo, origem) => {
    oQue.set(linhas.length, descricao);
    linhas.push(`export const _${linhas.length}: ${alvo} = null as unknown as ${origem};`);
  };
  for (const [nome, simbolo] of simbolos) {
    if (!atuais.has(nome)) continue;
    if (simbolo.flags & (ts.SymbolFlags.Interface | ts.SymbolFlags.TypeAlias)) {
      const argumentos = argumentosDeTipo(simbolo);
      if (argumentos === null) continue;
      const [antigo, novo] = [`Antigo.${nome}${argumentos}`, `Novo.${nome}${argumentos}`];
      if (listaDeValores(ts, checker, simbolo)) {
        conferir(`${nome} (lista de valores: nenhum valor sai)`, novo, antigo);
        continue;
      }
      for (const sentido of sentidoDoTipo(marcas, nome)) {
        if (sentido === RESPOSTA) conferir(`${nome} (resposta: o tipo novo tem de caber no antigo)`, `Larga.${nome}${argumentos}`, novo);
        else conferir(`${nome} (entrada: o tipo antigo tem de caber no novo)`, novo, antigo);
      }
      continue;
    }
    if (simbolo.flags & (ts.SymbolFlags.Function | ts.SymbolFlags.Variable)) {
      const tipo = checker.getTypeOfSymbol(simbolo);
      // A tupla de literais se confere na ordem, em `tuplasForaDoFim`.
      if (simbolo.flags & ts.SymbolFlags.Variable && valoresDaTupla(checker, tipo)) continue;
      const elementos = checker.isArrayType(tipo) || checker.isTupleType(tipo) ? checker.getTypeArguments(tipo) : [];
      const literais = elementos.flatMap((elemento) => (elemento.isUnion() ? elemento.types : [elemento]));
      if (literais.length > 0 && literais.every((literal) => literal.isLiteral())) {
        conferir(`${nome} (lista de valores: nenhum valor sai)`, `(typeof Novo.${nome})[number]`, `(typeof Antigo.${nome})[number]`);
      } else {
        conferir(`${nome} (o valor novo tem de caber no tipo antigo)`, `typeof Larga.${nome}`, `typeof Novo.${nome}`);
      }
      continue;
    }
    if (simbolo.flags & ts.SymbolFlags.Class) {
      const construtor = checker.getTypeOfSymbol(simbolo).getConstructSignatures()[0];
      if (construtor?.getDeclaration()) {
        conferir(`new ${nome}(...) (o construtor novo aceita a chamada antiga)`,
          `ConstructorParameters<typeof Novo.${nome}>`, `ConstructorParameters<typeof Antigo.${nome}>`);
      }
      if (!classesDoCliente.has(nome) && argumentosDeTipo(simbolo) === "") {
        conferir(`${nome} (campos públicos: o novo tem de caber no antigo)`, `Publico<Larga.${nome}>`, `Publico<Novo.${nome}>`);
      }
    }
  }
  for (const [caminho, nome] of metodos) {
    const rotulo = ["client", ...caminho, nome].join(".");
    if (!metodosAtuais.has(rotulo)) continue;
    const acesso = [...caminho, nome].map((campo) => `[${JSON.stringify(campo)}]`).join("");
    conferir(`${rotulo} (aceita a chamada antiga e devolve o que cabia no retorno antigo)`,
      `Estrita<Larga.BotoZap${acesso}>`, `Estrita<Novo.BotoZap${acesso}>`);
  }
  return { texto: `${linhas.join("\n")}\n`, oQue };
}

/** Classes que o cliente monta: os métodos delas já se conferem pelo caminho. */
function classesDoCliente(ts, checker, cliente, simbolos) {
  const nomes = new Map([...simbolos].map(([nome, simbolo]) => [simbolo, nome]));
  const classes = new Set(["BotoZap"]);
  const visitar = (tipo, profundidade) => {
    for (const propriedade of publicas(ts, checker, tipo)) {
      const filho = checker.getTypeOfSymbol(propriedade);
      const simbolo = filho.getSymbol();
      if (profundidade < 3 && simbolo?.flags & ts.SymbolFlags.Class) {
        const nome = nomes.get(simbolo);
        if (nome) classes.add(nome);
        visitar(filho, profundidade + 1);
      }
    }
  };
  visitar(checker.getDeclaredTypeOfSymbol(cliente), 0);
  return classes;
}

/**
 * O fim da mensagem do TypeScript, que diz o campo e os tipos que não cabem, com
 * `base.` e `atual.` no lugar do caminho dos arquivos virtuais.
 */
function resumo(ts, diagnostico, maximo = 5) {
  const texto = ts.flattenDiagnosticMessageText(diagnostico.messageText, "\n")
    .replaceAll(`import("${ARQUIVO.base.replace(/\.d\.ts$/, "")}").`, "base.")
    .replaceAll(`import("${ARQUIVO.larga.replace(/\.d\.ts$/, "")}").`, "base.")
    .replaceAll(`import("${ARQUIVO.atual.replace(/\.d\.ts$/, "")}").`, "atual.");
  const linhas = texto.split("\n").map((linha) => `    ${linha.trim()}`);
  return (linhas.length > maximo ? ["    …", ...linhas.slice(-maximo)] : linhas).join("\n");
}

/**
 * Compara a forma dos tipos do d.ts `atual` com a `base` (os dois já
 * normalizados). Devolve as falhas, uma por item, vazio quando tudo cabe.
 */
export function conferirTiposSdk(ts, { base, atual }) {
  const arquivos = { [ARQUIVO.base]: base, [ARQUIVO.atual]: atual };
  const inicial = programa(ts, arquivos);
  const checker = inicial.getTypeChecker();
  const simbolos = exportacoes(ts, checker, inicial.getSourceFile(ARQUIVO.base));
  const atuais = exportacoes(ts, checker, inicial.getSourceFile(ARQUIVO.atual));
  const falhas = [];
  if (!simbolos.has("BotoZap") || !atuais.has("BotoZap")) throw new Error("o d.ts não exporta BotoZap");
  const metodos = metodosDoCliente(ts, checker, simbolos.get("BotoZap"));
  const metodosNovos = metodosDoCliente(ts, checker, atuais.get("BotoZap"));
  const metodosAtuais = new Set(metodosNovos.map(([caminho, nome]) => ["client", ...caminho, nome].join(".")));

  const donosAtuais = new Set([...atuais.keys(), ...metodosAtuais]);
  // As classes do cliente são as da base nos dois lados: a classe que o cliente passa a
  // montar (`readonly ultimoErro: BotoZapError`) não perde a presença no atual.
  const doCliente = classesDoCliente(ts, checker, simbolos.get("BotoZap"), simbolos);
  const antes = presenca(ts, inicial, checker, simbolos, metodos, doCliente);
  const depois = presenca(ts, inicial, checker, atuais, metodosNovos, doCliente);
  const { exigidos, achados } = comOsDeDentro(antes, depois);
  falhas.push(...ausentes(exigidos, achados, donosAtuais, antes.via));
  falhas.push(...tuplasForaDoFim(ts, checker, simbolos, atuais));

  const larga = baseLarga(ts, checker, inicial.getSourceFile(ARQUIVO.base), atuais);
  const { texto, oQue } = asercoes(ts, checker, {
    simbolos,
    atuais,
    marcas: sentidos(ts, inicial.getSourceFile(ARQUIVO.base)),
    metodos,
    metodosAtuais,
    classesDoCliente: doCliente,
    larga,
  });
  const final = programa(ts, { ...arquivos, ...(larga ? { [ARQUIVO.larga]: larga } : {}), [ARQUIVO.conferencia]: texto }, inicial);
  // Com a sintaxe quebrada, o TypeScript se recupera com tipos de erro, e toda
  // asserção que mira a base larga passaria calada.
  const [quebra] = larga ? final.getSyntacticDiagnostics(final.getSourceFile(ARQUIVO.larga)) : [];
  if (quebra) throw new Error(`a base larga gerada não compila: ${ts.flattenDiagnosticMessageText(quebra.messageText, " ")}`);
  const arquivo = final.getSourceFile(ARQUIVO.conferencia);
  const diagnosticos = [...final.getSyntacticDiagnostics(arquivo), ...final.getSemanticDiagnostics(arquivo)];
  for (const diagnostico of diagnosticos) {
    const linha = diagnostico.start === undefined ? -1 : arquivo.getLineAndCharacterOfPosition(diagnostico.start).line;
    const descricao = oQue.get(linha);
    if (!descricao) throw new Error(`a conferência gerada não compila: ${ts.flattenDiagnosticMessageText(diagnostico.messageText, " ")}`);
    falhas.push(`${descricao}\n${resumo(ts, diagnostico)}`);
  }
  return falhas;
}
