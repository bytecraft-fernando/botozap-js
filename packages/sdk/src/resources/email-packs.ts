import type { BotoZap } from "../client.js";
import type { EmailPack, EmailPackPix } from "../types.js";

/** Quem paga: só na Conta que ainda não pagou nada pelo BotoZap. */
export interface CreateEmailPackParams {
  cpf_cnpj?: string;
  email?: string;
}

/**
 * Pacotes de e-mails de um Cliente (`/v1/customers/{id}/email_packs`), em prévia e nos
 * planos pagos: 10 mil e-mails por Pix (hoje R$ 29), sem mensalidade, usados depois dos incluídos no
 * mês. Pedem chave de API com `billing:read` ou `billing:write`; não funcionam por OAuth.
 */
export class EmailPacks {
  /** @internal Use o recurso que o `BotoZap` já monta, como `client.calendar`. */
  constructor(private readonly client: BotoZap) {}

  /** Os Pix que o Cliente ainda pode pagar, do mais novo para o mais antigo. */
  list(customerId: string): Promise<EmailPack[]> {
    return this.client.requestItem<EmailPack[]>("GET", ofCustomer(customerId));
  }

  /**
   * Gera o Pix de um pacote para o Cliente. O pedido repetido em 30 minutos devolve o
   * mesmo Pix, com o mesmo `id`; depois do pagamento, repetir gera outra cobrança. Em
   * 503 `provider_error` ou sem resposta, repita dentro dos 30 minutos: a lista vazia
   * não prova que não houve compra. `pix` nulo é o Pix já pago, esperando a confirmação.
   */
  create(customerId: string, params: CreateEmailPackParams = {}): Promise<EmailPackPix> {
    return this.client.requestItem<EmailPackPix>("POST", ofCustomer(customerId), { body: params });
  }

  /** Como está a compra. Para esperar o pagamento, repita esta leitura. */
  get(id: string): Promise<EmailPack> {
    return this.client.requestItem<EmailPack>("GET", path(id));
  }

  /** O código do Pix de novo. `pix` é nulo quando já foi pago ou a compra fechou. */
  getPix(id: string): Promise<EmailPackPix> {
    return this.client.requestItem<EmailPackPix>("GET", `${path(id)}/pix`);
  }

  /** Pergunta agora se o Pix foi pago. Sem precisar: os e-mails entram sozinhos quando o banco confirma. */
  check(id: string): Promise<EmailPack> {
    return this.client.requestItem<EmailPack>("POST", `${path(id)}/check`);
  }
}

const ofCustomer = (id: string) => `/customers/${encodeURIComponent(id)}/email_packs`;
const path = (id: string) => `/email_packs/${encodeURIComponent(id)}`;
