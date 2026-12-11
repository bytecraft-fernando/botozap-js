// Testes do scripts/publicar.mjs, sem rede: tarballs de mentira e um registro
// falso no lugar do npm. O fluxo inteiro, com o npm e um Verdaccio de verdade,
// roda no `pnpm release:ensaio`.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import {
  canalDa,
  compararVersoes,
  conferirInstalacao,
  gravarRegistro,
  hashes,
  integridadeNoLockfile,
  lerRegistro,
  manifestoDo,
  pacotesDaPasta,
  publicar,
} from "./publicar.mjs";

const COMMIT = "a".repeat(40);
const LOCAL = "http://127.0.0.1:4873/";
const NPMJS = "https://registry.npmjs.org/";
const pastas = [];
after(() => pastas.forEach((p) => rmSync(p, { recursive: true, force: true })));

function novaPasta(prefixo) {
  const pasta = mkdtempSync(path.join(tmpdir(), prefixo));
  pastas.push(pasta);
  return pasta;
}

/** Um tarball com o `package.json` dado, no formato do `pnpm pack`. */
function tarball(destino, manifesto) {
  const fonte = novaPasta("botozap-publicar-fonte-");
  mkdirSync(path.join(fonte, "package/dist"), { recursive: true });
  writeFileSync(path.join(fonte, "package/package.json"), JSON.stringify(manifesto));
  writeFileSync(path.join(fonte, "package/dist/index.js"), `export const versao = "${manifesto.version}";\n`);
  execFileSync("tar", ["-czf", destino, "-C", fonte, "package"]);
}

/** A pasta que o preparar deixa: os três tarballs e o publicacao.json. */
function preparada({ sdk = "0.32.0", cli = "0.27.0", mcp = "0.29.0", dependenciaDaCli } = {}) {
  const pasta = novaPasta("botozap-publicar-");
  tarball(path.join(pasta, "sdk.tgz"), { name: "@botozap/sdk", version: sdk });
  tarball(path.join(pasta, "cli.tgz"), {
    name: "@botozap/cli",
    version: cli,
    dependencies: { "@botozap/sdk": dependenciaDaCli ?? sdk, commander: "^12.1.0" },
  });
  tarball(path.join(pasta, "mcp.tgz"), { name: "@botozap/mcp", version: mcp, dependencies: { "@botozap/sdk": sdk } });
  gravarRegistro(pasta, { commit: COMMIT, branch: "main", pacotes: pacotesDaPasta(pasta) });
  return pasta;
}

/**
 * Um registro falso com o contrato do `npmReal`. `atrasos` diz quantas consultas
 * uma versão recém-publicada leva para aparecer; `falhar`, que publicações dão erro.
 */
function registroFalso({ url = LOCAL, inicial = {}, atrasos = {}, falhar = new Set(), moverLatest = false } = {}) {
  const pacotes = structuredClone(inicial);
  const publicados = [];
  const ver = (spec, campo) => {
    const corte = spec.lastIndexOf("@");
    const [nome, versao] = corte > 0 ? [spec.slice(0, corte), spec.slice(corte + 1)] : [spec, undefined];
    const pacote = pacotes[nome];
    if (!pacote) return { existe: false };
    if (!versao) return { existe: true, valor: { ...pacote.tags } };
    if (!pacote.versoes[versao] || (atrasos[spec] ?? 0) > 0) {
      if (atrasos[spec]) atrasos[spec] -= 1;
      return { existe: false };
    }
    assert.equal(campo, "dist.integrity");
    return { existe: true, valor: pacote.versoes[versao] };
  };
  const npm = {
    registro: () => url,
    quemSou: () => "ensaio",
    ver,
    tags: (nome) => (pacotes[nome] ? { ...pacotes[nome].tags } : {}),
    publicar(arquivo, canal) {
      const { name, version } = manifestoDo(arquivo);
      publicados.push(`${name}@${version} ${canal}`);
      if (falhar.has(name)) return 1;
      const pacote = (pacotes[name] ??= { versoes: {}, tags: {} });
      pacote.versoes[version] = hashes(readFileSync(arquivo)).integrity;
      pacote.tags[canal] = version;
      if (moverLatest) pacote.tags.latest = version;
      return 0;
    },
  };
  return { npm, pacotes, publicados };
}

