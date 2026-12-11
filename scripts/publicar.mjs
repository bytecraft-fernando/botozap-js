// Publicação dos três pacotes (botozap#423, fase 4). O roteiro é o
// docs/publicacao.md; este arquivo é o que ele manda rodar.
//
//   preparar [--saida <pasta>]  apaga o dist, constrói, empacota o SDK, a CLI e o MCP
//                               uma vez com o pnpm, roda o gate:tarballs e o gate:tipos-sdk
//                               nesses arquivos e grava o publicacao.json: commit,
//                               versões, canal e hashes de cada tarball.
//   publicar <pasta>            publica com `npm publish`, na ordem SDK, CLI e MCP,
//                               os arquivos que o preparar validou, e só eles.
//   verificar <pasta>           instala do registro, num projeto vazio e sem
//                               overrides, as versões publicadas e roda os mesmos
//                               passos do gate:tarballs.
//
// O canal sai da versão: `X.Y.Z` vai para a dist-tag `latest`, e `X.Y.Z-rc.N`
// para a `next` (COMPATIBILITY.md, "Manutenção"). Outra pré-versão é recusada.
//
// O preparar recusa changeset pendente: a versão sai do PR chore(release), com o
// `pnpm changeset version`, antes de preparar.
//
// O publicar recusa, antes da confirmação e de qualquer `npm publish`:
//   - um commit diferente do preparado, ou a árvore suja;
//   - uma pasta que já publicou em outro registro;
//   - um tarball cujo sha512 não é o gravado no preparar, ou que o
//     `verify-package.mjs` recusa (manifesto e caminhos dele no tarball);
//   - fora da `main`, um registro que não seja da própria máquina;
//   - de qualquer um dos três pacotes, pelo que o registro tem agora:
//     - a versão que já existe com outros bytes (o pacote mudou sem versão nova);
//     - a versão que puxaria para trás a `latest` ou, num rc, a `next`;
//     - a versão que já existe igual, mas sem a dist-tag do canal apontando
//       para ela, ou um rc na `latest` de um pacote que tem versão estável.
// Num registro que não seja da própria máquina, só publica com terminal e com
// a confirmação digitada. Por pacote, ele lê o registro de novo e repete as
// recusas do registro; antes da CLI e do MCP, espera o SDK de que cada um depende
// aparecer com o conteúdo validado e confere o arquivo de novo logo antes do
// `npm publish`. Também depois da confirmação, pacote a pacote, a trava do canal
// (`conferirTagDoPublish`) recusa o `npm publish` cuja dist-tag não é a que a
// versão do próprio tarball pede, e aquele pacote não sai. Depois de cada `npm
// publish`, confere o `dist.integrity` do registro contra o arquivo, a dist-tag
// do canal e, num rc, que a `latest` não mudou. Rodar o publicar de novo pula o
// que já está no registro igual ao validado: é como se retoma uma publicação que
// parou no meio. Cada rodada entra no publicacao.json sem apagar o que as
// anteriores registraram.
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { ehPrincipal } from "./principal.mjs";
import { canalDa, PACOTES, VERSAO, verifyTarball } from "./verify-package.mjs";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));

/** O arquivo da pasta da publicação com o que o preparar validou e o que saiu depois. */
export const REGISTRO = "publicacao.json";

/** Espera pela janela de processamento do npm: 15 s entre consultas, 20 min no máximo. */
export const ESPERA = { intervaloMs: 15_000, limiteMs: 20 * 60_000 };

/** A versão é estável: `X.Y.Z`, sem pré-versão. */
function estavel(versao) {
  const partes = VERSAO.exec(versao);
  return partes !== null && partes[4] === undefined;
}

/** Compara duas versões pelo SemVer: negativo se `a` vem antes de `b`. */
export function compararVersoes(a, b) {
  const [pa, pb] = [VERSAO.exec(a), VERSAO.exec(b)];
  if (!pa || !pb) throw new Error(`versão fora do formato: ${pa ? b : a}`);
  for (const i of [1, 2, 3]) {
    if (Number(pa[i]) !== Number(pb[i])) return Number(pa[i]) - Number(pb[i]);
  }
  if (pa[4] === pb[4]) return 0;
  if (pa[4] === undefined) return 1;
  if (pb[4] === undefined) return -1;
  return compararPreVersoes(pa[4].split("."), pb[4].split("."));
}

