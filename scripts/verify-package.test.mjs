import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { after, test } from "node:test";
import { canalDa, lerPolitica, nodeDaPolitica, verifyManifest, verifyPaths, verifyTarball } from "./verify-package.mjs";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const NODE = ">=22.12";
const expected = { name: "@botozap/mcp", version: "0.2.6", node: NODE, internalDependencies: { "@botozap/sdk": "0.3.2" } };
const valid = { name: expected.name, version: expected.version, engines: { node: NODE }, dependencies: { "@botozap/sdk": "^0.3.2" } };

const pastas = [];
after(() => pastas.forEach((pasta) => rmSync(pasta, { recursive: true, force: true })));

test("recusa a regressão 0.2.5 antes que overrides escondam workspace:*", () => {
  assert.throws(() => verifyManifest({ ...valid, dependencies: { "@botozap/sdk": "workspace:*" } }, expected), /referência local/);
});
test("a CLI e o MCP pedem o SDK pela faixa ^ da versão dele, e por nada mais", () => {
  verifyManifest(valid, expected);
  // A versão exata, `*`, faixas mais largas (piso mais velho, sem teto, outra forma) e um piso que não é o do SDK.
  const escapar = (texto) => texto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  for (const pedido of ["0.3.2", "*", "^0.3.1", "^0", ">=0.3.2", "~0.3.2", "0.3.x", "^0.3.3", "latest", undefined]) {
    const dependencies = pedido === undefined ? {} : { "@botozap/sdk": pedido };
    const recusa = `dependencies.@botozap/sdk: ${JSON.stringify(pedido)}, e a CLI e o MCP pedem o SDK pela faixa "^0.3.2"`;
    assert.throws(() => verifyManifest({ ...valid, dependencies }, expected), new RegExp(`${escapar(recusa)}.*Declare "workspace:\\^"`), String(pedido));
  }
  assert.throws(() => verifyManifest({ ...valid, dependencies: { "@botozap/sdk": "workspace:^" } }, expected), /referência local/);
  const rc = { ...expected, internalDependencies: { "@botozap/sdk": "1.0.0-rc.0" } };
  verifyManifest({ ...valid, dependencies: { "@botozap/sdk": "^1.0.0-rc.0" } }, rc);
  assert.throws(() => verifyManifest(valid, rc), /faixa "\^1\.0\.0-rc\.0"/);
});
test("recusa tarball de outra versão ou outro pacote", () => {
  assert.throws(() => verifyManifest({ ...valid, version: "0.2.5" }, expected), /versão/);
  assert.throws(() => verifyManifest({ ...valid, name: "@botozap/cli" }, expected), /nome/);
});
test("recusa publishConfig além do access: o registro e a dist-tag saem do roteiro", () => {
  verifyManifest({ ...valid, publishConfig: { access: "public" } }, expected);
  for (const extra of [{ registry: "https://registry.npmjs.org/" }, { tag: "latest" }, { provenance: true }]) {
    assert.throws(() => verifyManifest({ ...valid, publishConfig: { access: "public", ...extra } }, expected), /publishConfig\.\w+: só o access/);
  }
});

test("recusa referência local em todo campo de dependência, inclusive devDependencies", () => {
  const locais = ["workspace:*", "workspace:^", "file:../sdk", "git+file:///tmp/sdk", "link:../sdk", "portal:../sdk", "catalog:", "./sdk", "../sdk", ".", "..", "/tmp/sdk", "~/sdk"];
  for (const field of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"]) {
    for (const spec of locais) {
      const manifest = { ...valid, [field]: { ...valid[field], outro: spec } };
      assert.throws(() => verifyManifest(manifest, expected), new RegExp(`${field}\\.outro: .* referência local no pacote publicado.*Declare uma versão do registro`), `${field} ${spec}`);
    }
    for (const spec of ["^1.2.3", "1.2.3", ">=1 <2", "npm:outro@^1.0.0", "latest"]) {
      verifyManifest({ ...valid, [field]: { ...valid[field], outro: spec } }, expected);
    }
  }
  assert.throws(() => verifyManifest({ ...valid, devDependencies: { outro: null } }, expected), /devDependencies\.outro: versão ausente/);
});

test("recusa bundleDependencies, que levaria o node_modules desta máquina no tarball", () => {
  for (const field of ["bundleDependencies", "bundledDependencies"]) {
    for (const vazio of [undefined, false, []]) verifyManifest({ ...valid, [field]: vazio }, expected);
    assert.throws(() => verifyManifest({ ...valid, [field]: ["@botozap/sdk"] }, expected), new RegExp(`${field}: o tarball levaria \\["@botozap/sdk"\\] do node_modules`));
    assert.throws(() => verifyManifest({ ...valid, [field]: true }, expected), new RegExp(`${field}: o tarball levaria as dependências`));
  }
});

