/**
 * Campos de enum (COMPATIBILITY.md, item 6 da #423).
 *
 * Na resposta, todo campo de enum aceita qualquer string além dos valores
 * conhecidos, como `MessageStatus`: a API pode acrescentar valor numa minor, e
 * o compilador não pode prometer uma lista fechada. O tipo com nome
 * (`ConsentState`) é a lista conhecida, e o campo da resposta acrescenta
 * `(string & {})`. Na entrada, o campo aceita só os valores conhecidos: o tipo
 * com nome, `Known<…>` quando reaproveita o tipo de um campo da resposta, ou
 * `never` no parâmetro `V` das estruturas usadas nos dois lados. Erro de
 * digitação aparece na compilação, e abrir a entrada depois não quebra ninguém,
 * ao contrário de fechá-la.
 *
 * O teste segue os tipos com o compilador do TypeScript a partir do `BotoZap`
 * (e dos `*Event` exportados): o que um método devolve é resposta, o que ele
 * recebe é entrada (num callback, ao contrário). Lista todo campo com união de
 * duas ou mais literais que fere a regra; as exceções ficam abaixo, cada uma
 * com o motivo. Um caso novo pede uma decisão aqui.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { expect, it } from "vitest";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/**
 * Fechados na resposta de propósito: discriminante de união. Abrir o campo que
 * escolhe o formato do objeto tira o estreitamento (`if (x.type === "image")
 * x.campoDeImagem`). Formato novo chega numa minor do SDK, com o ramo novo.
 */
const FECHADOS_NA_RESPOSTA = [
  "AiFlowSettings.kind",
  "FixedRuleMessage.type",
  "QuickReply.content_type",
];

/**
 * Abertos na entrada de propósito. Os quatro filtros já eram abertos antes desta
 * regra (publicados assim) e repassam à API um valor que ela pode ter
 * acrescentado: fechá-los agora quebraria sem ganho. `contactFields.create`
 * recebe o tipo do campo da resposta (`ContactField["type"]`), e a CLI e o MCP
 * tipam a entrada com ele: fechar quebraria quem faz o mesmo. A API valida.
 */
const ABERTOS_NA_ENTRADA = [
  "AiKnowledgeResource.coverage.tool_ids",
  "ContactFields.create.type",
  "ListChannelAccountsParams.channel",
  "ListConversationsParams.channel",
  "ListWebhookDeliveriesParams.status",
];

type Direction = "in" | "out";
type Use = { dir: Direction; literals: number; open: boolean };