function compararPreVersoes(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    if (a[i] === undefined) return -1;
    if (b[i] === undefined) return 1;
    const [na, nb] = [/^\d+$/.test(a[i]), /^\d+$/.test(b[i])];
    if (na && nb && Number(a[i]) !== Number(b[i])) return Number(a[i]) - Number(b[i]);
    if (na !== nb) return na ? -1 : 1;
    if (!na && a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
  }
  return 0;
}

/** O sha512 no formato do `dist.integrity` do npm, o SHA-1 do `dist.shasum` e o tamanho. */
export function hashes(bytes) {
  return {
    integrity: `sha512-${createHash("sha512").update(bytes).digest("base64")}`,
    shasum: createHash("sha1").update(bytes).digest("hex"),
    tamanho: bytes.length,
  };
}

/** O `package.json` de dentro de um tarball. */
export function manifestoDo(arquivo) {
  return JSON.parse(execFileSync("tar", ["-xOf", arquivo, "package/package.json"], { encoding: "utf8" }));
}

/** O registro é da própria máquina: o único lugar em que se publica fora da `main`. */
export function registroLocal(url) {
  const { hostname } = new URL(url);
  return ["127.0.0.1", "localhost", "[::1]", "::1"].includes(hostname);
}

/**
 * O que o preparar grava para cada tarball da pasta: nome, versão, canal, hashes
 * e, em `dependencias_internas`, a versão de cada pacote daqui de que ele depende
 * (a CLI e o MCP dependem do SDK). Essa versão é a do tarball do SDK desta pasta, e
 * não o que a CLI e o MCP pedem: o `conferirArquivo` exige que eles peçam a faixa
 * `^` dela.
 */
export function pacotesDaPasta(pasta) {
  const lidos = PACOTES.map(({ chave, nome, dependeDe }) => {
    const arquivo = `${chave}.tgz`;
    const manifesto = manifestoDo(path.join(pasta, arquivo));
    if (manifesto.name !== nome) throw new Error(`${arquivo} é ${manifesto.name}, e não ${nome}`);
    return { nome, versao: manifesto.version, arquivo, dependeDe };
  });
  const versaoNaPasta = Object.fromEntries(lidos.map((p) => [p.nome, p.versao]));
  return lidos.map(({ nome, versao, arquivo, dependeDe }) => ({
    nome,
    versao,
    canal: canalDa(versao),
    arquivo,
    ...hashes(readFileSync(path.join(pasta, arquivo))),
    dependencias_internas: Object.fromEntries(dependeDe.map((dep) => [dep, versaoNaPasta[dep]])),
  }));
}

export function lerRegistro(pasta) {
  const arquivo = path.join(pasta, REGISTRO);
  if (!existsSync(arquivo)) throw new Error(`${arquivo} não existe: rode o preparar antes`);
  return JSON.parse(readFileSync(arquivo, "utf8"));
}

export function gravarRegistro(pasta, registro) {
  writeFileSync(path.join(pasta, REGISTRO), `${JSON.stringify(registro, null, 2)}\n`);
}

/**
 * Os changesets que o `pnpm changeset version` ainda não consumiu. Fora do modo
 * pre, todo `.changeset/*.md` além do README. No modo pre, o que não está no
 * pre.json; o pre.json em saída (o `pre exit` sem o `version`) também conta.
 */
export function changesetsPendentes(raiz) {
  const pasta = path.join(raiz, ".changeset");
  if (!existsSync(pasta)) return [];
  const arquivos = readdirSync(pasta).filter((nome) => nome.endsWith(".md") && nome !== "README.md").sort();
  if (!existsSync(path.join(pasta, "pre.json"))) return arquivos;
  const { mode, changesets = [] } = JSON.parse(readFileSync(path.join(pasta, "pre.json"), "utf8"));
  const pendentes = arquivos.filter((nome) => !changesets.includes(nome.slice(0, -".md".length)));
  return mode === "pre" ? pendentes : ["pre.json (pre exit sem o changeset version)", ...pendentes];
}

/**
 * O tarball é o que o preparar validou: mesmo sha512, mesmo nome e versão, a faixa
 * `^` da versão de cada pacote daqui de que ele depende, e o que mais o
 * verify-package confere.
 */
