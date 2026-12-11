import assert from "node:assert/strict";
import { test } from "node:test";
import { canalDa, verifyManifest } from "./verify-package.mjs";

const expected = { name: "@botozap/mcp", version: "0.2.6", internalDependencies: { "@botozap/sdk": "0.3.2" } };
const valid = { name: expected.name, version: expected.version, dependencies: { "@botozap/sdk": "0.3.2" } };

test("recusa a regressão 0.2.5 antes que overrides escondam workspace:*", () => {
  assert.throws(() => verifyManifest({ ...valid, dependencies: { "@botozap/sdk": "workspace:*" } }, expected), /referência local/);
});
test("aceita dependência publicada e recusa versão interna divergente", () => {
  verifyManifest(valid, expected);
  assert.throws(() => verifyManifest({ ...valid, dependencies: { "@botozap/sdk": "0.3.1" } }, expected), /fixar a versão/);
});
test("recusa dependências locais também em optional e peer dependencies", () => {
  for (const field of ["optionalDependencies", "peerDependencies"]) {
    for (const spec of ["workspace:^", "file:../sdk", "link:../sdk", "catalog:", "../sdk", "/tmp/sdk"]) {
      assert.throws(() => verifyManifest({ ...valid, [field]: { other: spec } }, expected), /referência local/);
    }
  }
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
test("o canal sai da versão: estável na latest, -rc.N na next, o resto recusado", () => {
  assert.equal(canalDa("0.32.0"), "latest");
  assert.equal(canalDa("1.0.0"), "latest");
  assert.equal(canalDa("1.0.0-rc.0"), "next");
  assert.equal(canalDa("1.0.0-rc.12"), "next");
  for (const versao of ["1.0.0-beta.1", "1.0.0-rc", "1.0.0-rc.01", "1.0.0-rc.1.2", "1.0", "v1.0.0", "1.0.0+build.1"]) {
    assert.throws(() => canalDa(versao), /versão fora|pré-versão fora/, versao);
  }
});
