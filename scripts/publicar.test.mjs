// Testes do scripts/publicar.mjs, sem rede: tarballs de mentira e um registro
// falso no lugar do npm. O fluxo inteiro, com o npm e um Verdaccio de verdade,
// roda no `pnpm release:ensaio`.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  changesetsPendentes,
  compararVersoes,
  conferirInstalacao,
  conferirTagDoPublish,
  gravarRegistro,
  hashes,
  integridadeNoLockfile,
  lerRegistro,
  manifestoDo,
  naFaixa,
  npmReal,
  PACOTES,
  pacotesDaPasta,
  preparar,
  publicar,
} from "./publicar.mjs";
import { nodeDaPolitica } from "./verify-package.mjs";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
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

/** Um tarball com o `package.json` dado, no formato do `pnpm pack`, com o `engines.node` da política. */
function tarball(destino, manifesto) {
  const fonte = novaPasta("botozap-publicar-fonte-");
  mkdirSync(path.join(fonte, "package/dist"), { recursive: true });
  writeFileSync(path.join(fonte, "package/package.json"), JSON.stringify({ engines: { node: nodeDaPolitica() }, ...manifesto }));
  writeFileSync(path.join(fonte, "package/dist/index.js"), `export const versao = "${manifesto.version}";\n`);
  execFileSync("tar", ["-czf", destino, "-C", fonte, "package"]);
}

/**
 * A pasta que o preparar deixa: os três tarballs e o publicacao.json. A CLI e o MCP
 * pedem o SDK pela faixa `^`, como o `pnpm pack` grava; `dependenciaDaCli: null` tira
 * o SDK das dependências da CLI.
 */
function preparada({ sdk = "0.32.0", cli = "0.27.0", mcp = "0.29.0", dependenciaDaCli = `^${sdk}`, extraDoMcp = {} } = {}) {
  const pasta = novaPasta("botozap-publicar-");
  tarball(path.join(pasta, "sdk.tgz"), { name: "@botozap/sdk", version: sdk });
  tarball(path.join(pasta, "cli.tgz"), {
    name: "@botozap/cli",
    version: cli,
    dependencies: { "@botozap/sdk": dependenciaDaCli ?? undefined, commander: "^12.1.0" },
  });
  tarball(path.join(pasta, "mcp.tgz"), { name: "@botozap/mcp", version: mcp, dependencies: { "@botozap/sdk": `^${sdk}` }, ...extraDoMcp });
  gravarRegistro(pasta, { commit: COMMIT, branch: "main", pacotes: pacotesDaPasta(pasta) });
  return pasta;
}

/** O registro com cada pacote dado já publicado: `{ nome: [versão, integrity, dist-tags] }`. */
function jaPublicados(pacotes) {
  return Object.fromEntries(Object.entries(pacotes).map(([nome, [versao, integrity, tags]]) => [nome, { versoes: { [versao]: integrity }, tags }]));
}

/** O `integrity` que o preparar gravou para `nome` na `pasta`. */
const integridade = (pasta, nome) => lerRegistro(pasta).pacotes.find((p) => p.nome === nome).integrity;