export function conferirArquivo(pasta, pacote) {
  const arquivo = path.join(pasta, pacote.arquivo);
  const { integrity } = hashes(readFileSync(arquivo));
  if (integrity !== pacote.integrity) {
    throw new Error(`${pacote.arquivo} mudou depois de validado (${pacote.nome}@${pacote.versao}): rode o preparar de novo`);
  }
  try {
    verifyTarball(arquivo, { name: pacote.nome, version: pacote.versao, internalDependencies: pacote.dependencias_internas });
  } catch (erro) {
    throw new Error(`${pacote.arquivo} (${pacote.nome}@${pacote.versao}) recusado: ${erro.message}`);
  }
  if (canalDa(pacote.versao) !== pacote.canal) {
    throw new Error(`${pacote.nome}@${pacote.versao} vai para a dist-tag ${canalDa(pacote.versao)}, e não ${pacote.canal}`);
  }
  return arquivo;
}

/** O commit e a árvore de agora são os do preparar; fora da `main`, só registro local. */
export function conferirGit(git, registro, url) {
  if (git(["status", "--porcelain"]) !== "") throw new Error("a árvore tem alterações: publique de um checkout limpo");
  const commit = git(["rev-parse", "HEAD"]);
  if (commit !== registro.commit) {
    throw new Error(`o checkout está em ${commit}, e a pasta foi preparada em ${registro.commit}: rode o preparar de novo`);
  }
  if (registroLocal(url)) return;
  const branch = git(["branch", "--show-current"]);
  if (registro.branch !== "main" || branch !== "main") {
    throw new Error(`fora da main (${branch || registro.branch || "sem branch"}), só se publica num registro da própria máquina`);
  }
}

/**
 * Espera `nome@versao` aparecer no registro, com a janela de processamento do
 * npm, e devolve o `dist.integrity` dele.
 */
export async function esperarNoRegistro(deps, nome, versao) {
  const inicio = deps.agora();
  for (;;) {
    const lido = deps.npm.ver(`${nome}@${versao}`, "dist.integrity");
    if (lido.existe) return lido.valor;
    if (deps.agora() - inicio >= deps.espera.limiteMs) {
      throw new Error(
        `${nome}@${versao} não apareceu no registro em ${deps.espera.limiteMs / 60_000} min. Isso não quer dizer que a ` +
          `publicação falhou: o npm pode levar mais tempo. Confira com \`npm view ${nome}@${versao} version\` e, só ` +
          "depois que ele responder, rode o publicar de novo (ele pula o que já está igual). Publicar de novo antes " +
          'disso falha com 409 "Cannot publish over previously staged version".',
      );
    }
    deps.log(`  ${nome}@${versao} ainda não aparece no registro; nova consulta em ${deps.espera.intervaloMs / 1000} s`);
    await deps.esperar(deps.espera.intervaloMs);
  }
}

/** Cada pacote daqui de que este depende já está no registro, com o conteúdo validado. */
async function conferirDependencias(deps, registro, pacote) {
  for (const [nome, versao] of Object.entries(pacote.dependencias_internas)) {
    const validado = registro.pacotes.find((p) => p.nome === nome && p.versao === versao);
    const integrity = await esperarNoRegistro(deps, nome, versao);
    if (validado && integrity !== validado.integrity) {
      throw new Error(`${nome}@${versao} está no registro com outro conteúdo; ${pacote.nome} depende do validado`);
    }
  }
}

/**
 * O que impede `pacote` de seguir, pelo que o registro tem agora (`existente`,
 * a leitura de `nome@versao`; `tags`, as dist-tags do pacote; `temEstavel`, se
 * ele já tem versão estável no registro). Vazio se pode.
 */
export function problemasNoRegistro(pacote, existente, tags, temEstavel = true) {
  if (!existente.existe) return problemasDeOrdem(pacote, tags);
  if (existente.valor !== pacote.integrity) {
    return [
      `${pacote.nome}@${pacote.versao} já está no registro com outros bytes (${existente.valor}), e versão publicada ` +
        `não muda. O pacote mudou desde essa publicação (README, CHANGELOG, LICENSE, manifesto ou compilado) sem ` +
        `versão nova: acrescente um changeset de ${pacote.nome}, faça o PR de versão e prepare de novo`,
    ];
  }
  return problemasDeTag(pacote, tags, temEstavel);
}

