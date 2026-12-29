/**
 * Campos de enum (COMPATIBILITY.md, item 6 da #423).
 *
 * Na resposta, todo campo de enum aceita qualquer string além dos valores
 * conhecidos, como `MessageStatus`: a API pode acrescentar valor numa minor, e
 * o compilador não pode prometer uma lista fechada. O tipo com nome
 * (`ConsentState`) é a lista conhecida, e o campo da resposta acrescenta
 * `(string & {})`; num enum de números (`HistoryImportWindowDays`),
 * `(number & {})`. Na entrada, o campo aceita só os valores conhecidos: o tipo
 * com nome, `Known<…>` quando reaproveita o tipo de um campo da resposta (só
 * enum de string: com número, `Known` não fecha), ou
 * `never` no parâmetro `V` das estruturas usadas nos dois lados. Erro de
 * digitação aparece na compilação, e abrir a entrada depois não quebra ninguém,
 * ao contrário de fechá-la.
 *
 * O teste segue os tipos com o compilador do TypeScript a partir do `BotoZap`
 * (e dos `*Event` exportados): o que um método devolve é resposta, o que ele
 * recebe é entrada (num callback, ao contrário). Lista todo campo de enum que
 * fere a regra, também o de uma literal só (`"interactive"`, que a API pode
 * acrescentar como qualquer outro); as exceções ficam abaixo, cada uma
 * com o motivo. Um caso novo pede uma decisão aqui.
 *
 * Depois, percorre todo tipo exportado pelo `index`. Campo fechado que só esse
 * passe alcança (um payload exportado com outro nome, que nenhum método devolve)
 * não tem direção conhecida, e também pede decisão.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { expect, it } from "vitest";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/**
 * Fechados na resposta de propósito: discriminante de união, mesmo a que tem
 * hoje um formato só. Abrir o campo que escolhe o formato do objeto tira o
 * estreitamento (`if (x.type === "image") x.campoDeImagem`). Formato novo chega numa minor do SDK, com o ramo novo.
 * `InstagramGenericElement.type` é o `default_action.type`, que por ora tem um
 * formato só (`web_url`); o MCP já o trata como união.
 */
