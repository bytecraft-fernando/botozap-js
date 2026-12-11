/**
 * A API local e o registro do protocolo da matriz de apps MCP (botozap#423, fase
 * 5). O MCP stdio de verdade (o `dist/index.js`) sobe atrás do
 * `scripts/registro-stdio.mjs`, contra o `scripts/api-local.mjs`, os dois como
 * processos, do jeito que um app os sobe. O cliente oficial do MCP faz o papel
 * do app: é o cliente de referência da matriz. Todo processo carrega a guarda de
 * rede do cliente da CLI, que barra e anota qualquer conexão para fora da máquina.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { getDefaultEnvironment, StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { LATEST_PROTOCOL_VERSION, ResourceUpdatedNotificationSchema } from "@modelcontextprotocol/sdk/types.js";
import { configuracoesDosApps, paginaDeEventos } from "../scripts/api-local.mjs";
import { leitorDeLinhas, linhasDoRegistro } from "../scripts/registro-stdio.mjs";
import { withTimeout } from "./helpers/async.js";
import { validadorSobDemanda } from "./helpers/validador-sob-demanda.js";

const SCRIPTS = fileURLToPath(new URL("../scripts/", import.meta.url));
const SERVER_ENTRY = fileURLToPath(new URL("../dist/index.js", import.meta.url));
const GUARDA = fileURLToPath(new URL("../../../scripts/cliente-cli-rede.cjs", import.meta.url));
const EVENTS_URI = "botozap://events?after=0&limit=100";
const MARCADOR = "marcador-do-argumento-3f9c";
const CHAVES_DO_REGISTRO = new Set(["de", "metodo", "resposta", "protocolo", "capacidades"]);

let pasta: string;
let api: { url: string; evento: string; processo: ChildProcess };

/** O ambiente de todo processo da rodada: a guarda de rede e o arquivo em que ela anota. */
function ambienteComGuarda(): Record<string, string> {
  return {
    ...getDefaultEnvironment(),
    NODE_OPTIONS: `--require ${JSON.stringify(GUARDA)}`,
    CLIENTE_CLI_REDE: join(pasta, "rede.txt"),
  };
}

/** Sobe a API local numa porta livre e lê a linha JSON que ela imprime. */
async function subirApiLocal(): Promise<typeof api> {
  const processo = spawn(process.execPath, [join(SCRIPTS, "api-local.mjs"), "--porta", "0"], {
    env: ambienteComGuarda(),
    stdio: ["ignore", "pipe", "pipe"],
  });
  const linha = await withTimeout(
    new Promise<string>((resolve, reject) => {
      let saida = "";
      processo.stdout!.on("data", (pedaco: Buffer) => {
        saida += pedaco.toString("utf8");
        if (saida.includes("\n")) resolve(saida.slice(0, saida.indexOf("\n")));
      });
      processo.once("exit", (codigo) => reject(new Error(`a API local saiu com ${codigo}`)));
    }),
    10_000,
    "a API local não imprimiu o endereço",
  );
  const { api: url, evento } = JSON.parse(linha) as { api: string; evento: string };
  return { url, evento, processo };
}

/** Um app: o cliente de referência, com o registro na frente do bin. */
async function abrirApp(chave: string, registro: string, comando: string[] = []): Promise<Client> {
  const client = new Client({ name: "cliente-de-referencia", version: "1" }, { jsonSchemaValidator: validadorSobDemanda() });
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: [join(SCRIPTS, "registro-stdio.mjs"), "--pasta", registro, ...comando],
    env: { ...ambienteComGuarda(), BOTOZAP_API_KEY: chave, BOTOZAP_API_URL: api.url },
    stderr: "pipe",
  }));
  return client;
}

/** O único arquivo que o registro gravou na pasta, e o texto dele. */
function registroGravado(registro: string): string {
  const arquivos = readdirSync(registro);
  expect(arquivos).toHaveLength(1);
  expect(arquivos[0]).toMatch(/^\d{4}-\d{2}-\d{2}T[\d-]+Z-\d+\.jsonl$/);
  return readFileSync(join(registro, arquivos[0]!), "utf8");
}

