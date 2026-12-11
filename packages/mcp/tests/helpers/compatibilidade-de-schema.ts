/**
 * Comparação de schemas de ferramenta entre a versão publicada do MCP e a de
 * hoje, pela política do COMPATIBILITY.md:
 * - entrada: toda entrada que a versão publicada aceitava continua aceita;
 * - saída: todo campo e tipo que a versão publicada anunciava continua, e a
 *   saída pode crescer (campo novo, valor novo num enum, formato novo numa união).
 *
 * As duas comparações são conservadoras: o que elas não sabem provar compatível
 * vira quebra, para alguém olhar. As palavras-chave de JSON Schema que elas não
 * entendem (`allOf`, `not`, `patternProperties` e afins) só passam iguais.
 */
type Schema = Record<string, any>;

const PROFUNDIDADE_MAXIMA = 100;

function resolver(schema: Schema, raiz: Schema): Schema {
  if (!schema.$ref) return schema;
  if (!schema.$ref.startsWith("#/")) throw new Error(`Referência não suportada: ${schema.$ref}`);
  return schema.$ref
    .slice(2)
    .split("/")
    .reduce((no: Schema, chave: string) => no[chave.replace(/~1/g, "/").replace(/~0/g, "~")], raiz);
}

function conferirProfundidade(profundidade: number, caminho: string): void {
  if (profundidade > PROFUNDIDADE_MAXIMA) throw new Error(`Schema fundo demais em ${caminho}`);
}

/** As raízes, para resolver `$ref`, e os pares de referências em comparação no caminho. */
type Contexto = { raizAntes: Schema; raizDepois: Schema; emCurso: Set<string> };

/**
 * Compara um par de nós seguindo as referências. Um par de `$ref` que já está em
 * comparação mais acima (um schema recursivo, como um valor JSON qualquer) conta
 * como compatível ali: o resto da comparação decide.
 */
function compararPar(
  antes: Schema,
  depois: Schema,
  contexto: Contexto,
  comparar: (a: Schema, b: Schema) => string[],
): string[] {
  const par = antes.$ref && depois.$ref ? `${antes.$ref}→${depois.$ref}` : undefined;
  if (par && contexto.emCurso.has(par)) return [];
  if (par) contexto.emCurso.add(par);
  try {
    return comparar(resolver(antes, contexto.raizAntes), resolver(depois, contexto.raizDepois));
  } finally {
    if (par) contexto.emCurso.delete(par);
  }
}

function tipos(schema: Schema): string[] {
  return Array.isArray(schema.type) ? schema.type : schema.type ? [schema.type] : [];
}

/**
 * Entrada, por inclusão conservadora: restrição igual passa; restrição nova ou
 * mais apertada que não se prova compatível é quebra.
 */
export function quebrasDeEntrada(antes: Schema, depois: Schema): string[] {
  return entrada(antes, depois, { raizAntes: antes, raizDepois: depois, emCurso: new Set() }, "$", 0);
}