/**
 * Um registro falso com o contrato do `npmReal`. `atrasos` diz quantas consultas
 * uma versão recém-publicada leva para aparecer; `falhar`, que publicações dão erro.
 * Como o npm e o Verdaccio, ele põe a `latest` na primeira versão de um pacote,
 * mesmo com `--tag next`.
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
    versoes: (nome) => Object.keys(pacotes[nome]?.versoes ?? {}),
    publicar(arquivo, canal) {
      const { name, version } = manifestoDo(arquivo);
      publicados.push(`${name}@${version} ${canal}`);
      if (falhar.has(name)) return 1;
      const pacote = (pacotes[name] ??= { versoes: {}, tags: { latest: version } });
      pacote.versoes[version] = hashes(readFileSync(arquivo)).integrity;
      pacote.tags[canal] = version;
      if (moverLatest) pacote.tags.latest = version;
      return 0;
    },
  };
  return { npm, pacotes, publicados };
}

function dependencias(npm, { branch = "main", commit = COMMIT, sujo = "", confirma = true } = {}) {
  const relogio = { agora: 0, esperas: 0, confirmacoes: 0 };
  const logs = [];
  const git = (args) => ({ status: sujo, "rev-parse": commit, branch })[args[0]];
  return {
    relogio,
    logs,
    deps: {
      npm,
      git,
      confirmar: async () => {
        relogio.confirmacoes += 1;
        return confirma;
      },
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
  const pasta = preparada({ dependenciaDaCli: "workspace:^" });
  const falso = registroFalso();
  await assert.rejects(publicar(pasta, dependencias(falso.npm).deps), /referência local no pacote publicado/);
  assert.deepEqual(falso.publicados, []);
});

test("o SDK esperado é o tarball do SDK desta pasta, e não o que a CLI pede: outra faixa, a versão exata, * ou nada são recusados", async () => {
  const pasta = preparada({ sdk: "0.33.0", dependenciaDaCli: "^0.32.0" });
  const cli = lerRegistro(pasta).pacotes.find((p) => p.nome === "@botozap/cli");
  assert.deepEqual(cli.dependencias_internas, { "@botozap/sdk": "0.33.0" });
  const falso = registroFalso();
  await assert.rejects(publicar(pasta, dependencias(falso.npm).deps), /cli\.tgz \(@botozap\/cli@0\.27\.0\) recusado: dependencies\.@botozap\/sdk: "\^0\.32\.0", e a CLI e o MCP pedem o SDK pela faixa "\^0\.33\.0"/);
  for (const [dependenciaDaCli, pedido] of [["0.33.0", '"0\\.33\\.0"'], ["*", '"\\*"'], [">=0.33.0", '">=0\\.33\\.0"'], [null, "undefined"]]) {
    const outra = preparada({ sdk: "0.33.0", dependenciaDaCli });
    await assert.rejects(publicar(outra, dependencias(falso.npm).deps), new RegExp(`dependencies\\.@botozap/sdk: ${pedido}, e a CLI`), String(dependenciaDaCli));
  }
  assert.deepEqual(falso.publicados, []);
});

test("recusa um tarball com caminho do manifesto que não está nele, mesmo com o hash gravado batendo", async () => {
  const pasta = preparada({ extraDoMcp: { bin: { "botozap-mcp": "dist/cli.js" } } });
  const falso = registroFalso();
  await assert.rejects(publicar(pasta, dependencias(falso.npm).deps), /bin\.botozap-mcp: "dist\/cli\.js" não está no tarball/);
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
  await assert.rejects(publicar(preparada(), dependencias(outro.npm).deps), /já está no registro com outros bytes[\s\S]*changeset de @botozap\/sdk/);
  assert.deepEqual(outro.publicados, []);

  const adiante = registroFalso({ inicial: { "@botozap/sdk": { versoes: { "1.0.0": "x" }, tags: { latest: "1.0.0" } } } });
  await assert.rejects(publicar(preparada(), dependencias(adiante.npm).deps), /menor que a latest do registro \(1.0.0\)/);
  assert.deepEqual(adiante.publicados, []);
});

test("release só da CLI com o MCP mudado sem versão nova: nada sai, nem a confirmação é pedida", async () => {
  const pasta = preparada({ cli: "0.27.1" });
  const falso = registroFalso({
    url: NPMJS,
    inicial: jaPublicados({
      "@botozap/sdk": ["0.32.0", integridade(pasta, "@botozap/sdk"), { latest: "0.32.0" }],
      "@botozap/cli": ["0.27.0", "sha512-cli-0.27.0", { latest: "0.27.0" }],
      "@botozap/mcp": ["0.29.0", "sha512-mcp-com-o-readme-velho", { latest: "0.29.0" }],
    }),
  });
  const { deps, relogio } = dependencias(falso.npm);
  await assert.rejects(publicar(pasta, deps), /nada foi publicado:\n {2}- @botozap\/mcp@0.29.0 já está no registro com outros bytes[\s\S]*acrescente um changeset de @botozap\/mcp/);
  assert.deepEqual(falso.publicados, []);
  assert.equal(relogio.confirmacoes, 0);
});

test("confere o arquivo de novo logo antes do npm publish, depois de esperar o SDK", async () => {
  const pasta = preparada();
  const falso = registroFalso();
  const ver = falso.npm.ver;
  let consultasDoSdk = 0;
  falso.npm.ver = (spec, campo) => {
    // A segunda consulta do SDK publicado é a da CLI, que espera por ele: o arquivo muda nessa janela.
    if (spec === "@botozap/sdk@0.32.0" && falso.publicados.length === 1 && ++consultasDoSdk === 2) appendFileSync(path.join(pasta, "cli.tgz"), "x");
    return ver(spec, campo);
  };
  await assert.rejects(publicar(pasta, dependencias(falso.npm).deps), /cli.tgz mudou depois de validado/);
  assert.deepEqual(falso.publicados, ["@botozap/sdk@0.32.0 latest"]);
});

test("recusa um tarball com publishConfig além do access, que levaria o npm publish para outro registro", async () => {
  const falso = registroFalso();
  await assert.rejects(publicar(preparada({ extraDoMcp: { publishConfig: { access: "public", registry: NPMJS } } }), dependencias(falso.npm).deps), /publishConfig.registry/);
  assert.deepEqual(falso.publicados, []);
});

test("na retomada, o que já estava no registro precisa da dist-tag do canal, e o rc não pode estar na latest", async () => {
  const pasta = preparada();
  const semTag = registroFalso({ inicial: jaPublicados({ "@botozap/sdk": ["0.32.0", integridade(pasta, "@botozap/sdk"), { latest: "0.31.0" }] }) });
  await assert.rejects(publicar(pasta, dependencias(semTag.npm).deps), /@botozap\/sdk@0.32.0 já está no registro, mas a dist-tag latest aponta para 0.31.0/);
  assert.deepEqual(semTag.publicados, []);

  const rc = preparada({ sdk: "1.0.0-rc.0", cli: "1.0.0-rc.0", mcp: "1.0.0-rc.0" });
  const tags = { latest: "1.0.0-rc.0", next: "1.0.0-rc.0" };
  const sdk = { versoes: { "0.32.0": "x", "1.0.0-rc.0": integridade(rc, "@botozap/sdk") }, tags };
  const naLatest = registroFalso({ inicial: { "@botozap/sdk": sdk } });
  await assert.rejects(publicar(rc, dependencias(naLatest.npm).deps), /@botozap\/sdk@1.0.0-rc.0 é candidata, mas a dist-tag latest aponta para ela/);
  assert.deepEqual(naLatest.publicados, []);
});

test("recusa o rc menor que a next ou que a latest do registro", async () => {
  const rc1 = preparada({ sdk: "1.0.0-rc.1", cli: "1.0.0-rc.1", mcp: "1.0.0-rc.1" });
  const adiante = registroFalso({ inicial: jaPublicados({ "@botozap/sdk": ["1.0.0-rc.2", "x", { latest: "0.32.0", next: "1.0.0-rc.2" }] }) });
  await assert.rejects(publicar(rc1, dependencias(adiante.npm).deps), /@botozap\/sdk@1.0.0-rc.1 é menor que a next do registro \(1.0.0-rc.2\)/);
  assert.deepEqual(adiante.publicados, []);

  const rc2 = preparada({ sdk: "1.0.0-rc.2", cli: "1.0.0-rc.2", mcp: "1.0.0-rc.2" });
  const saiu = registroFalso({ inicial: jaPublicados({ "@botozap/cli": ["1.0.0", "x", { latest: "1.0.0", next: "1.0.0-rc.1" }] }) });
  await assert.rejects(publicar(rc2, dependencias(saiu.npm).deps), /@botozap\/cli@1.0.0-rc.2 é menor que a latest do registro \(1.0.0\): a candidata é de uma versão que já saiu/);
  assert.deepEqual(saiu.publicados, []);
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
  // A retomada não apaga o que a primeira rodada registrou: o SDK saiu por esta pasta.
  const { publicacao } = lerRegistro(pasta);
  assert.equal(publicacao.pacotes["@botozap/sdk"].situacao, "publicado");
  assert.ok(publicacao.pacotes["@botozap/sdk"].dist_tags_antes);
  assert.deepEqual(
    publicacao.rodadas.map((r) => r.pacotes),
    [{ "@botozap/sdk": "publicado" }, { "@botozap/sdk": "ja_estava", "@botozap/cli": "publicado", "@botozap/mcp": "publicado" }],
  );
});

test("o primeiro rc de um pacote novo, que o registro põe na latest, se retoma rodando de novo", async () => {
  const pasta = preparada({ sdk: "1.0.0-rc.0", cli: "1.0.0-rc.0", mcp: "1.0.0-rc.0" });
  const vazio = registroFalso();
  await publicar(pasta, dependencias(vazio.npm).deps);
  assert.deepEqual(vazio.pacotes["@botozap/sdk"].tags, { latest: "1.0.0-rc.0", next: "1.0.0-rc.0" });
  await publicar(pasta, dependencias(vazio.npm).deps);
  assert.equal(vazio.publicados.length, 3);
  assert.deepEqual(lerRegistro(pasta).publicacao.rodadas.at(-1).pacotes, {
    "@botozap/sdk": "ja_estava",
    "@botozap/cli": "ja_estava",
    "@botozap/mcp": "ja_estava",
  });
});

test("recusa a pasta que já publicou em outro registro", async () => {
  const pasta = preparada();
  await publicar(pasta, dependencias(registroFalso().npm).deps);
  const outro = registroFalso({ url: "http://127.0.0.1:4874/" });
  await assert.rejects(publicar(pasta, dependencias(outro.npm).deps), /já publicou em http:\/\/127.0.0.1:4873\//);
  assert.deepEqual(outro.publicados, []);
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

test("changesets pendentes: fora do modo pre, todo .md além do README; no modo pre, o que não está no pre.json", () => {
  const raiz = novaPasta("botozap-publicar-changesets-");
  assert.deepEqual(changesetsPendentes(raiz), []);
  mkdirSync(path.join(raiz, ".changeset"));
  for (const nome of ["README.md", "config.json"]) writeFileSync(path.join(raiz, ".changeset", nome), "{}");
  assert.deepEqual(changesetsPendentes(raiz), []);
  for (const nome of ["sdk-a.md", "cli-b.md"]) writeFileSync(path.join(raiz, ".changeset", nome), "---\n---\n");
  assert.deepEqual(changesetsPendentes(raiz), ["cli-b.md", "sdk-a.md"]);
  const pre = { mode: "pre", tag: "rc", initialVersions: {}, changesets: ["sdk-a"] };
  writeFileSync(path.join(raiz, ".changeset/pre.json"), JSON.stringify(pre));
  assert.deepEqual(changesetsPendentes(raiz), ["cli-b.md"]);
  writeFileSync(path.join(raiz, ".changeset/pre.json"), JSON.stringify({ ...pre, mode: "exit", changesets: ["sdk-a", "cli-b"] }));
  assert.deepEqual(changesetsPendentes(raiz), ["pre.json (pre exit sem o changeset version)"]);
});

test("o preparar recusa changeset pendente antes de construir", () => {
  const raiz = checkoutComOrfao();
  mkdirSync(path.join(raiz, ".changeset"));
  writeFileSync(path.join(raiz, ".changeset/sdk-a.md"), "---\n\"@botozap/sdk\": minor\n---\n");
  const chamadas = [];
  const git = (args) => ({ status: "", "rev-parse": COMMIT, branch: "main" })[args[0]];
  const saida = path.join(novaPasta("botozap-publicar-saida-"), "pacotes");
  assert.throws(() => preparar(saida, { raiz, git, rodar: (...args) => chamadas.push(args) }), /changesets pendentes \(sdk-a.md\): faça antes o PR chore\(release\)/);
  assert.deepEqual(chamadas, []);
});

/** Um checkout de mentira para o preparar: os três `package.json` e um arquivo órfão no `dist` da CLI. */
function checkoutComOrfao() {
  const raiz = novaPasta("botozap-publicar-raiz-");
  const versoes = { sdk: "0.32.0", cli: "0.27.0", mcp: "0.29.0" };
  for (const { chave, nome } of PACOTES) {
    mkdirSync(path.join(raiz, "packages", chave, "dist"), { recursive: true });
    const dependencies = chave === "sdk" ? {} : { "@botozap/sdk": `^${versoes.sdk}` };
    const manifesto = { name: nome, version: versoes[chave], engines: { node: nodeDaPolitica() }, dependencies };
    writeFileSync(path.join(raiz, "packages", chave, "package.json"), JSON.stringify(manifesto));
  }
  writeFileSync(path.join(raiz, "packages/cli/dist/orfao.js"), "// compilado de outra branch\n");
  return raiz;
}