/** A versão nova não puxa para trás a `latest` nem, num rc, a `next`. */
function problemasDeOrdem(pacote, tags) {
  const rotulo = `${pacote.nome}@${pacote.versao}`;
  const problemas = [];
  if (tags.latest && compararVersoes(pacote.versao, tags.latest) < 0) {
    const motivo = pacote.canal === "latest" ? "a latest não volta para trás" : "a candidata é de uma versão que já saiu";
    problemas.push(`${rotulo} é menor que a latest do registro (${tags.latest}): ${motivo}`);
  }
  if (pacote.canal === "next" && tags.next && compararVersoes(pacote.versao, tags.next) < 0) {
    problemas.push(`${rotulo} é menor que a next do registro (${tags.next}): a next não volta para trás`);
  }
  return problemas;
}

/**
 * A versão que já estava no registro tem a dist-tag do canal, e um rc não está
 * na `latest`. A exceção é o pacote sem versão estável: o registro põe a
 * `latest` na primeira versão, mesmo com `--tag next`, e o `conferirTags` aceita.
 */
function problemasDeTag(pacote, tags, temEstavel) {
  const rotulo = `${pacote.nome}@${pacote.versao}`;
  const conferir = `Confira com \`npm view ${pacote.nome} dist-tags\` (docs/publicacao.md, Recuperação)`;
  if (tags[pacote.canal] !== pacote.versao) {
    return [`${rotulo} já está no registro, mas a dist-tag ${pacote.canal} aponta para ${tags[pacote.canal] ?? "nada"}. ${conferir}`];
  }
  if (pacote.canal !== "latest" && tags.latest === pacote.versao && temEstavel) {
    return [`${rotulo} é candidata, mas a dist-tag latest aponta para ela. ${conferir}`];
  }
  return [];
}

/** O que o registro tem de `pacote` agora: a versão, as dist-tags e os `problemasNoRegistro`. */
function lerNoRegistro(deps, pacote) {
  const existente = deps.npm.ver(`${pacote.nome}@${pacote.versao}`, "dist.integrity");
  const tags = deps.npm.tags(pacote.nome);
  // Só o rc que já está na `latest` precisa da lista de versões do pacote.
  const rcNaLatest = existente.existe && pacote.canal !== "latest" && tags.latest === pacote.versao;
  const temEstavel = rcNaLatest && deps.npm.versoes(pacote.nome).some(estavel);
  return { existente, tags, problemas: problemasNoRegistro(pacote, existente, tags, temEstavel) };
}

/**
 * Os três pacotes contra o registro, numa passada só, antes da confirmação: um
 * problema em qualquer um deles para a publicação antes do primeiro `npm publish`.
 */
function conferirNoRegistro(deps, registro) {
  const lidos = registro.pacotes.map((pacote) => lerNoRegistro(deps, pacote));
  const problemas = lidos.flatMap((lido) => lido.problemas);
  if (problemas.length > 0) throw new Error(`nada foi publicado:\n  - ${problemas.join("\n  - ")}`);
  return lidos.map((lido) => lido.existente.existe);
}

/**
 * Publica um pacote, ou o pula se ele já está no registro igual ao validado.
 * Devolve o que vai para o publicacao.json.
 */
async function publicarPacote(deps, registro, pasta, pacote) {
  const rotulo = `${pacote.nome}@${pacote.versao}`;
  const { existente, tags: antes, problemas } = lerNoRegistro(deps, pacote);
  if (problemas.length > 0) throw new Error(problemas.join("\n"));
  if (existente.existe) {
    deps.log(`${rotulo} já está no registro igual ao validado, na dist-tag ${pacote.canal}: pulado`);
    return { situacao: "ja_estava", integrity_no_registro: existente.valor, dist_tags: antes };
  }
  await conferirDependencias(deps, registro, pacote);
  const arquivo = conferirArquivo(pasta, pacote);
  deps.log(`Publicando ${rotulo} na dist-tag ${pacote.canal}`);
  if (deps.npm.publicar(arquivo, pacote.canal) !== 0) {
    throw new Error(
      `o npm publish de ${rotulo} falhou. Não repita na hora: confira com \`npm view ${rotulo} version\`. Se a ` +
        "versão aparecer, ou depois de corrigir a causa (login, 2FA), rode o publicar de novo: ele pula o que já saiu",
    );
  }
  const integrity = await esperarNoRegistro(deps, pacote.nome, pacote.versao);
  if (integrity !== pacote.integrity) throw new Error(`${rotulo} chegou ao registro com outro conteúdo (${integrity})`);
  const depois = deps.npm.tags(pacote.nome);
  conferirTags(deps, pacote, antes, depois);
  return { situacao: "publicado", integrity_no_registro: integrity, dist_tags_antes: antes, dist_tags: depois };
}

