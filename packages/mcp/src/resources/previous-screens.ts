/**
 * A tela abre também por um endereço anterior. O endereço muda com o conteúdo da
 * tela (ver `versioned-ui.ts`), e o app pode guardar o que leu antes: ele pede um
 * endereço que este servidor já não anuncia. A resposta é a tela atual.
 */
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { ReadResourceRequestSchema, type ReadResourceRequest, type ReadResourceResult } from "@modelcontextprotocol/sdk/types.js";
import { currentScreenUri } from "./versioned-ui.js";

type ReadHandler = (request: ReadResourceRequest, extra: unknown) => Promise<ReadResourceResult>;

/**
 * Troca o endereço anterior pelo atual e entrega a leitura ao tratador do SDK, que
 * aplica as mesmas recusas do endereço atual: tela não registrada ou desligada para
 * a conta. Um resource template faria o mesmo, mas o SDK o publicaria em
 * `resources/templates/list` e só mostraria à regra o endereço já normalizado.
 *
 * Chame antes de declarar ou registrar qualquer resource: é nessa hora que o SDK
 * instala o tratador de `resources/read`.
 */
export function openScreensByPreviousAddress(server: McpServer): void {
  const protocol = server.server;
  const setRequestHandler = protocol.setRequestHandler.bind(protocol) as (schema: unknown, handler: unknown) => void;
  protocol.setRequestHandler = ((schema: unknown, handler: unknown) =>
    setRequestHandler(schema, schema === ReadResourceRequestSchema ? readingCurrentScreen(handler as ReadHandler) : handler)
  ) as typeof protocol.setRequestHandler;
}

function readingCurrentScreen(read: ReadHandler): ReadHandler {
  return async (request, extra) => {
    const requested = request.params.uri;
    const current = currentScreenUri(requested);
    if (!current || current === requested) return read(request, extra);
    const result = await read({ ...request, params: { ...request.params, uri: current } }, extra);
    return { ...result, contents: result.contents.map((content) => ({ ...content, uri: requested })) };
  };
}
