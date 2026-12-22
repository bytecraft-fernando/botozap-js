import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { conferirTiposSdk, normalizarDts } from "./superficie-tipos-sdk.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ts = createRequire(path.join(ROOT, "packages/sdk/package.json"))("typescript");

// Como o tsup emite: declarações soltas e um `export { … }` no fim. Tem uma
// resposta (`Conversation`), uma entrada (`ListConversationsParams`), uma lista de
// valores aberta (`MessageStatus`), uma fechada de entrada (`ExportFormat`), um
// genérico que só devolve (`CursorList`), um parâmetro sem nome (`exports.create`),
// quatro uniões fechadas de resposta que a política deixa crescer (objetos com `kind`
// em `Gatilho`, valores de texto em `canal`, de número em `prioridade`, tipos com
// nome escolhidos por `tipo` em `Anexo`) e cinco campos de resposta que não podem
// ganhar ramo (`codigo`, `fep_expires_at`, `responsavel` e os booleanos `seguidor`
// e `arquivada`). E uma tupla de valores (`AI_PURPOSES`) com o alias dela
// (`AiPurpose`), como as quatro tuplas do SDK que têm um, e uma função que estreita
// para os valores dela (`isPurpose`), como o `isPlanError`; e uma classe de erro
// (`Falha`), como o `BotoZapError`.
const BASE = `
type MessageStatus = "sent" | "read" | (string & {});
type ExportFormat = "json" | "csv";
interface CursorList<T> { data: T[]; paging: { cursor: string | null } }
type Gatilho = { kind: "data"; dias: number } | { kind: "etapa"; etapa: string };
interface Imagem { tipo: "imagem"; url: string; largura: number }
interface Video { tipo: "video"; url: string; segundos: number }
type Anexo = Imagem | Video;
interface Pessoa { id: string; nome: string }
interface Conversation {
  id: string;
  status: MessageStatus;
  fep_expires_at?: string | null;
  contact: { name: string | null; phone?: string };
  gatilho: Gatilho;
  canal: "whatsapp" | "instagram";
  anexo?: Anexo;
  codigo: number | null;
  responsavel?: Pessoa | null;
  prioridade: 1 | 2;
  seguidor: boolean | null;
  arquivada: true;
}
interface ListConversationsParams { customer_id?: string; limit?: number; destino?: { tipo: "email"; endereco: string } }
declare class Conversations {
  /** @internal */
  constructor(client: unknown);
  get(id: string): Promise<Conversation>;
  list(params?: ListConversationsParams): Promise<CursorList<Conversation>>;
  update(id: string, input: Partial<{ title: string; note: string }>): Promise<Conversation>;
}
declare class Exports {
  create(input: { format: ExportFormat; scope?: string }): Promise<{ id: string }>;
}
declare class BotoZap {
  readonly conversations: Conversations;
  readonly exports: Exports;
  constructor(options: { apiKey?: string });
  /** @internal Usado pelos recursos. */
  requestItem(path: string): Promise<unknown>;
}
declare class Falha extends Error {
  readonly code: string;
  readonly status: number;
}
declare const AI_PURPOSES: readonly ["default", "router"];
type AiPurpose = (typeof AI_PURPOSES)[number];
declare function isPurpose(valor: unknown): valor is (typeof AI_PURPOSES)[number];
export { AI_PURPOSES, BotoZap, Conversations, Exports, Falha, type AiPurpose, type Anexo, type Conversation, type CursorList, type ExportFormat, type Gatilho, type Imagem, type ListConversationsParams, type MessageStatus, type Pessoa, type Video, isPurpose };
`;

/** O texto com as trocas aplicadas, em ordem: cada uma tem de achar o que troca. */
function trocar(texto, ...trocas) {
  return trocas.reduce((atual, [de, para]) => {
    assert.ok(atual.includes(de), `a troca não acha: ${de}`);
    return atual.replace(de, para);
  }, texto);
}

/** A base normalizada e o atual com as trocas aplicadas sobre ela. */
function conferirSobre(base, ...trocas) {
  return conferirTiposSdk(ts, { base: normalizarDts(ts, base), atual: normalizarDts(ts, trocar(base, ...trocas)) });
}

const conferir = (...trocas) => conferirSobre(BASE, ...trocas);

const cabecalhos = (falhas) => falhas.map((falha) => falha.split("\n")[0]);

test("a base sem mudança passa", () => {
  assert.deepEqual(conferir(), []);
});

