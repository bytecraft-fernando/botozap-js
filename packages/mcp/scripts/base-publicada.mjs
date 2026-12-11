// Captura a base do MCP publicado em tests/fixtures/mcp-publicado.json: o
// `tools/list` de cada perfil do catálogo, em memória, a partir do tarball do npm.
//
//   node packages/mcp/scripts/base-publicada.mjs           # a dist-tag latest
//   node packages/mcp/scripts/base-publicada.mjs 1.0.0     # uma versão exata
//
// Só baixa e lê: nada é publicado. O tarball é conferido contra a integridade
// do registry antes de instalar. O SDK oficial do MCP e o zod-to-json-schema, que
// geram o JSON Schema das ferramentas, ficam nas versões do lockfile deste
// repositório (por `overrides`): a comparação com o código de hoje mede as nossas
// mudanças, e não as do serializador.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  contratoDiferenteEntrePerfis,
  escoposERotas,
  listarPorPerfil,
  perfisDoCatalogo,
} from "./catalogo-por-perfil.mjs";

const PACOTE = "@botozap/mcp";
const MCP = fileURLToPath(new URL("..", import.meta.url));
const DESTINO = join(MCP, "tests/fixtures/mcp-publicado.json");

function npm(args, cwd) {
  return execFileSync("npm", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
}

/** Um arquivo que cada dependência exporta, para achar onde ela está instalada. */
const ENTRADA = {
  "@botozap/sdk": "@botozap/sdk",
  "@modelcontextprotocol/sdk": "@modelcontextprotocol/sdk/types.js",
  zod: "zod",
  "zod-to-json-schema": "zod-to-json-schema",
};

/** Versão de um pacote instalado, achada subindo das pastas do arquivo de entrada dele. */
function versaoPelaEntrada(require, nome) {
  let pasta = dirname(require.resolve(ENTRADA[nome]));
  while (pasta !== dirname(pasta)) {
    const manifesto = join(pasta, "package.json");
    if (existsSync(manifesto)) {
      const conteudo = JSON.parse(readFileSync(manifesto, "utf8"));
      if (conteudo.name === nome) return conteudo.version;
    }
    pasta = dirname(pasta);
  }
  throw new Error(`não achei o package.json de ${nome}`);
}

/**
 * Versão instalada de uma dependência, procurada a partir de `raiz`. O
 * zod-to-json-schema é dependência do SDK oficial do MCP, então é procurado a partir dele.
 */
function versaoInstalada(raiz, dependencia) {
  const require = createRequire(join(raiz, "package.json"));
  if (dependencia !== "zod-to-json-schema") return versaoPelaEntrada(require, dependencia);
  return versaoPelaEntrada(createRequire(require.resolve(ENTRADA["@modelcontextprotocol/sdk"])), dependencia);
}

async function baixarTarball(versao, pasta) {
  const dist = JSON.parse(npm(["view", `${PACOTE}@${versao}`, "dist", "--json"]));
  const resposta = await fetch(dist.tarball);
  if (!resposta.ok) throw new Error(`download do tarball: HTTP ${resposta.status}`);
  const bytes = Buffer.from(await resposta.arrayBuffer());
  const integridade = `sha512-${createHash("sha512").update(bytes).digest("base64")}`;
  if (integridade !== dist.integrity) {
    throw new Error(`o tarball baixado não confere com a integridade do registry (${dist.integrity})`);
  }
  const arquivo = join(pasta, "pacote.tgz");
  writeFileSync(arquivo, bytes);
  return {
    arquivo,
    tarball: dist.tarball,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    integrity: dist.integrity,
  };
}

/** Instala o tarball num projeto vazio, com o serializador de schemas do lockfile. */
function instalar(arquivo, pasta, fixadas) {
  const consumidor = join(pasta, "consumidor");
  mkdirSync(consumidor);
  writeFileSync(
    join(consumidor, "package.json"),
    JSON.stringify({ private: true, dependencies: { [PACOTE]: `file:${arquivo}` }, overrides: fixadas }, null, 2),
  );
  npm(["install", "--ignore-scripts", "--no-audit", "--no-fund", "--omit=dev"], consumidor);
  return join(consumidor, "node_modules", PACOTE);
}

async function carregar(raiz) {
  const importar = (caminho) => import(pathToFileURL(join(raiz, caminho)).href);
  const require = createRequire(join(raiz, "package.json"));
  const versaoDe = (dependencia) => versaoInstalada(raiz, dependencia);
  return {
    manifesto: JSON.parse(readFileSync(join(raiz, "package.json"), "utf8")),
    buildServer: (await importar("dist/server.js")).buildServer,
    politicas: await importar("dist/permissions.js"),
    Client: require("@modelcontextprotocol/sdk/client/index.js").Client,
    InMemoryTransport: require("@modelcontextprotocol/sdk/inMemory.js").InMemoryTransport,
    versoes: {
      sdkVersion: versaoDe("@botozap/sdk"),
      mcpSdkVersion: versaoDe("@modelcontextprotocol/sdk"),
      zodVersion: versaoDe("zod"),
      zodToJsonSchemaVersion: versaoDe("zod-to-json-schema"),
    },
  };
}

/** Cada ferramenta do catálogo mais largo, com os perfis em que aparece e o contrato dela. */
function montarFerramentas(catalogos) {
  const nomes = Object.fromEntries(
    Object.entries(catalogos).map(([perfil, tools]) => [perfil, new Set(tools.map((tool) => tool.name))]),
  );
  const largo = catalogos.completo_com_telas;
  for (const [perfil, conjunto] of Object.entries(nomes)) {
    const fora = [...conjunto].filter((nome) => !nomes.completo_com_telas.has(nome));
    if (fora.length) throw new Error(`o perfil ${perfil} tem ferramentas fora do catálogo completo com telas: ${fora}`);
  }
  const diferentes = contratoDiferenteEntrePerfis(catalogos);
  if (diferentes.length) throw new Error(`schema ou dica muda entre os perfis do contrato: ${diferentes.join(", ")}`);
  return largo
    .map((tool) => ({
      name: tool.name,
      perfis: Object.keys(nomes).filter((perfil) => nomes[perfil].has(tool.name)),
      inputSchema: tool.inputSchema,
      outputSchema: tool.outputSchema,
      annotations: tool.annotations,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** O cabeçalho indentado e uma ferramenta por linha: a diferença ao gerar de novo sai por ferramenta. */
function serializar(base) {
  const { tools, ...cabecalho } = base;
  const topo = JSON.stringify(cabecalho, null, 2).replace(/\n}$/, "");
  return `${topo},\n  "tools": [\n${tools.map((tool) => `    ${JSON.stringify(tool)}`).join(",\n")}\n  ]\n}\n`;
}

const versao = process.argv[2] ?? npm(["view", `${PACOTE}@latest`, "version"]).trim();
const pasta = mkdtempSync(join(tmpdir(), "botozap-mcp-publicado-"));
try {
  const fixadas = {
    "@modelcontextprotocol/sdk": versaoInstalada(MCP, "@modelcontextprotocol/sdk"),
    "zod-to-json-schema": versaoInstalada(MCP, "zod-to-json-schema"),
  };
  const tarball = await baixarTarball(versao, pasta);
  const pacote = await carregar(instalar(tarball.arquivo, pasta, fixadas));
  if (pacote.manifesto.version !== versao) throw new Error(`o tarball traz a versão ${pacote.manifesto.version}`);
  const perfis = perfisDoCatalogo(escoposERotas(pacote.politicas));
  const catalogos = await listarPorPerfil(pacote, perfis);
  const base = {
    provenance: {
      package: PACOTE,
      version: versao,
      tarball: tarball.tarball,
      sha256: tarball.sha256,
      integrity: tarball.integrity,
      ...pacote.versoes,
      collection:
        "dist/server.js do tarball publicado; tools/list por InMemoryTransport em cada perfil; " +
        "SDK oficial do MCP e zod-to-json-schema nas versões do lockfile; a API falsa recusa toda chamada",
      apiCalls: 0,
      regenerar: "node packages/mcp/scripts/base-publicada.mjs [versão]",
    },
    perfis,
    tools: montarFerramentas(catalogos),
  };
  writeFileSync(DESTINO, serializar(base));
  const contagem = Object.entries(catalogos).map(([perfil, tools]) => `${perfil} ${tools.length}`).join(", ");
  process.stdout.write(`${PACOTE}@${versao} (sha256 ${tarball.sha256}): ${contagem}\n`);
} finally {
  rmSync(pasta, { recursive: true, force: true });
}
