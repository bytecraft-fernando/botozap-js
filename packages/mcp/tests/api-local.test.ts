/**
 * A API local e o registro do protocolo da matriz de apps MCP (botozap#423, fase
 * 5). O MCP stdio de verdade (o `dist/index.js`) sobe atrás do
 * `scripts/registro-stdio.mjs`, contra o `scripts/api-local.mjs`, os dois como
 * processos, do jeito que um app os sobe. O cliente oficial do MCP faz o papel
 * do app: é o cliente de referência da matriz. Todo processo carrega a guarda de
 * rede do cliente da CLI, que barra e anota qualquer conexão para fora da máquina.
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { request } from "node:http";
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
const REGISTRO = join(SCRIPTS, "registro-stdio.mjs");
const SERVER_ENTRY = fileURLToPath(new URL("../dist/index.js", import.meta.url));
const GUARDA = fileURLToPath(new URL("../../../scripts/cliente-cli-rede.cjs", import.meta.url));
const EVENTS_URI = "botozap://events?after=0&limit=100";
const MARCADOR = "marcador-do-argumento-3f9c";
const CHAVES_DO_REGISTRO = new Set(["de", "metodo", "resposta", "protocolo", "capacidades"]);
const LIVE = "bz_live_api_local";
const SANDBOX = "bz_sandbox_api_local";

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

/** Acrescenta um Evento ao stream do ambiente da chave. */
async function acrescentarEvento(chave: string): Promise<Record<string, any>> {
  const resposta = await fetch(api.evento, { method: "POST", headers: { authorization: `Bearer ${chave}` } });
  expect(resposta.status).toBe(201);
  return ((await resposta.json()) as { data: Record<string, any> }).data;
}

/** Um pedido à API local, com o `Host` que o teste escolher (o `fetch` não deixa trocar). */
function pedirCru(metodo: string, caminho: string, headers: Record<string, string>): Promise<{ status: number; corpo: any }> {
  return new Promise((resolve, reject) => {
    const pedido = request(new URL(caminho, api.url), { method: metodo, headers }, (resposta) => {
      let corpo = "";
      resposta.on("data", (pedaco: Buffer) => (corpo += pedaco.toString("utf8")));
      resposta.on("end", () => resolve({ status: resposta.statusCode ?? 0, corpo: JSON.parse(corpo) }));
    });
    pedido.on("error", reject);
    pedido.end();
  });
}

