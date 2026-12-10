/**
 * Valores novos nas respostas (COMPATIBILITY.md, item 6 da #423): campo de
 * resposta `status`, `kind`, `outcome` ou `state` (e os `*_status`, `*_kind`,
 * `*_state`) aceita qualquer string além dos valores conhecidos, como
 * `MessageStatus` e `BotoZapErrorCode`. O compilador não pode prometer uma
 * lista fechada que a API pode estender numa minor.
 *
 * O teste lê os tipos com o compilador do TypeScript e lista toda propriedade
 * com esses nomes cujo tipo é união FECHADA de literais. Ficam fechados, de
 * propósito, só os casos abaixo; um caso novo pede uma decisão aqui.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { expect, it } from "vitest";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const NAMES = /(^|_)(status|kind|outcome|state)$|^retry$|^webhook_subscription$/;

/** Fechados de propósito: `Tipo.campo`. */
const FECHADOS = {
  // Discriminante de união: abrir o `kind` ou o `status` que escolhe o formato
  // do objeto tira o estreitamento (`if (x.kind === "a") x.campoDeA`). Formato
  // novo chega numa minor do SDK, com o ramo novo.
  discriminantes: [
    "AiAgentChannelSync.status",
    "AiFlowSettings.kind",
    "AiCommercialEffect.kind",
    "AiEvolutionSource.status",
    "JourneyCatalogTrigger.kind",
  ],
  // Só entrada: o SDK manda, a API valida. Fechado pega erro de digitação.
  entradas: [
    "AiAlertBulkFilters.status",
    "AiKnowledgeImport.kind",
    "AiArtifactUploadInput.kind",
    "InboxMutation.status",
    "UpdateBroadcastParams.status",
  ],
  // O SDK só repassa os valores conhecidos (decidem se repetir é seguro);
  // valor novo chega como `undefined`. O tipo fechado diz a verdade.
  normalizadosPeloSdk: [
    "SendFailureDetails.outcome",
    "SendFailureDetails.retry",
    "BotoZapError.outcome",
    "BotoZapError.retry",
  ],
};

function closedLiteralUnion(type: ts.Type): boolean {
  const parts = type.isUnion() ? type.types : [type];
  let literals = 0;
  for (const part of parts) {
    if (part.flags & ts.TypeFlags.StringLiteral) literals++;
    else if (!(part.flags & (ts.TypeFlags.Null | ts.TypeFlags.Undefined))) return false;
  }
  return literals > 0;
}

function ownerOf(node: ts.Node): { name: string; input: boolean } {
  let input = false;
  for (let current = node.parent; current; current = current.parent) {
    if (ts.isParameter(current)) input = true;
    if (
      (ts.isTypeAliasDeclaration(current) || ts.isInterfaceDeclaration(current) || ts.isClassDeclaration(current)) &&
      current.name
    ) {
      return { name: current.name.text, input };
    }
    if ((ts.isFunctionDeclaration(current) || ts.isMethodDeclaration(current)) && input) {
      return { name: "parâmetro", input };
    }
  }
  return { name: "?", input };
}

function closedResponseUnions(): string[] {
  const config = ts.getParsedCommandLineOfConfigFile(path.join(ROOT, "tsconfig.json"), {}, {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic: () => {},
  });
  if (!config) throw new Error("tsconfig.json do SDK não encontrado");
  const program = ts.createProgram(config.fileNames, config.options);
  const checker = program.getTypeChecker();
  const found = new Set<string>();
  for (const file of program.getSourceFiles()) {
    if (!file.fileName.startsWith(path.join(ROOT, "src"))) continue;
    const visit = (node: ts.Node): void => {
      if (
        (ts.isPropertySignature(node) || ts.isPropertyDeclaration(node)) &&
        ts.isIdentifier(node.name) &&
        NAMES.test(node.name.text) &&
        closedLiteralUnion(checker.getTypeAtLocation(node))
      ) {
        const owner = ownerOf(node);
        // Parâmetro de método é entrada: fica como o método declarou.
        if (!owner.input) found.add(`${owner.name}.${node.name.text}`);
      }
      ts.forEachChild(node, visit);
    };
    visit(file);
  }
  return [...found].sort();
}

it("campo de enum na resposta aceita valor novo; fechados só os casos decididos", () => {
  const allowed = Object.values(FECHADOS).flat().sort();

  expect(closedResponseUnions()).toEqual(allowed);
}, 60_000);