function entrada(antes: Schema, depois: Schema, contexto: Contexto, caminho: string, profundidade: number): string[] {
  conferirProfundidade(profundidade, caminho);
  return compararPar(antes, depois, contexto, (a, b) => {
    const quebras: string[] = [];
    const quebra = (mensagem: string) => quebras.push(`${caminho}: ${mensagem}`);
    const abaixo = (x: Schema, y: Schema, sufixo: string) =>
      entrada(x, y, contexto, `${caminho}${sufixo}`, profundidade + 1);
    if (a.anyOf || b.anyOf) {
      for (const [indice, ramo] of (a.anyOf ?? [a]).entries()) {
        const candidatos: Schema[] = b.anyOf ?? [b];
        const aceito = candidatos.some(
          (candidato) => entrada(ramo, candidato, contexto, caminho, profundidade + 1).length === 0,
        );
        if (!aceito) quebra(`o ramo ${indice} da união deixou de ser aceito`);
      }
      // Restrição ao lado da união vale para todos os ramos: só passa se já valia.
      if (b.anyOf && temIrmaos(b)) {
        if (a.anyOf) quebras.push(...entrada(irmaos(a), irmaos(b), contexto, caminho, profundidade + 1));
        else quebra("restrição nova ao lado da união");
      }
      // As outras palavras-chave ao lado da união (`minLength`, `pattern`, `allOf`, `not`...) só passam iguais.
      if (b.anyOf) {
        for (const chave of Object.keys(b)) {
          if (FORA_DA_RESTRICAO.has(chave) || IRMAOS_DA_UNIAO.includes(chave)) continue;
          if (JSON.stringify(a[chave]) !== JSON.stringify(b[chave])) {
            quebra(`${chave} ao lado da união mudou sem prova de compatibilidade`);
          }
        }
      }
      return quebras;
    }
    const tiposAntes = tipos(a);
    const tiposDepois = tipos(b);
    const tipoEncolheu =
      tiposDepois.length > 0 &&
      (tiposAntes.length === 0 ||
        tiposAntes.some(
          (tipo) => !tiposDepois.includes(tipo) && !(tipo === "integer" && tiposDepois.includes("number")),
        ));
    if (tipoEncolheu) quebra("o tipo encolheu");
    const mesmoValor = (x: unknown) => (y: unknown) => JSON.stringify(x) === JSON.stringify(y);
    if (b.enum && (!a.enum || a.enum.some((valor: unknown) => !b.enum.some(mesmoValor(valor))))) {
      quebra("o enum encolheu");
    }
    if (b.const !== undefined && JSON.stringify(a.const) !== JSON.stringify(b.const)) quebra("const novo ou trocado");
    for (const chave of ["format", "pattern", "multipleOf"]) {
      if (b[chave] !== undefined && b[chave] !== a[chave]) quebra(`${chave} novo ou trocado`);
    }
    for (const chave of ["minimum", "exclusiveMinimum", "minLength", "minItems", "minProperties"]) {
      if (b[chave] !== undefined && (a[chave] === undefined || b[chave] > a[chave])) quebra(`${chave} subiu`);
    }
    for (const chave of ["maximum", "exclusiveMaximum", "maxLength", "maxItems", "maxProperties"]) {
      if (b[chave] !== undefined && (a[chave] === undefined || b[chave] < a[chave])) quebra(`${chave} desceu`);
    }
    if (b.uniqueItems && !a.uniqueItems) quebra("uniqueItems novo");
    for (const campo of b.required ?? []) {
      if (!(a.required ?? []).includes(campo)) quebra(`campo obrigatório novo: ${campo}`);
    }
    for (const [campo, schema] of Object.entries(a.properties ?? {})) {
      if (!b.properties?.[campo]) quebra(`o campo ${campo} saiu`);
      else quebras.push(...abaixo(schema as Schema, b.properties[campo], `.${campo}`));
    }
    if (typeof a.additionalProperties === "object") {
      // Campo com nome novo: antes, o valor dele cabia nos campos livres tipados.
      for (const [campo, schema] of Object.entries(b.properties ?? {})) {
        if (!a.properties?.[campo]) quebras.push(...abaixo(a.additionalProperties, schema as Schema, `.${campo}`));
      }
    }
    if (b.additionalProperties === false && a.additionalProperties !== false) quebra("campo extra passou a ser recusado");
    if (typeof b.additionalProperties === "object") {
      if (typeof a.additionalProperties !== "object") quebra("campo extra passou a ter restrição");
      else quebras.push(...abaixo(a.additionalProperties, b.additionalProperties, ".*"));
    }
    for (const chave of ["items", "propertyNames"]) {
      if (!b[chave]) continue;
      if (!a[chave]) quebra(`restrição nova em ${chave}`);
      else quebras.push(...abaixo(a[chave], b[chave], `.${chave}`));
    }
    for (const chave of ["oneOf", ...SEM_PROVA]) {
      if (b[chave] && JSON.stringify(a[chave]) !== JSON.stringify(b[chave])) {
        quebra(`${chave} mudou sem prova de compatibilidade`);
      }
    }
    return quebras;
  });
}

/** Palavras-chave que as comparações não sabem provar compatíveis. */
const SEM_PROVA = [
  "allOf",
  "not",
  "if",
  "then",
  "else",
  "dependentRequired",
  "dependentSchemas",
  "contains",
  "patternProperties",
  "prefixItems",
  "unevaluatedProperties",
  "unevaluatedItems",
];

/** Palavras-chave que não restringem o valor: descrição, exemplos e a própria união. */
const FORA_DA_RESTRICAO = new Set(["anyOf", "description", "title", "default", "examples", "$comment", "$schema", "$id"]);

/** Restrições que valem para todos os ramos quando ficam ao lado de uma união. */
const IRMAOS_DA_UNIAO = ["type", "enum", "const", "properties", "required", "additionalProperties", "items"];

function irmaos(schema: Schema): Schema {
  return Object.fromEntries(IRMAOS_DA_UNIAO.filter((chave) => schema[chave] !== undefined).map((chave) => [chave, schema[chave]]));
}

function temIrmaos(schema: Schema): boolean {
  return Object.keys(irmaos(schema)).length > 0;
}