test("recusa private, que o npm não publica", () => {
  verifyManifest({ ...valid, private: false }, expected);
  assert.throws(() => verifyManifest({ ...valid, private: true }, expected), /private: o npm não publica pacote private\. Tire o campo/);
});

test("o canal sai da versão: estável na latest, -rc.N na next, o resto recusado", () => {
  assert.equal(canalDa("0.32.0"), "latest");
  assert.equal(canalDa("1.0.0"), "latest");
  assert.equal(canalDa("1.0.0-rc.0"), "next");
  assert.equal(canalDa("1.0.0-rc.12"), "next");
  for (const versao of ["1.0.0-beta.1", "1.0.0-rc", "1.0.0-rc.01", "1.0.0-rc.1.2", "1.0", "v1.0.0", "1.0.0+build.1"]) {
    assert.throws(() => canalDa(versao), /versão fora|pré-versão fora/, versao);
  }
});
test("recusa no tarball a versão que o publicar não aceita: só X.Y.Z e X.Y.Z-rc.N", () => {
  for (const version of ["1.0.0", "1.0.0-rc.3"]) verifyManifest({ ...valid, version }, { ...expected, version });
  assert.throws(() => verifyManifest({ ...valid, version: "1.0.0-beta.1" }, { ...expected, version: "1.0.0-beta.1" }), /pré-versão fora do canal: 1\.0\.0-beta\.1\. A candidata é X\.Y\.Z-rc\.N/);
  assert.throws(() => verifyManifest({ ...valid, version: "1.0" }, { ...expected, version: "1.0" }), /fora do formato X\.Y\.Z ou X\.Y\.Z-rc\.N: 1\.0/);
});

test("recusa engines.node diferente do que a política exige", () => {
  for (const engines of [{ node: ">=20" }, { node: ">= 22.12" }, {}, undefined]) {
    assert.throws(() => verifyManifest({ ...valid, engines }, expected), /engines\.node: .*a COMPATIBILITY\.md exige ">=22\.12" nos três pacotes.*Acerte o package\.json/, JSON.stringify(engines));
  }
  verifyManifest({ ...valid, engines: { node: ">=24" } }, { ...expected, node: ">=24" });
});
/** Uma COMPATIBILITY.md de mentira: as seções dadas, cada uma com o seu texto. */
const politica = (secoes) => `# Política\n\n${Object.entries(secoes).map(([titulo, texto]) => `## ${titulo}\n\n${texto}\n`).join("\n")}`;
const frase = (node) => `- O campo \`engines\` dos três pacotes declara o mínimo: \`${node}\` na 1.1. O CI testa`;