/** A dist-tag do canal aponta para a versão; num rc, a `latest` não mudou. */
function conferirTags(deps, pacote, antes, depois) {
  const rotulo = `${pacote.nome}@${pacote.versao}`;
  if (depois[pacote.canal] !== pacote.versao) {
    throw new Error(`${rotulo} saiu, mas a dist-tag ${pacote.canal} aponta para ${depois[pacote.canal]}`);
  }
  // Sem `latest` antes, o registro põe a primeira versão nela: é o pacote novo, não o rc.
  if (pacote.canal !== "latest" && antes.latest !== undefined && depois.latest !== antes.latest) {
    throw new Error(`${rotulo} saiu na ${pacote.canal}, mas a latest mudou de ${antes.latest} para ${depois.latest}`);
  }
  if (pacote.canal === "latest" && depois.next && compararVersoes(depois.next, pacote.versao) < 0) {
    deps.log(
      `  aviso: a dist-tag next de ${pacote.nome} aponta para ${depois.next}, mais velha que a latest. ` +
        `Quem instala @next recebe a ${depois.next} (docs/publicacao.md, Recuperação)`,
    );
  }
}

/** O que vai sair e para onde, e a confirmação digitada quando o registro não é local. */
async function confirmar(deps, registro, url, jaEstao) {
  deps.log(`Registro: ${url}`);
  registro.pacotes.forEach((p, i) => {
    const pula = jaEstao[i] ? ": já está no registro igual, será pulado" : "";
    deps.log(`  ${p.nome}@${p.versao} na dist-tag ${p.canal} (${p.integrity})${pula}`);
  });
  if (registroLocal(url)) return;
  if (!(await deps.confirmar('Digite "publicar" para publicar esses pacotes nesse registro: '))) {
    throw new Error("publicação cancelada: nada foi publicado");
  }
}

/**
 * Abre uma rodada no publicacao.json. As rodadas anteriores desta pasta ficam:
 * a retomada acrescenta, não apaga.
 */
function abrirRodada(registro, url, usuario, agora) {
  const rodada = { usuario, iniciada_em: agora, pacotes: {} };
  const anterior = registro.publicacao;
  registro.publicacao = { registro: url, pacotes: anterior?.pacotes ?? {}, rodadas: [...(anterior?.rodadas ?? []), rodada] };
  return rodada;
}

/** Grava o resultado de um pacote; um `ja_estava` não apaga o que esta pasta publicou numa rodada anterior. */
function registrarPacote(publicacao, rodada, nome, resultado) {
  rodada.pacotes[nome] = resultado.situacao;
  const anterior = publicacao.pacotes[nome];
  const publicadoAntes = anterior?.situacao === "publicado" && anterior.versao === resultado.versao;
  if (!publicadoAntes || resultado.situacao !== "ja_estava") publicacao.pacotes[nome] = resultado;
}

/** O passo `publicar`, com as dependências por parâmetro (os testes usam um registro falso). */
export async function publicar(pasta, deps) {
  const registro = lerRegistro(pasta);
  const url = deps.npm.registro();
  conferirGit(deps.git, registro, url);
  if (registro.publicacao && registro.publicacao.registro !== url) {
    throw new Error(`esta pasta já publicou em ${registro.publicacao.registro}: para ${url}, rode o preparar numa pasta nova`);
  }
  for (const pacote of registro.pacotes) conferirArquivo(pasta, pacote);
  await confirmar(deps, registro, url, conferirNoRegistro(deps, registro));
  const usuario = deps.npm.quemSou(url);
  const rodada = abrirRodada(registro, url, usuario, new Date(deps.agora()).toISOString());
  for (const pacote of registro.pacotes) {
    const resultado = await publicarPacote(deps, registro, pasta, pacote);
    registrarPacote(registro.publicacao, rodada, pacote.nome, {
      versao: pacote.versao,
      ...resultado,
      usuario,
      em: new Date(deps.agora()).toISOString(),
    });
    gravarRegistro(pasta, registro);
  }
  return registro;
}

/**
 * A última trava antes do `npm publish`, nos argumentos que vão para o npm: a
 * dist-tag é a que a versão do próprio tarball pede, a `next` para a versão com
 * pré-versão (um `-`) e a `latest` para a estável. Ela não usa o `canalDa` nem a
 * `VERSAO`: se a regra do canal quebrar, o publicacao.json e o `conferirArquivo`
 * concordam com ela, e esta trava não.
 */
