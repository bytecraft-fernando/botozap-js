import type { BotoZap } from "../client.js";
import type { OffsetList, OffsetParams } from "../types.js";

export interface Template {
  id: string;
  name?: string;
  /**
   * Textos dos botões de resposta rápida marcados como de saída. O toque num
   * botão marcado grava a recusa da finalidade do template (marketing ou
   * avisos). `[]` quando não há marcação.
   */
  opt_out_buttons?: string[];
  [key: string]: unknown;
}

/** Filtros de `templates.list` (paginação por offset). Ver GET /v1/templates. */
export interface ListTemplatesParams extends OffsetParams {
  /** Status do template (a rota normaliza para maiúsculas), ex.: "APPROVED". */
  status?: string;
  /** Categoria (a rota normaliza para maiúsculas), ex.: "MARKETING". */
  category?: string;
  /** Filtra pela conexão WABA. */
  waba_connection_id?: string;
  /** phone_number_id (Meta) → resolve a conexão do número (escopado por conta). */
  phone_number_id?: string;
}

/**
 * Corpo de `POST /v1/templates` — cria o template e o submete à Meta. A conexão
 * WABA vem de `waba_connection_id` OU `phone_number_id` (um dos dois). Ver a
 * rota para o formato exato de `components`.
 */
export interface CreateTemplateParams {
  name: string;
  /** Código de idioma, ex.: "pt_BR". */
  language: string;
  /** Categoria da Meta: "MARKETING" | "UTILITY" | "AUTHENTICATION". */
  category: string;
  /** Componentes do template (header/body/buttons…), formato da Cloud API. */
  components: unknown[];
  /** Conexão WABA alvo (alternativa a `phone_number_id`). */
  waba_connection_id?: string;
  /** phone_number_id (Meta) → resolve a conexão do número (alternativa). */
  phone_number_id?: string;
  /**
   * Textos dos botões de resposta rápida de `components` que são de saída
   * (até 10). Texto que não é botão de resposta rápida do template responde 422
   * `invalid_template`.
   */
  opt_out_buttons?: string[];
}

export interface SyncTemplatesParams {
  /** Só as conexões deste Cliente; sem ele, todas as conexões ativas da conta. */
  customer_id?: string;
}

/** Resultado de `templates.sync()`. */
export interface TemplateSyncResult {
  /** Conexões ativas do WhatsApp conferidas. */
  connections: number;
  /** Templates que a Meta tem e foram gravados aqui. */
  synced: number;
  /** Templates tirados daqui porque foram excluídos na Meta. */
  removed: number;
  /** Conexões sem autorização guardada, puladas (reconecte o número). */
  skipped_without_token: number;
  /** Uma régua de modelo não acompanhou a mudança de status: sincronize de novo. */
  automations_outdated: boolean;
}

/** Corpo de `PATCH /v1/templates/:id`. */
export interface UpdateTemplateParams {
  /**
   * Componentes novos, no formato da criação: edita o template e o devolve à
   * análise da Meta (`status` volta a `PENDING`). Nome e idioma não mudam.
   */
  components?: unknown[];
  /** Categoria nova, junto com `components`; ausente mantém a atual. */
  category?: string;
  /**
   * Textos dos botões de resposta rápida que são de saída; `[]` limpa. Sozinho,
   * é anotação do BotoZap e não altera o template na Meta; com `components`,
   * ausente mantém a marcação atual.
   */
  opt_out_buttons?: string[];
}

/** Resultado de `templates.delete()`. */
export interface DeletedTemplate {
  id: string;
  deleted: true;
}

/** Endpoints de template (GET/POST /v1/templates, GET /v1/templates/:id). */
export class Templates {
  /** @internal Use o recurso que o `BotoZap` já monta, como `client.calendar`. */
  constructor(private readonly client: BotoZap) {}

  /** Lista os templates da conta (paginação por offset/página). */
  list(params: ListTemplatesParams = {}): Promise<OffsetList<Template>> {
    return this.client.requestOffsetList<OffsetList<Template>>("GET", "/templates", {
      query: {
        page: params.page,
        per_page: params.per_page,
        status: params.status,
        category: params.category,
        waba_connection_id: params.waba_connection_id,
        phone_number_id: params.phone_number_id,
      },
    });
  }