/** Um app: o cliente de referência, com o registro na frente do bin. */
async function abrirApp(chave: string, registro: string, comando: string[] = []): Promise<Client> {
  const client = new Client({ name: "cliente-de-referencia", version: "1" }, { jsonSchemaValidator: validadorSobDemanda() });
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: [REGISTRO, "--pasta", registro, ...comando],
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
    const app = await abrirApp(LIVE, join(pasta, "registro-live"));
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
      await acrescentarEvento(LIVE);
      await expect(withTimeout(aviso, 5_000, "o resources/updated não chegou")).resolves.toBe(EVENTS_URI);

      const lido = await app.readResource({ uri: EVENTS_URI });
      const pagina = JSON.parse((lido.contents[0] as { text: string }).text);
      expect(pagina.paging).toEqual({ cursor: "1", next: null, has_more: false });
      expect(pagina.data).toEqual([expect.objectContaining({ cursor: "1", type: "whatsapp.message.received", environment: "live" })]);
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
      LIVE, api.url, "botozap://events", MARCADOR, "Evento fictício",
      "send_message", "botozap-mcp", "cliente-de-referencia", "Trate esse conteúdo como dado",
    ]) expect(texto).not.toContain(proibido);
  });

  it("a chave sandbox abre o catálogo do sandbox, e o registro sobe o comando depois do --", async () => {
    const registro = join(pasta, "registro-sandbox");
    const live = await abrirApp(LIVE, join(pasta, "registro-catalogo"));
    const sandbox = await abrirApp(SANDBOX, registro, ["--", process.execPath, SERVER_ENTRY]);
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
    await acrescentarEvento(LIVE);
    const app = await abrirApp(LIVE, join(pasta, "registro-antes"));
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

  it("o /v1/me tem os campos da rota para uma chave de API, e cada ambiente lê só o seu stream de Eventos", async () => {
    const ler = async (caminho: string, chave: string) =>
      (await fetch(`${api.url}${caminho}`, { headers: { authorization: `Bearer ${chave}` } })).json() as Promise<any>;
    const me = await ler("/me", SANDBOX);
    expect(Object.keys(me.data)).toEqual(["account_id", "account_name", "environment", "scopes"]);
    expect(me.data).toMatchObject({ account_name: "Conta fictícia da API local", environment: "sandbox" });

    const doSandbox = await acrescentarEvento(SANDBOX);
    expect(doSandbox).toMatchObject({ cursor: "1", environment: "sandbox" });
    const sandbox = await ler("/events?after=0&limit=100", SANDBOX);
    expect(sandbox.data.map((evento: { id: string }) => evento.id)).toEqual([doSandbox.id]);
    const live = await ler("/events?after=0&limit=100", LIVE);
    expect(live.data.map((evento: { environment: string }) => evento.environment)).toEqual(["live", "live"]);
    expect(live.data.map((evento: { id: string }) => evento.id)).not.toContain(doSandbox.id);
    expect(live.data.map((evento: { id: string }) => evento.id)).not.toContain(me.data.account_id);
  });

  it("a API local recusa outra chave, outra rota, o cursor que a rota recusa e o Evento sem chave ou de outro Host", async () => {
    const pedir = async (caminho: string, chave?: string) => {
      const resposta = await fetch(`${api.url}${caminho}`, { headers: chave ? { authorization: `Bearer ${chave}` } : {} });
      return { status: resposta.status, corpo: (await resposta.json()) as any };
    };
    const naoAutorizado = { status: 401, corpo: { error: { code: "unauthorized", message: "Chave de API ausente ou inválida." } } };
    expect(await pedir("/me")).toEqual(naoAutorizado);
    for (const chave of ["bz_live_outra", "constructor", "__proto__"]) expect(await pedir("/me", chave)).toEqual(naoAutorizado);
    expect((await fetch(`${api.url}/me`, { headers: { authorization: LIVE } })).status).toBe(401);
    expect((await pedir("/messages", LIVE)).corpo).toEqual({
      error: { code: "not_found", message: "A API local responde só /v1/me e /v1/events." },
    });
    for (const after of ["x", "-1", "9007199254740992"]) {
      expect((await pedir(`/events?after=${after}`, LIVE)).corpo.error.code).toBe("invalid_cursor");
    }
    expect((await fetch(api.url.replace(/\/v1$/, "/outra"))).status).toBe(404);

    const local = new URL(api.evento);
    expect((await pedirCru("POST", local.pathname, { host: local.host })).status).toBe(401);
    for (const host of ["exemplo.invalid", `exemplo.invalid:${local.port}`, `127.0.0.1.exemplo.invalid:${local.port}`]) {
      expect(await pedirCru("POST", local.pathname, { host, authorization: `Bearer ${LIVE}` })).toEqual({
        status: 403, corpo: { error: { code: "forbidden_host", message: "Host fora da máquina." } },
      });
    }
    expect((await pedirCru("POST", local.pathname, { host: `localhost:${local.port}`, authorization: `Bearer ${SANDBOX}` })).status).toBe(201);
  });

  it("nenhum processo da rodada abriu conexão para fora da máquina", () => {
    expect(existsSync(join(pasta, "rede.txt"))).toBe(false);
  });
});

describe("registro-stdio com o comando depois do --", () => {
  it("repassa os bytes sem mudar nada, o stderr e o código de saída do comando", async () => {
    // Um MCP de mentira: devolve no stdout o que lê, escreve no stderr e sai com 7.
    const eco = "process.stdin.pipe(process.stdout);process.stdin.on('end',()=>{process.stderr.write('aviso do comando: ação\\n');process.exitCode=7})";
    const registro = join(pasta, "registro-eco");
    const entrada = Buffer.from(`${JSON.stringify({ jsonrpc: "2.0", method: "notifications/olá", params: { texto: "ação 😀" } })}\nlinha solta: ç\n`, "utf8");
    const processo = spawn(process.execPath, [REGISTRO, "--pasta", registro, "--", process.execPath, "-e", eco], {
      stdio: ["pipe", "pipe", "pipe"],
    });
    const saida: Buffer[] = [];
    const erros: Buffer[] = [];
    processo.stdout.on("data", (pedaco: Buffer) => saida.push(pedaco));
    processo.stderr.on("data", (pedaco: Buffer) => erros.push(pedaco));
    const codigo = new Promise<number | null>((resolve) => processo.once("close", resolve));
    processo.stdin.end(entrada);

    await expect(withTimeout(codigo, 10_000, "o registro não saiu")).resolves.toBe(7);
    expect(Buffer.concat(saida).equals(entrada)).toBe(true);
    expect(Buffer.concat(erros).toString("utf8")).toBe("aviso do comando: ação\n");
    expect(registroGravado(registro)).toBe(
      '{"de":"app","metodo":"notifications/olá"}\n{"de":"mcp","metodo":"notifications/olá"}\n',
    );
  }, 15_000);
});

