import { expect, it, vi } from "vitest";
import { BotoZap } from "../src/index.js";

/** Biblioteca de arquivos do agente (#1447) no SDK: as rotas, o upload direto com kind=file e o file_id no envio de mídia. */
const customer = "11111111-1111-4111-8111-111111111111",
  file = "22222222-2222-4222-8222-222222222222",
  signed = "https://bucket.example.test/signed?signature=secret";
function client(handler: (url: string, init?: RequestInit) => Response) {
  const fetch = vi.fn<typeof globalThis.fetch>(async (target, init) => handler(String(target), init));
  return { fetch, c: new BotoZap({ apiKey: "bz_live_fake", baseUrl: "https://example.test/v1", fetch }) };
}
const json = (init?: RequestInit) => JSON.parse(String(init?.body));

it("lista, abre, edita com a revisão e apaga pelas rotas /ai/files", async () => {
  const { c, fetch } = client((url, init) => (init?.method === "DELETE" ? new Response(null, { status: 204 }) : Response.json({ data: url.endsWith("/files?customer_id=" + customer) ? [] : { id: file } })));
  await c.ai.files.list({ customer_id: customer });
  await c.ai.files.get({ customer_id: customer, id: file });
  await c.ai.files.update({ customer_id: customer, id: file, expected_revision: "3", caption: null, active: false });
  await c.ai.files.remove({ customer_id: customer, id: file, expected_revision: "4" });
  const calls = fetch.mock.calls.map(([u, i]) => `${i?.method} ${new URL(String(u)).pathname}`);
  expect(calls).toEqual(["GET /v1/ai/files", `GET /v1/ai/files/${file}`, `PATCH /v1/ai/files/${file}`, `DELETE /v1/ai/files/${file}`]);
  expect(json(fetch.mock.calls[2]![1])).toEqual({ customer_id: customer, expected_revision: "3", caption: null, active: false });
  // O Cliente vai na query das leituras e no corpo do DELETE, com a revisão.
  expect(new URL(String(fetch.mock.calls[0]![0])).searchParams.get("customer_id")).toBe(customer);
  expect(new URL(String(fetch.mock.calls[1]![0])).searchParams.get("customer_id")).toBe(customer);
  expect(json(fetch.mock.calls[3]![1])).toEqual({ customer_id: customer, expected_revision: "4" });
});

it("sobe pelo upload direto com kind=file, o tipo pela extensão, o nome, o quando mandar e a legenda", async () => {
  const { c, fetch } = client((url) => {
    if (url.endsWith("/ai/uploads")) return Response.json({ data: { upload_id: file, upload_url: signed, headers: { "Content-Type": "video/quicktime" }, expires_at: "2999-01-01T00:00:00Z" } });
    if (url === signed) return new Response(null, { status: 200 });
    return Response.json({ data: { id: file, status: "processing" } });
  });
  const bytes = new Blob([new Uint8Array([0, 0, 0, 20, 102, 116, 121, 112])]);
  await expect(c.ai.files.upload({ customer_id: customer, file: bytes, file_name: "Bastidores.MOV", name: "Bastidores", description: "Quando perguntarem como é feito.", caption: "Feito à mão" })).resolves.toMatchObject({ status: "processing" });
  expect(json(fetch.mock.calls[0]![1])).toMatchObject({ kind: "file", file_name: "Bastidores.MOV", mime_type: "video/quicktime", byte_size: 8, name: "Bastidores", description: "Quando perguntarem como é feito.", caption: "Feito à mão" });
  expect(fetch.mock.calls[1]![1]?.headers).not.toHaveProperty("Authorization");
  const preparados: string[] = [];
  await c.ai.files.upload({ customer_id: customer, file: new Blob([new Uint8Array([1, 2])]), file_name: "foto.png", name: "Foto", description: "Quando pedirem", onUploadPrepared: ({ upload_id }) => { preparados.push(upload_id); } });
  expect(preparados).toEqual([file]);
  await expect(c.ai.files.upload({ customer_id: customer, file: new Blob([]), file_name: "a.jpg", name: "A", description: "Quando" })).rejects.toMatchObject({ code: "invalid_request", status: 0, message: expect.stringContaining("Arquivo vazio") });
});

it("arquivos achados pelo nome: sobe com lookup e busca pelo nome com q e limit", async () => {
  const { c, fetch } = client((url) => {
    if (url.endsWith("/ai/uploads")) return Response.json({ data: { upload_id: file, upload_url: signed, headers: { "Content-Type": "image/jpeg" }, expires_at: "2999-01-01T00:00:00Z" } });
    if (url === signed) return new Response(null, { status: 200 });
    return Response.json({ data: url.includes("/ai/files?") ? [] : { id: file, lookup: true } });
  });
  await c.ai.files.upload({ customer_id: customer, file: new Blob([new Uint8Array([0xff, 0xd8])]), file_name: "PA_Juruena_Lote_313.jpg", name: "PA Juruena Lote 313", description: "Mapa do lote.", lookup: true });
  expect(json(fetch.mock.calls[0]![1])).toMatchObject({ kind: "file", name: "PA Juruena Lote 313", lookup: true });
  // Sem lookup, o upload não manda o campo (o arquivo é dos escolhidos um a um).
  await c.ai.files.upload({ customer_id: customer, file: new Blob([new Uint8Array([0xff, 0xd9])]), file_name: "anel.jpg", name: "Anel", description: "Quando pedirem." });
  expect(json(fetch.mock.calls[3]![1])).not.toHaveProperty("lookup");
  await c.ai.files.list({ customer_id: customer, lookup: true, q: "lote 313", limit: 5 });
  const busca = new URL(String(fetch.mock.calls.at(-1)![0]));
  expect([busca.pathname, busca.searchParams.get("lookup"), busca.searchParams.get("q"), busca.searchParams.get("limit")]).toEqual(["/v1/ai/files", "true", "lote 313", "5"]);
});

it("manda mídia por file_id no lugar do link; um dos dois, nunca os dois", async () => {
  const { c, fetch } = client(() => Response.json({ id: file, wamid: "wamid.1", to: "5511", status: "sent" }));
  await c.messages.sendMedia({ to: "5511999999999", type: "document", file_id: file, filename: "catalogo.pdf" });
  expect(json(fetch.mock.calls[0]![1])).toEqual({ to: "5511999999999", type: "document", document: { file_id: file, filename: "catalogo.pdf" } });
  await expect(c.messages.sendMedia({ to: "5511", type: "image", file_id: file, link: "https://cdn.test/a.jpg" })).rejects.toThrow("um dos dois");
  await expect(c.messages.sendMedia({ to: "5511", type: "image" })).rejects.toThrow("um dos dois");
});