const FECHADOS_NA_RESPOSTA = [
  "AiAgentChannelSync.status",
  "AiAudioPricing.unit",
  "AiCommercialEffect.kind",
  "AiCreditReplies.kind",
  "AiEvolutionSource.status",
  "AiFlowSettings.kind",
  "EmailCampaignAudience.kind",
  "EmailCampaignBlock.type",
  "ExportScope.type",
  "FixedRuleMessage.type",
  "InstagramCommentAiRepliedEvent.type",
  "InstagramGenericElement.type",
  "InstagramInteractiveButton.type",
  "InstagramInteractiveButtonPayload.type",
  "InstagramInteractiveGenericPayload.type",
  "InstagramPersistentMenuItem.type",
  "JourneyCatalogTrigger.kind",
  "MessageRuleAction.type",
  "QuickReply.content_type",
  "SavedReplyMessage.type",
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

/**
 * Fechados fora do alcance do `BotoZap`, de propósito. `outcome` e `retry`
 * decidem se repetir um envio é seguro: o SDK normaliza o valor que não conhece
 * para `undefined`, que se trata como `unknown`. `AiOperation` é o formato da
 * tabela `AI_OPERATIONS`, escrita pelo próprio SDK; não vem da API.
 */
const FECHADOS_FORA_DO_ALCANCE = [
  "AiOperation.scope",
  "BotoZapError.outcome",
  "BotoZapError.retry",
  "SendFailureDetails.outcome",
  "SendFailureDetails.retry",
];

/** `free`: tipo exportado que nem o `BotoZap` nem um `*Event` alcançam; a direção é desconhecida. */
type Direction = "in" | "out" | "free";
type Use = { dir: Direction; open: boolean };

function violations(): { closedInResponse: string[]; openInInput: string[]; closedOutside: string[] } {
  const config = ts.getParsedCommandLineOfConfigFile(path.join(ROOT, "tsconfig.json"), {}, {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic: () => {},
  });
  if (!config) throw new Error("tsconfig.json do SDK não encontrado");
  const program = ts.createProgram(config.fileNames, config.options);
  const checker = program.getTypeChecker();
  const src = path.join(ROOT, "src");

  /**
   * Se há o `(string & {})` (ou o `(number & {})`) que aceita valor novo; null se
   * não é enum (nenhuma literal de string ou de número).
   */
  function shape(type: ts.Type): { open: boolean } | null {
    if (checker.isArrayType(type)) return shape(checker.getTypeArguments(type as ts.TypeReference)[0]!);
    let literal = false;
    let open = false;
    for (const part of type.isUnion() ? type.types : [type]) {
      if (part.flags & (ts.TypeFlags.StringLiteral | ts.TypeFlags.NumberLiteral)) literal = true;
      else if (part.isIntersection() && part.types.some((t) => t.flags & (ts.TypeFlags.String | ts.TypeFlags.Number))) open = true;
      else if (checker.isArrayType(part)) {
        // Campo opcional: `X[] | undefined`.
        const element = shape(part);
        if (!element) return null;
        literal = true;
        open ||= element.open;
      } else if (!(part.flags & (ts.TypeFlags.Null | ts.TypeFlags.Undefined))) return null;
    }
    return literal ? { open } : null;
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
  const freeSymbols = new Set<ts.Symbol>();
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
    // No passe sem direção, uma visita por declaração: o tipo genérico sem
    // argumento geraria uma instância nova a cada nível, sem fim.
    const symbol = type.getSymbol();
    if (dir === "free" && symbol) {
      if (freeSymbols.has(symbol)) return;
      freeSymbols.add(symbol);
    }
    for (const signature of type.getCallSignatures()) {
      for (const parameter of signature.getParameters()) {
        walk(checker.getTypeOfSymbol(parameter), dir === "in" ? "out" : dir === "out" ? "in" : "free");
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
        uses.set(decl, [...(uses.get(decl) ?? []), { dir, open: found.open }]);
      }
      walk(propertyType, dir);
    }
  }

  const index = checker.getSymbolAtLocation(program.getSourceFile(path.join(src, "index.ts"))!)!;
  const exportedTypes = checker
    .getExportsOfModule(index)
    .map((exported) => ({
      name: exported.getName(),
      symbol: exported.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported,
    }))
    .filter(({ symbol }) => symbol.flags & ts.SymbolFlags.Type);
  for (const { name, symbol } of exportedTypes) {
    if (name === "BotoZap" || /Event$/.test(name)) walk(checker.getDeclaredTypeOfSymbol(symbol), "out");
  }
  // Depois, todo tipo exportado: o que só este passe alcança (payload com outro
  // nome, estrutura avulsa) não tem direção conhecida.
  for (const { symbol } of exportedTypes) walk(checker.getDeclaredTypeOfSymbol(symbol), "free");

  const closedInResponse = new Set<string>();
  const openInInput = new Set<string>();
  const closedOutside = new Set<string>();
  for (const [decl, list] of uses) {
    if (list.some((u) => u.dir === "out" && !u.open)) closedInResponse.add(nameOf(decl));
    if (list.some((u) => u.dir === "in" && u.open)) openInInput.add(nameOf(decl));
    if (list.every((u) => u.dir === "free") && list.some((u) => !u.open)) closedOutside.add(nameOf(decl));
  }
  return {
    closedInResponse: [...closedInResponse].sort(),
    openInInput: [...openInInput].sort(),
    closedOutside: [...closedOutside].sort(),
  };
}

it("campo de enum aceita valor novo na resposta e só os conhecidos na entrada", () => {
  const found = violations();

  expect(found.closedInResponse).toEqual([...FECHADOS_NA_RESPOSTA].sort());
  expect(found.openInInput).toEqual([...ABERTOS_NA_ENTRADA].sort());
  expect(found.closedOutside).toEqual([...FECHADOS_FORA_DO_ALCANCE].sort());
}, 120_000);

/**
 * `"a" | "b" | string` vira `string` para o compilador: some a lista no
 * autocompletar, e a varredura acima não vê o campo. O aberto é
 * `(string & {})`; com números, `0 | 30 | number` vira `number`, e o aberto é
 * `(number & {})`. Um id com valor especial (`string | "unassigned"`) não é
 * enum e fica de fora: só conta a união com duas ou mais literais.
 */
it("enum aberto usa (string & {}) ou (number & {}), não | string ou | number", () => {
  const src = path.join(ROOT, "src");
  const found: string[] = [];
  for (const file of fs.readdirSync(src, { recursive: true, encoding: "utf8" })) {
    if (!file.endsWith(".ts")) continue;
    const source = ts.createSourceFile(file, fs.readFileSync(path.join(src, file), "utf8"), ts.ScriptTarget.Latest, true);
    const visit = (node: ts.Node): void => {
      const widened = (keyword: ts.SyntaxKind, isLiteral: (literal: ts.LiteralTypeNode["literal"]) => boolean) =>
        ts.isUnionTypeNode(node) &&
        node.types.some((t) => t.kind === keyword) &&
        node.types.filter((t) => ts.isLiteralTypeNode(t) && isLiteral(t.literal)).length >= 2;
      if (widened(ts.SyntaxKind.StringKeyword, ts.isStringLiteral) || widened(ts.SyntaxKind.NumberKeyword, ts.isNumericLiteral)) {
        found.push(`${file}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`);
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  expect(found).toEqual([]);
});