function dependencias(npm, { branch = "main", commit = COMMIT, sujo = "", confirma = true } = {}) {
  const relogio = { agora: 0, esperas: 0 };
  const logs = [];
  const git = (args) => ({ status: sujo, "rev-parse": commit, branch })[args[0]];
  return {
    relogio,
    logs,
    deps: {
      npm,
      git,
      confirmar: async () => confirma,
      esperar: async (ms) => {
        relogio.agora += ms;
        relogio.esperas += 1;
      },
      agora: () => relogio.agora,
      espera: { intervaloMs: 15_000, limiteMs: 60_000 },
      log: (linha) => logs.push(linha),
    },
  };
}

test("o canal sai da versão: estável na latest, -rc.N na next, o resto recusado", () => {
  assert.equal(canalDa("0.32.0"), "latest");
  assert.equal(canalDa("1.0.0"), "latest");
  assert.equal(canalDa("1.0.0-rc.0"), "next");
  assert.equal(canalDa("1.0.0-rc.12"), "next");
  for (const versao of ["1.0.0-beta.1", "1.0.0-rc", "1.0.0-rc.01", "1.0.0-rc.1.2", "1.0", "v1.0.0", "1.0.0+build.1"]) {
    assert.throws(() => canalDa(versao), /versão fora|pré-versão fora/, versao);
  }
});

test("compara versões pelo SemVer, com o rc antes da estável", () => {
  const ordem = ["0.32.0", "0.100.0", "1.0.0-rc.0", "1.0.0-rc.2", "1.0.0-rc.10", "1.0.0", "1.0.1", "1.1.0", "2.0.0"];
  const embaralhada = [...ordem].reverse();
  assert.deepEqual(embaralhada.sort(compararVersoes), ordem);
  assert.equal(compararVersoes("1.0.0-rc.1", "1.0.0-rc.1"), 0);
});

test("publica os três na ordem, cada um no canal da versão, e grava o que saiu", async () => {
  const pasta = preparada();
  const falso = registroFalso({ inicial: { "@botozap/sdk": { versoes: { "0.31.0": "x" }, tags: { latest: "0.31.0" } } } });
  await publicar(pasta, dependencias(falso.npm).deps);
  assert.deepEqual(falso.publicados, ["@botozap/sdk@0.32.0 latest", "@botozap/cli@0.27.0 latest", "@botozap/mcp@0.29.0 latest"]);
  const { publicacao, pacotes } = lerRegistro(pasta);
  assert.equal(publicacao.registro, LOCAL);
  for (const pacote of pacotes) {
    const saiu = publicacao.pacotes[pacote.nome];
    assert.equal(saiu.situacao, "publicado");
    assert.equal(saiu.integrity_no_registro, pacote.integrity);
    assert.equal(saiu.dist_tags.latest, pacote.versao);
  }
  assert.deepEqual(publicacao.pacotes["@botozap/sdk"].dist_tags_antes, { latest: "0.31.0" });
});

test("o rc vai para a next e não mexe na latest", async () => {
  const pasta = preparada({ sdk: "1.0.0-rc.0", cli: "1.0.0-rc.0", mcp: "1.0.0-rc.0" });
  const inicial = Object.fromEntries(
    [["@botozap/sdk", "0.32.0"], ["@botozap/cli", "0.27.0"], ["@botozap/mcp", "0.29.0"]].map(([nome, v]) => [nome, { versoes: { [v]: "x" }, tags: { latest: v } }]),
  );
  const falso = registroFalso({ inicial });
  await publicar(pasta, dependencias(falso.npm).deps);
  assert.deepEqual(falso.pacotes["@botozap/cli"].tags, { latest: "0.27.0", next: "1.0.0-rc.0" });
  assert.ok(falso.publicados.every((linha) => linha.endsWith(" next")));

  const movendo = registroFalso({ inicial, moverLatest: true });
  await assert.rejects(publicar(preparada({ sdk: "1.0.0-rc.0", cli: "1.0.0-rc.0", mcp: "1.0.0-rc.0" }), dependencias(movendo.npm).deps), /a latest mudou de 0.32.0 para 1.0.0-rc.0/);
});