test("o preparar apaga o dist antes do build: um arquivo que sobrou de outro build não vai para o tarball", () => {
  const raiz = checkoutComOrfao();
  const chamadas = [];
  const rodar = (comando, args, cwd) => {
    chamadas.push(`${comando} ${args[0]}`);
    if (args[0] === "build") {
      assert.equal(existsSync(path.join(raiz, "packages/cli/dist")), false, "o build roda sem o dist velho");
      for (const { chave } of PACOTES) {
        mkdirSync(path.join(raiz, "packages", chave, "dist"));
        writeFileSync(path.join(raiz, "packages", chave, "dist/index.js"), "export {};\n");
      }
    }
    if (args[0] === "pack") {
      const fonte = novaPasta("botozap-publicar-pack-");
      cpSync(path.join(cwd, "package.json"), path.join(fonte, "package/package.json"));
      cpSync(path.join(cwd, "dist"), path.join(fonte, "package/dist"), { recursive: true });
      execFileSync("tar", ["-czf", args[2], "-C", fonte, "package"]);
    }
  };
  const git = (args) => ({ status: "", "rev-parse": COMMIT, branch: "main" })[args[0]];
  const saida = path.join(novaPasta("botozap-publicar-saida-"), "pacotes");
  const { registro } = preparar(saida, { raiz, git, rodar });
  assert.deepEqual(chamadas, ["pnpm build", "pnpm pack", "pnpm pack", "pnpm pack", "bash scripts/release-gate-tarballs.sh", "bash scripts/consumidores-sdk.sh"]);
  const conteudo = execFileSync("tar", ["-tzf", path.join(saida, "cli.tgz")], { encoding: "utf8" });
  assert.match(conteudo, /package\/dist\/index.js/);
  assert.doesNotMatch(conteudo, /orfao/);
  assert.equal(registro.commit, COMMIT);
  assert.deepEqual(lerRegistro(saida).pacotes.map((p) => p.versao), ["0.32.0", "0.27.0", "0.29.0"]);
});

