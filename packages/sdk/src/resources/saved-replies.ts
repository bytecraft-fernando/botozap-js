import type { BotoZap } from "../client.js";
import type { OffsetList, OffsetParams } from "../types.js";
/**
 * Uma mensagem da resposta: um texto, ou um arquivo da biblioteca do Cliente (`client.ai.files`) com a legenda. As
 * variáveis `{{nome}}` e `{{primeiro_nome}}` valem no texto e na legenda.
 */
export type SavedReplyMessage =
  | { type: "text"; text: string }
  | { type: "file"; file_id: string; caption?: string | null };
/** Only shared replies are exposed to account API keys. Personal replies stay in the authenticated dashboard. */
export interface SavedReply {
  id: string;
  customer_id: string | null;
  owner_user_id: null;
  title: string;
  /** O texto; na resposta com `messages`, os textos e as legendas juntos. */
  body: string;
  /** As mensagens, na ordem em que saem; `null` na resposta de um texto só. */
  messages: SavedReplyMessage[] | null;
  shortcut: string | null;
  created_at: string;
  updated_at: string;
}
export interface SavedReplyInput {
  title: string;
  /** Um texto só, até 4096 caracteres. Envie `body` ou `messages`. */
  body?: string;
  /** De 1 a 10 mensagens, no lugar de `body`. Com arquivo, `customer_id` é obrigatório. */
  messages?: SavedReplyMessage[];
  shortcut?: string | null;
  customer_id?: string | null;
}
export interface SavedReplyQuery extends OffsetParams {
  query?: string;
  customer_id?: string | "account";
  include_account?: boolean;
}
export class SavedReplies {
  /** @internal Use o recurso que o `BotoZap` já monta, como `client.calendar`. */
  constructor(private readonly client: BotoZap) {}
  list(params: SavedReplyQuery = {}): Promise<OffsetList<SavedReply>> {
    return this.client.requestOffsetList("GET", "/saved-replies", {
      query: {
        ...params,
        include_account:
          params.include_account === undefined
            ? undefined
            : String(params.include_account),
      },
    });
  }
  get(id: string): Promise<SavedReply> {
    return this.client.requestItem(
      "GET",
      `/saved-replies/${encodeURIComponent(id)}`,
    );
  }
  create(input: SavedReplyInput): Promise<SavedReply> {
    return this.client.requestItem("POST", "/saved-replies", { body: input });
  }
  update(
    id: string,
    input: Partial<SavedReplyInput> & { expected_updated_at: string },
  ): Promise<SavedReply> {
    return this.client.requestItem(
      "PATCH",
      `/saved-replies/${encodeURIComponent(id)}`,
      { body: input },
    );
  }
  delete(id: string, input: { expected_updated_at: string }): Promise<void> {
    return this.client.request(
      "DELETE",
      `/saved-replies/${encodeURIComponent(id)}`,
      { body: input },
    );
  }
}