export function conferirTagDoPublish(arquivo, args) {
  const { name, version } = manifestoDo(arquivo);
  const posicao = args.indexOf("--tag");
  const tag = posicao < 0 ? undefined : args[posicao + 1];
  const pedida = version.includes("-") ? "next" : "latest";
  if (tag !== pedida) {
    throw new Error(`${name}@${version} iria para a dist-tag ${tag ?? "padrão"}, e a versão pede a ${pedida}: o npm publish não rodou`);
  }
}

/** O npm de verdade: lê e publica no registro do escopo `@botozap`, ou no padrão. */
export function npmReal(env = process.env) {
  const npm = (args, stdio = "pipe") => spawnSync("npm", args, { encoding: "utf8", env, stdio });
  const config = (chave) => npm(["config", "get", chave]).stdout?.trim();
  const ver = (spec, campo) => {
    const r = npm(["view", spec, campo, "--json"]);
    if (r.status === 0) return { existe: true, valor: r.stdout.trim() ? JSON.parse(r.stdout) : undefined };
    if (/"code":\s*"E404"/.test(`${r.stdout}${r.stderr}`)) return { existe: false };
    throw new Error(`npm view ${spec} falhou: ${(r.stderr || r.stdout).trim().split("\n")[0]}`);
  };
  return {
    registro: () => {
      const escopo = config("@botozap:registry");
      return escopo && escopo !== "undefined" ? escopo : config("registry");
    },
    quemSou: (url) => {
      const r = npm(["whoami", "--registry", url]);
      if (r.status !== 0) throw new Error(`sem login em ${url}: rode \`npm login --registry ${url}\` antes`);
      return r.stdout.trim();
    },
    ver,
    tags: (nome) => {
      const lido = ver(nome, "dist-tags");
      return lido.existe ? lido.valor ?? {} : {};
    },
    versoes: (nome) => {
      const lido = ver(nome, "versions");
      return lido.existe ? [lido.valor ?? []].flat() : [];
    },
    publicar: (arquivo, canal) => {
      const args = ["publish", arquivo, "--tag", canal, "--access", "public"];
      conferirTagDoPublish(arquivo, args);
      return npm(args, "inherit").status;
    },
  };
}

/** A confirmação digitada, só num terminal: sem terminal, nada sai para um registro que não é local. */
async function confirmarNoTerminal(pergunta) {
  if (!process.stdin.isTTY) return false;
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await terminal.question(pergunta)).trim() === "publicar";
  } finally {
    terminal.close();
  }
}

const gitReal = (args) => execFileSync("git", args, { cwd: RAIZ, encoding: "utf8" }).trim();

function rodarReal(comando, args, cwd) {
  const r = spawnSync(comando, args, { cwd, stdio: "inherit" });
  if (r.status !== 0) throw new Error(`${comando} ${args.join(" ")} saiu com ${r.status ?? r.signal}`);
}

function versaoDe(comando, args) {
  return spawnSync(comando, args, { encoding: "utf8" }).stdout?.trim() ?? "";
}

/**
 * O passo `preparar`: apaga o `dist` dos três, constrói, empacota uma vez, roda
 * os dois gates nos mesmos arquivos e grava o publicacao.json com os hashes que o
 * publicar vai exigir. O `dist` não está no git: um arquivo que sobrou de outro
 * build iria para o tarball sem aparecer no `git status`.
 */
export function preparar(saida, { raiz = RAIZ, git = gitReal, rodar = rodarReal } = {}) {
  if (git(["status", "--porcelain"]) !== "") throw new Error("a árvore tem alterações: prepare de um checkout limpo");
  const pendentes = changesetsPendentes(raiz);
  if (pendentes.length > 0) {
    throw new Error(
      `changesets pendentes (${pendentes.join(", ")}): faça antes o PR chore(release) com o \`pnpm changeset version\` ` +
        "e prepare do commit dele (docs/publicacao.md, passo 0)",
    );
  }
  const commit = git(["rev-parse", "HEAD"]);
  const pasta = path.resolve(saida ?? path.join(tmpdir(), `botozap-publicacao-${commit.slice(0, 12)}`));
  if (existsSync(pasta) && readdirSync(pasta).length > 0) throw new Error(`${pasta} já tem arquivos: use outra --saida`);
  mkdirSync(pasta, { recursive: true });
  for (const { chave } of PACOTES) rmSync(path.join(raiz, "packages", chave, "dist"), { recursive: true, force: true });
  rodar("pnpm", ["build"], raiz);
  for (const { chave } of PACOTES) rodar("pnpm", ["pack", "--out", path.join(pasta, `${chave}.tgz`)], path.join(raiz, "packages", chave));
  const pacotes = pacotesDaPasta(pasta);
  rodar("bash", ["scripts/release-gate-tarballs.sh", "--tarballs", pasta], raiz);
  rodar("bash", ["scripts/consumidores-sdk.sh", "--tarball", path.join(pasta, "sdk.tgz")], raiz);
  for (const pacote of pacotes) conferirArquivo(pasta, pacote);
  if (git(["status", "--porcelain"]) !== "") throw new Error("os gates deixaram alterações na árvore");
  const registro = {
    commit,
    branch: git(["branch", "--show-current"]),
    preparado_em: new Date().toISOString(),
    ferramentas: { node: process.version, pnpm: versaoDe("pnpm", ["--version"]), npm: versaoDe("npm", ["--version"]) },
    pacotes,
  };
  gravarRegistro(pasta, registro);
  return { pasta, registro };
}