/**
 * Um consumidor como o do `pnpm add` do registro: lockfile e node_modules no formato
 * do pnpm. `sdkDaCli` é o SDK que a CLI resolve; um que não é o validado entra no
 * lockfile como vindo do registro, a menos de `sdkForaDoLockfile`.
 */
function consumidor(registro, { integridadeDoMcp, sdkDaCli = "0.32.0", sdkForaDoLockfile = false, override = false } = {}) {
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
  if (sdkDaCli !== registro.pacotes[0].versao && !sdkForaDoLockfile) {
    linhas.push(`  '@botozap/sdk@${sdkDaCli}':`, "    resolution: {integrity: sha512-mais-novo}", "", "");
  }
  writeFileSync(path.join(pasta, "pnpm-lock.yaml"), linhas.join("\n"));
  return pasta;
}

test("o consumidor do registro instalou os bytes validados, e a CLI e o MCP resolvem do registro um SDK da faixa que pedem", () => {
  const registro = lerRegistro(preparada());
  const resolvidos = ["@botozap/cli resolveu @botozap/sdk@0.32.0", "@botozap/mcp resolveu @botozap/sdk@0.32.0"];
  assert.deepEqual(conferirInstalacao(consumidor(registro), registro), resolvidos);
  // Um SDK mais novo da mesma faixa, que já está no registro, vale.
  assert.equal(conferirInstalacao(consumidor(registro, { sdkDaCli: "0.32.1" }), registro)[0], "@botozap/cli resolveu @botozap/sdk@0.32.1");
  assert.throws(() => conferirInstalacao(consumidor(registro, { integridadeDoMcp: "sha512-outro" }), registro), /@botozap\/mcp@0.29.0: instalou sha512-outro/);
  for (const fora of ["0.31.0", "0.33.0", "0.32.1-rc.0"]) {
    const recusa = new RegExp(`@botozap/cli resolveu @botozap/sdk@${fora.replaceAll(".", "\\.")}, fora da faixa \\^0\\.32\\.0 que ele pede`);
    assert.throws(() => conferirInstalacao(consumidor(registro, { sdkDaCli: fora }), registro), recusa, fora);
  }
  assert.throws(() => conferirInstalacao(consumidor(registro, { sdkDaCli: "0.32.1", sdkForaDoLockfile: true }), registro), /@botozap\/cli resolveu @botozap\/sdk@0\.32\.1, que não veio do registro/);
  assert.throws(() => conferirInstalacao(consumidor(registro, { override: true }), registro), /tem override/);
});