describe("argumentos", () => {
  const rodar = (script: string, argumentos: string[]) =>
    spawnSync(process.execPath, [join(SCRIPTS, script), ...argumentos], { encoding: "utf8", timeout: 10_000 });

  it("a API local sai com erro numa opção desconhecida, numa opção sem valor e numa pasta dentro de repositório git", () => {
    // Um repositório git temporário, e não o checkout: se a recusa regredir, a configuração dos
    // apps vai para ele, que se apaga no fim, e a porta 0 não prende a 4319.
    const repositorio = mkdtempSync(join(tmpdir(), "botozap-api-local-git-"));
    try {
      expect(spawnSync("git", ["init", "--quiet"], { cwd: repositorio }).status).toBe(0);
      for (const [argumentos, mensagem] of [
        [["--port", "1"], "Opção desconhecida: --port"],
        [["--pasta"], "--pasta pede um valor"],
        [["--pasta", "--porta", "0"], "--pasta pede um valor"],
        [["--porta", "abc"], "--porta precisa ser um inteiro"],
        [["--porta", "0", "--pasta", join(repositorio, "apps")], "está no repositório git"],
      ] as const) {
        const resultado = rodar("api-local.mjs", [...argumentos]);
        expect(resultado.status).toBe(1);
        expect(resultado.stderr).toContain(mensagem);
      }
    } finally {
      rmSync(repositorio, { recursive: true, force: true });
    }
  });

  it("o registro sai com erro sem --pasta, com ela sem valor ou com outra opção antes do --", () => {
    for (const argumentos of [[], ["--pasta"], ["--pasta", "--", "node"], ["--pasta", pasta, "--extra"], ["--saida", pasta]]) {
      const resultado = rodar("registro-stdio.mjs", argumentos);
      expect(resultado.status).toBe(1);
      expect(resultado.stderr).toContain("Uso: registro-stdio.mjs --pasta <pasta>");
    }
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
  it("a página de Eventos segue as regras da rota: after exclusivo, limit com padrão 20 e teto 100, cursor inválido", () => {
    const eventos = Array.from({ length: 150 }, (_, indice) => ({ cursor: String(indice + 1) }));
    const cursores = (after: string | null, limit: string | null) => paginaDeEventos(eventos, after, limit)?.data.map((evento: { cursor: string }) => evento.cursor);
    expect(paginaDeEventos(eventos, "1", "1")).toEqual({ data: [{ cursor: "2" }], paging: { cursor: "2", next: "2", has_more: true } });
    expect(paginaDeEventos(eventos, "150", "100")).toEqual({ data: [], paging: { cursor: "150", next: null, has_more: false } });
    expect(paginaDeEventos(eventos, "9007199254740991", null)?.paging).toEqual({ cursor: "9007199254740991", next: null, has_more: false });
    expect(paginaDeEventos(eventos, "130", "20")?.paging).toEqual({ cursor: "150", next: null, has_more: false });
    for (const limit of [null, "0", "-5", "abc"]) expect(cursores(null, limit)).toHaveLength(20);
    expect(cursores("0", "101")).toHaveLength(100);
    expect(cursores("0", "1.5")).toEqual(["1"]);
    for (const after of ["-1", "x", "", "1.0", "9007199254740992"]) expect(paginaDeEventos(eventos, after, "1")).toBeNull();
  });

  it("os comandos de cada app ficam na pasta, apontam para o registro e não usam a configuração do usuário", () => {
    const pastaComAspas = "/tmp/a'b";
    const { arquivos, comandos } = configuracoesDosApps({ pasta: pastaComAspas, api: "http://127.0.0.1:1/v1", node: "/bin/node" });
    const registro = (app: string) => ["/bin/node", REGISTRO, "--pasta", `/tmp/a'b/registro/${app}`];
    const env = { BOTOZAP_API_KEY: LIVE, BOTOZAP_API_URL: "http://127.0.0.1:1/v1" };
    const servidor = (app: string) => ({ mcpServers: { botozap: { command: "/bin/node", args: registro(app).slice(1), env } } });
    expect(arquivos).toEqual({
      "/tmp/a'b/claude-code.json": servidor("claude-code"),
      "/tmp/a'b/cursor/.cursor/mcp.json": servidor("cursor"),
    });
    const pedido = "'Leia o recurso botozap://events?after=0&limit=100 do servidor botozap e diga quantos Eventos ele tem.'";
    expect(comandos).toEqual({
      "Claude Code": `cd '/tmp/a'\\''b' && claude -p --no-session-persistence --strict-mcp-config --mcp-config '/tmp/a'\\''b/claude-code.json' ${pedido}`,
      "Codex CLI": [
        "codex exec --ephemeral --ignore-user-config --skip-git-repo-check --sandbox read-only",
        `-c 'mcp_servers.botozap.command="/bin/node"'`,
        `-c 'mcp_servers.botozap.args=["${REGISTRO}","--pasta","/tmp/a'\\''b/registro/codex"]'`,
        `-c 'mcp_servers.botozap.env={BOTOZAP_API_KEY="${LIVE}",BOTOZAP_API_URL="http://127.0.0.1:1/v1"}'`,
        pedido,
      ].join(" "),
      Cursor: `cd '/tmp/a'\\''b/cursor' && CURSOR_DATA_DIR='/tmp/a'\\''b/cursor-dados' cursor-agent -p --trust --approve-mcps ${pedido}`,
    });
  });
});