test("recusa, antes de qualquer npm publish, um tarball que mudou depois de validado", async () => {
  const pasta = preparada();
  appendFileSync(path.join(pasta, "mcp.tgz"), "x");
  const falso = registroFalso();
  await assert.rejects(publicar(pasta, dependencias(falso.npm).deps), /mcp.tgz mudou depois de validado/);
  assert.deepEqual(falso.publicados, []);
});

test("recusa um tarball com dependência de workspace, mesmo com o hash gravado batendo", async () => {
  const pasta = preparada({ dependenciaDaCli: "workspace:*" });
  const falso = registroFalso();
  await assert.rejects(publicar(pasta, dependencias(falso.npm).deps), /referência local no pacote publicado/);
  assert.deepEqual(falso.publicados, []);
});

test("recusa um publicacao.json que manda um rc para a latest", async () => {
  const pasta = preparada({ sdk: "1.0.0-rc.0", cli: "1.0.0-rc.0", mcp: "1.0.0-rc.0" });
  const registro = lerRegistro(pasta);
  registro.pacotes[0].canal = "latest";
  gravarRegistro(pasta, registro);
  const falso = registroFalso();
  await assert.rejects(publicar(pasta, dependencias(falso.npm).deps), /vai para a dist-tag next, e não latest/);
  assert.deepEqual(falso.publicados, []);
});

test("recusa versão que já está no registro com outro conteúdo, e estável menor que a latest", async () => {
  const outro = registroFalso({ inicial: { "@botozap/sdk": { versoes: { "0.32.0": "sha512-outro" }, tags: { latest: "0.32.0" } } } });
  await assert.rejects(publicar(preparada(), dependencias(outro.npm).deps), /já está no registro com outro conteúdo/);
  assert.deepEqual(outro.publicados, []);

  const adiante = registroFalso({ inicial: { "@botozap/sdk": { versoes: { "1.0.0": "x" }, tags: { latest: "1.0.0" } } } });
  await assert.rejects(publicar(preparada(), dependencias(adiante.npm).deps), /menor que a latest do registro \(1.0.0\)/);
  assert.deepEqual(adiante.publicados, []);
});

test("uma publicação que parou no meio se retoma rodando de novo: o que saiu igual é pulado", async () => {
  const pasta = preparada();
  const parando = registroFalso({ falhar: new Set(["@botozap/cli"]) });
  await assert.rejects(publicar(pasta, dependencias(parando.npm).deps), /npm publish de @botozap\/cli@0.27.0 falhou/);
  assert.deepEqual(parando.publicados, ["@botozap/sdk@0.32.0 latest", "@botozap/cli@0.27.0 latest"]);
  assert.equal(lerRegistro(pasta).publicacao.pacotes["@botozap/sdk"].situacao, "publicado");

  const retomando = registroFalso({ inicial: parando.pacotes });
  await publicar(pasta, dependencias(retomando.npm).deps);
  assert.deepEqual(retomando.publicados, ["@botozap/cli@0.27.0 latest", "@botozap/mcp@0.29.0 latest"]);
  assert.equal(lerRegistro(pasta).publicacao.pacotes["@botozap/sdk"].situacao, "ja_estava");
});

test("antes da CLI, espera o SDK aparecer no registro; sem aparecer, para com o que fazer", async () => {
  const falso = registroFalso({ atrasos: { "@botozap/sdk@0.32.0": 2 } });
  const { deps, relogio } = dependencias(falso.npm);
  await publicar(preparada(), deps);
  assert.equal(relogio.esperas, 2);
  assert.equal(falso.publicados.length, 3);

  const sumido = registroFalso({ atrasos: { "@botozap/sdk@0.32.0": 99 } });
  await assert.rejects(publicar(preparada(), dependencias(sumido.npm).deps), /não apareceu no registro em 1 min[\s\S]*Cannot publish over previously staged version/);
  assert.deepEqual(sumido.publicados, ["@botozap/sdk@0.32.0 latest"]);
});

test("fora da main, só registro da própria máquina; fora dela, pede a confirmação digitada", async () => {
  const branch = registroFalso({ url: NPMJS });
  await assert.rejects(publicar(preparada(), dependencias(branch.npm, { branch: "feat/x" }).deps), /fora da main \(feat\/x\)/);
  const local = registroFalso();
  await publicar(preparada(), dependencias(local.npm, { branch: "feat/x" }).deps);
  assert.equal(local.publicados.length, 3);

  const semConfirmar = registroFalso({ url: NPMJS });
  await assert.rejects(publicar(preparada(), dependencias(semConfirmar.npm, { confirma: false }).deps), /publicação cancelada/);
  assert.deepEqual(semConfirmar.publicados, []);
  const confirmado = registroFalso({ url: NPMJS });
  await publicar(preparada(), dependencias(confirmado.npm).deps);
  assert.equal(confirmado.publicados.length, 3);
});