/** Os ramos de uma união (`anyOf`/`oneOf`, achatados), ou o próprio schema. */
function ramos(schema: Schema, raiz: Schema, profundidade = 0): Schema[] {
  conferirProfundidade(profundidade, "união");
  const resolvido = resolver(schema, raiz);
  const lista: Schema[] | undefined = resolvido.anyOf ?? resolvido.oneOf;
  return lista ? lista.flatMap((ramo) => ramos(ramo, raiz, profundidade + 1)) : [resolvido];
}

function tipoDoValor(valor: unknown): string {
  if (valor === null) return "null";
  if (Array.isArray(valor)) return "array";
  return typeof valor;
}

/** Para cada tipo JSON que a saída pode ter, os valores possíveis ou "aberto". */
type Dominio = Map<string, Set<string> | "aberto">;

/** O domínio de um schema; `undefined` quando ele aceita qualquer valor. */
function dominio(schema: Schema, raiz: Schema): Dominio | undefined {
  const resultado: Dominio = new Map();
  for (const ramo of ramos(schema, raiz)) {
    const valores: unknown[] | undefined = ramo.const !== undefined ? [ramo.const] : ramo.enum;
    if (valores) {
      for (const valor of valores) {
        const tipo = tipoDoValor(valor);
        const atual = resultado.get(tipo);
        if (atual !== "aberto") resultado.set(tipo, new Set([...(atual ?? []), JSON.stringify(valor)]));
      }
      continue;
    }
    let declarados = tipos(ramo);
    if (!declarados.length && (ramo.properties || ramo.additionalProperties !== undefined)) declarados = ["object"];
    if (!declarados.length && ramo.items) declarados = ["array"];
    if (!declarados.length) return undefined;
    for (const tipo of declarados) resultado.set(tipo, "aberto");
  }
  return resultado;
}

/** O tipo que a saída de hoje produz cabe no que a publicada anunciava. */
function cabe(tipo: string, anunciado: Dominio): boolean {
  return anunciado.has(tipo) || (tipo === "integer" && anunciado.has("number"));
}

function quebrasDeDominio(antes: Dominio | undefined, depois: Dominio | undefined): string[] {
  if (!antes) return [];
  if (!depois) return ["passou a aceitar qualquer tipo"];
  const quebras: string[] = [];
  for (const tipo of depois.keys()) if (!cabe(tipo, antes)) quebras.push(`tipo novo: ${tipo}`);
  for (const [tipo, valores] of antes) {
    if (valores === "aberto") continue;
    const deHoje = depois.get(tipo) ?? (tipo === "number" ? depois.get("integer") : undefined);
    if (deHoje === undefined || deHoje === "aberto") continue;
    for (const valor of valores) if (!deHoje.has(valor)) quebras.push(`o valor ${valor} saiu`);
  }
  return quebras;
}

const ehObjeto = (ramo: Schema) => tipos(ramo).includes("object") || Boolean(ramo.properties);
const ehLista = (ramo: Schema) => tipos(ramo).includes("array") || Boolean(ramo.items);

/** O índice do candidato com menos quebras; sem candidato, -1. */
function indiceDoMelhor(candidatos: string[][]): number {
  return candidatos.reduce(
    (escolhido, quebras, indice) => (escolhido < 0 || quebras.length < candidatos[escolhido]!.length ? indice : escolhido),
    -1,
  );
}

/** O candidato com menos quebras; sem candidato, nada a comparar. */
function melhor(candidatos: string[][]): string[] {
  return candidatos[indiceDoMelhor(candidatos)] ?? [];
}

/**
 * Os campos que escolhem o formato do objeto numa união: só o `type`, o dos ramos
 * de reserva da fase 2 (`openTypeUnion`). Outro campo obrigatório fechado, como
 * `status` ou `deleted`, não escolhe formato: um ramo que só o declara tem de
 * manter os campos do objeto publicado. Um ramo de reserva para outro campo (o
 * `kind` do exemplo do COMPATIBILITY.md) entra nesta lista junto com ele.
 */
const CAMPOS_DO_FORMATO = ["type"];

/** O que a versão publicada tinha no campo do formato: os valores e os tipos JSON. */
type Formato = { valores: Set<string>; tipos: Set<string> };

/**
 * O campo do formato na versão publicada: obrigatório em todo ramo de objeto, com
 * os valores fechados (`const` ou `enum`).
 */