/** O passo `verificar`: o gate:tarballs em modo registro, sem overrides, nas versões publicadas. */
export function verificar(pasta) {
  const registro = lerRegistro(pasta);
  const publicados = registro.publicacao?.pacotes ?? {};
  const faltam = registro.pacotes.filter((p) => !publicados[p.nome]).map((p) => `${p.nome}@${p.versao}`);
  if (faltam.length > 0) throw new Error(`ainda não publicados por esta pasta: ${faltam.join(", ")}`);
  rodarReal("bash", ["scripts/release-gate-tarballs.sh", "--registro", pasta], RAIZ);
  registro.verificacao = { em: new Date().toISOString(), registro: registro.publicacao.registro, resultado: "ok" };
  gravarRegistro(pasta, registro);
  return registro;
}

/** A linha `resolution: {integrity: ...}` de `nome@versao` no pnpm-lock.yaml do consumidor. */
export function integridadeNoLockfile(lockfile, nome, versao) {
  const chave = `'${nome}@${versao}':`;
  const inicio = lockfile.indexOf(`\n  ${chave}\n`);
  if (inicio < 0) return undefined;
  return /resolution: \{integrity: ([^,}\s]+)/.exec(lockfile.slice(inicio, lockfile.indexOf("\n\n", inicio)))?.[1];
}

/**
 * `versao` está na faixa `^piso` do npm. O primeiro número do piso diferente de
 * zero não muda: `^1.2.3` vai até antes da 2.0.0, e `^0.32.0` até antes da 0.33.0.
 * Uma pré-versão só entra se o piso for pré-versão do mesmo X.Y.Z.
 */
export function naFaixa(versao, piso) {
  const [v, p] = [VERSAO.exec(versao), VERSAO.exec(piso)];
  if (!v || !p) throw new Error(`versão fora do formato: ${v ? piso : versao}`);
  if (compararVersoes(versao, piso) < 0) return false;
  const mesmoXYZ = [1, 2, 3].every((i) => v[i] === p[i]);
  if (v[4] !== undefined && (p[4] === undefined || !mesmoXYZ)) return false;
  const fixos = [1, 2, 3].find((i) => p[i] !== "0") ?? 3;
  return [1, 2, 3].slice(0, fixos).every((i) => v[i] === p[i]);
}

/**
 * Chamado pelo gate:tarballs em modo registro, depois do `pnpm add`: o
 * consumidor não tem override e instalou os bytes validados de cada pacote. A
 * CLI e o MCP resolvem, do registro, um SDK da faixa que pedem: o publicado
 * junto ou um mais novo da mesma faixa. Devolve o SDK que cada um resolveu.
 */
export function conferirInstalacao(consumidor, registro) {
  const manifesto = readFileSync(path.join(consumidor, "package.json"), "utf8");
  const workspace = existsSync(path.join(consumidor, "pnpm-workspace.yaml"))
    ? readFileSync(path.join(consumidor, "pnpm-workspace.yaml"), "utf8")
    : "";
  if (/overrides|resolutions/.test(manifesto + workspace)) throw new Error("o consumidor do registro tem override");
  const lockfile = readFileSync(path.join(consumidor, "pnpm-lock.yaml"), "utf8");
  const falhas = [];
  const resolvidos = [];
  for (const pacote of registro.pacotes) {
    const instalado = integridadeNoLockfile(lockfile, pacote.nome, pacote.versao);
    if (instalado !== pacote.integrity) falhas.push(`${pacote.nome}@${pacote.versao}: instalou ${instalado ?? "nada"}, e não o validado`);
    resolvidos.push(...conferirInternas(pacote, realpathSync(path.join(consumidor, "node_modules", pacote.nome)), lockfile, falhas));
  }
  if (falhas.length > 0) throw new Error(`o consumidor do registro não instalou o que foi validado:\n  - ${falhas.join("\n  - ")}`);
  return resolvidos;
}

