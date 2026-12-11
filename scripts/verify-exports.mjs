// Confere que todo export de VALOR declarado nos tipos publicados existe no JS
// publicado, em ESM e em CJS. O bundler de tipos já perdeu um `export type` e o
// d.ts passou a anunciar como valor classes que o JS não tinha: o import
// compilava e quebrava ao rodar.
//
// Uso: node scripts/verify-exports.mjs <pasta-do-consumidor> <pacote>
// A pasta precisa ter o pacote e o `typescript` instalados.
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { ehPrincipal } from "./principal.mjs";

const FORMATS = [
  // `mode` decide qual condição de `exports` vale (import ou require).
  { format: "ESM", mode: "ESNext", runtime: ["--input-type=module", "-e", "const m = await import(process.env.PKG); console.log(JSON.stringify(Object.keys(m)))"] },
  { format: "CJS", mode: "CommonJS", runtime: ["-e", "console.log(JSON.stringify(Object.keys(require(process.env.PKG))))"] },
];

/** Exports de valor (classe, função, constante) que os tipos declaram. */
export function declaredValueExports(ts, consumerDir, packageName, mode) {
  const options = { module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext, noEmit: true };
  const containing = path.join(consumerDir, "verify-exports.ts");
  const resolved = ts.resolveModuleName(
    packageName, containing, options, ts.sys, undefined, undefined, ts.ModuleKind[mode],
  ).resolvedModule;
  if (!resolved) throw new Error(`tipos de ${packageName} (${mode}) não encontrados em ${consumerDir}`);
  const program = ts.createProgram([resolved.resolvedFileName], options);
  const checker = program.getTypeChecker();
  const moduleSymbol = checker.getSymbolAtLocation(program.getSourceFile(resolved.resolvedFileName));
  const names = [];
  for (const symbol of checker.getExportsOfModule(moduleSymbol)) {
    const typeOnly = (symbol.declarations ?? []).some(
      (d) => ts.isExportSpecifier(d) && (d.isTypeOnly || d.parent.parent.isTypeOnly),
    );
    const target = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
    if (!typeOnly && target.flags & ts.SymbolFlags.Value) names.push(symbol.getName());
  }
  return { file: resolved.resolvedFileName, names };
}

/** Lista o que os tipos declaram como valor e o JS não exporta, por formato. */
export function missingValueExports(consumerDir, packageName) {
  const ts = createRequire(path.join(consumerDir, "package.json"))("typescript");
  const missing = [];
  for (const { format, mode, runtime } of FORMATS) {
    const declared = declaredValueExports(ts, consumerDir, packageName, mode);
    const output = execFileSync(process.execPath, runtime, {
      cwd: consumerDir,
      env: { ...process.env, PKG: packageName },
      encoding: "utf8",
    });
    const present = new Set(JSON.parse(output));
    for (const name of declared.names) {
      if (!present.has(name)) missing.push({ format, name, types: declared.file });
    }
  }
  return missing;
}

if (ehPrincipal(import.meta.url)) {
  const [consumerDir, packageName] = process.argv.slice(2);
  if (!consumerDir || !packageName) {
    console.error("uso: node scripts/verify-exports.mjs <pasta-do-consumidor> <pacote>");
    process.exit(2);
  }
  const missing = missingValueExports(path.resolve(consumerDir), packageName);
  if (missing.length) {
    for (const { format, name, types } of missing) {
      console.error(`${packageName} (${format}): ${path.basename(types)} declara o valor ${name}, que o JS não exporta`);
    }
    process.exit(1);
  }
  // Marca do ensaio: o scripts/ensaio-publicacao.sh conta as linhas com ": todo export de valor dos tipos
  // existe no JS" para saber que este passo conferiu. Quem mudar a frase muda também a linha dela no MARCAS de lá.
  console.log(`${packageName}: todo export de valor dos tipos existe no JS (ESM e CJS)`);
}
