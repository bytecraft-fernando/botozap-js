import { CREDIT_OPERATIONS } from "./credit-operations.js";

export interface AiField {
  type: string;
  optional: boolean;
}
export interface AiOperation {
  group: string;
  name: string;
  method: string;
  path: string;
  shape: string;
  /** Required API scope when it differs from the method default (GET = read, others = write). */
  scope?: "agents:read" | "agents:write" | "billing:read" | "billing:write";
  description: string;
  fields: Record<string, AiField>;
}
const knowledgeSearchErrors =
  "Em 422, siga o código. Para insufficient_credit, adicione saldo de IA no BotoZap. Para budget_exceeded, peça ao Administrador que aumente o limite mensal do Cliente, inclusive com chave própria. " +
  "Na chave própria do Cliente, revalide a chave em embedding_key_rejected ou reponha o crédito na OpenAI em embedding_quota_exhausted. Em invalid, corrija a entrada. " +
  "Em 503 embedding_unavailable ou unavailable, tente de novo em alguns minutos.";
const knowledgeSourceErrors =
  "Após a reposição do saldo (insufficient_credit) ou o aumento do limite mensal do Cliente (budget_exceeded), aguarde as tentativas da fila e releia a fonte. Use reindex só se status continuar failed e last_error ainda indicar a mesma recusa.";

