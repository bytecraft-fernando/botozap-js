/**
 * O MCP usa só o contrato público do SDK (política de compatibilidade da 1.0):
 * com a dependência `^1`, um SDK novo pode mudar o que é interno sem quebrar o
 * MCP já instalado. Os painéis leem a conta do Instagram por
 * `channelAccounts.get`, e o modo remoto decide a credencial pelo destino do
 * pedido, não pela forma como o SDK monta o upload.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";
import type { Conversation } from "@botozap/sdk";
import { requestAuthContext, type RequestAuthContext } from "../src/auth-context.js";
import { BotoZapError, createClient, remoteFetch } from "../src/client.js";
import { getToolPolicy } from "../src/permissions.js";
import { conversationCustomerId } from "../src/resources/conversation-customer.js";
import type { ApiIdentity } from "../src/server.js";
import { CUSTOMER_ID, PHONE_ID } from "./contract-fixtures.js";
import { fullAccessIdentity } from "./helpers/identity.js";

const BASE = "https://api.test/v1";
const ACCOUNT_ID = "80000000-0000-4000-8000-000000000001";

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sourceFiles(path) : path.endsWith(".ts") ? [path] : [];
  });
}

/**
 * O que o `.d.ts` do SDK declara: as classes e o que leva `@internal`
 * (membros, funções e construtores, pela classe).
 */
