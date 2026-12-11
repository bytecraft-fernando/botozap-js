import type { BotoZap } from "../client.js";
export type StageColor = "zinc" | "green" | "amber" | "pink";
export interface ContactStage {
  id: string;
  /** Só as quatro etapas padrão têm chave fixa; a criada pelo cliente vem `null`. */
  key: string | null;
  label: string;
  color: StageColor | (string & {});
  position: number;
  /**
   * Regra da etapa: para onde o contato vai quando manda mensagem estando nela.
   * `null` não move. Só outra etapa do mesmo Cliente.
   */
  on_reply_stage_id: string | null;
}
export interface ContactField {
  id: string;
  key: string;
  label: string;
  type: "text" | "number" | "boolean" | "date" | (string & {});
  position: number;
  created_at: string;
}
export class ContactStages {
  /** @internal Use o recurso que o `BotoZap` já monta, como `client.calendar`. */
  constructor(private readonly client: BotoZap) {}
  list(params: { customer_id?: string } = {}): Promise<ContactStage[]> {
    return this.client.requestItem("GET", "/contact-stages", {
      query: { ...params },
    });
  }
  create(input: {
    customer_id?: string;
    label: string;
    color: StageColor;
  }): Promise<ContactStage> {
    return this.client.requestItem("POST", "/contact-stages", { body: input });
  }
  update(
    id: string,
    input: {
      customer_id?: string;
      label?: string;
      color?: StageColor;
      position?: number;
      /** Etapa para onde o contato vai quando manda mensagem; `null` desliga. */
      on_reply_stage_id?: string | null;
    },
  ): Promise<ContactStage> {
    return this.client.requestItem(
      "PATCH",
      `/contact-stages/${encodeURIComponent(id)}`,
      { body: input },
    );
  }
  delete(id: string, params: { customer_id?: string } = {}): Promise<void> {
    return this.client.request(
      "DELETE",
      `/contact-stages/${encodeURIComponent(id)}`,
      { query: { ...params } },
    );
  }
  reorder(input: {
    customer_id?: string;
    stage_ids: string[];
  }): Promise<ContactStage[]> {
    return this.client.requestItem("PATCH", "/contact-stages/reorder", {
      body: input,
    });
  }
}
export class ContactFields {
  /** @internal Use o recurso que o `BotoZap` já monta, como `client.calendar`. */
  constructor(private readonly client: BotoZap) {}
  list(): Promise<ContactField[]> {
    return this.client.requestItem("GET", "/contact-fields");
  }
  create(input: {
    label: string;
    type?: ContactField["type"];
    key?: string;
  }): Promise<ContactField> {
    return this.client.requestItem("POST", "/contact-fields", { body: input });
  }
  update(
    id: string,
    input: { label?: string; position?: number },
  ): Promise<ContactField> {
    return this.client.requestItem(
      "PATCH",
      `/contact-fields/${encodeURIComponent(id)}`,
      { body: input },
    );
  }
  delete(id: string): Promise<void> {
    return this.client.request(
      "DELETE",
      `/contact-fields/${encodeURIComponent(id)}`,
    );
  }
}
