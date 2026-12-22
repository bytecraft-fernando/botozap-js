/**
 * `opportunities.import` e `demands.import`: a importação de planilha do CRM pela API
 * (`POST /v1/{opportunities,demands}/import`).
 */
import { describe, expect, expectTypeOf, it, vi } from "vitest";
import { BotoZap, BotoZapError, type CrmImport, type CrmImportResult, type DemandFields } from "../src/index.js";

const CUSTOMER = "c1000000-0000-4000-8000-0000000000c1";
const CONTACT = "c2000000-0000-4000-8000-0000000000c2";
const RESULT: CrmImportResult = {
  created: 1,
  updated: 0,
  refused: [{ line: 2, code: "contact_not_found", message: "Nenhum contato com este contact_id neste negócio." }],
  records: [{ line: 1, id: "d1000000-0000-4000-8000-0000000000d1", outcome: "created" }],
};

function setup(response: () => Response) {
  const fetch = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => response());
  const client = new BotoZap({ apiKey: "bz_live_secret_for_test", baseUrl: "https://example.test/v1", fetch });
  const call = () => {
    const init = fetch.mock.calls[0]?.[1] as RequestInit | undefined;
    return { url: fetch.mock.calls[0]?.[0] as string, method: init?.method, body: JSON.parse(String(init?.body)) };
  };
  return { client, call };
}

describe("import do CRM", () => {
  it("demands.import faz POST em /demands/import com as linhas e devolve o resultado de cada uma", async () => {
    const { client, call } = setup(() => Response.json({ data: RESULT }));
    const body: CrmImport<DemandFields> = {
      customer_id: CUSTOMER,
      key_field: "numero_do_processo",
      new_fields: [{ key: "numero_do_processo", label: "Número do processo" }],
      rows: [
        { phone: "+55 66 99999-0001", title: "Regularização do lote 45", status: "in_progress", metadata: { numero_do_processo: "123/2025" } },
        { contact_id: CONTACT, title: "Transferência do lote 12", metadata: { numero_do_processo: "98/2024" } },
      ],
    };
    expect(await client.demands.import(body)).toEqual(RESULT);
    expect(call()).toEqual({ url: "https://example.test/v1/demands/import", method: "POST", body });
  });

  it("opportunities.import vai para /opportunities/import", async () => {
    const { client, call } = setup(() => Response.json({ data: { ...RESULT, refused: [] } }));
    await client.opportunities.import({ customer_id: CUSTOMER, rows: [{ phone: "66999990001", title: "Venda", value_cents: 150000 }] });
    expect(call()).toMatchObject({ url: "https://example.test/v1/opportunities/import", method: "POST" });
  });

  it("cada linha leva o telefone ou o contact_id, um dos dois", () => {
    expectTypeOf<{ phone: string; title: string }>().toMatchTypeOf<CrmImport<DemandFields>["rows"][number]>();
    expectTypeOf<{ contact_id: string; title: string }>().toMatchTypeOf<CrmImport<DemandFields>["rows"][number]>();
    expectTypeOf<{ phone: string; contact_id: string; title: string }>().not.toMatchTypeOf<CrmImport<DemandFields>["rows"][number]>();
    expectTypeOf<{ title: string }>().not.toMatchTypeOf<CrmImport<DemandFields>["rows"][number]>();
  });

  it("o corpo inteiro recusado lança o erro da API", async () => {
    const { client } = setup(() => Response.json({ error: { code: "invalid_request", message: "Mande pelo menos uma linha." } }, { status: 422 }));
    const error = await client.demands.import({ customer_id: CUSTOMER, rows: [] }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BotoZapError);
    expect(error).toMatchObject({ status: 422, code: "invalid_request", message: "Mande pelo menos uma linha." });
  });
});
