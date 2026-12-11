// Confere o tarball de um pacote antes de ele sair (botozap#423). Roda no
// gate:tarballs, antes do override que liga a CLI e o MCP ao SDK local, e no
// publicar.mjs, antes de cada `npm publish`. No manifesto de dentro do tarball,
// recusa:
//   - outro nome ou outra versão que não a do checkout;
//   - versão fora de X.Y.Z ou X.Y.Z-rc.N, que não tem canal (COMPATIBILITY.md, "Manutenção");
//   - `private`;
//   - `engines.node` diferente do que a COMPATIBILITY.md exige ("Runtimes");
//   - `publishConfig` além de `access`;
//   - dependência local em qualquer campo de dependência, e `bundleDependencies`;
//   - caminho do manifesto (main, module, types, typings, exports, bin) que não está no tarball;
//   - a CLI e o MCP (pelo `PACOTES`) sem a faixa `^` da versão do SDK do checkout em `dependencies`.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ehPrincipal } from "./principal.mjs";

/** X.Y.Z, com pré-versão opcional. O canal sai da pré-versão: veja `canalDa`. */
export const VERSAO = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z.-]+))?$/;
const RC = /^rc\.(0|[1-9]\d*)$/;

/** A dist-tag de uma versão: `latest` para a estável, `next` para `-rc.N`. Recusa o resto. */
export function canalDa(versao) {
  const partes = VERSAO.exec(versao);
  if (!partes) throw new Error(`versão fora do formato X.Y.Z ou X.Y.Z-rc.N: ${versao}`);
  if (partes[4] === undefined) return "latest";
  if (RC.test(partes[4])) return "next";
  throw new Error(`pré-versão fora do canal: ${versao}. A candidata é X.Y.Z-rc.N, na dist-tag next`);
}

/**
 * Os três pacotes, na ordem de publicação: o SDK antes de quem depende dele. O gate e
 * o publicar leem daqui quem depende do SDK: a CLI e o MCP pedem a faixa dele por
 * serem a CLI e o MCP, e não porque o package.json já traz o SDK.
 */
export const PACOTES = [
  { chave: "sdk", nome: "@botozap/sdk", dependeDe: [] },
  { chave: "cli", nome: "@botozap/cli", dependeDe: ["@botozap/sdk"] },
  { chave: "mcp", nome: "@botozap/mcp", dependeDe: ["@botozap/sdk"] },
];

const POLITICA = new URL("../COMPATIBILITY.md", import.meta.url);
const SECAO_DE_RUNTIMES = /^## Runtimes$/m;
const FRASE_DO_NODE = /^- O campo `engines` dos três pacotes declara o mínimo: `([^`]+)`/gm;

/** O texto da COMPATIBILITY.md. Sem ela no checkout, a recusa diz o que fazer, e não só o ENOENT. */
export function lerPolitica(arquivo = POLITICA) {
  try {
    return readFileSync(arquivo, "utf8");
  } catch (erro) {
    if (erro.code !== "ENOENT") throw erro;
    throw new Error(
      `a política de compatibilidade não foi achada em ${fileURLToPath(arquivo)}, e o engines.node exigido sai da ` +
        "seção Runtimes dela: rode o verify-package de um checkout inteiro do repositório, com a COMPATIBILITY.md na raiz",
    );
  }
}

/** A seção "## Runtimes" da política, até o próximo título de nível 1 ou 2. */
function secaoDeRuntimes(texto) {
  const titulo = SECAO_DE_RUNTIMES.exec(texto);
  if (!titulo) {
    throw new Error(
      'a COMPATIBILITY.md não tem mais a seção "## Runtimes", de onde sai o engines.node exigido: devolva a seção ou ' +
        "acerte o SECAO_DE_RUNTIMES do verify-package.mjs",
    );
  }
  const corpo = texto.slice(titulo.index + titulo[0].length);
  const fim = corpo.search(/^#{1,2} /m);
  return fim < 0 ? corpo : corpo.slice(0, fim);
}

/**
 * O `engines.node` que a COMPATIBILITY.md exige dos três pacotes, lido da frase
 * da seção "Runtimes", e só dela. A política é a fonte: o package.json de cada
 * pacote a segue, e mudar o mínimo do Node pede mudar a política junto.
 */
export function nodeDaPolitica(texto = lerPolitica()) {
  const achados = [...secaoDeRuntimes(texto).matchAll(FRASE_DO_NODE)];
  if (achados.length === 0) {
    throw new Error(
      "a COMPATIBILITY.md não traz mais, na seção Runtimes, a frase \"O campo `engines` dos três pacotes declara o " +
        "mínimo: `...`\", de onde sai o engines.node exigido: devolva a frase ou acerte o FRASE_DO_NODE do verify-package.mjs",
    );
  }
  if (achados.length > 1) {
    throw new Error(
      `a seção Runtimes da COMPATIBILITY.md traz ${achados.length} frases "O campo \`engines\` dos três pacotes declara o ` +
        `mínimo" (${achados.map((achado) => achado[1]).join(", ")}): deixe só a do mínimo que vale`,
    );
  }
  return achados[0][1];
}