function sdkDeclarations() {
  const path = fileURLToPath(new URL("../node_modules/@botozap/sdk/dist/index.d.ts", import.meta.url));
  const file = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true);
  const found = { classes: new Set<string>(), members: new Set<string>(), functions: new Set<string>(), constructors: new Set<string>() };
  const visit = (node: ts.Node): void => {
    if (ts.isClassDeclaration(node) && node.name) found.classes.add(node.name.text);
    if (ts.getJSDocTags(node).some((tag) => tag.tagName.text === "internal")) {
      if (ts.isConstructorDeclaration(node) && ts.isClassDeclaration(node.parent) && node.parent.name) found.constructors.add(node.parent.name.text);
      else if (ts.isFunctionDeclaration(node) && node.name) found.functions.add(node.name.text);
      else if (ts.isClassElement(node) && node.name && ts.isIdentifier(node.name)) found.members.add(node.name.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

/** Usos proibidos de cada arquivo do MCP, como `arquivo: trecho`. */
function forbiddenUses(patterns: RegExp[]): string[] {
  const src = fileURLToPath(new URL("../src", import.meta.url));
  return sourceFiles(src).flatMap((path) => {
    const text = readFileSync(path, "utf8");
    return patterns.flatMap((pattern) => [...text.matchAll(pattern)].map((match) => `${relative(src, path)}: ${match[0]}`));
  });
}

const words = (names: Iterable<string>) => [...names].map((name) => name.replace(/\$/g, "\\$")).join("|");

it("o MCP não usa o que o SDK deixa fora do contrato", () => {
  const sdk = sdkDeclarations();
  // A leitura do .d.ts precisa achar o cliente e os recursos; vazia, o teste não conferiria nada.
  expect(sdk.classes).toContain("BotoZap");
  expect(sdk.classes).toContain("Calendar");
  // Piso: o que o SDK da fase 2 marca @internal, para valer também com um SDK sem a marca.
  const members = new Set(["requestItem", "requestObject", "requestCursorList", "requestOffsetList", "requestBinary", "putArtifact", ...sdk.members]);
  const functions = new Set(["invalidRequest", ...sdk.functions]);
  // Só o cliente e o erro se constroem; os recursos vêm montados no cliente.
  const constructors = new Set([...sdk.classes].filter((name) => name !== "BotoZap" && name !== "BotoZapError"));
  for (const name of sdk.constructors) constructors.add(name);
  expect(forbiddenUses([
    new RegExp(`\\.\\s*(?:${words(members)})\\b`, "g"),
    new RegExp(`(?<![.\\w$])(?:${words(functions)})\\b`, "g"),
    new RegExp(`\\bnew\\s+(?:${words(constructors)})\\b`, "g"),
  ])).toEqual([]);
});

describe("negócio da conversa nos painéis", () => {
  function sdkReturning(data: unknown) {
    const fetch = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => Response.json({ data }));
    return { fetch, client: createClient({ apiKey: "bz_live_painel", baseUrl: BASE, fetch }) };
  }
  const instagram = { id: "c1", channel: "instagram", channel_account: { id: ACCOUNT_ID, channel: "instagram", display: "@loja" }, phone_number_id: null } as unknown as Conversation;
  const whatsapp = { id: "c2", channel: "whatsapp", phone_number_id: PHONE_ID } as unknown as Conversation;

  it("Instagram: lê a conta de canal por channelAccounts.get", async () => {
    const { fetch, client } = sdkReturning({ id: ACCOUNT_ID, channel: "instagram", customer_id: CUSTOMER_ID });
    await expect(conversationCustomerId(client, instagram, fullAccessIdentity)).resolves.toBe(CUSTOMER_ID);
    expect(String(fetch.mock.calls[0]![0])).toBe(`${BASE}/channel_accounts/${ACCOUNT_ID}`);
  });

  it("WhatsApp: lê o Número", async () => {
    const { fetch, client } = sdkReturning({ id: PHONE_ID, customer_id: CUSTOMER_ID });
    await expect(conversationCustomerId(client, whatsapp, fullAccessIdentity)).resolves.toBe(CUSTOMER_ID);
    expect(String(fetch.mock.calls[0]![0])).toBe(`${BASE}/phone_numbers/${PHONE_ID}`);
  });

  it("negócio ausente vira null; o painel decide a mensagem", async () => {
    const { client } = sdkReturning({ id: PHONE_ID, customer_id: null });
    await expect(conversationCustomerId(client, whatsapp, fullAccessIdentity)).resolves.toBeNull();
  });

  it("Instagram sem a permissão de get_channel_account recusa antes de chamar a API", async () => {
    const { fetch, client } = sdkReturning({});
    const required = getToolPolicy("get_channel_account").requiredScopes;
    const identity: ApiIdentity = { ...fullAccessIdentity, scopes: fullAccessIdentity.scopes.filter((scope) => !required.includes(scope)) };
    await expect(conversationCustomerId(client, instagram, identity)).rejects.toMatchObject({ code: "forbidden_scope", status: 403 });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("conversa sem conta de canal responde unsupported_channel", async () => {
    const { client } = sdkReturning({});
    const orphan = { id: "c3", channel: "whatsapp", phone_number_id: null } as unknown as Conversation;
    await expect(conversationCustomerId(client, orphan, fullAccessIdentity)).rejects.toMatchObject({ code: "unsupported_channel", status: 422 });
  });
});

describe("fetch do modo remoto", () => {
  const auth: RequestAuthContext = { credential: "bz_live_da_requisicao", identity: fullAccessIdentity };

  function remote() {
    const send = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response(null, { status: 200 }));
    const resolve = vi.fn(async () => auth);
    return { send, resolve, fetch: remoteFetch(resolve, new URL(BASE), send as typeof fetch) };
  }

  it("fora da API segue sem credencial, sem cookies e sem redirecionamento, qualquer que seja a forma do pedido", async () => {
    const { send, resolve, fetch } = remote();
    await fetch("https://storage.test/upload?sig=1", { method: "PUT", body: "x" });
    expect(send).toHaveBeenCalledTimes(1);
    const init = send.mock.calls[0]![1]!;
    expect(init).toMatchObject({ method: "PUT", credentials: "omit", redirect: "error" });
    expect(new Headers(init.headers).has("Authorization")).toBe(false);
    expect(resolve).not.toHaveBeenCalled();
  });

  it("fora da API com Authorization é recusado sem sair", async () => {
    const { send, fetch } = remote();
    await expect(fetch("https://storage.test/upload", { method: "PUT", headers: { Authorization: "Bearer bz_live_x" } }))
      .rejects.toMatchObject({ code: "invalid_api_target", status: 403 });
    expect(send).not.toHaveBeenCalled();
  });

  it("dentro da API leva a credencial da requisição e não segue redirecionamento", async () => {
    const { send, fetch } = remote();
    await fetch(`${BASE}/contacts`, { method: "GET", headers: { Authorization: "Bearer inicial" } });
    const init = send.mock.calls[0]![1]!;
    expect(new Headers(init.headers).get("Authorization")).toBe("Bearer bz_live_da_requisicao");
    expect(init.redirect).toBe("error");
  });

  it("dentro da API, rota fora da autorização OAuth é recusada", async () => {
    const send = vi.fn(async () => new Response(null));
    const oauth: ApiIdentity = { ...fullAccessIdentity, auth_type: "oauth", user_id: "u", client_id: "c", grant_id: "g", allowed_routes: ["GET /v1/contacts"] };
    const fetch = remoteFetch(async () => ({ credential: "t", identity: oauth }), new URL(BASE), send as typeof globalThis.fetch);
    await expect(fetch(`${BASE}/contacts/id`, { method: "DELETE" })).rejects.toBeInstanceOf(BotoZapError);
    expect(send).not.toHaveBeenCalled();
  });

  it("upload de arquivo do agente pelo SDK: o PUT na URL assinada sai sem credencial", async () => {
    const id = "11111111-1111-4111-8111-111111111111";
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, init });
      if (url.endsWith("/ai/uploads")) return Response.json({ data: { upload_id: id, upload_url: "https://storage.test/file", headers: { "Content-Type": "image/jpeg" }, expires_at: "2999-01-01T00:00:00Z" } });
      if (url === "https://storage.test/file") return new Response(null, { status: 200 });
      return Response.json({ data: { id } });
    });
    const client = createClient({ apiKey: "bz_live_inicial", baseUrl: BASE, fetch, resolveRequestAuth: async () => requestAuthContext.getStore()! });
    await requestAuthContext.run(auth, () => client.ai.files.upload({
      customer_id: id, file: new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: "image/jpeg" }), file_name: "anel.jpg", name: "Anel", description: "Quando pedirem o anel.",
    }));
    const put = calls.find((call) => call.url === "https://storage.test/file")!;
    expect(new Headers(put.init?.headers).has("Authorization")).toBe(false);
    expect(put.init).toMatchObject({ method: "PUT", credentials: "omit", redirect: "error" });
    const api = calls.filter((call) => call.url.startsWith(BASE));
    expect(api.length).toBeGreaterThan(0);
    for (const call of api) expect(new Headers(call.init?.headers).get("Authorization")).toBe("Bearer bz_live_da_requisicao");
  });
});