/** Cada pacote daqui que `pacote`, instalado em `pasta`, resolve: na faixa que ele pede e vindo do registro. */
function conferirInternas(pacote, pasta, lockfile, falhas) {
  return Object.entries(pacote.dependencias_internas).map(([nome, versao]) => {
    const resolvida = JSON.parse(readFileSync(resolverDe(pasta, nome), "utf8")).version;
    const rotulo = `${pacote.nome} resolveu ${nome}@${resolvida}`;
    if (!naFaixa(resolvida, versao)) falhas.push(`${rotulo}, fora da faixa ^${versao} que ele pede`);
    else if (!integridadeNoLockfile(lockfile, nome, resolvida)) falhas.push(`${rotulo}, que não veio do registro`);
    return rotulo;
  });
}

/** O `package.json` de `nome` como o pacote em `pasta` o resolve (as dependências dele, no pnpm). */
function resolverDe(pasta, nome) {
  for (let atual = pasta; ; atual = path.dirname(atual)) {
    const candidato = path.join(atual, "node_modules", nome, "package.json");
    if (existsSync(candidato)) return candidato;
    if (path.dirname(atual) === atual) throw new Error(`${nome} não resolve a partir de ${pasta}`);
  }
}

async function main(passo, args) {
  if (passo === "preparar" && (args.length === 0 || (args.length === 2 && args[0] === "--saida"))) {
    const { pasta, registro } = preparar(args[1]);
    for (const p of registro.pacotes) console.log(`${p.nome}@${p.versao} (${p.canal}): ${p.integrity}`);
    return console.log(`\nPreparado em ${registro.commit}. Próximo passo:\n  pnpm release:publicar ${pasta}`);
  }
  if (passo === "publicar" && args.length === 1) {
    const deps = {
      npm: npmReal(),
      git: gitReal,
      confirmar: confirmarNoTerminal,
      esperar: (ms) => new Promise((ok) => setTimeout(ok, ms)),
      agora: Date.now,
      espera: ESPERA,
      log: console.log,
    };
    await publicar(path.resolve(args[0]), deps);
    return console.log(`\nPublicado. Próximo passo:\n  pnpm release:verificar ${path.resolve(args[0])}`);
  }
  if (passo === "verificar" && args.length === 1) {
    verificar(path.resolve(args[0]));
    // Marca do ensaio: o scripts/ensaio-publicacao.sh conta as linhas com "Verificado no registro." para
    // saber que o verificar chegou ao fim. Quem mudar a frase muda também a linha dela no MARCAS de lá.
    return console.log(`\nVerificado no registro. O registro desta publicação está em ${path.join(path.resolve(args[0]), REGISTRO)}`);
  }
  if (passo === "conferir-instalacao" && args.length === 2) {
    const registro = lerRegistro(path.resolve(args[1]));
    const resolvidos = conferirInstalacao(path.resolve(args[0]), registro);
    // Marca do ensaio: o scripts/ensaio-publicacao.sh conta as linhas com "O consumidor do registro instalou
    // os bytes validados". Sem ela, o passo que passou e o que não rodou deixavam o mesmo log.
    // Quem mudar a frase muda também a linha dela no MARCAS de lá.
    const pacotes = registro.pacotes.map((p) => `${p.nome}@${p.versao}`).join(", ");
    return console.log(
      `O consumidor do registro instalou os bytes validados (${pacotes}), e a CLI e o MCP resolvem do registro um SDK ` +
        `da faixa que pedem (${resolvidos.join("; ")})`,
    );
  }
  console.error("uso: node scripts/publicar.mjs preparar [--saida <pasta>] | publicar <pasta> | verificar <pasta>");
  process.exitCode = 2;
}

if (ehPrincipal(import.meta.url)) {
  try {
    await main(process.argv[2], process.argv.slice(3));
  } catch (erro) {
    console.error(`\n${erro.message}`);
    process.exitCode = 1;
  }
}
