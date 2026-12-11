// Os perfis do catálogo que a base do MCP publicado guarda, e a coleta do
// `tools/list` de cada um em memória, sem chamar a API. O script
// `base-publicada.mjs` usa este módulo com o `dist` do pacote publicado; o teste
// `release-compatibility.test.ts`, com o `src` de hoje. Os dois montam cada perfil
// do mesmo jeito.

const CONTA = "00000000-0000-4000-8000-000000000001";
/** Cliente OAuth do perfil `assistant`, mapeado por `BOTOZAP_MCP_OAUTH_CLIENT_PROFILES`. */
const CLIENTE_OAUTH = "00000000-0000-4000-8000-0000000000aa";
const PERFIL_ASSISTANT = { BOTOZAP_MCP_OAUTH_CLIENT_PROFILES: `${CLIENTE_OAUTH}:assistant` };
/**
 * Variáveis do MCP remoto que mudam o catálogo (perfil por cliente OAuth, telas
 * só para algumas Contas, domínio das telas). A coleta apaga as três e aplica só
 * o `env` do perfil: o shell de quem roda não muda a base.
 */
export const AMBIENTE_DO_CATALOGO = [
  "BOTOZAP_MCP_OAUTH_CLIENT_PROFILES",
  "BOTOZAP_MCP_UI_ACCOUNTS",
  "BOTOZAP_MCP_UI_DOMAIN",
];
/** Capacidade que o app cliente anuncia para receber as telas (MCP Apps). */
const CAPACIDADE_TELAS = {
  extensions: { "io.modelcontextprotocol/ui": { mimeTypes: ["text/html;profile=mcp-app"] } },
};

/** Todos os escopos e rotas que as políticas do pacote pedem (as ferramentas e o resource de Eventos). */
export function escoposERotas(politicas) {
  const lista = [...Object.values(politicas.MCP_TOOL_POLICIES), politicas.EVENT_RESOURCE_POLICY];
  return {
    escopos: [...new Set(lista.flatMap((politica) => politica.requiredScopes))].sort(),
    rotas: [...new Set(lista.flatMap((politica) => politica.requiredRoutes ?? []))].sort(),
  };
}

/**
 * Os seis catálogos: chave de produção, chave sandbox e sessão OAuth do perfil
 * `assistant`, cada um sem e com as telas negociadas. Todos com todos os escopos.
 */
export function perfisDoCatalogo({ escopos, rotas }) {
  const live = { account_id: CONTA, environment: "live", scopes: escopos };
  const sandbox = { ...live, environment: "sandbox" };
  const oauth = {
    ...live,
    auth_type: "oauth",
    client_id: CLIENTE_OAUTH,
    user_id: "base-publicada",
    grant_id: "base-publicada",
    allowed_routes: rotas,
  };
  return {
    completo: { identidade: live, telas: false },
    completo_com_telas: { identidade: live, telas: true },
    sandbox: { identidade: sandbox, telas: false },
    sandbox_com_telas: { identidade: sandbox, telas: true },
    assistant: { identidade: oauth, telas: false, env: PERFIL_ASSISTANT },
    assistant_com_telas: { identidade: oauth, telas: true, env: PERFIL_ASSISTANT },
  };
}

/**
 * O `tools/list` de um perfil, com o ambiente que muda o catálogo limpo e
 * restaurado no fim. `mcp` traz `buildServer` do pacote medido e o
 * `Client` e o `InMemoryTransport` do SDK oficial do MCP. A API falsa recusa
 * toda chamada, e a coleta falha se houver alguma: o catálogo não pode depender
 * dela.
 */
export async function listarFerramentas(mcp, perfil) {
  const env = perfil.env ?? {};
  const nomes = [...new Set([...AMBIENTE_DO_CATALOGO, ...Object.keys(env)])];
  const antes = Object.fromEntries(nomes.map((nome) => [nome, process.env[nome]]));
  let chamadas = 0;
  for (const nome of AMBIENTE_DO_CATALOGO) delete process.env[nome];
  Object.assign(process.env, env);
  try {
    const server = await mcp.buildServer(
      {
        apiKey: `bz_${perfil.identidade.environment}_base_publicada`,
        uiEnabled: perfil.telas,
        fetch: async () => {
          chamadas += 1;
          throw new Error("a coleta do catálogo não chama a API");
        },
      },
      perfil.identidade,
    );
    const client = new mcp.Client(
      { name: "base-publicada", version: "1" },
      { capabilities: perfil.telas ? CAPACIDADE_TELAS : {} },
    );
    const [lado, outroLado] = mcp.InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(outroLado), client.connect(lado)]);
    try {
      const { tools } = await client.listTools();
      if (chamadas > 0) throw new Error(`a coleta do catálogo chamou a API ${chamadas} vez(es)`);
      return tools;
    } finally {
      await client.close();
      await server.close();
    }
  } finally {
    for (const [nome, valor] of Object.entries(antes)) {
      if (valor === undefined) delete process.env[nome];
      else process.env[nome] = valor;
    }
  }
}

/** O catálogo de cada perfil, na ordem em que os perfis foram definidos. */
export async function listarPorPerfil(mcp, perfis) {
  const catalogos = {};
  for (const [nome, perfil] of Object.entries(perfis)) catalogos[nome] = await listarFerramentas(mcp, perfil);
  return catalogos;
}

/** Os perfis do contrato do pacote; o `assistant` tem schemas revisados à parte e fica fora. */
const PERFIS_DO_CONTRATO = ["completo", "completo_com_telas", "sandbox", "sandbox_com_telas"];

/**
 * As ferramentas cujo `inputSchema`, `outputSchema` ou dicas mudam entre os
 * perfis do contrato. A base guarda um contrato por ferramenta, o do catálogo
 * completo com telas: um estreitamento só na sandbox escaparia da comparação.
 */
export function contratoDiferenteEntrePerfis(catalogos) {
  const contrato = (tool) =>
    JSON.stringify({ inputSchema: tool.inputSchema, outputSchema: tool.outputSchema, annotations: tool.annotations });
  const referencia = new Map(catalogos.completo_com_telas.map((tool) => [tool.name, contrato(tool)]));
  return PERFIS_DO_CONTRATO.flatMap((perfil) =>
    catalogos[perfil]
      .filter((tool) => contrato(tool) !== referencia.get(tool.name))
      .map((tool) => `${tool.name} em ${perfil}`),
  );
}