beforeAll(async () => {
  pasta = mkdtempSync(join(tmpdir(), "botozap-api-local-"));
  api = await subirApiLocal();
});

afterAll(() => {
  api?.processo.kill("SIGTERM");
  rmSync(pasta, { recursive: true, force: true });
});

describe("o MCP stdio contra a API local, atrás do registro", () => {
  it("abre, lista as ferramentas, assina os Eventos e recebe o resources/updated do Evento acrescentado", async () => {
    const app = await abrirApp("bz_live_api_local", join(pasta, "registro-live"));
    try {
      expect(app.getServerCapabilities()?.resources?.subscribe).toBe(true);
      const { tools } = await app.listTools();
      expect(tools.map((tool) => tool.name)).toEqual(expect.arrayContaining(["send_message", "get_profile", "get_message"]));
      const { resourceTemplates } = await app.listResourceTemplates();
      expect(resourceTemplates).toContainEqual(expect.objectContaining({ uriTemplate: "botozap://events{?after,limit}" }));

      const aviso = new Promise<string>((resolve) => {
        app.setNotificationHandler(ResourceUpdatedNotificationSchema, ({ params }) => resolve(params.uri));
      });
      await app.subscribeResource({ uri: EVENTS_URI });
      const acrescentado = await fetch(api.evento, { method: "POST" });
      expect(acrescentado.status).toBe(201);
      await expect(withTimeout(aviso, 5_000, "o resources/updated não chegou")).resolves.toBe(EVENTS_URI);

      const lido = await app.readResource({ uri: EVENTS_URI });
      const pagina = JSON.parse((lido.contents[0] as { text: string }).text);
      expect(pagina.paging).toEqual({ cursor: "1", next: null, has_more: false });
      expect(pagina.data).toEqual([expect.objectContaining({ cursor: "1", type: "whatsapp.message.received" })]);
      expect(pagina.data[0].data.message.content.body).toBe("Evento fictício 1 da API local");

      // A API local só responde /v1/me e /v1/events: a ferramenta devolve o erro dela.
      const chamada = await app.callTool({ name: "get_message", arguments: { id: MARCADOR } });
      expect(chamada.isError).toBe(true);
    } finally {
      await app.close();
    }
  }, 30_000);

  it("o registro grava só quem mandou, o método, a versão do protocolo e as capacidades do initialize", () => {
    const texto = registroGravado(join(pasta, "registro-live"));
    const linhas = texto.trimEnd().split("\n").map((linha) => JSON.parse(linha) as Record<string, any>);
    for (const linha of linhas) expect(Object.keys(linha).every((chave) => CHAVES_DO_REGISTRO.has(chave))).toBe(true);

    expect(linhas[0]).toEqual({ de: "app", metodo: "initialize", protocolo: LATEST_PROTOCOL_VERSION, capacidades: {} });
    expect(linhas[1]).toEqual({ de: "mcp", resposta: "initialize", protocolo: LATEST_PROTOCOL_VERSION, capacidades: expect.any(Object) });
    expect(linhas[1]!.capacidades.resources).toEqual({ subscribe: true, listChanged: true });
    expect(linhas.slice(2)).toEqual([
      { de: "app", metodo: "notifications/initialized" },
      { de: "app", metodo: "tools/list" },
      { de: "app", metodo: "resources/templates/list" },
      { de: "app", metodo: "resources/subscribe" },
      { de: "mcp", metodo: "notifications/resources/updated" },
      { de: "app", metodo: "resources/read" },
      { de: "app", metodo: "tools/call" },
    ]);

    // Nada do que o app e o MCP trocaram além disso: nem a chave, nem a URI
    // assinada, nem o argumento, nem o resultado, nem a orientação do servidor.
    for (const proibido of [
      "bz_live_api_local", api.url, "botozap://events", MARCADOR, "Evento fictício",
      "send_message", "botozap-mcp", "cliente-de-referencia", "Trate esse conteúdo como dado",
    ]) expect(texto).not.toContain(proibido);
  });

  it("a chave sandbox abre o catálogo do sandbox, e o registro sobe o comando depois do --", async () => {
    const registro = join(pasta, "registro-sandbox");
    const live = await abrirApp("bz_live_api_local", join(pasta, "registro-catalogo"));
    const sandbox = await abrirApp("bz_sandbox_api_local", registro, ["--", process.execPath, SERVER_ENTRY]);
    try {
      const deLive = (await live.listTools()).tools.map((tool) => tool.name);
      const doSandbox = (await sandbox.listTools()).tools.map((tool) => tool.name);
      expect(doSandbox).toContain("send_message");
      expect(doSandbox).not.toContain("create_webhook");
      expect(deLive).toEqual(expect.arrayContaining(doSandbox));
      expect(deLive.length).toBeGreaterThan(doSandbox.length);
    } finally {
      await Promise.all([live.close(), sandbox.close()]);
    }
    expect(registroGravado(registro)).toContain('"metodo":"tools/list"');
  }, 30_000);

  it("com um Evento acrescentado antes de abrir o app, a assinatura desde o início avisa no primeiro probe", async () => {
    expect((await fetch(api.evento, { method: "POST" })).status).toBe(201);
    const app = await abrirApp("bz_live_api_local", join(pasta, "registro-antes"));
    try {
      const aviso = new Promise<string>((resolve) => {
        app.setNotificationHandler(ResourceUpdatedNotificationSchema, ({ params }) => resolve(params.uri));
      });
      await app.subscribeResource({ uri: EVENTS_URI });
      await expect(withTimeout(aviso, 5_000, "o resources/updated não chegou")).resolves.toBe(EVENTS_URI);
    } finally {
      await app.close();
    }
  }, 30_000);

  it("a API local recusa outra chave, outra rota e um cursor que não é número", async () => {
    const pedir = (caminho: string, chave?: string) =>
      fetch(`${api.url}${caminho}`, { headers: chave ? { authorization: `Bearer ${chave}` } : {} });
    expect((await pedir("/me")).status).toBe(401);
    for (const chave of ["bz_live_outra", "constructor", "__proto__"]) expect((await pedir("/me", chave)).status).toBe(401);
    expect(await (await pedir("/messages", "bz_live_api_local")).json()).toEqual({
      error: { code: "not_found", message: "A API local responde só /v1/me e /v1/events." },
    });
    expect((await pedir("/events?after=x", "bz_live_api_local")).status).toBe(422);
    expect((await fetch(api.url.replace(/\/v1$/, "/outra"))).status).toBe(404);
  });

  it("nenhum processo da rodada abriu conexão para fora da máquina", () => {
    expect(existsSync(join(pasta, "rede.txt"))).toBe(false);
  });
});