  /** Busca um template pelo id. */
  get(id: string): Promise<Template> {
    return this.client.requestItem<Template>(
      "GET",
      `/templates/${encodeURIComponent(id)}`,
    );
  }

  /** Cria um template e o submete à Meta para análise. */
  create(params: CreateTemplateParams): Promise<Template> {
    return this.client.requestItem<Template>("POST", "/templates", {
      body: params,
    });
  }

  /**
   * Com `components` (e `category`), edita o template e o devolve à análise da
   * Meta, como o Editar do painel: em análise responde 409 `template_in_review`;
   * sem id da Meta, 409 `template_not_synced`. Só com `opt_out_buttons`, marca
   * quais botões de resposta rápida são de saída, sem alterar o template na
   * Meta. Scope `templates:write`.
   *
   * Recusas da Meta ao editar: autorização recusada (erro 190) ou ausente
   * responde 409 `reconnect_required`. No erro 100/33 ou 404, a API confere se
   * ainda lê a conta do WhatsApp: sem acesso, 409 `reconnect_required`; com
   * acesso ou sem resposta, 404 `not_found`. Decida pelo `code`, porque a rota
   * tem outros 409 e 404. No `reconnect_required`, reconecte o número em
   * Configurações › Canais. No `not_found` de um template que a conta tem, a
   * Meta não encontra mais o template: chame `templates.sync()`, que o tira
   * daqui, se ele saiu da Meta, ou responde 409 `reconnect_required`, se o
   * número perdeu o acesso. Outra recusa da Meta responde 502 `meta_error`;
   * quando a Meta informa o código do erro, ele vem no texto de `message`, só
   * para leitura (a mensagem não é contrato).
   */
  update(id: string, params: UpdateTemplateParams): Promise<Template> {
    return this.client.requestItem<Template>(
      "PATCH",
      `/templates/${encodeURIComponent(id)}`,
      { body: params },
    );
  }

  /**
   * O Sincronizar da tela de Templates: traz da Meta status, categoria,
   * conteúdo e `rejection_reason` dos templates das conexões ativas (ou de um
   * Cliente), importa os criados no WhatsApp Manager e tira daqui os excluídos
   * lá. Use quando um status parecer parado. Autorização recusada pela Meta
   * (erro 190), ou conta do WhatsApp que a Meta não deixa mais o app ler ou não
   * acha (100/33 ou 404, como depois de desligar a conta no painel da Meta),
   * responde 409 `reconnect_required`: em Configurações › Canais, clique em
   * Reconectar (ou Conectar de novo) na linha do número e sincronize de novo.
   * Outra falha da Meta responde 502 `meta_error`: tente de novo em instantes.
   * Sem número conectado (na conta ou no Cliente), 422 `no_phone`: reconecte o
   * número antes de chamar de novo; `customer_id` que não é da conta, 422
   * `invalid_customer`. Scope `templates:write`.
   */
  sync(params: SyncTemplatesParams = {}): Promise<TemplateSyncResult> {
    return this.client.requestItem<TemplateSyncResult>("POST", "/templates/sync", { body: params });
  }

  /**
   * Exclui o template na Meta e aqui, como o Excluir do painel. Com o id da Meta
   * apaga só aquela versão de idioma; sem ele, a Meta apaga todas as do mesmo
   * nome. Não dá para desfazer. Só chave de produção. Scope `templates:write`.
   *
   * Quando a Meta recusa, nada é apagado aqui. Autorização recusada (erro 190)
   * ou ausente responde 409 `reconnect_required`. No erro 100/33 ou 404, a API
   * confere se ainda lê a conta do WhatsApp: sem acesso ou sem resposta, 409
   * `reconnect_required`; com acesso, 404 `not_found`, porque o template já
   * saiu da Meta. Decida pelo `code`, porque a rota tem outros 409 e 404. No
   * `reconnect_required`, reconecte o número em Configurações › Canais. No
   * `not_found` de um template que a conta tem, chame `templates.sync()` para
   * tirá-lo daqui também. Outra recusa da Meta responde 502 `meta_error`;
   * quando a Meta informa o código do erro, ele vem no texto de `message`, só
   * para leitura (a mensagem não é contrato).
   */
  delete(id: string): Promise<DeletedTemplate> {
    return this.client.requestItem<DeletedTemplate>("DELETE", `/templates/${encodeURIComponent(id)}`);
  }
}