test("normalizar tira comentário e @internal, e o resultado é estável", () => {
  const base = normalizarDts(ts, BASE);
  assert.doesNotMatch(base, /requestItem|constructor\(client|@internal/);
  assert.match(base, /constructor\(options/);
  assert.equal(normalizarDts(ts, base), base);
});

test("campo de resposta com tipo trocado cai, no tipo e nos métodos que o devolvem", () => {
  const falhas = conferir(["fep_expires_at?: string | null", "fep_expires_at?: number | null"]);
  assert.deepEqual(cabecalhos(falhas), [
    "Conversation (resposta: o tipo novo tem de caber no antigo)",
    "client.conversations.get (aceita a chamada antiga e devolve o que cabia no retorno antigo)",
    "client.conversations.list (aceita a chamada antiga e devolve o que cabia no retorno antigo)",
    "client.conversations.update (aceita a chamada antiga e devolve o que cabia no retorno antigo)",
  ]);
  assert.match(falhas[0], /Types of property 'fep_expires_at' are incompatible/);
  assert.match(falhas[0], /'atual\.Conversation' is not assignable to type 'base\.Conversation'/);
});

test("opcional que vira obrigatório numa entrada cai", () => {
  const falhas = conferir(["customer_id?: string", "customer_id: string"]);
  assert.deepEqual(cabecalhos(falhas), [
    "ListConversationsParams (entrada: o tipo antigo tem de caber no novo)",
    "client.conversations.list (aceita a chamada antiga e devolve o que cabia no retorno antigo)",
  ]);
});

test("lista de valores num opcional que vira obrigatório não acusa valor saindo", () => {
  // `ExportFormat | undefined` perde o nome do alias; os valores contam no próprio alias.
  const base = BASE.replace("limit?: number", "limit?: number; format?: ExportFormat");
  const atual = base.replace("format?: ExportFormat", "format: ExportFormat");
  const falhas = conferirTiposSdk(ts, { base: normalizarDts(ts, base), atual: normalizarDts(ts, atual) });
  assert.deepEqual(cabecalhos(falhas), [
    "ListConversationsParams (entrada: o tipo antigo tem de caber no novo)",
    "client.conversations.list (aceita a chamada antiga e devolve o que cabia no retorno antigo)",
  ]);
});

test("enum de texto de resposta que ganha valor passa, e o --acrescentar o leva", () => {
  assert.deepEqual(conferir(['canal: "whatsapp" | "instagram";', 'canal: "whatsapp" | "instagram" | "messenger";']), []);
});

test("enum de número de resposta que ganha valor passa, e o --acrescentar o leva", () => {
  assert.deepEqual(conferir(["prioridade: 1 | 2;", "prioridade: 1 | 2 | 3;"]), []);
});

test("booleano de resposta não é enum: ganhar um valor cai, e o enum só cresce na própria espécie", () => {
  const resposta = "Conversation (resposta: o tipo novo tem de caber no antigo)";
  const casos = [
    ["seguidor: boolean | null;", 'seguidor: boolean | "unknown" | null;'],
    ["arquivada: true;", "arquivada: boolean;"],
    ["arquivada: true;", 'arquivada: true | "pending";'],
    ['canal: "whatsapp" | "instagram";', 'canal: "whatsapp" | "instagram" | 1;'],
    ["prioridade: 1 | 2;", 'prioridade: 1 | 2 | "3";'],
  ];
  for (const troca of casos) assert.ok(cabecalhos(conferir(troca)).includes(resposta), troca[1]);
});

test("ramo novo numa união fechada de resposta passa, como o COMPATIBILITY.md deixa numa minor", () => {
  const novoKind = ['{ kind: "etapa"; etapa: string };', '{ kind: "etapa"; etapa: string } | { kind: "tag"; tag: string };'];
  assert.deepEqual(conferir(novoKind), []);
  assert.deepEqual(conferir(
    ["type Anexo = Imagem | Video;", 'interface Audio { tipo: "audio"; url: string; transcricao: string }\ntype Anexo = Imagem | Video | Audio;'],
    ["type Anexo,", "type Anexo, type Audio,"],
  ), []);
  // O formato de hoje é um só, como o `default_action` do Instagram.
  assert.deepEqual(conferir([
    'destino?: { tipo: "email"; endereco: string }',
    'destino?: { tipo: "email"; endereco: string } | { tipo: "webhook"; url: string }',
  ]), []);
});

test("tipo que cresce fora dos dois casos da política cai: é troca de tipo, de 2.0", () => {
  const resposta = "Conversation (resposta: o tipo novo tem de caber no antigo)";
  const casos = [
    ["codigo: number | null;", 'codigo: number | "timeout" | null;'],
    ["fep_expires_at?: string | null;", "fep_expires_at?: string | 0 | null;"],
    ["fep_expires_at?: string | null;", "fep_expires_at?: string | Imagem | null;"],
    ["responsavel?: Pessoa | null;", "responsavel?: Pessoa | Imagem | null;"],
  ];
  for (const troca of casos) assert.ok(cabecalhos(conferir(troca)).includes(resposta), troca[1]);
  // Formato novo sem o campo que escolhe o formato (`tipo`) também cai.
  const semTipo = conferir(
    ["type Anexo = Imagem | Video;", "interface Audio { url: string; transcricao: string }\ntype Anexo = Imagem | Video | Audio;"],
    ["type Anexo,", "type Anexo, type Audio,"],
  );
  assert.ok(cabecalhos(semTipo).includes("Anexo (resposta: o tipo novo tem de caber no antigo)"));
});

test("ramo que já existia continua conferido quando outro entra", () => {
  const falhas = conferir(['{ kind: "etapa"; etapa: string };', '{ kind: "etapa"; etapa: number } | { kind: "tag"; tag: string };']);
  assert.ok(cabecalhos(falhas).includes("Gatilho (resposta: o tipo novo tem de caber no antigo)"));
  const trocado = conferir(['canal: "whatsapp" | "instagram";', 'canal: "whatsapp" | "messenger";']);
  assert.deepEqual(cabecalhos(trocado), ['Conversation.canal: o valor "instagram" saiu']);
  const semData = conferir(['{ kind: "data"; dias: number } | { kind: "etapa"; etapa: string };', '{ kind: "etapa"; etapa: string } | { kind: "tag"; tag: string };']);
  assert.deepEqual(cabecalhos(semData), ["Gatilho.dias: o campo saiu", 'Gatilho.kind: o valor "data" saiu']);
});

test("obrigatório que vira opcional numa resposta cai", () => {
  const falhas = conferir(["  id: string;\n  status", "  id?: string;\n  status"]);
  assert.equal(cabecalhos(falhas)[0], "Conversation (resposta: o tipo novo tem de caber no antigo)");
});

test("campo opcional que some cai pela presença, onde a atribuição não pega", () => {
  assert.deepEqual(conferir(["  fep_expires_at?: string | null;\n", ""]), ["Conversation.fep_expires_at: o campo saiu"]);
  assert.deepEqual(conferir(["; limit?: number", ""]), ["ListConversationsParams.limit: o campo saiu"]);
});

test("campo obrigatório que some cai pela presença e pela atribuição, e o de dentro não se repete", () => {
  const falhas = conferir(["  contact: { name: string | null; phone?: string };\n", ""]);
  assert.equal(falhas[0], "Conversation.contact: o campo saiu");
  assert.ok(!falhas.some((falha) => falha.startsWith("Conversation.contact.")));
  assert.equal(cabecalhos(falhas)[1], "Conversation (resposta: o tipo novo tem de caber no antigo)");
  assert.match(falhas[1], /Property 'contact' is missing in type 'atual\.Conversation'/);
});

test("campo que some de um parâmetro sem nome cai pela assinatura do método, também dentro de Partial", () => {
  assert.deepEqual(conferir(["; scope?: string", ""]), ["client.exports.create(0).scope: o campo saiu"]);
  assert.deepEqual(conferir(["; note: string }", " }"]), ["client.conversations.update(1).note: o campo saiu"]);
});

test("valor que sai de uma lista aberta ou fechada cai", () => {
  assert.deepEqual(conferir(['"sent" | "read" | (string & {})', '"sent" | (string & {})']), [
    'MessageStatus: o valor "read" saiu',
  ]);
  const fechada = conferir(['"json" | "csv"', '"json"']);
  assert.equal(fechada[0], 'ExportFormat: o valor "csv" saiu');
  assert.ok(cabecalhos(fechada).includes("ExportFormat (lista de valores: nenhum valor sai)"));
  assert.match(conferir(['readonly ["default", "router"]', 'readonly ["default"]']).join("\n"), /AI_PURPOSES \(lista de valores/);
});

test("tupla de valores que ganha valor no fim passa, e a função que estreita para ela também", () => {
  // Sem o valor novo na tupla da base larga, `isPurpose` cairia: o tipo que ela
  // estreita ganhou "guard", como o `isPlanError` com o `PLAN_ERROR_CODES`.
  assert.deepEqual(conferir(['readonly ["default", "router"]', 'readonly ["default", "router", "guard", "vision"]']), []);
  const vazia = BASE.replace('readonly ["default", "router"]', "readonly []");
  const atual = BASE.replace('readonly ["default", "router"]', 'readonly ["default"]');
  assert.deepEqual(conferirTiposSdk(ts, { base: normalizarDts(ts, vazia), atual: normalizarDts(ts, atual) }), []);
});

test("na tupla que ganha o primeiro valor, a função que passa a estreitar para string cai", () => {
  // A base larga ganha `readonly ["default"]`. Com a vírgula errada (`readonly [, "default"]`),
  // o TypeScript se recuperaria com um tipo de erro, e a conferência passaria calada: a trava
  // recusa com erro a base larga que não compila.
  const vazia = BASE.replace('readonly ["default", "router"]', "readonly []");
  const atual = BASE.replace('readonly ["default", "router"]', 'readonly ["default"]')
    .replace("valor is (typeof AI_PURPOSES)[number]", "valor is string");
  const falhas = conferirTiposSdk(ts, { base: normalizarDts(ts, vazia), atual: normalizarDts(ts, atual) });
  assert.deepEqual(cabecalhos(falhas), ["isPurpose (o valor novo tem de caber no tipo antigo)"]);
});

test("tupla de valores que sai inteira fica para a conferência dos nomes, sem lançar exceção", () => {
  // A função que deriva dela continua exportada; a constante sai do `export { … }`, como o
  // tsup emite. Quem diz "sdk: a constante AI_PURPOSES saiu" é o superficie-base.mjs.
  assert.deepEqual(conferir(["export { AI_PURPOSES, BotoZap,", "export { BotoZap,"]), []);
});

test("tupla de valores que ganha valor no meio, muda a ordem, perde valor ou deixa de ser tupla cai", () => {
  const tupla = "AI_PURPOSES (lista de valores: nenhum valor sai nem muda de lugar, e o novo entra no fim)";
  const funcao = "isPurpose (o valor novo tem de caber no tipo antigo)";
  const meio = conferir(['readonly ["default", "router"]', 'readonly ["default", "guard", "router"]']);
  assert.deepEqual(cabecalhos(meio), [tupla, funcao]);
  assert.equal(meio[0], `${tupla}\n    base: ["default", "router"]\n    atual: ["default", "guard", "router"]`);
  assert.deepEqual(cabecalhos(conferir(['readonly ["default", "router"]', 'readonly ["router", "default"]'])), [tupla]);
  // O valor que sai da tupla sai também do alias e do tipo que a função estreita.
  assert.deepEqual(cabecalhos(conferir(['readonly ["default", "router"]', 'readonly ["default"]'])), [
    'AiPurpose: o valor "router" saiu',
    'isPurpose() is: o valor "router" saiu',
    tupla,
    "AiPurpose (lista de valores: nenhum valor sai)",
  ]);
  const lista = conferir(['readonly ["default", "router"]', "readonly string[]"]);
  assert.deepEqual(cabecalhos(lista), [
    'AiPurpose: o valor "default" saiu',
    'AiPurpose: o valor "router" saiu',
    'isPurpose() is: o valor "default" saiu',
    'isPurpose() is: o valor "router" saiu',
    tupla,
    funcao,
  ]);
  assert.match(lista[4], /atual: readonly string\[\]$/);
});

test("a função que passa a estreitar para menos valores da tupla cai, mesmo com a tupla intacta", () => {
  // Estreitar para menos cabe no tipo antigo, e a atribuição não pega; um `case "router"`
  // depois de `isPurpose` deixaria de compilar. Quem pega é a presença do tipo estreitado,
  // que conta os valores mesmo quando a união é igual a um alias exportado (`AiPurpose`).
  assert.deepEqual(conferir(["valor is (typeof AI_PURPOSES)[number]", 'valor is "default"']), [
    'isPurpose() is: o valor "router" saiu',
  ]);
  const peloAlias = trocar(BASE, ["valor is (typeof AI_PURPOSES)[number]", "valor is AiPurpose"]);
  assert.deepEqual(conferirSobre(peloAlias, ["valor is AiPurpose", 'valor is "default"']), [
    'isPurpose() is: o valor "router" saiu',
  ]);
  // O campo sem declaração, de um tipo mapeado como o `Record`, também conta.
  const mapeado = trocar(BASE, ["valor is (typeof AI_PURPOSES)[number]", 'valor is Record<"code", (typeof AI_PURPOSES)[number]>']);
  assert.deepEqual(conferirSobre(mapeado, ['Record<"code", (typeof AI_PURPOSES)[number]>', 'Record<"code", "default">']), [
    'isPurpose() is.code: o valor "router" saiu',
  ]);
});

test("como o isPlanError, o valor que sai do campo da interseção cai, e o tipo exportado dela fica na conferência dele", () => {
  const base = trocar(BASE, ["valor is (typeof AI_PURPOSES)[number]", "valor is Falha & { readonly code: (typeof AI_PURPOSES)[number] }"]);
  assert.deepEqual(conferirSobre(base, ["readonly code: (typeof AI_PURPOSES)[number]", 'readonly code: "default"']), [
    'isPurpose() is.code: o valor "router" saiu',
  ]);
  // A união de literais exportada pelo nome também: abaixo da raiz, a andança só para em objeto.
  const comFormato = trocar(BASE, ["valor is (typeof AI_PURPOSES)[number]", "valor is Falha & { readonly formato: ExportFormat }"]);
  assert.deepEqual(conferirSobre(comFormato, ["readonly formato: ExportFormat", 'readonly formato: "json"']), ['isPurpose() is.formato: o valor "csv" saiu']);
  // O valor novo no fim da tupla, com o tipo acompanhando, passa.
  assert.deepEqual(conferirSobre(base, ['readonly ["default", "router"]', 'readonly ["default", "router", "guard"]']), []);
  // A classe da interseção fica na conferência dela: o campo que sai dela cai em `Falha`, sem
  // se repetir na função.
  const semCampo = cabecalhos(conferirSobre(base, ["  readonly status: number;\n", ""]));
  assert.ok(semCampo.includes("Falha.status: o campo saiu"), semCampo.join("\n"));
  assert.ok(semCampo.includes("Falha (campos públicos: o novo tem de caber no antigo)"), semCampo.join("\n"));
  assert.ok(!semCampo.some((falha) => falha.startsWith("isPurpose() is.")), semCampo.join("\n"));
  // O mesmo com um tipo de objeto exportado na interseção, em interface ou em alias.
  for (const pessoa of ["interface Pessoa { id: string; nome: string }", "type Pessoa = { id: string; nome: string };"]) {
    const comPessoa = trocar(BASE, ["interface Pessoa { id: string; nome: string }", pessoa],
      ["valor is (typeof AI_PURPOSES)[number]", "valor is Pessoa & { readonly code: (typeof AI_PURPOSES)[number] }"]);
    const semNome = cabecalhos(conferirSobre(comPessoa, ["; nome: string }", " }"]));
    assert.ok(semNome.includes("Pessoa.nome: o campo saiu"), semNome.join("\n"));
    assert.ok(!semNome.some((falha) => falha.startsWith("isPurpose() is.")), semNome.join("\n"));
  }
});

test("o alias novo igual ao tipo estreitado e a interface com a mesma forma passam, e a interface que estreita para menos cai", () => {
  // Como o `PLAN_ERROR_CODES`, que ainda não tem alias: a base sem o `AiPurpose`, e o
  // `isPurpose` como o `isPlanError`. Exportar o alias não tira valor nenhum.
  const semAlias = trocar(BASE,
    ["type AiPurpose = (typeof AI_PURPOSES)[number];\n", ""],
    [" type AiPurpose,", ""],
    ["valor is (typeof AI_PURPOSES)[number]", "valor is Falha & { readonly code: (typeof AI_PURPOSES)[number] }"]);
  const comAlias = ["declare function isPurpose", "type AiPurpose = (typeof AI_PURPOSES)[number];\ndeclare function isPurpose"];
  const exportado = (...nomes) => ["export { AI_PURPOSES,", `export { AI_PURPOSES, ${nomes.join(", ")},`];
  assert.deepEqual(conferirSobre(semAlias, comAlias, exportado("type AiPurpose")), []);
  const usaAlias = ["readonly code: (typeof AI_PURPOSES)[number]", "readonly code: AiPurpose"];
  assert.deepEqual(conferirSobre(semAlias, comAlias, exportado("type AiPurpose"), usaAlias), []);
  // A interface que estende a classe, com o mesmo `code`: a raiz se abre, e o que vem da
  // classe fica nela, como na interseção. Nos dois sentidos.
  const interfaceNova = (codigo) => [
    ["valor is Falha & { readonly code: (typeof AI_PURPOSES)[number] }", "valor is ErroDePlano"],
    ["declare function isPurpose", `interface ErroDePlano extends Falha { readonly code: ${codigo} }\ndeclare function isPurpose`],
  ];
  const comInterface = [...interfaceNova("AiPurpose"), comAlias, exportado("type AiPurpose", "type ErroDePlano")];
  assert.deepEqual(conferirSobre(semAlias, ...comInterface), []);
  assert.deepEqual(conferirSobre(trocar(semAlias, ...comInterface),
    ["valor is ErroDePlano", "valor is Falha & { readonly code: AiPurpose }"]), []);
  // Estreitar pela interface para menos continua caindo.
  assert.deepEqual(conferirSobre(semAlias, ...interfaceNova('"default"'), exportado("type ErroDePlano")), [
    'isPurpose() is.code: o valor "router" saiu',
  ]);
});

test("o código num tipo exportado novo de mesma forma passa, e estreitar através dele para menos cai", () => {
  // O `code` que duas partes trazem (a classe e o tipo de campos) é a raiz que o refina: conta
  // nos dois lados, com o tipo de campos exportado ou não. Revisão do #152, achado 1.
  const base = trocar(BASE, ["valor is (typeof AI_PURPOSES)[number]", "valor is Falha & { readonly code: (typeof AI_PURPOSES)[number] }"]);
  const soPadrao = 'isPurpose() is.code: o valor "router" saiu';
  for (const campos of [
    "interface CamposDoErro { readonly code: (typeof AI_PURPOSES)[number] }",
    "type CamposDoErro = { readonly code: (typeof AI_PURPOSES)[number] };",
  ]) {
    const comCampos = [["declare function isPurpose", `${campos}\ndeclare function isPurpose`], ["export { AI_PURPOSES,", "export { AI_PURPOSES, type CamposDoErro,"]];
    // Nas duas ordens: a parte que vem primeiro não decide o campo que as duas trazem.
    for (const raiz of ["Falha & CamposDoErro", "CamposDoErro & Falha"]) {
      const extraido = ["valor is Falha & { readonly code: (typeof AI_PURPOSES)[number] }", `valor is ${raiz}`];
      assert.deepEqual(conferirSobre(base, ...comCampos, extraido), [], `${campos} ${raiz}`);
      // Da forma extraída, estreitar para menos cai, por um literal ou por outro tipo exportado.
      const naBase = trocar(base, ...comCampos, extraido);
      assert.deepEqual(conferirSobre(naBase, [`valor is ${raiz}`, 'valor is Falha & { readonly code: "default" }']), [soPadrao], `${campos} ${raiz}`);
      assert.deepEqual(conferirSobre(naBase,
        [`valor is ${raiz}`, "valor is Falha & SoPadrao"],
        ["declare function isPurpose", 'type SoPadrao = { readonly code: "default" };\ndeclare function isPurpose'],
        ["export { AI_PURPOSES,", "export { AI_PURPOSES, type SoPadrao,"]), [soPadrao], `${campos} ${raiz}`);
      // E pelo próprio tipo de campos, com a raiz igual: o `code` conta inteiro na função, e não
      // fica na conferência do tipo de campos, que não tem os valores dele.
      assert.deepEqual(conferirSobre(naBase, [campos, campos.replace("(typeof AI_PURPOSES)[number]", '"default"')]), [soPadrao], `${campos} ${raiz}`);
    }
  }
});

test("o campo que a raiz refina conta inteiro, e o que vem da classe sem mudar fica nela", () => {
  // A interface sem export que estende a classe e estreita o `status`: os valores dele contam
  // na função.
  const http = trocar(BASE,
    ["declare function isPurpose", "interface ErroHttp extends Falha { readonly status: 404 | 500 }\ndeclare function isPurpose"],
    ["valor is (typeof AI_PURPOSES)[number]", "valor is ErroHttp"]);
  assert.deepEqual(conferirSobre(http, ["readonly status: 404 | 500", "readonly status: 404"]), ["isPurpose() is.status: o valor 500 saiu"]);
  // O `code` vem da base da interface sem mudar: o que sai dele cai em `Falha`, sem se repetir na função.
  const semCodigo = cabecalhos(conferirSobre(http, ["  readonly code: string;\n", ""]));
  assert.ok(semCodigo.includes("Falha.code: o campo saiu"), semCodigo.join("\n"));
  assert.ok(!semCodigo.some((falha) => falha.startsWith("isPurpose() is.")), semCodigo.join("\n"));
});

test("abaixo da raiz, o predicado para no alias exportado de interseção, e o campo de dentro com o nome de um da classe conta", () => {
  // O alias de interseção (`Equipe`) tem os próprios caminhos: o campo que sai dele cai lá,
  // sem se repetir na função. Revisão do #152, achado 2.
  const comEquipe = trocar(BASE,
    ["declare function isPurpose", "type Equipe = Pessoa & { papel?: string; turno?: string };\ndeclare function isPurpose"],
    ["export { AI_PURPOSES,", "export { AI_PURPOSES, type Equipe,"],
    ["valor is (typeof AI_PURPOSES)[number]", "valor is Falha & { readonly code: (typeof AI_PURPOSES)[number]; readonly dono: Equipe }"]);
  assert.deepEqual(conferirSobre(comEquipe, ["papel?: string; ", ""]), ["Equipe.papel: o campo saiu"]);
  // O `detalhe` de dentro tem o nome e o tipo de um campo da classe, mas não é o dela: a falta
  // cai na função.
  const comDetalhe = trocar(BASE,
    ["  readonly status: number;\n}", "  readonly status: number;\n  readonly detalhe?: string;\n}"],
    ["valor is (typeof AI_PURPOSES)[number]", "valor is Falha & { readonly code: (typeof AI_PURPOSES)[number]; readonly info: { readonly detalhe?: string } }"]);
  assert.deepEqual(conferirSobre(comDetalhe, ["readonly info: { readonly detalhe?: string }", "readonly info: {}"]), [
    "isPurpose() is.info.detalhe: o campo saiu",
  ]);
});

test("a classe fora do cliente confere os campos pela presença, e os do Error da lib ficam nela, uma vez", () => {
  // Revisão do #152, achado 4: sem isso, cada função que estreita para a classe repetiria a
  // falta dos campos do `Error`, numa versão em que ela deixasse de estendê-lo. A classe tem
  // construtor próprio, como o `BotoZapError`: sem o `extends`, o construtor não muda.
  const base = trocar(BASE,
    ["  readonly status: number;\n}", "  readonly status: number;\n  readonly detalhe?: string;\n  constructor(code: string);\n}"],
    ["valor is (typeof AI_PURPOSES)[number]", "valor is Falha & { readonly code: (typeof AI_PURPOSES)[number] }"]);
  assert.deepEqual(conferirSobre(base, ["declare class Falha extends Error {", "declare class Falha {\n  message: string;\n  name: string;"]), [
    "Falha.cause: o campo saiu",
    "Falha.stack: o campo saiu",
  ]);
  // O opcional da própria classe também: a atribuição dos campos públicos não o pega.
  assert.deepEqual(conferirSobre(base, ["  readonly detalhe?: string;\n", ""]), ["Falha.detalhe: o campo saiu"]);
  // O valor que sai de um campo da classe cai nela, sem se repetir na função.
  const comNivel = trocar(base, ["  readonly detalhe?: string;\n", '  readonly detalhe?: string;\n  readonly nivel?: "baixo" | "alto";\n']);
  assert.deepEqual(conferirSobre(comNivel, ['nivel?: "baixo" | "alto"', 'nivel?: "baixo"']), ['Falha.nivel: o valor "alto" saiu']);
  // Também abaixo do índice de um campo.
  const comMapa = trocar(base, ["  readonly detalhe?: string;\n", '  readonly detalhe?: string;\n  readonly mapa?: { [chave: string]: "x" | "y" };\n']);
  assert.deepEqual(conferirSobre(comMapa, ['[chave: string]: "x" | "y"', '[chave: string]: "x"']), ['Falha.mapa[]: o valor "y" saiu']);
  // A função que troca a classe por uma cópia sem os opcionais cai pelo nome de cada um.
  const copia = "valor is { readonly code: (typeof AI_PURPOSES)[number]; readonly status: number; message: string; name: string }";
  assert.deepEqual(conferirSobre(base, ["valor is Falha & { readonly code: (typeof AI_PURPOSES)[number] }", copia]), [
    "isPurpose() is.cause: o campo saiu",
    "isPurpose() is.detalhe: o campo saiu",
    "isPurpose() is.stack: o campo saiu",
  ]);
  // Quando a classe também perde o opcional, a falta dele sai uma vez, nela: vale a parte da base.
  const semDetalhe = ["  readonly detalhe?: string;\n", ""];
  assert.deepEqual(conferirSobre(base, ["valor is Falha & { readonly code: (typeof AI_PURPOSES)[number] }", copia], semDetalhe), [
    "Falha.detalhe: o campo saiu",
    "isPurpose() is.cause: o campo saiu",
    "isPurpose() is.stack: o campo saiu",
  ]);
  // E numa sobrecarga, com a parte em qualquer assinatura (aqui, na primeira).
  const sobrecarga = trocar(base, [";\nexport { AI_PURPOSES,", ";\ndeclare function isPurpose(valor: number): valor is 1;\nexport { AI_PURPOSES,"]);
  assert.deepEqual(conferirSobre(sobrecarga, semDetalhe), ["Falha.detalhe: o campo saiu"]);
  // Com o `Error` direto na raiz, sem classe nossa, os campos dele contam na função.
  const comErro = trocar(BASE, ["valor is (typeof AI_PURPOSES)[number]", "valor is Error & { readonly code: (typeof AI_PURPOSES)[number] }"]);
  assert.deepEqual(conferirSobre(comErro, ["valor is Error & {", "valor is { message: string; name: string;"]), [
    "isPurpose() is.cause: o campo saiu",
    "isPurpose() is.stack: o campo saiu",
  ]);
  // A classe do cliente numa interseção não leva os campos: ela não tem os próprios caminhos.
  const comCliente = trocar(BASE, ["valor is (typeof AI_PURPOSES)[number]", "valor is Exports & { readonly code: (typeof AI_PURPOSES)[number] }"]);
  assert.ok(conferirSobre(comCliente, ["  create(input", "  criar(input"]).includes("isPurpose() is.create: o campo saiu"));
});

test("o campo que vinha da classe e que a raiz passa a estreitar cai pelos valores que tinha", () => {
  // Revisão do #154, achado 2: como o `isPlanError` que estreita o `outcome` ou o `retry` do
  // `BotoZapError` pela interseção. A classe não muda, e quem compara `e.outcome` com o valor
  // que saiu deixa de compilar.
  const base = trocar(BASE,
    ["  readonly status: number;\n}", '  readonly status: number;\n  readonly outcome?: "rejected" | "accepted";\n  readonly retry?: "backoff" | "unknown";\n  readonly autor: Pessoa;\n}'],
    ["valor is (typeof AI_PURPOSES)[number]", "valor is Falha & { readonly code: (typeof AI_PURPOSES)[number] }"]);
  const codigo = "readonly code: (typeof AI_PURPOSES)[number] }";
  const refinar = (campo) => [codigo, `readonly code: (typeof AI_PURPOSES)[number]; ${campo} }`];
  assert.deepEqual(conferirSobre(base, refinar('readonly outcome?: "rejected"')), ['isPurpose() is.outcome: o valor "accepted" saiu']);
  assert.deepEqual(conferirSobre(base, refinar('readonly retry?: "backoff"')), ['isPurpose() is.retry: o valor "unknown" saiu']);
  // O mesmo por uma interface exportada que estende a classe e estreita o campo.
  const porInterface = (corpo) => [
    ["declare function isPurpose", `interface ErroDeEnvio extends Falha {${corpo}}\ndeclare function isPurpose`],
    ["export { AI_PURPOSES,", "export { AI_PURPOSES, type ErroDeEnvio,"],
    ["valor is Falha &", "valor is ErroDeEnvio &"],
  ];
  assert.deepEqual(conferirSobre(base, ...porInterface(' readonly outcome?: "rejected" ')), ['isPurpose() is.outcome: o valor "accepted" saiu']);
  // O campo que passa a vir de uma interface de mesma forma, e o refinamento igual ao da classe,
  // que entra ou sai, passam: a raiz conta igual nos dois lados, e para no tipo exportado.
  assert.deepEqual(conferirSobre(base, ...porInterface("")), []);
  const igual = refinar('readonly outcome?: "rejected" | "accepted"; readonly autor: Pessoa');
  assert.deepEqual(conferirSobre(base, igual), []);
  assert.deepEqual(conferirSobre(trocar(base, igual), [igual[1], codigo]), []);
});

// Como o `InteractiveButtonPayload`, que herda o `header` do `InteractiveBase`, sem export, e tem
// uma lista (`action.buttons`), e uma função que estreita para ele.
const COM_BOTAO = trocar(BASE,
  ["declare function isPurpose", 'type Cabecalho = { tipo: "texto"; texto: string } | { tipo: "imagem"; url: string };\n' +
    "interface BaseDoBotao { cabecalho?: Cabecalho }\n" +
    'interface Botao extends BaseDoBotao { rotulo: string; itens: { id: string; tipo: "a" | "b" }[] }\ndeclare function isPurpose'],
  ["export { AI_PURPOSES,", "export { AI_PURPOSES, type Botao, type Cabecalho,"],
  ["valor is (typeof AI_PURPOSES)[number]", "valor is Botao & { readonly origem: string }"]);

test("o campo que a parte herda de um tipo sem export e que a raiz estreita cai, também abaixo de uma união exportada", () => {
  // Revisão do #154, achado 1: como o `header` que o `InteractiveButtonPayload` herda do
  // `InteractiveBase`. A parte para na união exportada (`Cabecalho`), e a raiz a abre.
  const base = COM_BOTAO;
  const soTexto = ['isPurpose() is.cabecalho.tipo: o valor "imagem" saiu', "isPurpose() is.cabecalho.url: o campo saiu"];
  const deTexto = 'cabecalho?: Extract<Cabecalho, { tipo: "texto" }>';
  assert.deepEqual(conferirSobre(base, ["readonly origem: string }", `readonly origem: string; ${deTexto} }`]), soTexto);
  // Pela interface sem export que estende a parte.
  assert.deepEqual(conferirSobre(base,
    ["declare function isPurpose", `interface BotaoDeTexto extends Botao { ${deTexto} }\ndeclare function isPurpose`],
    ["valor is Botao &", "valor is BotaoDeTexto &"]), soTexto);
});

test("o campo que a parte herda de um tipo sem export e que esse tipo estreita cai na função", () => {
  // Revisão do #154, rodada 2, achado 1 (N16): o campo continua vindo da parte, mas a conferência
  // dela para na união exportada. A raiz a abre também aqui, e o valor que sai cai na função.
  assert.deepEqual(conferirSobre(COM_BOTAO,
    ["interface BaseDoBotao { cabecalho?: Cabecalho }", 'interface BaseDoBotao { cabecalho?: Exclude<Cabecalho, { tipo: "texto" }> }']), [
    "isPurpose() is.cabecalho.texto: o campo saiu",
    'isPurpose() is.cabecalho.tipo: o valor "texto" saiu',
  ]);
});

test("a raiz que repete um campo de lista da parte anda os elementos pelo caminho da lista", () => {
  // Revisão do #154, rodada 2, achado 2 (N10): repetido na raiz com o mesmo tipo, o `itens` vira
  // `X[] & X[]`, que conta pelos elementos, como o `X[]` da parte. Estreitar os elementos cai.
  assert.deepEqual(conferirSobre(COM_BOTAO, ["readonly origem: string }", 'readonly origem: string; itens: { id: string; tipo: "a" | "b" }[] }']), []);
  assert.deepEqual(conferirSobre(COM_BOTAO, ["readonly origem: string }", 'readonly origem: string; itens: { id: string; tipo: "a" }[] }']), [
    'isPurpose() is.itens.tipo: o valor "b" saiu',
  ]);
  // A lista com um objeto na interseção não é só lista: o campo do objeto continua contando.
  const comTotal = trocar(COM_BOTAO, ["readonly origem: string }", 'readonly origem: string; itens: { id: string; tipo: "a" | "b" }[] & { total: 1 | 2 } }']);
  assert.deepEqual(conferirSobre(comTotal, ["total: 1 | 2", "total: 1"]), ["isPurpose() is.itens.total: o valor 2 saiu"]);
});

test("na parte genérica exportada, o campo conta na função pelo argumento", () => {
  // Revisão do #154, achado 3: no `CursorList<T>`, o `data` é `T[]`, sem valores. No
  // `CursorList<AiPurpose>` da raiz ele tem os do argumento, e estreitar o argumento cai.
  const base = trocar(BASE, ["valor is (typeof AI_PURPOSES)[number]", "valor is CursorList<AiPurpose> & { readonly origem: string }"]);
  assert.deepEqual(conferirSobre(base, ["CursorList<AiPurpose> &", 'CursorList<"default"> &']), ['isPurpose() is.data: o valor "router" saiu']);
});

test("a classe fora do cliente que o cliente passa a montar continua na presença", () => {
  // Revisão do #154, achado 4: as classes do cliente são as da base nos dois lados. O campo
  // obrigatório é o que conta: o opcional vira união e não leva a classe para o cliente.
  assert.deepEqual(conferir(["  readonly exports: Exports;\n", "  readonly exports: Exports;\n  readonly ultimoErro: Falha;\n"]), []);
});

test("o predicado numa constante, como o tsup emite um export const, conta como o da função", () => {
  const funcao = "declare function isPurpose(valor: unknown): valor is (typeof AI_PURPOSES)[number];";
  const constante = "declare const isPurpose: (valor: unknown) => valor is AiPurpose;";
  assert.deepEqual(conferir([funcao, constante]), []);
  assert.deepEqual(conferirSobre(trocar(BASE, [funcao, constante]), ["valor is AiPurpose", 'valor is "default"']), [
    'isPurpose() is: o valor "router" saiu',
  ]);
});

test("tupla de números segue a mesma regra: fora de ordem cai", () => {
  const dias = (tupla) => normalizarDts(ts, BASE.replace('readonly ["default", "router"]', tupla));
  assert.deepEqual(cabecalhos(conferirTiposSdk(ts, { base: dias("readonly [7, 30]"), atual: dias("readonly [30, 7]") })), [
    "AI_PURPOSES (lista de valores: nenhum valor sai nem muda de lugar, e o novo entra no fim)",
  ]);
});

test("parâmetro opcional do método que vira obrigatório cai", () => {
  assert.deepEqual(cabecalhos(conferir(["list(params?: ListConversationsParams)", "list(params: ListConversationsParams)"])), [
    "client.conversations.list (aceita a chamada antiga e devolve o que cabia no retorno antigo)",
  ]);
});

test("construtor que passa a exigir argumento cai", () => {
  assert.deepEqual(cabecalhos(conferir(["{ apiKey?: string }", "{ apiKey: string }"])), [
    "new BotoZap(...) (o construtor novo aceita a chamada antiga)",
  ]);
});

test("acréscimo compatível passa: campo novo na resposta, opcional na entrada, valor novo", () => {
  assert.deepEqual(conferir(
    ["  id: string;\n  status", "  id: string;\n  created_at: string;\n  archived?: boolean;\n  status"],
    ["limit?: number;", "limit?: number; channel?: string;"],
    ['"sent" | "read" | (string & {})', '"sent" | "read" | "failed" | (string & {})'],
    ['"json" | "csv"', '"json" | "csv" | "xlsx"'],
    ['readonly ["default", "router"]', 'readonly ["default", "router", "guard"]'],
    ["get(id: string): Promise<Conversation>;", "get(id: string): Promise<Conversation>;\n  archive(id: string): Promise<void>;"],
  ), []);
});

test("entrada que passa a aceitar mais passa", () => {
  assert.deepEqual(conferir(
    ["customer_id?: string", "customer_id?: string | string[]"],
    ["format: ExportFormat;", "format: ExportFormat | \"xml\";"],
  ), []);
});

test("método ou tipo que some fica para a conferência dos nomes", () => {
  assert.deepEqual(conferir(["  get(id: string): Promise<Conversation>;\n", ""]), []);
});

// Como o `JourneyConfig`: a configuração é a entrada de `create` com `V = never`,
// e a resposta a estende com `V = string & {}`, que abre os campos de enum.
const CONFIG = `
interface ReguaConfig<V extends string = never> { nome: string; gatilho?: "data" | "etapa" | V; dias?: number }
interface Regua extends Required<ReguaConfig<string & {}>> { id: string }
declare class Reguas {
  create(input: ReguaConfig): Promise<Regua>;
}
declare class BotoZap {
  readonly reguas: Reguas;
}
export { BotoZap, Reguas, type Regua, type ReguaConfig };
`;

test("entrada genérica que a resposta usa aberta ganha valor de enum e passa", () => {
  assert.deepEqual(conferirSobre(CONFIG, ['"data" | "etapa" | V', '"data" | "etapa" | "manual" | V']), []);
});

test("entrada genérica que a resposta usa aberta ainda cai quando o campo troca de tipo ou o valor sai", () => {
  assert.deepEqual(cabecalhos(conferirSobre(CONFIG, ["dias?: number", "dias?: string"])), [
    "Regua (resposta: o tipo novo tem de caber no antigo)",
    "ReguaConfig (entrada: o tipo antigo tem de caber no novo)",
    "ReguaConfig (resposta: o tipo novo tem de caber no antigo)",
    "client.reguas.create (aceita a chamada antiga e devolve o que cabia no retorno antigo)",
  ]);
  assert.deepEqual(cabecalhos(conferirSobre(CONFIG, ['"data" | "etapa" | V', '"data" | V'])), [
    'Regua.gatilho: o valor "etapa" saiu',
    'ReguaConfig.gatilho: o valor "etapa" saiu',
    "ReguaConfig (entrada: o tipo antigo tem de caber no novo)",
    "client.reguas.create (aceita a chamada antiga e devolve o que cabia no retorno antigo)",
  ]);
});