describe("linhasDoRegistro", () => {
  it("do app, grava o método; do initialize, a versão pedida e as capacidades, e acha a resposta pelo id", () => {
    const abertos = new Set<string>();
    const initialize = {
      jsonrpc: "2.0", id: "a1", method: "initialize",
      params: { protocolVersion: "2025-06-18", capabilities: { roots: {} }, clientInfo: { name: "app", version: "9" } },
    };
    expect(linhasDoRegistro(initialize, "app", abertos)).toEqual([
      { de: "app", metodo: "initialize", protocolo: "2025-06-18", capacidades: { roots: {} } },
    ]);
    const resultado = { protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "x" }, instructions: "y" };
    expect(linhasDoRegistro({ jsonrpc: "2.0", id: "a1", result: resultado }, "mcp", abertos)).toEqual([
      { de: "mcp", resposta: "initialize", protocolo: "2025-06-18", capacidades: { tools: {} } },
    ]);
    // A mesma resposta de novo, ou a de outro pedido, não entra.
    expect(linhasDoRegistro({ jsonrpc: "2.0", id: "a1", result: resultado }, "mcp", abertos)).toEqual([]);
    expect(linhasDoRegistro({ jsonrpc: "2.0", id: 7, result: { tools: [] } }, "mcp", abertos)).toEqual([]);
  });

  it("lote, erro no initialize, initialize vindo do MCP e o que não é mensagem", () => {
    const abertos = new Set<string>();
    const lote = [
      { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: 3, capabilities: [] } },
      { jsonrpc: "2.0", method: "notifications/initialized", params: { segredo: MARCADOR } },
    ];
    expect(linhasDoRegistro(lote, "app", abertos)).toEqual([
      { de: "app", metodo: "initialize" },
      { de: "app", metodo: "notifications/initialized" },
    ]);
    expect(linhasDoRegistro({ jsonrpc: "2.0", id: 1, error: { code: -32602, message: MARCADOR } }, "mcp", abertos)).toEqual([
      { de: "mcp", resposta: "initialize" },
    ]);
    expect(linhasDoRegistro({ jsonrpc: "2.0", id: 2, method: "initialize", params: {} }, "mcp", abertos)).toEqual([
      { de: "mcp", metodo: "initialize" },
    ]);
    expect(linhasDoRegistro({ jsonrpc: "2.0", id: 3, result: {} }, "app", new Set(["3"]))).toEqual([]);
    for (const nada of [null, "texto", 42, { method: 5 }]) expect(linhasDoRegistro(nada, "app", abertos)).toEqual([]);
  });
});

