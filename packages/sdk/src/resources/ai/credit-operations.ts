import type { AiOperation } from "./operations.js";
import { invalidRequest } from "../../errors.js";

const credit = "/ai/credit";
const topups = `${credit}/topups`;
const id = { type: "uuid", optional: false };

export const CREDIT_OPERATIONS = [
  {
    group: "credit", name: "get", method: "GET", path: credit, shape: "item",
    scope: "agents:read", fields: {},
    description: "Lê o saldo do crédito de IA da Conta, o gasto por Cliente, a estimativa de respostas, os pacotes e os preços. Com chave própria, mostra só o saldo guardado.",
  },
  {
    group: "credit", name: "entries", method: "GET", path: `${credit}/entries`, shape: "item",
    scope: "agents:read",
    fields: {
      month: { type: "creditMonth", optional: true },
      customer_id: { type: "uuid", optional: true },
      type: { type: "all|in|out", optional: true },
    },
    description: "Lê até 500 linhas do extrato, das mais recentes às mais antigas. Mês de 2000-01 a 2999-12 (padrão atual em Brasília), Cliente opcional, entradas (in), saídas (out) ou tudo (all, padrão). Confira truncated.",
  },
  {
    group: "credit", name: "listTopups", method: "GET", path: topups, shape: "item",
    scope: "billing:read", fields: {},
    description: "Lista os Pix que ainda podem ser pagos, do mais novo ao mais antigo.",
  },
  {
    group: "credit", name: "createTopup", method: "POST", path: topups, shape: "item",
    scope: "billing:write",
    fields: {
      pack: { type: "20|50|100", optional: false },
      cpf_cnpj: { type: "payerDocument", optional: true },
      email: { type: "payerEmail", optional: true },
    },
    description: "Cria uma cobrança Pix de R$ 20, 50 ou 100 sem movimentar dinheiro. Não é destrutiva. Só reaproveita a recarga da mesma Conta e valor criada há menos de 30 minutos e ainda em preparação, envio, pendente ou com resultado incerto. Se já estiver paga, repetir pode gerar outra cobrança. Em 429, 502 ou queda de rede, consulte a recarga pelo ID, a lista de abertas ou o extrato antes de pedir de novo. CPF ou CNPJ e e-mail de quem paga só valem na primeira cobrança, para cadastro no Asaas. Até 5 pedidos em 10 minutos por Conta.",
  },
  {
    group: "credit", name: "getTopup", method: "GET", path: `${topups}/:id`, shape: "item",
    scope: "billing:read", fields: { id },
    description: "Consulta o estado da recarga em qualquer plano, sem chamar o Asaas. Quando paga, traz o saldo.",
  },
  {
    group: "credit", name: "getTopupPix", method: "GET", path: `${topups}/:id/pix`, shape: "item",
    scope: "billing:read", fields: { id },
    description: "Consulta o Asaas para mostrar o Pix aberto de novo. Se já pago ou fechado, pix vem nulo. Divide com a conferência o limite de 5 consultas em 10 minutos por Conta.",
  },
  {
    group: "credit", name: "checkTopup", method: "POST", path: `${topups}/:id/check`, shape: "bodyless",
    scope: "billing:write", fields: { id },
    description: "Confere o pagamento no Asaas e credita o Pix recebido. Divide com a nova consulta do código o limite de 5 consultas em 10 minutos por Conta.",
  },
] as const satisfies readonly AiOperation[];

/** Evita levar dados de quem paga na URL de uma leitura ou aceitar a Conta no corpo. */
export function assertCreditInput(op: AiOperation, input: Record<string, unknown>) {
  if (Object.keys(input).some((key) => !Object.hasOwn(op.fields, key)))
    throw invalidRequest("Campo não permitido nesta operação de crédito de IA.");
  if (input.id === "." || input.id === "..")
    throw invalidRequest("ID de recarga inválido.");
}
