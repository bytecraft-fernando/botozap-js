/**
 * O endereço de cada tela muda com o conteúdo dela, e o app pode guardar o que leu
 * antes. As 8 telas abrem pelo endereço atual e por um anterior, só onde a tela de
 * hoje abre, e nada disso aparece nas listas que o servidor publica.
 */
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { getDefaultEnvironment, StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { startStreamableHttpServer } from "../src/http.js";
import type { Register } from "../src/register.js";
import { openScreensByPreviousAddress } from "../src/resources/previous-screens.js";
import { registerScreenResource } from "../src/resources/screen-resource.js";
import { loadUiResources, uiContent } from "../src/resources/versioned-ui.js";
import type { ApiIdentity } from "../src/server.js";
import { fullAccessIdentity } from "./helpers/identity.js";
import { validadorSobDemanda } from "./helpers/validador-sob-demanda.js";

const VIEWS = ["review", "reply", "radar-cards", "template", "cases", "booking", "live", "global"] as const;
const ANTERIOR = "0123456789";
const API_KEY = "bz_live_telas_endereco";
const SERVER_ENTRY = fileURLToPath(new URL("../dist/index.js", import.meta.url));

const abertos: Array<() => Promise<unknown>> = [];
afterEach(async () => {
  for (const fechar of abertos.splice(0).reverse()) await fechar();
  vi.unstubAllEnvs();
});

async function subirApi(identity: ApiIdentity): Promise<string> {
  const api: Server = createServer((_request, response) => {
    response.setHeader("content-type", "application/json");
    response.end(JSON.stringify({ data: identity }));
  });
  await new Promise<void>((resolve) => api.listen(0, "127.0.0.1", resolve));
  abertos.push(() => new Promise((resolve) => api.close(resolve)));
  return `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
}

interface Opcoes {
  telas?: boolean;
  /** `BOTOZAP_MCP_UI_ACCOUNTS`: as contas com telas. */
  contas?: string;
  identity?: ApiIdentity;
  /** O app negocia MCP Apps. */
  mcpApps?: boolean;
}

async function conectar(modo: "stdio" | "http", { telas = true, contas, identity = fullAccessIdentity, mcpApps = true }: Opcoes = {}) {
  const baseUrl = await subirApi(identity);
  const client = new Client({ name: "telas-endereco", version: "1" }, {
    capabilities: mcpApps ? { extensions: { "io.modelcontextprotocol/ui": { mimeTypes: [RESOURCE_MIME_TYPE] } } } : {},
    jsonSchemaValidator: validadorSobDemanda(),
  });
  if (modo === "stdio") {
    await client.connect(new StdioClientTransport({
      command: process.execPath,
      args: [SERVER_ENTRY],
      env: {
        ...getDefaultEnvironment(), BOTOZAP_API_KEY: API_KEY, BOTOZAP_API_URL: baseUrl, BOTOZAP_MCP_UI_ENABLED: String(telas),
        ...(contas === undefined ? {} : { BOTOZAP_MCP_UI_ACCOUNTS: contas }),
      },
      stderr: "pipe",
    }));
  } else {
    if (contas !== undefined) vi.stubEnv("BOTOZAP_MCP_UI_ACCOUNTS", contas);
    const remoto = await startStreamableHttpServer({
      baseUrl, host: "127.0.0.1", port: 0, uiEnabled: telas, eventSignal: { subscribe: () => () => {} },
    });
    abertos.push(() => remoto.close());
    await client.connect(new StreamableHTTPClientTransport(remoto.url, { requestInit: { headers: { Authorization: `Bearer ${API_KEY}` } } }));
  }
  abertos.push(() => client.close());
  return client;
}

const enderecoAnterior = (view: string) => `ui://botozap/${view}/${ANTERIOR}.html`;

async function enderecosAtuais(client: Client): Promise<Map<string, string>> {
  const { resources } = await client.listResources();
  return new Map(resources.map(({ uri }) => [uri.split("/")[3]!, uri]));
}

const assistant: ApiIdentity = {
  ...fullAccessIdentity, auth_type: "oauth", user_id: "user", client_id: "00000000-0000-4000-8000-00000000000c", grant_id: "grant",
  allowed_routes: ["GET /v1/conversations", "GET /v1/customers"],
};

describe.each(["stdio", "http"] as const)("telas pelo endereço anterior, por %s", (modo) => {
  it("as 8 telas abrem pelo endereço atual e por um anterior, com o mesmo conteúdo", async () => {
    const client = await conectar(modo);
    const atuais = await enderecosAtuais(client);
    expect([...atuais.keys()].sort()).toEqual([...VIEWS].sort());
    for (const [view, atual] of atuais) {
      const pedido = enderecoAnterior(view);
      const { contents: [hoje] } = await client.readResource({ uri: atual });
      const { contents: antes } = await client.readResource({ uri: pedido });
      expect(hoje, view).toMatchObject({ uri: atual, mimeType: RESOURCE_MIME_TYPE, text: expect.stringContaining("data-view="), _meta: { ui: expect.anything() } });
      expect(antes, view).toEqual([{ ...hoje, uri: pedido }]);
    }
  });

  it("as listas publicam só os endereços atuais, sem template de tela", async () => {
    const client = await conectar(modo);
    const atuais = new Set((await enderecosAtuais(client)).values());
    await client.readResource({ uri: enderecoAnterior("review") });
    expect(new Set((await enderecosAtuais(client)).values())).toEqual(atuais);
    expect((await client.listResourceTemplates()).resourceTemplates.map(({ uriTemplate }) => uriTemplate)).toEqual(["botozap://events{?after,limit}"]);
    const anunciados = (await client.listTools()).tools.flatMap((tool) => (tool._meta?.ui as { resourceUri?: string } | undefined)?.resourceUri ?? []);
    expect(new Set(anunciados)).toEqual(atuais);
    expect(client.getServerCapabilities()?.resources).toEqual({ subscribe: true, listChanged: true });
  });

  it("recusa tela desconhecida, versão mal formada e caminho alterado", async () => {
    const client = await conectar(modo);
    for (const uri of [
      ...["inexistente", "Review", "review2", "constructor", ""].map(enderecoAnterior),
      ...["v1", "012345678", "01234567890", "012345678g", "ABCDEF0123", "", "*", "{hash}"].map((versao) => `ui://botozap/review/${versao}.html`),
      `ui://botozap/review/${ANTERIOR}`,
      `ui://botozap/review/${ANTERIOR}.htm`,
      `ui://botozap/review/${ANTERIOR}.html/`,
      `ui://botozap/review/${ANTERIOR}.html?x=1`,
      `ui://botozap/review/${ANTERIOR}.html#x`,
      `ui://botozap/review/${ANTERIOR}.html\n`,
      `ui://botozap/reply/../review/${ANTERIOR}.html`,
      `ui://botozap/reply/%2e%2e/review/${ANTERIOR}.html`,
      `ui://botozap/./review/${ANTERIOR}.html`,
      `ui://botozap//review/${ANTERIOR}.html`,
      `ui://botozap/review//${ANTERIOR}.html`,
      `ui://botozap/x/review/${ANTERIOR}.html`,
      `ui://botozap/%72eview/${ANTERIOR}.html`,
      `ui://botozap/review/%30123456789.html`,
      `ui://botozap/review%2F${ANTERIOR}.html`,
      `ui://outro/review/${ANTERIOR}.html`,
      `ui://botozap@outro/review/${ANTERIOR}.html`,
      `UI://botozap/review/${ANTERIOR}.html`,
      `https://botozap/review/${ANTERIOR}.html`,
    ]) await expect(client.readResource({ uri }), uri).rejects.toMatchObject({ code: -32602 });
  });

  it.each<[string, Opcoes]>([
    ["telas desligadas no servidor", { telas: false }],
    ["conta fora da lista de telas", { contas: "outra-conta" }],
    ["app que não negocia MCP Apps", { mcpApps: false }],
  ])("%s: nenhuma tela abre, nem pelo endereço anterior", async (_caso, opcoes) => {
    const client = await conectar(modo, opcoes);
    expect((await client.listResources()).resources).toEqual([]);
    for (const view of VIEWS) await expect(client.readResource({ uri: enderecoAnterior(view) }), view).rejects.toMatchObject({ code: -32602 });
  });

  it("conta na lista de telas: o endereço anterior abre", async () => {
    const client = await conectar(modo, { contas: fullAccessIdentity.account_id });
    await expect(client.readResource({ uri: enderecoAnterior("review") })).resolves.toMatchObject({ contents: [{ uri: enderecoAnterior("review") }] });
  });
});

it("perfil assistant: abre pelo endereço anterior as telas que ele abre hoje, sem ler Eventos", async () => {
  const client = await conectar("stdio", { identity: { ...assistant, scopes: ["conversations:read", "customers:read"] } });
  const atuais = await enderecosAtuais(client);
  expect(atuais.size).toBe(8);
  for (const view of atuais.keys()) await expect(client.readResource({ uri: enderecoAnterior(view) }), view).resolves.toMatchObject({ contents: [{ uri: enderecoAnterior(view) }] });
  expect((await client.listResourceTemplates()).resourceTemplates).toEqual([]);
});

it("tela que o servidor não registrou, ou que desligou na sessão, não abre pelo endereço anterior", async () => {
  await loadUiResources();
  const server = new McpServer({ name: "telas", version: "1" });
  openScreensByPreviousAddress(server);
  let mudar: (enabled: boolean) => void = () => {};
  const register = Object.assign(() => {}, { uiEnabled: true, onUiChange: (listener: typeof mudar) => { mudar = listener; } }) as unknown as Register;
  registerScreenResource(server, register, "cases");
  const [app, servidor] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "telas", version: "1" });
  await server.connect(servidor);
  await client.connect(app);
  abertos.push(() => client.close());

  await expect(client.readResource({ uri: enderecoAnterior("cases") })).resolves.toEqual({ contents: [{ ...uiContent("cases"), uri: enderecoAnterior("cases") }] });
  await expect(client.readResource({ uri: enderecoAnterior("booking") })).rejects.toMatchObject({ code: -32602 });
  mudar(false);
  await expect(client.readResource({ uri: enderecoAnterior("cases") })).rejects.toMatchObject({ code: -32602 });
});