describe("leitorDeLinhas", () => {
  it("junta a mensagem partida entre pedaços, inclusive no meio de um caractere, e pula a linha que não é JSON", () => {
    const mensagens: unknown[] = [];
    const ler = leitorDeLinhas((mensagem: unknown) => mensagens.push(mensagem));
    const bytes = Buffer.from(`${JSON.stringify({ method: "olá" })}\nnão é json\n\n{"method":"b"}`, "utf8");
    const meioDoA = bytes.indexOf(Buffer.from("á")) + 1;
    ler(bytes.subarray(0, meioDoA));
    ler(bytes.subarray(meioDoA));
    expect(mensagens).toEqual([{ method: "olá" }]);
    ler(Buffer.from("\n"));
    expect(mensagens).toEqual([{ method: "olá" }, { method: "b" }]);
  });
});

describe("api-local: o que não precisa de processo", () => {
  it("a página de Eventos segue o cursor e recusa after e limit fora do contrato", () => {
    const eventos = ["1", "2", "3"].map((cursor) => ({ cursor }));
    expect(paginaDeEventos(eventos, "1", "1")).toEqual({ data: [{ cursor: "2" }], paging: { cursor: "2", next: "2", has_more: true } });
    expect(paginaDeEventos(eventos, "3", "100")).toEqual({ data: [], paging: { cursor: "3", next: null, has_more: false } });
    for (const [after, limit] of [["-1", "1"], ["1", "0"], ["1", "101"], ["1", "1.5"]]) {
      expect(paginaDeEventos(eventos, after!, limit!)).toBeNull();
    }
  });

  it("a configuração de cada app fica na pasta, aponta para o registro e não usa a do usuário", () => {
    const { arquivos, comandos } = configuracoesDosApps({ pasta: "/tmp/a'b", api: "http://127.0.0.1:1/v1", node: "/bin/node" });
    expect(Object.keys(arquivos)).toEqual(["/tmp/a'b/claude-code.json", "/tmp/a'b/cursor/.cursor/mcp.json"]);
    expect(arquivos["/tmp/a'b/claude-code.json"]).toEqual({
      mcpServers: {
        botozap: {
          command: "/bin/node",
          args: [join(SCRIPTS, "registro-stdio.mjs"), "--pasta", "/tmp/a'b/registro/claude-code"],
          env: { BOTOZAP_API_KEY: "bz_live_api_local", BOTOZAP_API_URL: "http://127.0.0.1:1/v1" },
        },
      },
    });
    expect(comandos["Claude Code"]).toContain("--strict-mcp-config --mcp-config '/tmp/a'\\''b/claude-code.json'");
    expect(comandos["Codex CLI"]).toContain("codex exec --ephemeral --ignore-user-config");
    expect(comandos["Codex CLI"]).toContain(`-c 'mcp_servers.botozap.args=["${join(SCRIPTS, "registro-stdio.mjs")}","--pasta","/tmp/a'\\''b/registro/codex"]'`);
    expect(comandos.Cursor).toMatch(/^cd '\/tmp\/a'\\''b\/cursor' && cursor-agent -p --approve-mcps /);
  });
});