function camposDoFormato(objetos: Schema[], raiz: Schema): Map<string, Formato> {
  const campos = new Map<string, Formato>();
  for (const campo of CAMPOS_DO_FORMATO) {
    const formato: Formato = { valores: new Set(), tipos: new Set() };
    const fechado = objetos.length > 0 && objetos.every((objeto) => {
      const schema = objeto.properties?.[campo];
      if (!schema || !(objeto.required ?? []).includes(campo)) return false;
      const deCampo = dominio(schema, raiz);
      if (!deCampo?.size) return false;
      for (const [tipo, lista] of deCampo) {
        if (lista === "aberto") return false;
        formato.tipos.add(tipo);
        for (const valor of lista) formato.valores.add(valor);
      }
      return true;
    });
    if (fechado) campos.set(campo, formato);
  }
  return campos;
}

/**
 * Um ramo de objeto de hoje é formato novo quando declara, obrigatório, o campo do
 * formato, com o mesmo tipo JSON e um valor que a versão publicada não tinha.
 * Campo aberto (`string`) é o ramo do tipo novo da fase 2 (`openTypeUnion`), que
 * só aceita o valor desconhecido: o JSON Schema não diz isso, e a política pede ao
 * cliente que trate o formato desconhecido.
 */
function ehFormatoNovo(ramo: Schema, campos: Map<string, Formato>, raiz: Schema): boolean {
  return [...campos].some(([campo, publicado]) => {
    const schema = ramo.properties?.[campo];
    if (!schema || !(ramo.required ?? []).includes(campo)) return false;
    const deHoje = dominio(schema, raiz);
    if (!deHoje?.size) return false;
    return [...deHoje].every(
      ([tipo, lista]) =>
        publicado.tipos.has(tipo) && (lista === "aberto" || [...lista].every((valor) => !publicado.valores.has(valor))),
    );
  });
}

/** Resumo das quebras de um ramo de hoje contra o ramo publicado mais parecido. */
function resumo(quebras: string[]): string {
  const mostradas = quebras.slice(0, 3).join("; ");
  return quebras.length > 3 ? `${mostradas}; e mais ${quebras.length - 3}` : mostradas;
}

/**
 * Saída: o que a versão publicada anunciava continua anunciado.
 * - o tipo JSON não cresce (nada de `null` ou `number` novo onde era `string`);
 * - todo valor de enum fechado ou `const` continua, e valor novo pode entrar. No
 *   enum aberto da fase 2 (a lista e `string`), a saída continua aceitando o
 *   valor conhecido que sai da lista, e isso passa;
 * - todo campo de objeto continua, e o obrigatório continua obrigatório;
 * - campo novo pode entrar.
 * Nas uniões, nos dois sentidos:
 * - cada ramo de objeto (ou de lista) publicado se compara com o ramo de hoje mais parecido;
 * - cada ramo de objeto (ou de lista) de hoje mantém os campos e tipos de algum ramo
 *   publicado, ou é formato novo, identificado pelo `type`, o campo que escolhe o formato
 *   (veja {@link ehFormatoNovo}). Um objeto que vira união com um ramo mais pobre quebra.
 */
export function quebrasDeSaida(antes: Schema, depois: Schema): string[] {
  return saida(antes, depois, { raizAntes: antes, raizDepois: depois, emCurso: new Set() }, "$", 0);
}

/** As palavras-chave sem prova no nó e nos ramos dele, por palavra. */
function semProva(no: Schema, ramosDoNo: Schema[]): Map<string, string> {
  const nos = ramosDoNo.includes(no) ? ramosDoNo : [no, ...ramosDoNo];
  const resultado = new Map<string, string>();
  for (const chave of SEM_PROVA) {
    const valores = nos.filter((ramo) => ramo[chave] !== undefined).map((ramo) => ramo[chave]);
    if (valores.length) resultado.set(chave, JSON.stringify(valores));
  }
  return resultado;
}