const CAMPOS_DE_DEPENDENCIA = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"];
const REFERENCIA_LOCAL = /^(workspace:|file:|git\+file:|link:|portal:|catalog:|~\/|\.\.?(\/|$)|\/)/;

/** Nenhum campo de dependência aponta para este repositório nem embute o node_modules desta máquina. */
function verifyDependencies(manifest) {
  for (const field of CAMPOS_DE_DEPENDENCIA) {
    for (const [name, spec] of Object.entries(manifest[field] ?? {})) {
      assert.equal(typeof spec, "string", `${field}.${name}: versão ausente`);
      assert(!REFERENCIA_LOCAL.test(spec),
        `${field}.${name}: "${spec}" é referência local no pacote publicado e não resolve fora deste repositório. ` +
          "Declare uma versão do registro no package.json e empacote com o pnpm, que troca workspace: e catalog: pela versão");
    }
  }
  for (const field of ["bundleDependencies", "bundledDependencies"]) {
    const bundled = manifest[field];
    assert(!bundled || (Array.isArray(bundled) && bundled.length === 0),
      `${field}: o tarball levaria ${bundled === true ? "as dependências" : JSON.stringify(bundled)} do node_modules ` +
        "desta máquina, e não a versão do registro. Tire o campo do package.json e deixe a dependência em dependencies");
  }
}

/** Os alvos do `exports` em qualquer profundidade: subcaminhos, condições e listas de alternativas. */
function exportTargets(value, where, targets) {
  if (value === null || value === undefined) return; // null fecha o subcaminho
  if (typeof value !== "object") {
    targets.push([where, value]);
    return;
  }
  for (const [key, inner] of Object.entries(value)) exportTargets(inner, `${where}[${JSON.stringify(key)}]`, targets);
}

/** Cada caminho que o manifesto anuncia, com o campo de onde veio. */
function manifestPaths(manifest) {
  const paths = ["main", "module", "types", "typings"].filter((field) => manifest[field] !== undefined).map((field) => [field, manifest[field]]);
  exportTargets(manifest.exports, "exports", paths);
  const bin = typeof manifest.bin === "string" ? { [String(manifest.name).split("/").pop()]: manifest.bin } : (manifest.bin ?? {});
  for (const [name, target] of Object.entries(bin)) paths.push([`bin.${name}`, target]);
  return paths;
}

const escaparRegex = (texto) => texto.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
/** O alvo com `*` (padrão de subcaminho do exports) casa com qualquer texto não vazio no lugar dele. */
const comoPadrao = (target) => new RegExp(`^${target.split("*").map(escaparRegex).join(".+")}$`);

/** Todo caminho do manifesto existe na lista de arquivos do tarball (sem o prefixo `package/`). */
export function verifyPaths(manifest, files) {
  const inside = new Set(files);
  for (const [field, target] of manifestPaths(manifest)) {
    assert.equal(typeof target, "string", `${field}: o caminho precisa ser texto`);
    if (field.startsWith("exports")) assert(target.startsWith("./"), `${field}: "${target}" precisa começar com ./, ou o Node recusa o alvo`);
    const file = path.posix.normalize(target);
    const padrao = file.includes("*") ? comoPadrao(file) : null;
    const found = padrao ? files.some((name) => padrao.test(name)) : inside.has(file);
    assert(found, `${field}: "${target}" não está no tarball. Confira se o build gera o arquivo e se o "files" do package.json o inclui`);
  }
}

/**
 * A CLI e o MCP pedem o SDK pela faixa `^` da versão dele (`internalDependencies`
 * traz essa versão): o `workspace:^` do package.json, que o `pnpm pack` troca por
 * `^<versão>`. Com a versão exata, uma patch do SDK não chega a quem já usa a CLI e
 * o MCP (COMPATIBILITY.md, "Versões entre os pacotes"); com `*` ou uma faixa mais
 * larga, eles aceitam um SDK mais velho que o empacotado com eles.
 */