test("a faixa ^ do npm: o primeiro número do piso diferente de zero não muda, e o rc só entra com piso rc do mesmo X.Y.Z", () => {
  const casos = {
    "0.32.0": { dentro: ["0.32.0", "0.32.1", "0.32.15"], fora: ["0.31.9", "0.33.0", "1.0.0", "0.32.1-rc.0"] },
    "1.2.3": { dentro: ["1.2.3", "1.2.4", "1.9.0"], fora: ["1.2.2", "2.0.0", "2.0.0-rc.0", "1.3.0-rc.0"] },
    "0.0.3": { dentro: ["0.0.3"], fora: ["0.0.2", "0.0.4", "0.1.0"] },
    "1.0.0-rc.0": { dentro: ["1.0.0-rc.0", "1.0.0-rc.3", "1.0.0", "1.4.0"], fora: ["0.33.0", "1.0.1-rc.0", "2.0.0"] },
  };
  for (const [piso, { dentro, fora }] of Object.entries(casos)) {
    for (const versao of dentro) assert.equal(naFaixa(versao, piso), true, `${versao} em ^${piso}`);
    for (const versao of fora) assert.equal(naFaixa(versao, piso), false, `${versao} fora de ^${piso}`);
  }
  assert.throws(() => naFaixa("1.0", "1.0.0"), /versão fora do formato: 1\.0/);
});