function saida(antes: Schema, depois: Schema, contexto: Contexto, caminho: string, profundidade: number): string[] {
  conferirProfundidade(profundidade, caminho);
  return compararPar(antes, depois, contexto, (a, b) => {
    const { raizAntes, raizDepois } = contexto;
    const dominioAntes = dominio(a, raizAntes);
    const quebras = quebrasDeDominio(dominioAntes, dominio(b, raizDepois)).map((mensagem) => `${caminho}: ${mensagem}`);
    const abaixo = (x: Schema, y: Schema, sufixo: string) =>
      saida(x, y, contexto, `${caminho}${sufixo}`, profundidade + 1);
    const ramosAntes = ramos(a, raizAntes);
    const ramosDepois = ramos(b, raizDepois);

    const desconhecidasAntes = semProva(a, ramosAntes);
    const desconhecidasDepois = semProva(b, ramosDepois);
    for (const chave of new Set([...desconhecidasAntes.keys(), ...desconhecidasDepois.keys()])) {
      if (desconhecidasAntes.get(chave) !== desconhecidasDepois.get(chave)) {
        quebras.push(`${caminho}: ${chave} mudou sem prova de compatibilidade`);
      }
    }
    if ((a.anyOf || a.oneOf) && temIrmaos(a) && JSON.stringify(irmaos(a)) !== JSON.stringify(irmaos(b))) {
      quebras.push(`${caminho}: restrição ao lado da união mudou sem prova de compatibilidade`);
    }

    // Publicado → hoje, e hoje → publicado; a versão publicada que aceitava qualquer valor não garantia nada.
    const objetosAntes = ramosAntes.filter(ehObjeto);
    const objetosDepois = ramosDepois.filter(ehObjeto);
    const objetos = objetosAntes.map((objeto) =>
      objetosDepois.map((candidato) => quebrasDeObjeto(objeto, candidato, caminho, abaixo)),
    );
    for (const linha of objetos) quebras.push(...melhor(linha));
    const listasAntes = ramosAntes.filter(ehLista);
    const listasDepois = ramosDepois.filter(ehLista);
    const listas = listasAntes.map((lista) =>
      listasDepois.map((candidato) => {
        if (!lista.items) return [];
        return candidato.items ? abaixo(lista.items, candidato.items, "[]") : [`${caminho}[]: os itens perderam o tipo`];
      }),
    );
    for (const linha of listas) quebras.push(...melhor(linha));
    if (!dominioAntes) return quebras;

    // O ramo de hoje que já é o par de um ramo publicado teve as quebras contadas acima.
    const semPar = (matriz: string[][][], indice: number) => {
      const coluna = matriz.map((linha) => linha[indice]!);
      const coberto = coluna.some((quebrasDoPar) => quebrasDoPar.length === 0);
      const jaContado = matriz.some((linha) => indiceDoMelhor(linha) === indice);
      return coluna.length && !coberto && !jaContado ? resumo(melhor(coluna)) : undefined;
    };
    const formatos = camposDoFormato(objetosAntes, raizAntes);
    objetosDepois.forEach((ramo, indice) => {
      const perdas = semPar(objetos, indice);
      if (perdas && !ehFormatoNovo(ramo, formatos, raizDepois)) {
        quebras.push(`${caminho}: um ramo de hoje perde o que o objeto publicado garantia (${perdas})`);
      }
    });
    listasDepois.forEach((_, indice) => {
      const perdas = semPar(listas, indice);
      if (perdas) quebras.push(`${caminho}: um ramo de hoje perde o que a lista publicada garantia (${perdas})`);
    });
    return quebras;
  });
}

function quebrasDeObjeto(
  antes: Schema,
  depois: Schema,
  caminho: string,
  abaixo: (x: Schema, y: Schema, sufixo: string) => string[],
): string[] {
  const quebras: string[] = [];
  for (const [campo, schema] of Object.entries(antes.properties ?? {})) {
    const deHoje = depois.properties?.[campo];
    if (!deHoje) quebras.push(`${caminho}.${campo}: o campo saiu`);
    else quebras.push(...abaixo(schema as Schema, deHoje, `.${campo}`));
  }
  for (const campo of antes.required ?? []) {
    if (depois.properties?.[campo] && !(depois.required ?? []).includes(campo)) {
      quebras.push(`${caminho}.${campo}: deixou de ser obrigatório`);
    }
  }
  if (typeof antes.additionalProperties === "object") {
    // Campo com nome novo cai nos campos livres que a versão publicada anunciava.
    for (const [campo, schema] of Object.entries(depois.properties ?? {})) {
      if (!antes.properties?.[campo]) quebras.push(...abaixo(antes.additionalProperties, schema as Schema, `.${campo}`));
    }
    if (typeof depois.additionalProperties === "object") {
      quebras.push(...abaixo(antes.additionalProperties, depois.additionalProperties, ".*"));
    } else if (depois.additionalProperties !== false) {
      quebras.push(`${caminho}.*: os campos livres perderam o tipo`);
    }
  }
  return quebras;
}

/** As quatro dicas que o COMPATIBILITY.md põe no contrato. */
export const DICAS = ["readOnlyHint", "destructiveHint", "idempotentHint", "openWorldHint"] as const;

export function quebrasDeDicas(antes: Record<string, unknown> = {}, depois: Record<string, unknown> = {}): string[] {
  return DICAS.filter((dica) => antes[dica] !== depois[dica]).map(
    (dica) => `${dica}: ${String(antes[dica])} → ${String(depois[dica])}`,
  );
}