test("recusa outro commit e a árvore suja", async () => {
  const falso = registroFalso();
  await assert.rejects(publicar(preparada(), dependencias(falso.npm, { commit: "b".repeat(40) }).deps), /foi preparada em a{40}/);
  await assert.rejects(publicar(preparada(), dependencias(falso.npm, { sujo: " M package.json" }).deps), /a árvore tem alterações/);
  assert.deepEqual(falso.publicados, []);
});

/** Um consumidor como o do `pnpm add` do registro: lockfile e node_modules no formato do pnpm. */
function consumidor(registro, { integridadeDoMcp, sdkDaCli = "0.32.0", override = false } = {}) {
  const pasta = novaPasta("botozap-publicar-consumidor-");
  writeFileSync(path.join(pasta, "package.json"), JSON.stringify({ private: true, ...(override ? { pnpm: { overrides: {} } } : {}) }));
  writeFileSync(path.join(pasta, "pnpm-workspace.yaml"), 'minimumReleaseAgeExclude:\n  - "@botozap/*"\n');
  const linhas = ["lockfileVersion: '9.0'", "", "packages:", ""];
  for (const p of registro.pacotes) {
    const integrity = p.nome === "@botozap/mcp" && integridadeDoMcp ? integridadeDoMcp : p.integrity;
    linhas.push(`  '${p.nome}@${p.versao}':`, `    resolution: {integrity: ${integrity}}`, "", "");
    const loja = path.join(pasta, "node_modules/.pnpm", `${p.nome.replace("/", "+")}@${p.versao}/node_modules`);
    mkdirSync(path.join(loja, p.nome), { recursive: true });
    writeFileSync(path.join(loja, p.nome, "package.json"), JSON.stringify({ name: p.nome, version: p.versao }));
    if (p.nome !== "@botozap/sdk") {
      const versao = p.nome === "@botozap/cli" ? sdkDaCli : "0.32.0";
      mkdirSync(path.join(loja, "@botozap/sdk"), { recursive: true });
      writeFileSync(path.join(loja, "@botozap/sdk/package.json"), JSON.stringify({ name: "@botozap/sdk", version: versao }));
    }
    mkdirSync(path.join(pasta, "node_modules/@botozap"), { recursive: true });
    symlinkSync(path.join(loja, p.nome), path.join(pasta, "node_modules", p.nome));
  }
  writeFileSync(path.join(pasta, "pnpm-lock.yaml"), linhas.join("\n"));
  return pasta;
}

test("o consumidor do registro instalou os bytes validados, e a CLI e o MCP resolvem o SDK publicado", () => {
  const registro = lerRegistro(preparada());
  conferirInstalacao(consumidor(registro), registro);
  assert.throws(() => conferirInstalacao(consumidor(registro, { integridadeDoMcp: "sha512-outro" }), registro), /@botozap\/mcp@0.29.0: instalou sha512-outro/);
  assert.throws(() => conferirInstalacao(consumidor(registro, { sdkDaCli: "0.31.0" }), registro), /@botozap\/cli resolveu @botozap\/sdk@0.31.0, e não 0.32.0/);
  assert.throws(() => conferirInstalacao(consumidor(registro, { override: true }), registro), /tem override/);
});

test("lê a integridade de um pacote no pnpm-lock.yaml, e não a do snapshot", () => {
  const lockfile = [
    "packages:",
    "",
    "  '@botozap/cli@0.27.0':",
    "    resolution: {integrity: sha512-cli}",
    "    hasBin: true",
    "",
    "snapshots:",
    "",
    "  '@botozap/cli@0.27.0':",
    "    dependencies:",
    "",
  ].join("\n");
  assert.equal(integridadeNoLockfile(lockfile, "@botozap/cli", "0.27.0"), "sha512-cli");
  assert.equal(integridadeNoLockfile(lockfile, "@botozap/cli", "0.26.0"), undefined);
});