test("o engines.node exigido sai da frase da seção Runtimes da COMPATIBILITY.md, e os três pacotes a seguem", () => {
  assert.equal(nodeDaPolitica(politica({ Runtimes: `### Node\n\n${frase(">=24")}` })), ">=24");
  assert.throws(() => nodeDaPolitica(politica({ Runtimes: "O Node mínimo é o 24." })), /devolva a frase ou acerte o FRASE_DO_NODE/);
  const real = nodeDaPolitica();
  for (const pacote of ["sdk", "cli", "mcp"]) {
    const manifest = JSON.parse(readFileSync(path.join(RAIZ, "packages", pacote, "package.json"), "utf8"));
    assert.equal(manifest.engines?.node, real, pacote);
  }
});
test("a frase do engines.node só vale dentro da seção Runtimes, e uma só", () => {
  assert.throws(() => nodeDaPolitica(politica({ Histórico: frase(">=20"), Runtimes: "Sem frase." })), /devolva a frase/);
  assert.equal(nodeDaPolitica(politica({ Histórico: frase(">=20"), Runtimes: frase(">=24"), Depois: frase(">=26") })), ">=24");
  assert.throws(() => nodeDaPolitica(`${politica({ Runtimes: "Sem frase." })}\n# Anexo\n\n${frase(">=26")}\n`), /devolva a frase/);
  assert.throws(() => nodeDaPolitica(politica({ Runtimes: `${frase(">=22.12")}\n${frase(">=24")}` })), /traz 2 frases .*\(>=22\.12, >=24\): deixe só a do mínimo que vale/);
  assert.throws(() => nodeDaPolitica(politica({ Ambientes: frase(">=24") })), /não tem mais a seção "## Runtimes"/);
});
test("sem a COMPATIBILITY.md, a recusa diz que a política não foi achada e o que fazer", () => {
  assert.throws(() => lerPolitica(new URL("../nao-existe/COMPATIBILITY.md", import.meta.url)),
    /a política de compatibilidade não foi achada em .*nao-existe\/COMPATIBILITY\.md.*rode o verify-package de um checkout inteiro do repositório/);
  assert.match(lerPolitica(), /^## Runtimes$/m);
});

const SDK = {
  name: "@botozap/sdk",
  main: "./dist/index.cjs",
  module: "./dist/index.js",
  types: "./dist/index.d.ts",
  exports: {
    ".": {
      import: { types: "./dist/index.d.ts", default: "./dist/index.js" },
      require: { types: "./dist/index.d.cts", default: "./dist/index.cjs" },
    },
  },
};
const DIST_DO_SDK = ["dist/index.cjs", "dist/index.js", "dist/index.d.ts", "dist/index.d.cts"];
const ARQUIVOS_DO_SDK = ["package.json", "README.md", ...DIST_DO_SDK];

test("aceita os caminhos do manifesto que estão no tarball", () => {
  verifyPaths(SDK, ARQUIVOS_DO_SDK);
  verifyPaths({ name: "@botozap/cli", bin: { botozap: "dist/index.js" } }, ["package.json", "dist/index.js"]);
  verifyPaths({ name: "@botozap/cli", bin: "./dist/index.js" }, ["package.json", "dist/index.js"]);
  verifyPaths({ name: "@botozap/x", exports: { ".": "./dist/index.js", "./interno": null, "./package.json": "./package.json" } }, ["package.json", "dist/index.js"]);
  verifyPaths({ name: "@botozap/x", exports: { "./recursos/*": "./dist/recursos/*.js" } }, ["package.json", "dist/recursos/a.js"]);
  verifyPaths({ name: "@botozap/x" }, ["package.json"]);
});
test("recusa main, module, types e cada condição do exports, inclusive aninhada, que não estão no tarball", () => {
  const campos = {
    "dist/index.cjs": /main: "\.\/dist\/index\.cjs" não está no tarball\. Confira se o build gera o arquivo e se o "files"/,
    "dist/index.js": /module: "\.\/dist\/index\.js" não está no tarball/,
    "dist/index.d.ts": /types: "\.\/dist\/index\.d\.ts" não está no tarball/,
    "dist/index.d.cts": /exports\["\."\]\["require"\]\["types"\]: "\.\/dist\/index\.d\.cts" não está no tarball/,
  };
  for (const [falta, erro] of Object.entries(campos)) {
    assert.throws(() => verifyPaths(SDK, ARQUIVOS_DO_SDK.filter((arquivo) => arquivo !== falta)), erro, falta);
  }
  assert.throws(() => verifyPaths({ ...SDK, typings: "./dist/tipos.d.ts" }, ARQUIVOS_DO_SDK), /typings: "\.\/dist\/tipos\.d\.ts" não está/);
  assert.throws(() => verifyPaths({ name: "@botozap/x", exports: ["./dist/a.js", "./dist/b.js"] }, ["dist/a.js"]), /exports\["1"\]: "\.\/dist\/b\.js" não está/);
  assert.throws(() => verifyPaths({ name: "@botozap/x", exports: { "./recursos/*": "./dist/recursos/*.js" } }, ["dist/recursos/"]), /exports\["\.\/recursos\/\*"\]: .* não está/);
});
test("recusa bin que não está no tarball, como objeto ou como texto", () => {
  assert.throws(() => verifyPaths({ name: "@botozap/cli", bin: { botozap: "dist/cli.js" } }, ["dist/index.js"]), /bin\.botozap: "dist\/cli\.js" não está no tarball/);
  assert.throws(() => verifyPaths({ name: "@botozap/cli", bin: "dist/cli.js" }, ["dist/index.js"]), /bin\.cli: "dist\/cli\.js" não está no tarball/);
});
test("recusa caminho fora do pacote, alvo do exports sem ./ e caminho que não é texto", () => {
  assert.throws(() => verifyPaths({ name: "@botozap/x", main: "../fora.js" }, ["fora.js"]), /main: "\.\.\/fora\.js" não está no tarball/);
  assert.throws(() => verifyPaths({ name: "@botozap/x", exports: { ".": "dist/index.js" } }, ["dist/index.js"]), /exports\["\."\]: "dist\/index\.js" precisa começar com \.\//);
  assert.throws(() => verifyPaths({ name: "@botozap/x", main: 1 }, []), /main: o caminho precisa ser texto/);
});

/** Um tarball no formato do `pnpm pack`, com o `package.json` e os arquivos dados. */
function tarball(manifest, files) {
  const fonte = mkdtempSync(path.join(tmpdir(), "botozap-verify-package-"));
  pastas.push(fonte);
  mkdirSync(path.join(fonte, "package"));
  for (const file of files) {
    mkdirSync(path.dirname(path.join(fonte, "package", file)), { recursive: true });
    writeFileSync(path.join(fonte, "package", file), "");
  }
  writeFileSync(path.join(fonte, "package/package.json"), JSON.stringify(manifest));
  execFileSync("tar", ["-czf", path.join(fonte, "pacote.tgz"), "-C", fonte, "package"]);
  return path.join(fonte, "pacote.tgz");
}

test("o tarball passa pelo manifesto e pelos caminhos contra a lista de arquivos dele", () => {
  const manifest = { ...SDK, version: "0.32.0", engines: { node: NODE } };
  assert.deepEqual(verifyTarball(tarball(manifest, DIST_DO_SDK), { name: SDK.name, version: "0.32.0", node: NODE }), manifest);
  assert.throws(() => verifyTarball(tarball(manifest, DIST_DO_SDK.slice(0, -1)), { name: SDK.name, version: "0.32.0", node: NODE }), /index\.d\.cts" não está no tarball/);
  assert.throws(() => verifyTarball(tarball({ ...manifest, private: true }, DIST_DO_SDK), { name: SDK.name, version: "0.32.0", node: NODE }), /private/);
});
test("na linha de comando, o que recusa sai com código 1 e a mensagem, sem pilha", () => {
  const manifest = { ...SDK, version: "0.32.0", engines: { node: nodeDaPolitica() } };
  const fonte = path.join(path.dirname(tarball(manifest, [])), "package.json");
  writeFileSync(fonte, JSON.stringify(manifest));
  const rodar = (arquivo) => spawnSync(process.execPath, [fileURLToPath(new URL("verify-package.mjs", import.meta.url)), arquivo, fonte, fonte], { encoding: "utf8" });
  const bom = rodar(tarball(manifest, DIST_DO_SDK));
  assert.equal(bom.status, 0, bom.stderr);
  assert.match(bom.stdout, /tarball validado: @botozap\/sdk@0\.32\.0/);
  const ruim = rodar(tarball(manifest, DIST_DO_SDK.slice(1)));
  assert.equal(ruim.status, 1);
  assert.match(ruim.stderr, /tarball recusado: .*pacote\.tgz\n {2}main: "\.\/dist\/index\.cjs" não está no tarball/);
  assert.doesNotMatch(ruim.stderr, /at verifyPaths/);
});

test("na linha de comando, a CLI e o MCP pedem o SDK pelo PACOTES: sem ele em dependencies, ou com ele só em peerDependencies, são recusados", () => {
  const manifest = (name, campos) => ({ name, version: "0.27.0", engines: { node: nodeDaPolitica() }, ...campos });
  const rodar = (pacote, fonte = pacote) => {
    const arquivo = tarball(pacote, []);
    const pasta = path.dirname(arquivo);
    writeFileSync(path.join(pasta, "package.json"), JSON.stringify(fonte));
    writeFileSync(path.join(pasta, "sdk.json"), JSON.stringify({ name: "@botozap/sdk", version: "0.32.0" }));
    const script = fileURLToPath(new URL("verify-package.mjs", import.meta.url));
    return spawnSync(process.execPath, [script, arquivo, path.join(pasta, "package.json"), path.join(pasta, "sdk.json")], { encoding: "utf8" });
  };
  for (const name of ["@botozap/cli", "@botozap/mcp"]) {
    const bom = rodar(manifest(name, { dependencies: { "@botozap/sdk": "^0.32.0" } }));
    assert.equal(bom.status, 0, bom.stderr);
    // O package.json do checkout também sem o SDK, ou com ele só em peerDependencies (o workspace:^ vira ^0.32.0).
    const casos = {
      "sem o SDK": [{}, {}],
      "com o SDK só em peerDependencies": [{ peerDependencies: { "@botozap/sdk": "^0.32.0" } }, { peerDependencies: { "@botozap/sdk": "workspace:^" } }],
    };
    for (const [caso, [noTarball, noCheckout]] of Object.entries(casos)) {
      const ruim = rodar(manifest(name, noTarball), manifest(name, noCheckout));
      assert.equal(ruim.status, 1, `${name} ${caso}: ${ruim.stdout}`);
      assert.match(ruim.stderr, /tarball recusado: .*\n {2}dependencies\.@botozap\/sdk: undefined, e a CLI e o MCP pedem o SDK pela faixa "\^0\.32\.0"/, `${name} ${caso}`);
    }
  }
  const fora = rodar(manifest("@botozap/outro", {}));
  assert.equal(fora.status, 1);
  assert.match(fora.stderr, /@botozap\/outro não está no PACOTES \(@botozap\/sdk, @botozap\/cli, @botozap\/mcp\)/);
});