test("uma versão nova só do SDK sobe a CLI e o MCP junto, ou o tarball deles mudaria sem versão nova", () => {
  // Com o workspace:^, o pnpm pack grava ^<versão do SDK> na CLI e no MCP. Numa patch só do SDK, o padrão do
  // Changesets não sobe os dois (a versão nova cabe na faixa antiga), e a CLI sairia na mesma versão com outra
  // faixa no tarball: o publicar recusa a versão que já está no registro com outros bytes. O .changeset/config.json
  // liga o updateInternalDependents "always", e este teste roda o Changesets instalado com ele.
  const raiz = novaPasta("botozap-publicar-changesets-");
  const escrever = (arquivo, texto) => {
    mkdirSync(path.dirname(path.join(raiz, arquivo)), { recursive: true });
    writeFileSync(path.join(raiz, arquivo), texto);
  };
  escrever("package.json", JSON.stringify({ name: "raiz", private: true }));
  escrever("pnpm-workspace.yaml", "packages:\n  - packages/*\n");
  escrever("packages/sdk/package.json", JSON.stringify({ name: "@botozap/sdk", version: "0.33.0" }));
  for (const chave of ["cli", "mcp"]) {
    const pedido = JSON.parse(readFileSync(path.join(RAIZ, "packages", chave, "package.json"), "utf8")).dependencies["@botozap/sdk"];
    escrever(`packages/${chave}/package.json`, JSON.stringify({ name: `@botozap/${chave}`, version: "0.28.0", dependencies: { "@botozap/sdk": pedido } }));
  }
  escrever(".changeset/config.json", readFileSync(path.join(RAIZ, ".changeset/config.json"), "utf8"));
  escrever(".changeset/sdk.md", '---\n"@botozap/sdk": patch\n---\n\nCorreção.\n');
  const git = (...args) =>
    execFileSync("git", ["-c", "user.name=ensaio", "-c", "user.email=ensaio@example.invalid", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", ...args], { cwd: raiz, stdio: "pipe" });
  git("init", "--quiet", "--initial-branch=main");
  git("add", "--all");
  git("commit", "--quiet", "--message", "base");
  execFileSync(process.execPath, [path.join(RAIZ, "node_modules/@changesets/cli/bin.js"), "status", "--output", "plano.json"], { cwd: raiz, stdio: "pipe" });
  const { releases } = JSON.parse(readFileSync(path.join(raiz, "plano.json"), "utf8"));
  assert.deepEqual(releases.map((r) => `${r.name}@${r.newVersion}`).sort(), ["@botozap/cli@0.28.1", "@botozap/mcp@0.28.1", "@botozap/sdk@0.33.1"]);
});

test("o conferir-instalacao do gate diz no log que passou, e não sai calado", () => {
  const pasta = preparada();
  const registro = lerRegistro(pasta);
  const rodar = (dir) => spawnSync(process.execPath, [fileURLToPath(new URL("publicar.mjs", import.meta.url)), "conferir-instalacao", dir, pasta], { encoding: "utf8" });
  const bom = rodar(consumidor(registro));
  assert.equal(bom.status, 0, bom.stderr);
  assert.match(bom.stdout, /O consumidor do registro instalou os bytes validados \(@botozap\/sdk@0\.32\.0, @botozap\/cli@0\.27\.0, @botozap\/mcp@0\.29\.0\), e a CLI e o MCP resolvem do registro um SDK da faixa que pedem \(@botozap\/cli resolveu @botozap\/sdk@0\.32\.0; @botozap\/mcp resolveu @botozap\/sdk@0\.32\.0\)/);
  const ruim = rodar(consumidor(registro, { integridadeDoMcp: "sha512-outro" }));
  assert.equal(ruim.status, 1);
  assert.match(ruim.stderr, /@botozap\/mcp@0\.29\.0: instalou sha512-outro/);
  assert.equal(ruim.stdout, "");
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

test("a última trava antes do npm publish recusa a dist-tag que a versão do tarball não pede", () => {
  const pasta = novaPasta("botozap-publicar-tag-");
  const rc = path.join(pasta, "rc.tgz");
  const estavel = path.join(pasta, "estavel.tgz");
  tarball(rc, { name: "@botozap/sdk", version: "1.0.0-rc.0" });
  tarball(estavel, { name: "@botozap/sdk", version: "0.32.0" });
  const publish = (arquivo, ...resto) => ["publish", arquivo, ...resto, "--access", "public"];
  assert.throws(() => conferirTagDoPublish(rc, publish(rc, "--tag", "latest")), /@botozap\/sdk@1\.0\.0-rc\.0 iria para a dist-tag latest, e a versão pede a next/);
  assert.throws(() => conferirTagDoPublish(estavel, publish(estavel, "--tag", "next")), /@botozap\/sdk@0\.32\.0 iria para a dist-tag next, e a versão pede a latest/);
  assert.throws(() => conferirTagDoPublish(rc, publish(rc)), /iria para a dist-tag padrão, e a versão pede a next/);
  conferirTagDoPublish(rc, publish(rc, "--tag", "next"));
  conferirTagDoPublish(estavel, publish(estavel, "--tag", "latest"));
});

test("o npm de verdade não roda o npm publish com o canal que a versão do tarball não pede", () => {
  const pasta = novaPasta("botozap-publicar-npm-");
  const rc = path.join(pasta, "rc.tgz");
  tarball(rc, { name: "@botozap/sdk", version: "1.0.0-rc.0" });
  const chamadas = path.join(pasta, "chamadas.txt");
  const bin = path.join(pasta, "bin");
  mkdirSync(bin);
  writeFileSync(path.join(bin, "npm"), `#!/bin/sh\necho "$*" >> "${chamadas}"\n`, { mode: 0o755 });
  const npm = npmReal({ ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}` });
  assert.throws(() => npm.publicar(rc, "latest"), /o npm publish não rodou/);
  assert.equal(existsSync(chamadas), false);
  assert.equal(npm.publicar(rc, "next"), 0);
  assert.equal(readFileSync(chamadas, "utf8"), `publish ${rc} --tag next --access public\n`);
});