function verifyInternalDependencies(manifest, internalDependencies) {
  for (const [name, version] of Object.entries(internalDependencies)) {
    const pedido = manifest.dependencies?.[name];
    assert.equal(pedido, `^${version}`,
      `dependencies.${name}: ${JSON.stringify(pedido)}, e a CLI e o MCP pedem o SDK pela faixa "^${version}", da versão ` +
        'dele empacotada junto (COMPATIBILITY.md, "Versões entre os pacotes"). Declare "workspace:^" em dependencies no ' +
        "package.json e empacote os três do mesmo checkout com o pnpm; numa pasta do publicar, rode o preparar de novo");
  }
}

/** O manifesto de dentro do tarball, sem a lista de arquivos: tudo menos os caminhos. */
export function verifyManifest(manifest, { name, version, node = nodeDaPolitica(), internalDependencies = {} }) {
  assert.equal(manifest.name, name, "nome do pacote incorreto");
  assert.equal(manifest.version, version, "versão do pacote incorreta");
  canalDa(manifest.version);
  assert(!manifest.private, `private: o npm não publica pacote private. Tire o campo do package.json de ${manifest.name}`);
  assert.equal(manifest.engines?.node, node,
    `engines.node: ${JSON.stringify(manifest.engines?.node)}, e a COMPATIBILITY.md exige "${node}" nos três pacotes ` +
      "(seção Runtimes). Acerte o package.json; se o mínimo do Node mudou, mude a política junto");
  // O registro e a dist-tag saem do roteiro (docs/publicacao.md): um `publishConfig.registry` no
  // tarball levaria o `npm publish` para outro registro que não o que o publicar conferiu.
  const publishConfig = Object.keys(manifest.publishConfig ?? {}).filter((key) => key !== "access");
  assert.deepEqual(publishConfig, [], `publishConfig.${publishConfig.join(", publishConfig.")}: só o access sai no pacote`);
  verifyDependencies(manifest);
  verifyInternalDependencies(manifest, internalDependencies);
}

/** O `package.json` e a lista de arquivos de um tarball do `pnpm pack`, sem o prefixo `package/`. */
export function readTarball(archive) {
  const manifest = JSON.parse(execFileSync("tar", ["-xOf", archive, "package/package.json"], { encoding: "utf8" }));
  const files = execFileSync("tar", ["-tf", archive], { encoding: "utf8" }).split("\n").filter(Boolean).map((name) => name.replace(/^package\//, ""));
  return { manifest, files };
}

/** O tarball inteiro: o manifesto e os caminhos dele contra a lista de arquivos. Devolve o manifesto. */
export function verifyTarball(archive, expected) {
  const { manifest, files } = readTarball(archive);
  verifyManifest(manifest, expected);
  verifyPaths(manifest, files);
  return manifest;
}

/**
 * O que o tarball de um pacote do checkout precisa ter: nome, versão e a versão do SDK de
 * que ele depende pelo `PACOTES`. A CLI sem o SDK em `dependencies` (fora delas ou só em
 * `peerDependencies`) também é recusada, como no publicar.
 */
function expectedFromCheckout(sourceManifest, sdkManifest) {
  const source = JSON.parse(readFileSync(sourceManifest, "utf8"));
  const sdk = JSON.parse(readFileSync(sdkManifest, "utf8"));
  const pacote = PACOTES.find((p) => p.nome === source.name);
  if (!pacote) {
    throw new Error(`${source.name} não está no PACOTES (${PACOTES.map((p) => p.nome).join(", ")}): o gate só confere os pacotes publicados`);
  }
  const versoes = { [sdk.name]: sdk.version };
  return {
    name: source.name,
    version: source.version,
    internalDependencies: Object.fromEntries(pacote.dependeDe.map((dep) => [dep, versoes[dep]])),
  };
}

if (ehPrincipal(import.meta.url)) {
  const [archive, source, sdk] = process.argv.slice(2);
  if (!archive || !source || !sdk) throw new Error("Uso: verify-package.mjs tarball package.json sdk/package.json");
  try {
    const manifest = verifyTarball(archive, expectedFromCheckout(source, sdk));
    // Marca do ensaio: o scripts/ensaio-publicacao.sh conta as linhas com "tarball validado: @botozap/"
    // para saber que este passo conferiu. Quem mudar a frase muda também a linha dela no MARCAS de lá.
    console.log(`tarball validado: ${manifest.name}@${manifest.version}`);
  } catch (erro) {
    console.error(`tarball recusado: ${archive}\n  ${erro.message}`);
    process.exitCode = 1;
  }
}