function violations(): { closedInResponse: string[]; openInInput: string[] } {
  const config = ts.getParsedCommandLineOfConfigFile(path.join(ROOT, "tsconfig.json"), {}, {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic: () => {},
  });
  if (!config) throw new Error("tsconfig.json do SDK não encontrado");
  const program = ts.createProgram(config.fileNames, config.options);
  const checker = program.getTypeChecker();
  const src = path.join(ROOT, "src");

  /** Literais de string e se há o `(string & {})` que aceita valor novo; null se não é enum. */
  function shape(type: ts.Type): { literals: number; open: boolean } | null {
    if (checker.isArrayType(type)) return shape(checker.getTypeArguments(type as ts.TypeReference)[0]!);
    let literals = 0;
    let open = false;
    for (const part of type.isUnion() ? type.types : [type]) {
      if (part.flags & ts.TypeFlags.StringLiteral) literals++;
      else if (part.isIntersection() && part.types.some((t) => t.flags & ts.TypeFlags.String)) open = true;
      else if (checker.isArrayType(part)) {
        // Campo opcional: `X[] | undefined`.
        const element = shape(part);
        if (!element) return null;
        literals += element.literals;
        open ||= element.open;
      } else if (!(part.flags & (ts.TypeFlags.Null | ts.TypeFlags.Undefined))) return null;
    }
    return literals ? { literals, open } : null;
  }

  function nameOf(decl: ts.Node): string {
    const parts: string[] = [];
    for (let node: ts.Node | undefined = decl.parent; node; node = node.parent) {
      if ((ts.isTypeAliasDeclaration(node) || ts.isInterfaceDeclaration(node) || ts.isClassDeclaration(node)) && node.name) {
        parts.unshift(node.name.text);
        break;
      }
      if (ts.isMethodDeclaration(node)) parts.unshift(node.name.getText());
    }
    return `${parts.join(".")}.${(decl as ts.PropertySignature).name.getText()}`;
  }

  const uses = new Map<ts.Node, Use[]>();
  const seen = new Set<string>();
  const skip = new Set(["Blob", "FormData", "AbortSignal", "Date", "ArrayBuffer", "Uint8Array", "File"]);
  const internal = (decl: ts.Declaration | undefined) =>
    !!decl &&
    ((ts.canHaveModifiers(decl) &&
      !!ts.getModifiers(decl)?.some((m) => m.kind === ts.SyntaxKind.PrivateKeyword || m.kind === ts.SyntaxKind.ProtectedKeyword)) ||
      ts.getJSDocTags(decl).some((tag) => tag.tagName.text === "internal"));

  function walk(type: ts.Type, dir: Direction): void {
    const key = `${dir}:${(type as { id?: number }).id}`;
    if (seen.has(key)) return;
    seen.add(key);
    if (type.isUnionOrIntersection()) return type.types.forEach((t) => walk(t, dir));
    if (!(type.flags & ts.TypeFlags.Object)) return;
    if (checker.isArrayType(type) || checker.isTupleType(type)) {
      return checker.getTypeArguments(type as ts.TypeReference).forEach((t) => walk(t, dir));
    }
    const symbolName = type.getSymbol()?.getName() ?? "";
    if (skip.has(symbolName)) return;
    if (symbolName === "Promise") return checker.getTypeArguments(type as ts.TypeReference).forEach((t) => walk(t, dir));
    for (const signature of type.getCallSignatures()) {
      for (const parameter of signature.getParameters()) {
        walk(checker.getTypeOfSymbol(parameter), dir === "in" ? "out" : "in");
      }
      walk(checker.getReturnTypeOfSignature(signature), dir);
    }
    for (const property of checker.getPropertiesOfType(type)) {
      if (internal(property.declarations?.[0])) continue;
      const propertyType = checker.getTypeOfSymbol(property);
      const found = shape(propertyType);
      for (const decl of property.declarations ?? []) {
        if (!found || !decl.getSourceFile().fileName.startsWith(src)) continue;
        if (!ts.isPropertySignature(decl) && !ts.isPropertyDeclaration(decl)) continue;
        uses.set(decl, [...(uses.get(decl) ?? []), { dir, ...found }]);
      }
      walk(propertyType, dir);
    }
  }

  const index = checker.getSymbolAtLocation(program.getSourceFile(path.join(src, "index.ts"))!)!;
  for (const exported of checker.getExportsOfModule(index)) {
    const symbol = exported.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported;
    if (exported.getName() === "BotoZap" || (/Event$/.test(exported.getName()) && symbol.flags & ts.SymbolFlags.Type)) {
      walk(checker.getDeclaredTypeOfSymbol(symbol), "out");
    }
  }

  const closedInResponse = new Set<string>();
  const openInInput = new Set<string>();
  for (const [decl, list] of uses) {
    if (list.some((u) => u.dir === "out" && !u.open && u.literals >= 2)) closedInResponse.add(nameOf(decl));
    if (list.some((u) => u.dir === "in" && u.open)) openInInput.add(nameOf(decl));
  }
  return { closedInResponse: [...closedInResponse].sort(), openInInput: [...openInInput].sort() };
}

it("campo de enum aceita valor novo na resposta e só os conhecidos na entrada", () => {
  const found = violations();

  expect(found.closedInResponse).toEqual([...FECHADOS_NA_RESPOSTA].sort());
  expect(found.openInInput).toEqual([...ABERTOS_NA_ENTRADA].sort());
}, 120_000);
