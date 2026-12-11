/**
 * Ponte fina para o SDK oficial `@botozap/sdk`.
 *
 * O servidor MCP NÃO fala HTTP diretamente: cada ferramenta chama um método do
 * `BotoZap` (o cliente do SDK), que cuida de auth (`Authorization: Bearer`),
 * query string, envelope de erro e desempacote de itens. Este módulo só expõe:
 *  - `createClient` — instancia o `BotoZap` a partir de `{ apiKey, baseUrl }`;
 *  - `Client` — o tipo do cliente, usado por `register`/tools;
 *  - `BotoZapError` — re-exportado para o `register` adaptar o `isError`.
 */
import { BotoZap, BotoZapError } from "@botozap/sdk";
import { routeAllowed, type RequestAuthContext } from "./auth-context.js";

export { BotoZapError };

/** Tipo do cliente do SDK usado pelas ferramentas. */
export type Client = BotoZap;

/**
 * Base padrão da API pública. O SDK já usa o mesmo default; mantemos a constante
 * aqui só para a config por ambiente (`BOTOZAP_API_URL`) ser explícita.
 */
export const DEFAULT_API_URL = "https://botozap.com.br/api/v1";

export interface ClientOptions {
  apiKey: string;
  baseUrl?: string;
  /** Injeta um fetch (usado pelos testes de integração). Prod → global do SDK. */
  fetch?: typeof fetch;
  /** Remote requests supply isolated credentials and current API authority. */
  resolveRequestAuth?: () => Promise<RequestAuthContext>;
}

/**
 * Recusa com código, da API ou do próprio MCP. O SDK dá `http_error` à resposta
 * de erro sem o envelope `{ error }` da API: o 401 ou o 403 assim vem de algo no
 * caminho (WAF, CDN, proxy) e não diz nada da credencial.
 */
export function isApiRefusal(error: unknown, status: 401 | 403): boolean {
  return error instanceof BotoZapError && error.status === status && error.code !== "http_error";
}

/** Instancia o cliente do SDK. `baseUrl` indefinido → default do SDK. */
export function createClient(options: ClientOptions): Client {
  return new BotoZap({
    apiKey: options.apiKey,
    baseUrl: options.baseUrl,
    fetch: options.resolveRequestAuth
      ? remoteFetch(options.resolveRequestAuth, new URL(options.baseUrl ?? DEFAULT_API_URL), options.fetch ?? globalThis.fetch)
      : options.fetch,
  });
}

/**
 * Rota `/v1/...` de um destino dentro da base da API, ou `null` fora dela.
 * Só esse destino recebe a credencial e passa pela lista de rotas.
 */
function apiRoute(url: URL, base: URL): string | null {
  const prefix = base.pathname.replace(/\/$/, "");
  if (url.origin !== base.origin || !url.pathname.startsWith(prefix + "/")) return null;
  return "/v1" + url.pathname.slice(prefix.length);
}

/**
 * Fetch do modo remoto. A decisão é pelo destino, não pela forma do pedido do
 * SDK: dentro da base da API vai a credencial da requisição, depois de conferir
 * a rota; fora dela (o upload numa URL assinada) o pedido segue sem credencial,
 * sem cookies e sem redirecionamento, e é recusado se levar `Authorization`.
 */
export function remoteFetch(
  resolveRequestAuth: () => Promise<RequestAuthContext>,
  base: URL,
  send: typeof fetch,
): typeof fetch {
  return async (input, init) => {
    const route = apiRoute(new URL(String(input)), base);
    if (route === null) {
      if (new Headers(init?.headers).has("Authorization")) {
        throw new BotoZapError("invalid_api_target", "Destino da API inválido.", 403);
      }
      return send(input, { ...init, credentials: "omit", redirect: "error" });
    }
    const auth = await resolveRequestAuth();
    if (!routeAllowed(auth.identity, init?.method ?? "GET", route)) {
      throw new BotoZapError("forbidden_scope", "Esta autorização não permite a operação.", 403);
    }
    const headers = new Headers(init?.headers);
    headers.set("Authorization", `Bearer ${auth.credential}`);
    return send(input, { ...init, headers, redirect: "error" });
  };
}