/** Explicit public routes, checked against the API candidate. */
export const AI_OPERATIONS: readonly AiOperation[] = [
  {
    group: "agents",
    name: "list",
    method: "GET",
    path: "/ai/agents",
    shape: "offset",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      page: {
        type: "number",
        optional: true,
      },
      per_page: {
        type: "number",
        optional: true,
      },
    },
  },
  {
    group: "agents",
    name: "get",
    method: "GET",
    path: "/ai/agents/:id",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "agents",
    name: "create",
    method: "POST",
    path: "/ai/agents",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      name: {
        type: "string",
        optional: false,
      },
      description: {
        type: "string",
        optional: true,
      },
      config: {
        type: "agentConfig",
        optional: true,
      },
    },
  },
  {
    group: "agents",
    name: "saveDraft",
    method: "PUT",
    path: "/ai/agents/:id",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      name: {
        type: "string",
        optional: false,
      },
      description: {
        type: "string",
        optional: true,
      },
      config: {
        type: "agentConfig",
        optional: true,
      },
      expected_revision: {
        type: "revision",
        optional: true,
      },
    },
  },
  {
    group: "agents",
    name: "publish",
    method: "POST",
    path: "/ai/agents/:id/publish",
    shape: "item",
    description:
      "Publica versão e altera próximos atendimentos; confira a versão antes de executar.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      expected_revision: {
        type: "revision",
        optional: false,
      },
      version_id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "agents",
    name: "restore",
    method: "POST",
    path: "/ai/agents/:id/restore",
    shape: "item",
    description: "Restaura versão para edição; não ativa atendimento.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      version_id: {
        type: "uuid",
        optional: false,
      },
      expected_draft_revision: {
        type: "revision",
        optional: true,
      },
    },
  },
  {
    group: "agents",
    name: "duplicate",
    method: "POST",
    path: "/ai/agents/:id/duplicate",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      name: {
        type: "string",
        optional: false,
      },
    },
  },
  {
    group: "agents",
    name: "operation",
    method: "POST",
    path: "/ai/agents/:id/operation",
    shape: "item",
    description:
      "Ativar automático pode enviar respostas; exige intenção explícita do usuário.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      expected_revision: {
        type: "revision",
        optional: false,
      },
      mode: {
        type: "automatic|assisted",
        optional: false,
      },
      paused: {
        type: "boolean",
        optional: false,
      },
    },
  },
  {
    group: "agents",
    name: "archive",
    method: "POST",
    path: "/ai/agents/:id/archive",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      expected_revision: {
        type: "revision",
        optional: false,
      },
      archived: {
        type: "boolean",
        optional: false,
      },
    },
  },
  {
    group: "agents",
    name: "preview",
    method: "POST",
    path: "/ai/agents/:id/preview",
    shape: "item",
    description:
      "Teste livre BYOK sem enviar ao WhatsApp; ferramentas simuladas. Preserve operation_key UUID em resultado incerto.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      version_id: {
        type: "uuid",
        optional: false,
      },
      operation_key: {
        type: "uuid",
        optional: false,
      },
      messages: {
        type: "messages",
        optional: false,
      },
    },
  },
  {
    group: "credentials",
    name: "list",
    method: "GET",
    path: "/ai/credentials",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "credentials",
    name: "get",
    method: "GET",
    path: "/ai/credentials/:id",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "credentials",
    name: "create",
    method: "POST",
    path: "/ai/credentials",
    shape: "item",
    description:
      "Cria credencial própria no Vault; a resposta nunca contém a chave.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      provider: {
        type: "provider",
        optional: false,
      },
      label: {
        type: "string",
        optional: false,
      },
      key: {
        type: "secret",
        optional: false,
      },
    },
  },
  {
    group: "credentials",
    name: "update",
    method: "PATCH",
    path: "/ai/credentials/:id",
    shape: "item",
    description:
      "Rotação mantém ID; envie key sozinha ou label/active. CAS obrigatório.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      expected_revision: {
        type: "revision",
        optional: false,
      },
      key: {
        type: "secret",
        optional: true,
      },
      label: {
        type: "string",
        optional: true,
      },
      active: {
        type: "boolean",
        optional: true,
      },
    },
  },
  {
    group: "credentials",
    name: "revalidate",
    method: "POST",
    path: "/ai/credentials/:id/revalidate",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      expected_revision: {
        type: "revision",
        optional: false,
      },
    },
  },
  {
    group: "credentials",
    name: "remove",
    method: "DELETE",
    path: "/ai/credentials/:id",
    shape: "empty",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      expected_revision: {
        type: "revision",
        optional: false,
      },
    },
  },
  {
    group: "providers",
    name: "get",
    method: "GET",
    path: "/ai/providers",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "providers",
    name: "saveBinding",
    method: "PUT",
    path: "/ai/providers",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      purpose: {
        type: "configurablePurpose",
        optional: false,
      },
      provider: {
        type: "provider",
        optional: false,
      },
      model: {
        type: "string",
        optional: false,
      },
      credential_id: {
        type: "uuid",
        optional: false,
      },
      fallback: {
        type: "binding",
        optional: true,
      },
    },
  },
  {
    group: "providers",
    name: "removeBinding",
    method: "DELETE",
    path: "/ai/providers",
    shape: "empty",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      purpose: {
        type: "configurablePurpose",
        optional: false,
      },
    },
  },
  {
    group: "providers",
    name: "models",
    method: "GET",
    path: "/ai/providers/:provider/models",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      provider: {
        type: "provider",
        optional: false,
      },
      credential_id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "executions",
    name: "list",
    method: "GET",
    path: "/ai/executions",
    shape: "offset",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      page: {
        type: "number",
        optional: true,
      },
      per_page: {
        type: "number",
        optional: true,
      },
      agent_id: {
        type: "uuid",
        optional: true,
      },
      status: {
        type: "string",
        optional: true,
      },
    },
  },
  {
    group: "executions",
    name: "get",
    method: "GET",
    path: "/ai/executions/:id",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      agent_id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "executions",
    name: "decide",
    method: "POST",
    path: "/ai/executions/:id/decision",
    shape: "item",
    description:
      "Aprova plano imutável e pode enviar resposta; confirme conteúdo com usuário. Operador executa ações sem enviar. Ator é a chave autenticada.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      agent_id: {
        type: "uuid",
        optional: false,
      },
      decision: {
        type: "approve|reject",
        optional: false,
      },
    },
  },
  {
    group: "knowledge",
    name: "list",
    method: "GET",
    path: "/ai/knowledge",
    shape: "item",
    description: `Lista as fontes de conhecimento. ${knowledgeSourceErrors}`,
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "knowledge",
    name: "get",
    method: "GET",
    path: "/ai/knowledge/:id",
    shape: "item",
    description: `Lê a fonte de conhecimento e suas versões. ${knowledgeSourceErrors}`,
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "knowledge",
    name: "create",
    method: "POST",
    path: "/ai/knowledge",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      name: {
        type: "string",
        optional: false,
      },
      kind: {
        type: "text|faq|document|catalog|conversation",
        optional: false,
      },
      text: {
        type: "string",
        optional: false,
      },
    },
  },
  {
    group: "knowledge",
    name: "update",
    method: "PATCH",
    path: "/ai/knowledge/:id",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      expected_revision: {
        type: "revision",
        optional: false,
      },
      name: {
        type: "string",
        optional: true,
      },
      active: {
        type: "boolean",
        optional: true,
      },
      text: {
        type: "string",
        optional: true,
      },
    },
  },
  {
    group: "knowledge",
    name: "remove",
    method: "DELETE",
    path: "/ai/knowledge/:id",
    shape: "empty",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      expected_revision: {
        type: "revision",
        optional: false,
      },
    },
  },
  {
    group: "knowledge",
    name: "reindex",
    method: "POST",
    path: "/ai/knowledge/:id/reindex",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      expected_revision: {
        type: "revision",
        optional: false,
      },
    },
  },
  {
    group: "knowledge",
    name: "chunks",
    method: "GET",
    path: "/ai/knowledge/:id/chunks",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "knowledge",
    name: "search",
    method: "POST",
    path: "/ai/knowledge/search",
    shape: "item",
    scope: "agents:read",
    description:
      `Busca somente nas fontes permitidas. Pode gerar embeddings com saldo de IA ou chave própria. ${knowledgeSearchErrors}`,
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      source_ids: {
        type: "uuids",
        optional: false,
      },
      query: {
        type: "string",
        optional: false,
      },
      top_k: {
        type: "number",
        optional: true,
      },
      threshold: {
        type: "number",
        optional: true,
      },
    },
  },
  {
    group: "knowledge",
    name: "upload",
    method: "POST",
    path: "/ai/knowledge/upload",
    shape: "multipart",
    description: "Upload de documento de até 20 MiB para indexação BYOK.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      name: {
        type: "string",
        optional: false,
      },
      file: {
        type: "file",
        optional: false,
      },
      file_name: {
        type: "string",
        optional: false,
      },
    },
  },
  {
    group: "memory",
    name: "get",
    method: "GET",
    path: "/ai/memory",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "memory",
    name: "publish",
    method: "PUT",
    path: "/ai/memory",
    shape: "item",
    description: "Publica nova memória de negócio versionada.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      expected_revision: {
        type: "revision",
        optional: false,
      },
      content: {
        type: "string",
        optional: false,
      },
    },
  },
  {
    group: "memory",
    name: "setEnabled",
    method: "PATCH",
    path: "/ai/memory",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      expected_revision: {
        type: "revision",
        optional: false,
      },
      enabled: {
        type: "boolean",
        optional: false,
      },
    },
  },
  {
    group: "memory",
    name: "versions",
    method: "GET",
    path: "/ai/memory/versions",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "memory",
    name: "entries",
    method: "GET",
    path: "/ai/memory/entries",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      status: {
        type: "active|pending|archived",
        optional: true,
      },
      contact_id: {
        type: "uuid",
        optional: true,
      },
    },
  },
  {
    group: "memory",
    name: "createEntry",
    method: "POST",
    path: "/ai/memory/entries",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      title: {
        type: "string",
        optional: false,
      },
      body: {
        type: "string",
        optional: false,
      },
      contact_id: {
        type: "uuid",
        optional: true,
      },
    },
  },
  {
    group: "memory",
    name: "updateEntry",
    method: "PATCH",
    path: "/ai/memory/entries/:id",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      expected_revision: {
        type: "revision",
        optional: false,
      },
      title: {
        type: "string",
        optional: false,
      },
      body: {
        type: "string",
        optional: false,
      },
    },
  },
  {
    group: "memory",
    name: "archiveEntry",
    method: "DELETE",
    path: "/ai/memory/entries/:id",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      expected_revision: {
        type: "revision",
        optional: false,
      },
    },
  },
  {
    group: "memory",
    name: "approveEntry",
    method: "POST",
    path: "/ai/memory/entries/:id/approve",
    shape: "item",
    description:
      "Aprova memória pendente após revisão explícita; ator é chave autenticada de owner/admin atual.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      expected_revision: {
        type: "revision",
        optional: false,
      },
    },
  },
  {
    group: "skills",
    name: "list",
    method: "GET",
    path: "/ai/skills",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "skills",
    name: "get",
    method: "GET",
    path: "/ai/skills/:id",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "skills",
    name: "create",
    method: "POST",
    path: "/ai/skills",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      name: {
        type: "string",
        optional: false,
      },
      description: {
        type: "string",
        optional: false,
      },
      body: {
        type: "string",
        optional: false,
      },
      matcher: {
        type: "matcher",
        optional: false,
      },
      active: {
        type: "boolean",
        optional: true,
      },
    },
  },
  {
    group: "skills",
    name: "update",
    method: "PATCH",
    path: "/ai/skills/:id",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      expected_revision: {
        type: "revision",
        optional: false,
      },
      name: {
        type: "string",
        optional: false,
      },
      description: {
        type: "string",
        optional: false,
      },
      body: {
        type: "string",
        optional: false,
      },
      matcher: {
        type: "matcher",
        optional: false,
      },
      active: {
        type: "boolean",
        optional: true,
      },
    },
  },
  {
    group: "skills",
    name: "remove",
    method: "DELETE",
    path: "/ai/skills/:id",
    shape: "empty",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      expected_revision: {
        type: "revision",
        optional: false,
      },
    },
  },
  {
    group: "skills",
    name: "versions",
    method: "GET",
    path: "/ai/skills/:id/versions",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "skills",
    name: "reference",
    method: "GET",
    path: "/ai/skills/:id/references",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      version_id: {
        type: "uuid",
        optional: false,
      },
      path: {
        type: "string",
        optional: false,
      },
    },
  },
  {
    group: "skills",
    name: "importZip",
    method: "POST",
    path: "/ai/skills/import",
    shape: "multipart",
    description:
      "Importa pacote ZIP até 5 MiB; substituir exige id e expected_revision juntos.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: true,
      },
      expected_revision: {
        type: "revision",
        optional: true,
      },
      file: {
        type: "file",
        optional: false,
      },
      file_name: {
        type: "string",
        optional: false,
      },
    },
  },
  {
    group: "followupFlows",
    name: "list",
    method: "GET",
    path: "/ai/followup-flows",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "followupFlows",
    name: "get",
    method: "GET",
    path: "/ai/followup-flows/:id",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "followupFlows",
    name: "create",
    method: "POST",
    path: "/ai/followup-flows",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      name: {
        type: "string",
        optional: false,
      },
      graph: {
        type: "graph",
        optional: false,
      },
      settings: {
        type: "flowSettings",
        optional: false,
      },
    },
  },
  {
    group: "followupFlows",
    name: "update",
    method: "PUT",
    path: "/ai/followup-flows/:id",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      expected_revision: {
        type: "revision",
        optional: false,
      },
      name: {
        type: "string",
        optional: false,
      },
      graph: {
        type: "graph",
        optional: false,
      },
      settings: {
        type: "flowSettings",
        optional: false,
      },
    },
  },
  {
    group: "followupFlows",
    name: "control",
    method: "PATCH",
    path: "/ai/followup-flows/:id",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      expected_revision: {
        type: "revision",
        optional: false,
      },
      status: {
        type: "active|paused|archived",
        optional: false,
      },
    },
  },
  {
    group: "followupFlows",
    name: "publish",
    method: "POST",
    path: "/ai/followup-flows/:id/publish",
    shape: "item",
    description:
      "Publica grafo validado; mensagens futuras respeitam consentimento, janelas e aprovação assistida.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      expected_revision: {
        type: "revision",
        optional: false,
      },
    },
  },
  {
    group: "followupFlows",
    name: "versions",
    method: "GET",
    path: "/ai/followup-flows/:id/versions",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "followupFlows",
    name: "rollback",
    method: "POST",
    path: "/ai/followup-flows/:id/rollback",
    shape: "item",
    description:
      "Restaura e publica uma nova versão atomicamente; confirme substituição do rascunho.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      expected_revision: {
        type: "revision",
        optional: false,
      },
      version_id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "followupFlows",
    name: "models",
    method: "GET",
    path: "/ai/followup-flows/from-model",
    shape: "item",
    description: "",
    fields: {},
  },
  {
    group: "followupFlows",
    name: "installModel",
    method: "POST",
    path: "/ai/followup-flows/from-model",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      model_id: {
        type: "string",
        optional: false,
      },
      name: {
        type: "string",
        optional: true,
      },
      stage_id: {
        type: "uuid",
        optional: true,
      },
    },
  },
  {
    group: "followups",
    name: "list",
    method: "GET",
    path: "/ai/followups/enrollments",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      flow_id: {
        type: "uuid",
        optional: true,
      },
      contact_id: {
        type: "uuid",
        optional: true,
      },
      status: {
        type: "string",
        optional: true,
      },
      limit: {
        type: "number",
        optional: true,
      },
    },
  },
  {
    group: "followups",
    name: "get",
    method: "GET",
    path: "/ai/followups/enrollments/:id",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "followups",
    name: "enroll",
    method: "POST",
    path: "/ai/followups/enrollments",
    shape: "item",
    description:
      "Inicia acompanhamento que pode enviar mensagens; preserve operation_key UUID.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      flow_id: {
        type: "uuid",
        optional: false,
      },
      contact_id: {
        type: "uuid",
        optional: false,
      },
      conversation_id: {
        type: "uuid",
        optional: false,
      },
      operation_key: {
        type: "uuid",
        optional: false,
      },
      agent_id: {
        type: "uuid",
        optional: true,
      },
      appointment_id: {
        type: "uuid",
        optional: true,
      },
    },
  },
  {
    group: "followups",
    name: "control",
    method: "POST",
    path: "/ai/followups/enrollments/:id/control",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      expected_revision: {
        type: "revision",
        optional: false,
      },
      action: {
        type: "pause|resume|postpone|skip|cancel",
        optional: false,
      },
      due_at: {
        type: "datetime",
        optional: true,
      },
      branch_id: {
        type: "string",
        optional: true,
      },
      note: {
        type: "string",
        optional: true,
      },
    },
  },
  {
    group: "followups",
    name: "decideEffect",
    method: "POST",
    path: "/ai/followups/effects/:id/decision",
    shape: "item",
    description:
      "Aprova/rejeita mensagem imutável após revisão. Não aceita texto substituto nem actor_id.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      approve: {
        type: "boolean",
        optional: false,
      },
    },
  },
  {
    group: "followups",
    name: "resolveEffect",
    method: "POST",
    path: "/ai/followups/effects/:id/resolve",
    shape: "item",
    description:
      "Concilia resultado incerto com evidência. Sem dispatch só cancelled; sent exige wamid. Nunca reenvia unknown.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      outcome: {
        type: "sent|rejected|cancelled",
        optional: false,
      },
      note: {
        type: "evidence",
        optional: false,
      },
      wamid: {
        type: "string",
        optional: true,
      },
    },
  },
  {
    group: "routers",
    name: "list",
    method: "GET",
    path: "/ai/routers",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "routers",
    name: "get",
    method: "GET",
    path: "/ai/routers/:id",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "routers",
    name: "create",
    method: "POST",
    path: "/ai/routers",
    shape: "item",
    description:
      "Cria um roteador. Na Conta marcada no crédito, a plataforma classifica e config.classifier é opcional (ausente, null, vazio ou completo). Na Conta sem a marca, informe o classificador completo.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      config: {
        type: "routerConfig",
        optional: false,
      },
    },
  },
  {
    group: "routers",
    name: "update",
    method: "PUT",
    path: "/ai/routers/:id",
    shape: "item",
    description:
      "Editar um roteador ativo invalida imediatamente as classificações da revisão anterior. Na Conta marcada no crédito, omitir config.classifier mantém o gravado se o provedor ainda estiver no catálogo. Se foi descontinuado, a API limpa modelo e credencial. Use null ou vazio para limpar. Na Conta sem a marca, informe o classificador completo.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      expected_revision: {
        type: "revision",
        optional: false,
      },
      config: {
        type: "routerConfig",
        optional: false,
      },
    },
  },
  {
    group: "routers",
    name: "archive",
    method: "DELETE",
    path: "/ai/routers/:id",
    shape: "item",
    description:
      "Desativa e arquiva preservando histórico; não ativa outro responsável.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      expected_revision: {
        type: "revision",
        optional: false,
      },
    },
  },
  {
    group: "routers",
    name: "operation",
    method: "POST",
    path: "/ai/routers/:id/operation",
    shape: "item",
    description:
      "Tomar canal exige confirmação explícita, replace_current e CAS expected_owner_agent_id; não substitui outro roteador.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      expected_revision: {
        type: "revision",
        optional: false,
      },
      active: {
        type: "boolean",
        optional: false,
      },
      replace_current: {
        type: "boolean",
        optional: true,
      },
      expected_owner_agent_id: {
        type: "nullableUuid",
        optional: true,
      },
    },
  },
  {
    group: "routers",
    name: "test",
    method: "POST",
    path: "/ai/routers/:id/test",
    shape: "item",
    description:
      "Classifica sem encaminhar nem enviar. Preserve o UUID da tentativa.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      text: {
        type: "string",
        optional: false,
      },
      request_key: {
        type: "uuid",
        optional: false,
      },
      sticky_agent_id: {
        type: "nullableUuid",
        optional: true,
      },
      sticky_intent: {
        type: "nullableString",
        optional: true,
      },
      last_sent_message: {
        type: "nullableString",
        optional: true,
      },
    },
  },
  {
    group: "routers",
    name: "activateMember",
    method: "POST",
    path: "/ai/routers/:id/members/:agent_id/activate",
    shape: "item",
    description: "Ativa membro sem criar vínculo direto com canal.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      expected_agent_revision: {
        type: "revision",
        optional: false,
      },
      agent_id: {
        type: "uuid",
        optional: false,
      },
      mode: {
        type: "automatic|assisted",
        optional: false,
      },
    },
  },
  {
    group: "cases",
    name: "list",
    method: "GET",
    path: "/ai/cases",
    shape: "offset",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      page: {
        type: "number",
        optional: true,
      },
      per_page: {
        type: "number",
        optional: true,
      },
      status: {
        type: "open|waiting|resolved|closed",
        optional: true,
      },
      kind: {
        type: "agendamento|duvida|problema|financeiro|acesso|outro",
        optional: true,
      },
      source: {
        type: "agent|guardrail|human|operator",
        optional: true,
      },
    },
  },
  {
    group: "cases",
    name: "get",
    method: "GET",
    path: "/ai/cases/:id",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "cases",
    name: "messages",
    method: "GET",
    path: "/ai/cases/:id/messages",
    shape: "offset",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      page: {
        type: "number",
        optional: true,
      },
      per_page: {
        type: "number",
        optional: true,
      },
      id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "cases",
    name: "update",
    method: "PATCH",
    path: "/ai/cases/:id",
    shape: "item",
    description:
      "Atualiza caso; resume_agent pode retomar automação e exige intenção explícita.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      expected_revision: {
        type: "number",
        optional: false,
      },
      status: {
        type: "open|waiting|resolved|closed",
        optional: true,
      },
      assigned_user_id: {
        type: "nullableUuid",
        optional: true,
      },
      message: {
        type: "string",
        optional: true,
      },
      resume_agent: {
        type: "boolean",
        optional: true,
      },
    },
  },
  {
    group: "alerts",
    name: "list",
    method: "GET",
    path: "/ai/alerts",
    shape: "offset",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      page: {
        type: "number",
        optional: true,
      },
      per_page: {
        type: "number",
        optional: true,
      },
      status: {
        type: "open|acknowledged|resolved",
        optional: true,
      },
      kind: {
        type: "alertKind",
        optional: true,
      },
      severity: {
        type: "info|warning|critical",
        optional: true,
      },
    },
  },
  {
    group: "alerts",
    name: "update",
    method: "PATCH",
    path: "/ai/alerts/:id",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      expected_revision: {
        type: "number",
        optional: false,
      },
      status: {
        type: "open|acknowledged|resolved",
        optional: false,
      },
    },
  },
  {
    group: "notices",
    name: "get",
    method: "GET",
    path: "/ai/notices",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "notices",
    name: "update",
    method: "PATCH",
    path: "/ai/notices",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      enabled: {
        type: "boolean",
        optional: false,
      },
      contact_id: {
        type: "nullableUuid",
        optional: false,
      },
      template_id: {
        type: "nullableUuid",
        optional: false,
      },
      variable_map: {
        type: "noticeMap",
        optional: false,
      },
      consent_confirmed: {
        type: "boolean",
        optional: false,
      },
      expected_revision: {
        type: "number",
        optional: false,
      },
    },
  },
  {
    group: "notices",
    name: "options",
    method: "GET",
    path: "/ai/notices/options",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "notices",
    name: "jobs",
    method: "GET",
    path: "/ai/notices/jobs",
    shape: "offset",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      page: {
        type: "number",
        optional: true,
      },
      per_page: {
        type: "number",
        optional: true,
      },
    },
  },
  {
    group: "notices",
    name: "test",
    method: "POST",
    path: "/ai/notices/test",
    shape: "item",
    description:
      "Envia template real ao destinatário autorizado. Exige confirmação explícita e confirm_send:true.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      operation_key: {
        type: "uuid",
        optional: false,
      },
      confirm_send: {
        type: "true",
        optional: false,
      },
    },
  },
  {
    group: "notices",
    name: "retry",
    method: "POST",
    path: "/ai/notices/jobs/:id/retry",
    shape: "item",
    description:
      "Reenfileira apenas falha confirmada; unknown não admite retry.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "proposals",
    name: "list",
    method: "GET",
    path: "/ai/proposals",
    shape: "offset",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      page: {
        type: "number",
        optional: true,
      },
      per_page: {
        type: "number",
        optional: true,
      },
      agent_id: {
        type: "uuid",
        optional: true,
      },
      status: {
        type: "pending|applied|rejected",
        optional: true,
      },
    },
  },
  {
    group: "proposals",
    name: "decide",
    method: "PATCH",
    path: "/ai/proposals/:id",
    shape: "item",
    description:
      "Aplicar playbook publica NOVA versão atomicamente; memória entra na base. Revise conteúdo e evidência, obtenha confirmação antes de aplicar.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      expected_revision: {
        type: "number",
        optional: false,
      },
      decision: {
        type: "apply|reject",
        optional: false,
      },
      reason: {
        type: "string",
        optional: true,
      },
    },
  },
  {
    group: "proposals",
    name: "analyze",
    method: "POST",
    path: "/ai/proposals/analyze",
    shape: "item",
    description:
      "Analisa execuções via BYOK e gera propostas pendentes, sem aprovação automática.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      agent_id: {
        type: "uuid",
        optional: false,
      },
      limit: {
        type: "number",
        optional: true,
      },
    },
  },
  {
    group: "proposals",
    name: "settings",
    method: "GET",
    path: "/ai/proposals/settings",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "proposals",
    name: "saveSettings",
    method: "PATCH",
    path: "/ai/proposals/settings",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      enabled: {
        type: "boolean",
        optional: false,
      },
      expected_revision: {
        type: "number",
        optional: false,
      },
    },
  },
  {
    group: "usage",
    name: "get",
    method: "GET",
    path: "/ai/usage",
    shape: "item",
    description:
      "Medições e estimativas de consumo. agent_id e purpose filtram. agents, handoff e p50/p95 diários são adicionais.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      from: {
        type: "datetime",
        optional: true,
      },
      to: {
        type: "datetime",
        optional: true,
      },
      agent_id: {
        type: "uuid",
        optional: true,
      },
      purpose: {
        type: "purpose",
        optional: true,
      },
    },
  },
  {
    group: "usage",
    name: "budget",
    method: "GET",
    path: "/ai/usage/budget",
    shape: "item",
    description: "Lê o teto mensal do Cliente. monthly_limit_brl, spent_brl e reserved_brl vêm nulos fora da Conta no crédito.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "usage",
    name: "saveBudget",
    method: "PATCH",
    path: "/ai/usage/budget",
    shape: "item",
    description:
      "Grava o teto mensal do Cliente. monthly_limit_usd é obrigatório mesmo em off. Reenvie o valor do GET para manter o teto em dólar ou null para apagá-lo. monthly_limit_brl só vale na Conta no crédito (positivo até 1 bilhão, com até duas casas, ou null para remover). Omitir monthly_limit_brl mantém o valor em reais. Em warn ou block, informe ao menos um valor.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      monthly_limit_usd: {
        type: "nullableNumber",
        optional: false,
      },
      monthly_limit_brl: {
        type: "monthlyLimitBrl",
        optional: true,
      },
      mode: {
        type: "off|warn|block",
        optional: false,
      },
      alarm_threshold_pct: {
        type: "number",
        optional: false,
      },
      expected_revision: {
        type: "number",
        optional: false,
      },
    },
  },
  {
    group: "usage",
    name: "rates",
    method: "GET",
    path: "/ai/usage/rates",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "usage",
    name: "saveRate",
    method: "PUT",
    path: "/ai/usage/rates",
    shape: "item",
    description:
      "Tarifas próprias: audio_pricing ausente preserva, null remove. Reservas de tokens são estimativas; o custo real pode excedê-las.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      provider: {
        type: "provider",
        optional: false,
      },
      model: {
        type: "string",
        optional: false,
      },
      input_usd_per_million: {
        type: "number",
        optional: false,
      },
      output_usd_per_million: {
        type: "number",
        optional: false,
      },
      cache_read_usd_per_million: {
        type: "number",
        optional: false,
      },
      cache_write_usd_per_million: {
        type: "number",
        optional: false,
      },
      audio_pricing: { type: "audioPricing", optional: true },
      expected_revision: {
        type: "number",
        optional: false,
      },
    },
  },
  {
    group: "usage",
    name: "reprice",
    method: "POST",
    path: "/ai/usage/rates/reprice",
    shape: "item",
    description:
      "Aplica tarifa própria a medições sem preço; não gera cobrança BotoZap. Exige confirmação.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      provider: {
        type: "provider",
        optional: false,
      },
      model: {
        type: "string",
        optional: false,
      },
      expected_revision: {
        type: "number",
        optional: false,
      },
      confirm: {
        type: "true",
        optional: false,
      },
    },
  },
  {
    group: "cases",
    name: "reply",
    method: "POST",
    path: "/ai/cases/:id/reply",
    shape: "item",
    description:
      "Decisão humana explícita: resolved/need_lead_info retomam o agente e podem enviar ao contato; escalate mantém atendimento humano. Revise texto e resultado com o usuário. Confira queued e queue_reason; não repita com outra UUID após resultado incerto.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      expected_revision: {
        type: "number",
        optional: false,
      },
      operation_key: {
        type: "uuid",
        optional: false,
      },
      action: {
        type: "resolved|need_lead_info|escalate",
        optional: false,
      },
      body: {
        type: "caseBody",
        optional: false,
      },
    },
  },
  {
    group: "cases",
    name: "consult",
    method: "POST",
    path: "/ai/cases/:id/chat",
    shape: "item",
    description:
      "Consulta interna paga no provedor próprio, sem ferramentas nem envio ao contato. Mesma UUID reconsulta o resultado sem nova inferência; unknown não autoriza repetir automaticamente.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      operation_key: {
        type: "uuid",
        optional: false,
      },
      question: {
        type: "caseQuestion",
        optional: false,
      },
    },
  },
  {
    group: "cases",
    name: "chatHistory",
    method: "GET",
    path: "/ai/cases/:id/chat",
    shape: "offset",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      page: {
        type: "number",
        optional: true,
      },
      per_page: {
        type: "number",
        optional: true,
      },
    },
  },
  {
    group: "knowledge",
    name: "importSource",
    method: "POST",
    path: "/ai/knowledge/import",
    shape: "item",
    description:
      "Importa serviços da Agenda, catálogo informado ou conversa autorizada. Conversa exige revisão humana do texto anonimizado, preview_hash atual e reviewed=true explícito; nunca confirme revisão por conta própria.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      name: {
        type: "string",
        optional: false,
      },
      kind: {
        type: "services|products|conversation",
        optional: false,
      },
      source_id: {
        type: "uuid",
        optional: true,
      },
      expected_revision: {
        type: "revisionZero",
        optional: true,
      },
      products: {
        type: "catalogProducts",
        optional: true,
      },
      conversation_id: {
        type: "uuid",
        optional: true,
      },
      permission_revision: {
        type: "revisionZero",
        optional: true,
      },
      preview_hash: {
        type: "sha256",
        optional: true,
      },
      reviewed: {
        type: "true",
        optional: true,
      },
    },
  },
  {
    group: "knowledge",
    name: "conversations",
    method: "GET",
    path: "/ai/knowledge/conversations",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "knowledge",
    name: "conversationPermission",
    method: "PATCH",
    path: "/ai/knowledge/conversations/:id/permission",
    shape: "item",
    description:
      "Autoriza/revoga reutilizar conversa encerrada como conhecimento. Exige decisão explícita do usuário; não autorize para contornar bloqueio.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      expected_revision: {
        type: "revisionZero",
        optional: false,
      },
      allowed: {
        type: "boolean",
        optional: false,
      },
    },
  },
  {
    group: "knowledge",
    name: "conversationPreview",
    method: "GET",
    path: "/ai/knowledge/conversations/:id/preview",
    shape: "item",
    description:
      "Retorna texto anonimizado e hash para revisão humana antes de importar. Não confirma a revisão nem indexa por si só.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "skills",
    name: "catalog",
    method: "GET",
    path: "/ai/skills/catalog",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "skills",
    name: "install",
    method: "POST",
    path: "/ai/skills/catalog/:slug/install",
    shape: "item",
    description:
      "Instala cópia de uma versão específica do catálogo de skills no Cliente autorizado.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      slug: {
        type: "string",
        optional: false,
      },
      version_id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "memory",
    name: "checkpoints",
    method: "GET",
    path: "/ai/memory/checkpoints",
    shape: "item",
    description:
      "Resumos de conversa, evidências e estado da compactação; sem conteúdo bruto de origem.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      agent_id: {
        type: "uuid",
        optional: true,
      },
      conversation_id: {
        type: "uuid",
        optional: true,
      },
    },
  },
  {
    group: "uploads",
    name: "prepare",
    method: "POST",
    path: "/ai/uploads",
    shape: "item",
    description:
      "Prepara upload direto. Envie bytes por PUT na URL assinada com os headers retornados, sem Authorization BotoZap. Guarde upload_id para finalizar a mesma importação. kind=file (foto JPG/PNG, vídeo MP4/MOV ou PDF até 25 MiB, para o agente mandar na conversa) exige name (até 80) e description (quando o agente deve mandar, até 500); caption é opcional (até 1.024 caracteres e 1.000 bytes). lookup=true (só kind=file) sobe como arquivo achado pelo nome: até 5.000 por cliente, nome único (409 file_name_taken), e o agente com file_lookup o procura pelo nome.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      kind: {
        type: "knowledge|skill|file",
        optional: false,
      },
      file_name: {
        type: "string",
        optional: false,
      },
      mime_type: {
        type: "string",
        optional: false,
      },
      byte_size: {
        type: "number",
        optional: false,
      },
      sha256: {
        type: "sha256",
        optional: false,
      },
      name: {
        type: "string",
        optional: true,
      },
      description: {
        type: "string",
        optional: true,
      },
      caption: {
        type: "string",
        optional: true,
      },
      lookup: {
        type: "boolean",
        optional: true,
      },
      skill_id: {
        type: "uuid",
        optional: true,
      },
      expected_revision: {
        type: "revision",
        optional: true,
      },
    },
  },
  {
    group: "uploads",
    name: "complete",
    method: "POST",
    path: "/ai/uploads/:id/complete",
    shape: "item",
    description:
      "Finaliza upload já enviado ao armazenamento. Preserve o mesmo id em timeout; não prepara nem envia arquivo novamente.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  // #498 agent parity: appended so existing indexes stay stable.
  {
    group: "alerts",
    name: "resolveBulk",
    method: "POST",
    path: "/ai/alerts/resolve",
    shape: "item",
    description:
      "Resolve em lote somente alertas criados até created_before que casam com filters (status open|acknowledged, kind, severity); até 500 por chamada e remaining indica o restante. Confirme o filtro com o usuário.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      created_before: {
        type: "datetime",
        optional: false,
      },
      filters: {
        type: "alertBulkFilters",
        optional: true,
      },
    },
  },
  {
    group: "cases",
    name: "events",
    method: "GET",
    path: "/ai/cases/:id/events",
    shape: "offset",
    description:
      "Linha do tempo tipada do caso, da mais antiga para a mais recente, com label leigo ao lado do kind.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      page: {
        type: "number",
        optional: true,
      },
      per_page: {
        type: "number",
        optional: true,
      },
      id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "commercialProposals",
    name: "list",
    method: "GET",
    path: "/ai/commercial-proposals",
    shape: "offset",
    description:
      "Propostas de próxima ação comercial. status decided reúne approved e dismissed.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      page: {
        type: "number",
        optional: true,
      },
      per_page: {
        type: "number",
        optional: true,
      },
      status: {
        type: "pending|approved|dismissed|superseded|decided",
        optional: true,
      },
      opportunity_id: {
        type: "uuid",
        optional: true,
      },
    },
  },
  {
    group: "commercialProposals",
    name: "request",
    method: "POST",
    path: "/ai/commercial-proposals",
    shape: "item",
    description:
      "Enfileira geração BYOK de proposta para o negócio; não altera o CRM. Reuse o mesmo request_key ao repetir (replayed). Exige CRM no plano.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      opportunity_id: {
        type: "uuid",
        optional: false,
      },
      request_key: {
        type: "requestKey",
        optional: false,
      },
    },
  },
  {
    group: "commercialProposals",
    name: "decide",
    method: "POST",
    path: "/ai/commercial-proposals/:id/decision",
    shape: "item",
    description:
      "approve aplica o efeito no CRM (etapa, tarefa ou retorno) atomicamente; apply_effect false aprova sem efeito. Revise e confirme com o usuário. seq é o lock: 409 proposal_changed exige reler. Repetir a mesma decisão devolve replayed:true sem reaplicar.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      decision: {
        type: "approve|dismiss",
        optional: false,
      },
      seq: {
        type: "number",
        optional: false,
      },
      note: {
        type: "string",
        optional: true,
      },
      apply_effect: {
        type: "boolean",
        optional: true,
      },
    },
  },
  {
    group: "commercialProposals",
    name: "jobs",
    method: "GET",
    path: "/ai/commercial-proposals/jobs",
    shape: "item",
    description: "Últimas 50 gerações de proposta comercial e seus erros.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "commercialProposals",
    name: "settings",
    method: "GET",
    path: "/ai/commercial-proposals/settings",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "commercialProposals",
    name: "saveSettings",
    method: "PATCH",
    path: "/ai/commercial-proposals/settings",
    shape: "item",
    description:
      "Liga/desliga a geração automática de propostas comerciais. CAS numérico.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      enabled: {
        type: "boolean",
        optional: false,
      },
      expected_revision: {
        type: "number",
        optional: false,
      },
    },
  },
  {
    group: "eligibility",
    name: "get",
    method: "GET",
    path: "/ai/eligibility",
    shape: "item",
    description: "Controle de acesso da IA: configurações e gate de cada canal.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "eligibility",
    name: "saveSettings",
    method: "PUT",
    path: "/ai/eligibility/settings",
    shape: "item",
    description:
      "Validade e origens de autorização. assignment_blocks_ai omitido preserva; false reduz a proteção e exige confirmação do usuário.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      expected_revision: {
        type: "revisionZero",
        optional: false,
      },
      authorization_ttl_days: {
        type: "number",
        optional: false,
      },
      authorize_broadcast_replies: {
        type: "boolean",
        optional: false,
      },
      authorize_automation_replies: {
        type: "boolean",
        optional: false,
      },
      assignment_blocks_ai: {
        type: "boolean",
        optional: true,
      },
    },
  },
  {
    group: "eligibility",
    name: "channel",
    method: "GET",
    path: "/ai/eligibility/channels/:id",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "eligibility",
    name: "saveChannel",
    method: "PUT",
    path: "/ai/eligibility/channels/:id",
    shape: "item",
    description:
      "Substitui modo e a lista inteira de telefones de teste (CAS). Mudar para open libera a IA para qualquer contato: só com confirmação explícita do usuário e confirm_open_to_all:true (senão open_confirmation_required).",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      expected_revision: {
        type: "revisionZero",
        optional: false,
      },
      mode: {
        type: "open|allowlist|pre_go_live",
        optional: false,
      },
      test_phone_numbers: {
        type: "testPhones",
        optional: false,
      },
      confirm_open_to_all: {
        type: "boolean",
        optional: true,
      },
    },
  },
  {
    group: "eligibility",
    name: "authorizations",
    method: "GET",
    path: "/ai/eligibility/authorizations",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      channel_account_id: {
        type: "uuid",
        optional: true,
      },
      status: {
        type: "active|all",
        optional: true,
      },
      limit: {
        type: "number",
        optional: true,
      },
    },
  },
  {
    group: "eligibility",
    name: "revokeAuthorization",
    method: "POST",
    path: "/ai/eligibility/authorizations/:id/revoke",
    shape: "empty",
    description:
      "Revoga já: resposta ainda não admitida para envio não sai. Confirme com o usuário.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "inferences",
    name: "list",
    method: "GET",
    path: "/ai/inferences",
    shape: "offset",
    description:
      "Cada chamada de modelo do ledger BYOK (padrão: últimos 7 dias; até 366). meta.summary agrega falhas e pontos do período filtrado.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      page: {
        type: "number",
        optional: true,
      },
      per_page: {
        type: "number",
        optional: true,
      },
      from: {
        type: "datetime",
        optional: true,
      },
      to: {
        type: "datetime",
        optional: true,
      },
      purpose: {
        type: "purpose",
        optional: true,
      },
      point: {
        type: "inferencePoint",
        optional: true,
      },
      outcome: {
        type: "ok|failed|unknown|in_progress",
        optional: true,
      },
      agent_id: {
        type: "uuid",
        optional: true,
      },
    },
  },
  {
    group: "knowledge",
    name: "searchDiagnostics",
    method: "POST",
    path: "/ai/knowledge/search/diagnostics",
    shape: "item",
    scope: "agents:read",
    description:
      `Busca com diagnóstico do motivo, melhor trecho abaixo do limiar e estado das fontes. Pode gerar embeddings com saldo de IA ou chave própria. ${knowledgeSearchErrors}`,
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      source_ids: {
        type: "uuids",
        optional: false,
      },
      query: {
        type: "string",
        optional: false,
      },
      top_k: {
        type: "number",
        optional: true,
      },
      threshold: {
        type: "number",
        optional: true,
      },
    },
  },
  {
    group: "knowledge",
    name: "catalogItems",
    method: "GET",
    path: "/ai/knowledge/:id/catalog",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "knowledge",
    name: "syncCatalog",
    method: "POST",
    path: "/ai/knowledge/:id/catalog",
    shape: "item",
    description:
      "Sincronização incremental de fonte de produtos: upserts/removals por item, até 1.000. event_key é idempotente: repita o mesmo corpo com a mesma chave (replayed:true não reaplica).",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      event_key: {
        type: "eventKey",
        optional: false,
      },
      integration: {
        type: "integration",
        optional: true,
      },
      upserts: {
        type: "catalogUpserts",
        optional: true,
      },
      removals: {
        type: "catalogRemovals",
        optional: true,
      },
    },
  },
  {
    group: "knowledge",
    name: "citations",
    method: "GET",
    path: "/ai/knowledge/citations",
    shape: "item",
    description:
      "Fontes por trás das respostas da IA; dado interno da equipe, nunca enviado ao contato. Informe exatamente um: execution_id ou conversation_id.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      execution_id: {
        type: "uuid",
        optional: true,
      },
      conversation_id: {
        type: "uuid",
        optional: true,
      },
    },
  },
  {
    group: "knowledge",
    name: "coverage",
    method: "POST",
    path: "/ai/knowledge/coverage",
    shape: "item",
    scope: "agents:read",
    description:
      "Diagnóstico de prontidão das fontes, skills e etapas do funil selecionadas para um agente. Não altera nada.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      knowledge_source_ids: {
        type: "uuidList",
        optional: true,
      },
      skill_ids: {
        type: "uuidList",
        optional: true,
      },
      allowed_stage_ids: {
        type: "uuidList",
        optional: true,
      },
      tool_ids: {
        type: "toolIdList",
        optional: true,
      },
    },
  },
  {
    group: "memory",
    name: "entryEvents",
    method: "GET",
    path: "/ai/memory/entries/:id/events",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "memory",
    name: "reactivateEntry",
    method: "POST",
    path: "/ai/memory/entries/:id/reactivate",
    shape: "item",
    description:
      "Devolve memória arquivada ao contexto dos agentes. É nova aprovação: chave criada por owner/admin atual; confirme com o usuário.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      expected_revision: {
        type: "revisionZero",
        optional: false,
      },
    },
  },
  {
    group: "notices",
    name: "diagnostics",
    method: "GET",
    path: "/ai/notices/diagnostics",
    shape: "item",
    description:
      "Checagens dos avisos da equipe (destino, canal, conexão, template); não envia mensagem.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "notices",
    name: "effect",
    method: "GET",
    path: "/ai/notices/effect",
    shape: "item",
    description:
      "Efeito dos avisos no tempo de resposta da equipe (1–90 dias, padrão 30).",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      days: {
        type: "number",
        optional: true,
      },
    },
  },
  {
    group: "operator",
    name: "metrics",
    method: "GET",
    path: "/ai/operator-metrics",
    shape: "item",
    description:
      "Promessas por agente: responsáveis, sem dono e correções (1–90 dias, padrão 30).",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      agent_id: {
        type: "uuid",
        optional: true,
      },
      days: {
        type: "number",
        optional: true,
      },
    },
  },
  {
    group: "operator",
    name: "promises",
    method: "GET",
    path: "/ai/promises",
    shape: "item",
    description:
      "Promessas declaradas e responsáveis. Somente leitura; correções são feitas por uma pessoa no painel.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      agent_id: {
        type: "uuid",
        optional: true,
      },
      status: {
        type: "pending|owned|unowned|dismissed",
        optional: true,
      },
      limit: {
        type: "number",
        optional: true,
      },
    },
  },
  {
    group: "providers",
    name: "catalog",
    method: "GET",
    path: "/ai/providers/catalog",
    shape: "item",
    description:
      "Último snapshot do catálogo de cada credencial; nunca contém chaves.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "providers",
    name: "syncCatalog",
    method: "POST",
    path: "/ai/providers/catalog",
    shape: "item",
    description:
      "Consulta o catálogo do provedor com a chave própria na revisão informada e grava snapshot. Nunca altera tarifas: preços são sugestões. 502 provider_* quando o provedor falha, sem alteração.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      credential_id: {
        type: "uuid",
        optional: false,
      },
      expected_revision: {
        type: "revision",
        optional: false,
      },
    },
  },
  {
    group: "skills",
    name: "nearMisses",
    method: "GET",
    path: "/ai/skills/near-misses",
    shape: "item",
    description:
      "Quase acionamentos por palavra de sondagem, para curadoria humana.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      status: {
        type: "pending|accepted|ignored",
        optional: true,
      },
      skill_id: {
        type: "uuid",
        optional: true,
      },
    },
  },
  {
    group: "skills",
    name: "decideNearMiss",
    method: "POST",
    path: "/ai/skills/near-misses/:id",
    shape: "item",
    description:
      "Curadoria humana: accept cria nova versão da skill com phrase (exige skill_revision; CAS); ignore encerra. Confirme com o usuário.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      expected_revision: {
        type: "revisionZero",
        optional: false,
      },
      decision: {
        type: "accept|ignore",
        optional: false,
      },
      phrase: {
        type: "string",
        optional: true,
      },
      skill_revision: {
        type: "revisionZero",
        optional: true,
      },
    },
  },
  {
    group: "skills",
    name: "composition",
    method: "GET",
    path: "/ai/skills/composition",
    shape: "item",
    description:
      "Skills da plataforma e se uma cópia ou skill homônima do Cliente as substitui.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  // #498 follow-ups: promised returns and unified queue.
  {
    group: "followups",
    name: "queue",
    method: "GET",
    path: "/ai/followups/queue",
    shape: "item",
    description:
      "Fila unificada de inscrições em fluxos e retornos avulsos. Pagine com cursor = next_cursor (null encerra); limit 1–100, padrão 30.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      kind: {
        type: "enrollment|promise",
        optional: true,
      },
      flow_id: {
        type: "uuid",
        optional: true,
      },
      status: {
        type: "queueStatus",
        optional: true,
      },
      q: {
        type: "queueSearch",
        optional: true,
      },
      contact_id: {
        type: "uuid",
        optional: true,
      },
      cursor: {
        type: "queueCursor",
        optional: true,
      },
      limit: {
        type: "number",
        optional: true,
      },
    },
  },
  {
    group: "followups",
    name: "promises",
    method: "GET",
    path: "/ai/followups/promises",
    shape: "item",
    description:
      "Retornos avulsos (mesma fila, kind promise). Pagine com cursor = next_cursor.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      status: {
        type: "queueStatus",
        optional: true,
      },
      q: {
        type: "queueSearch",
        optional: true,
      },
      contact_id: {
        type: "uuid",
        optional: true,
      },
      cursor: {
        type: "queueCursor",
        optional: true,
      },
      limit: {
        type: "number",
        optional: true,
      },
    },
  },
  {
    group: "followups",
    name: "schedulePromise",
    method: "POST",
    path: "/ai/followups/promises",
    shape: "item",
    description:
      "Marca retorno avulso: no horário (ajustado à janela do agente) o agente reabre a conversa e pode enviar mensagem. Um pendente por contato. Preserve operation_key UUID: repetir devolve o mesmo retorno. outside_window template envia template fora da janela; confirme com o usuário.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      contact_id: {
        type: "uuid",
        optional: false,
      },
      conversation_id: {
        type: "uuid",
        optional: false,
      },
      agent_id: {
        type: "uuid",
        optional: false,
      },
      operation_key: {
        type: "uuid",
        optional: false,
      },
      reason: {
        type: "string",
        optional: false,
      },
      promise: {
        type: "string",
        optional: false,
      },
      context_snapshot: {
        type: "string",
        optional: true,
      },
      promised_at: {
        type: "datetime",
        optional: false,
      },
      outside_window: {
        type: "alert|template",
        optional: true,
      },
      template_id: {
        type: "uuid",
        optional: true,
      },
      template_variables: {
        type: "templateVariables",
        optional: true,
      },
    },
  },
  {
    group: "followups",
    name: "getPromise",
    method: "GET",
    path: "/ai/followups/promises/:id",
    shape: "item",
    description: "",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "followups",
    name: "cancelPromise",
    method: "POST",
    path: "/ai/followups/promises/:id/cancel",
    shape: "item",
    description:
      "Desmarca retorno ainda não disparado; disparado ou já cancelado responde 409.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      reason: {
        type: "string",
        optional: true,
      },
    },
  },
  {
    group: "followups",
    name: "resolvePromise",
    method: "POST",
    path: "/ai/followups/promises/:id/resolve",
    shape: "item",
    description:
      "Concilia template de retorno com resultado incerto, com evidência (note); nunca reenvia. sent pode incluir wamid.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      outcome: {
        type: "sent|rejected",
        optional: false,
      },
      note: {
        type: "evidence",
        optional: false,
      },
      wamid: {
        type: "string",
        optional: true,
      },
    },
  },
  // #498 final round: capability usage, evolution and style adjustments.
  {
    group: "agents",
    name: "capabilityUsage",
    method: "GET",
    path: "/ai/agents/:id/capability-usage",
    shape: "item",
    description:
      "Uso real das ferramentas do agente e do operador contra a configuração publicada (ou rascunho). Fonte que falha responde 503, nunca \"nunca usada\".",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      days: {
        type: "number",
        optional: true,
      },
    },
  },
  // Diagnóstico do agente, o mesmo do painel (paridade tela ⇄ API, out/2026).
  {
    group: "agents",
    name: "diagnostic",
    method: "GET",
    path: "/ai/agents/:id/diagnostic",
    shape: "item",
    description:
      "Diagnóstico do agente, o mesmo do painel, para o rascunho ou, sem rascunho, a versão publicada: checks com status ok/warning/blocked/unknown, ready e a última prova de geração registrada. Só lê: não faz prova nem chamada ao provedor e não gera custo. ready=false é a mesma regra que recusa a publicação (diagnostic_blocked).",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "evolution",
    name: "get",
    method: "GET",
    path: "/ai/evolution",
    shape: "item",
    description:
      "Painel Evolução: cada fonte (learning, knowledge, skills, routing, crm) volta com status próprio; falha nunca vira zero. days 7, 30 ou 90.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      days: {
        type: "evolutionDays",
        optional: true,
      },
      agent_id: {
        type: "uuid",
        optional: true,
      },
    },
  },
  {
    group: "styleAdjustments",
    name: "list",
    method: "GET",
    path: "/ai/style-adjustments",
    shape: "item",
    description:
      "Ajustes de estilo das respostas (lista fechada; padrão desligado).",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "styleAdjustments",
    name: "save",
    method: "PUT",
    path: "/ai/style-adjustments",
    shape: "item",
    description:
      "Liga/desliga um ajuste de estilo com CAS por item (expected_revision string; 0 quando nunca salvo).",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      adjustment: {
        type: "styleAdjustment",
        optional: false,
      },
      enabled: {
        type: "boolean",
        optional: false,
      },
      expected_revision: {
        type: "revisionZero",
        optional: false,
      },
    },
  },
  // #1447 arquivos do agente: appended so existing indexes stay stable.
  {
    group: "files",
    name: "list",
    method: "GET",
    path: "/ai/files",
    shape: "item",
    description:
      "Biblioteca de fotos, vídeos e PDFs que o agente pode mandar na conversa, do mais novo ao mais antigo, com status (processing enquanto converte, ready, failed com last_error), sem os achados pelo nome. Com lookup=true e q (até 200 caracteres), busca os achados pelo nome como o agente acha, até limit (1 a 50, padrão 50).",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      lookup: {
        type: "boolean",
        optional: true,
      },
      q: {
        type: "string",
        optional: true,
      },
      limit: {
        type: "number",
        optional: true,
      },
    },
  },
  {
    group: "files",
    name: "get",
    method: "GET",
    path: "/ai/files/:id",
    shape: "item",
    description:
      "Um arquivo da biblioteca, as versões de agente que o usam (usages) e um link curto para ver (preview_url, vence em preview_expires_at; não guarde nem registre).",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "files",
    name: "update",
    method: "PATCH",
    path: "/ai/files/:id",
    shape: "item",
    description:
      "Edita nome, description (quando o agente deve mandar), caption e active (false arquiva) com expected_revision. Vale na hora para os agentes publicados que usam o arquivo. Arquivar o que está numa versão publicada é recusado (409 in_use).",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      expected_revision: {
        type: "revision",
        optional: false,
      },
      name: {
        type: "string",
        optional: true,
      },
      description: {
        type: "string",
        optional: true,
      },
      caption: {
        type: "string",
        optional: true,
      },
      active: {
        type: "boolean",
        optional: true,
      },
    },
  },
  {
    group: "files",
    name: "remove",
    method: "DELETE",
    path: "/ai/files/:id",
    shape: "empty",
    description:
      "Apaga de vez (pelo OAuth, só Administrador). Arquivo numa versão publicada de agente é recusado (409 in_use); as mensagens que já o mandaram continuam com a mídia.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      id: {
        type: "uuid",
        optional: false,
      },
      expected_revision: {
        type: "revision",
        optional: false,
      },
    },
  },
  // #2101 voz das respostas (ElevenLabs, chave do Cliente): appended so existing indexes stay stable.
  {
    group: "voice",
    name: "get",
    method: "GET",
    path: "/ai/voice",
    shape: "item",
    description:
      "A voz das respostas do Cliente: modelo, final da chave (last4), revisão e a última validação na ElevenLabs (validation_status pending/valid/invalid, last_error e last_error_message). null quando nunca configurada; 404 not_found para Cliente de outra Conta. A chave nunca volta.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "voice",
    name: "saveKey",
    method: "PUT",
    path: "/ai/voice",
    shape: "item",
    description:
      "Grava ou troca a chave da ElevenLabs do Cliente (no Vault) e a valida na hora; a resposta traz o resultado da validação, nunca a chave. pending quando a ElevenLabs não respondeu: valide de novo com revalidate. Vale a última gravação (sem expected_revision); se outra gravação ou a remoção chegar durante a validação, 409 revision_conflict: leia com get antes de repetir. Repetir a mesma chave valida de novo. Pelo OAuth, recusado: só pelo painel ou por chave de API.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      key: {
        type: "secret",
        optional: false,
      },
    },
  },
  {
    group: "voice",
    name: "setModel",
    method: "PATCH",
    path: "/ai/voice",
    shape: "item",
    description:
      "Troca o modelo da voz: eleven_flash_v2_5 (padrão, mais rápido e metade do preço), eleven_multilingual_v2, eleven_v4_turbo ou eleven_v4 (melhor qualidade). Sem chave cadastrada, 404 not_found.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
      model: {
        type: "voiceModel",
        optional: false,
      },
    },
  },
  {
    group: "voice",
    name: "revalidate",
    method: "POST",
    path: "/ai/voice/revalidate",
    shape: "item",
    description:
      "Valida de novo, na ElevenLabs, a chave guardada (sem mandá-la outra vez) e responde a configuração. Se a ElevenLabs não responder, validation_status fica como estava e last_error diz o porquê: só valeu com valid e last_error null. Sem chave, 404 not_found; a chave trocada ou removida durante a validação, 409 revision_conflict.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "voice",
    name: "remove",
    method: "DELETE",
    path: "/ai/voice",
    shape: "empty",
    description:
      "Apaga a configuração e a chave guardada; 404 not_found quando não havia. Pelo OAuth, recusado: só pelo painel ou por chave de API.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  {
    group: "voice",
    name: "voices",
    method: "GET",
    path: "/ai/voice/voices",
    shape: "item",
    description:
      "As vozes da conta ElevenLabs do Cliente (voice_id, name, category, preview_url), lidas com a chave dele, até 500. Sem chave, 409 voice_not_configured. Recusa da ElevenLabs: 422 auth_failed, missing_permissions, voice_quota_exceeded, voice_not_found ou voice_request_refused; 429 voice_rate_limited (sem Retry-After). ElevenLabs fora do ar ou resposta inesperada: 502 provider_unavailable ou invalid_response; demora: 504 timeout. 404 not_found para Cliente de outra Conta.",
    fields: {
      customer_id: {
        type: "uuid",
        optional: false,
      },
    },
  },
  ...CREDIT_OPERATIONS,
];
