/**
 * import_opportunities e import_demands: a importação de planilha do CRM pelo MCP
 * (`POST /v1/{opportunities,demands}/import`). Tudo o que se faz no painel se faz pela API e
 * pelo MCP: o botão Importar planilha de Oportunidades e demandas manda o mesmo corpo.
 */
import { z } from "zod/v3";
import type { CreateDemand, CreateOpportunity, CrmImport, CrmImportResult, DemandFields, OpportunityFields } from "@botozap/sdk";
import type { Register } from "../register.js";
import { itemResultSchemaFor, openEnum, type OpenEnums } from "../schemas.js";
import { demand, opportunity } from "./attendance.js";

/** Chave de campo personalizado, como em create_contact_field. */
const fieldKey = z.string().regex(/^[a-z0-9_]{1,40}$/);
const REFUSAL_CODES = ["invalid_row", "contact_not_found", "contact_ambiguous", "key_missing", "key_repeated", "duplicate_key", "invalid_record"] as const;

const importResultSchema = itemResultSchemaFor(
  z
    .object({
      created: z.number().int().describe("Registros criados."),
      updated: z.number().int().describe("Registros atualizados pela key_field."),
      refused: z
        .array(
          z
            .object({
              line: z.number().int().describe("A linha recusada, a partir de 1, na ordem de rows."),
              code: openEnum(REFUSAL_CODES).describe(
                "invalid_row: um campo da linha não serve; contact_not_found: nenhum contato do Cliente com o telefone (só WhatsApp) ou o contact_id; contact_ambiguous: o telefone está em dois contatos, um em cada número, crie com create_* escolhendo o contato_id; key_missing: a linha não traz o valor da key_field; key_repeated: mesma chave e mesmo contato de uma linha anterior, vale a primeira; duplicate_key: o contato já tem dois registros com a chave; invalid_record: o CRM recusou (situação, desfecho, motivo da perda, responsável, etapa ou oportunidade).",
              ),
              message: z.string().describe("O motivo, em português, para mostrar a quem opera."),
            })
            .strip(),
        )
        .describe("As linhas que ficaram de fora, na ordem de rows; vazia quando todas entraram."),
      records: z
        .array(
          z
            .object({
              line: z.number().int(),
              id: z.string().describe("O id do registro criado ou atualizado."),
              outcome: openEnum(["created", "updated"]),
            })
            .strip(),
        )
        .describe("Os registros gravados, linha a linha."),
    })
    .strip() satisfies z.ZodType<OpenEnums<CrmImportResult>>,
);

function rowsSchema(fields: typeof opportunity | typeof demand) {
  return z
    .array(
      z.object({
        ...fields,
        phone: z.string().min(1).max(40).optional().describe("Telefone do contato no WhatsApp, com DDD; o 55 ou o nono dígito podem faltar, não os dois. Até 15 dígitos."),
        contact_id: z.string().uuid().optional().describe("O id do contato, de qualquer canal. Mande phone ou contact_id, um dos dois."),
      }),
    )
    .min(1)
    .max(500)
    .describe("Até 500 linhas; cada uma com os campos de create_*, sem customer_id, e o contato pelo phone ou pelo contact_id.");
}

export function registerCrmImportTools(register: Register): void {
  for (const [plural, singular, fields] of [
    ["opportunities", "oportunidades", opportunity],
    ["demands", "demandas", demand],
  ] as const) {
    register(
      `import_${plural}`,
      `Importa até 500 ${singular} de uma vez, como o Importar planilha do painel: cada linha vira um registro do contato do Cliente achado pelo phone (só contatos do WhatsApp) ou pelo contact_id. A importação não cria contato: importe os contatos antes (create_contact). Com key_field (um campo personalizado), a linha com o mesmo valor no mesmo contato atualiza o registro em vez de criar outro, e o metadata se soma ao do registro; sem key_field, importar de novo duplica. new_fields cria como Texto os campos que faltam (pede também contacts:write e a chave de produção). Responde mesmo com linhas recusadas: created, updated, records e refused, com line, code e message; só o corpo inteiro inválido responde 422 (invalid_request, unknown_key_field, too_many_fields). Exige scope crm:write e o funil no plano (403 feature_unavailable). Retorna { data }.`,
      {
        customer_id: z.string().uuid().describe("O Cliente dos registros e dos contatos."),
        key_field: fieldKey.optional().describe("Chave do campo personalizado que identifica cada registro, existente ou criado em new_fields."),
        new_fields: z
          .array(z.object({ key: fieldKey, label: z.string().min(1).max(60) }))
          .max(20)
          .optional()
          .describe("Campos que ainda não existem, criados como Texto; os que já existem ficam como estão. A Conta tem até 20 campos."),
        rows: rowsSchema(fields),
      },
      importResultSchema,
      async (c, a) => ({
        data:
          plural === "opportunities"
            ? await c.opportunities.import(a as unknown as CrmImport<OpportunityFields & Partial<Omit<CreateOpportunity, "customer_id" | "contact_id">>>)
            : await c.demands.import(a as unknown as CrmImport<DemandFields & Partial<Omit<CreateDemand, "customer_id" | "contact_id">>>),
      }),
    );
  }
}
