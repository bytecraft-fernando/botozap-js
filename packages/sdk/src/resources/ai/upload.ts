import { BotoZapError, invalidRequest } from "../../errors.js";
import type { BotoZap } from "../../client.js";
import type { AiPreparedUpload, AiArtifactUploadInput } from "./types.js";
const receipts = new WeakMap<
  BotoZap,
  Map<string, { prepared: AiPreparedUpload; uploaded: boolean }>
>();
/**
 * Lê os bytes do arquivo. A leitura pode falhar antes de qualquer requisição (o
 * arquivo mudou ou sumiu do disco): sai como `invalid_request`, status 0, como as
 * outras recusas locais.
 */
async function readBlob(file: Blob): Promise<ArrayBuffer> {
  try {
    return await file.arrayBuffer();
  } catch (cause) {
    throw invalidRequest(
      `não foi possível ler o arquivo: ${cause instanceof Error ? cause.message : String(cause)}`,
    );
  }
}
/**
 * Confere o preparo antes de usá-lo. O upload lê os quatro campos: `upload_id` vai ao
 * callback e ao `complete`, `upload_url` e `headers["Content-Type"]` vão ao PUT, e
 * `expires_at` decide se um preparo guardado ainda serve. Fora do formato (inclusive
 * `upload_url` vazia ou que não é URL), sai como `malformed_response`, status 0
 * (COMPATIBILITY.md), antes de subir qualquer byte. URL que não é https segue para o
 * PUT, que a recusa com `invalid_upload_url`. A mensagem não leva os valores: a URL
 * assinada não vai para o erro.
 */
function assertPreparedUpload(value: unknown): AiPreparedUpload {
  const { upload_id, upload_url, headers, expires_at } = (value ?? {}) as Record<string, unknown>;
  const contentType = (headers as Record<string, unknown> | null | undefined)?.["Content-Type"];
  if (
    typeof upload_id !== "string" ||
    !upload_id ||
    typeof upload_url !== "string" ||
    !URL.canParse(upload_url) ||
    typeof contentType !== "string" ||
    typeof expires_at !== "string" ||
    Number.isNaN(Date.parse(expires_at))
  )
    throw new BotoZapError(
      "malformed_response",
      'preparo de upload sem upload_id, upload_url, headers["Content-Type"] ou expires_at válidos',
      0,
    );
  return value as AiPreparedUpload;
}
/** Retry of identical bytes/intent reuses the receipt; completion never starts another import. */
export async function uploadArtifact<T>(
  client: BotoZap,
  input: Record<string, unknown> & {
    file: Blob;
    file_name: string;
    kind: "skill" | "knowledge" | "file";
  },
): Promise<T> {
  const { file, file_name, kind } = input;
  const digest = await globalThis.crypto.subtle.digest(
    "SHA-256",
    await readBlob(file),
  );
  const sha256 = Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  const ext = file_name.toLowerCase().split(".").at(-1) ?? "";
  const mime =
    kind === "skill"
      ? "application/zip"
      : (
          {
            pdf: "application/pdf",
            txt: "text/plain",
            md: "text/markdown",
            csv: "text/csv",
            jpg: "image/jpeg",
            jpeg: "image/jpeg",
            png: "image/png",
            mp4: "video/mp4",
            mov: "video/quicktime",
          } as Record<string, string>
        )[ext] ||
        file.type ||
        "application/octet-stream";
  const metadata: AiArtifactUploadInput = {
    customer_id: String(input.customer_id),
    kind,
    file_name,
    mime_type: mime,
    byte_size: file.size,
    sha256,
    ...(kind === "file"
      ? {
          name: String(input.name ?? ""),
          description: String(input.description ?? ""),
          ...(input.caption ? { caption: String(input.caption) } : {}),
          ...(input.lookup === true ? { lookup: true } : {}),
        }
      : {}),
    ...(kind === "knowledge"
      ? { name: String(input.name ?? "") }
      : kind === "file"
        ? {}
        : {
          ...(input.id
            ? {
                skill_id: String(input.id),
                expected_revision: String(input.expected_revision ?? ""),
              }
            : {}),
        }),
  };
  const key = JSON.stringify(metadata);
  let map = receipts.get(client);
  if (!map) {
    map = new Map();
    receipts.set(client, map);
  }
  let receipt = map.get(key);
  if (
    !receipt ||
    (!receipt.uploaded && Date.parse(receipt.prepared.expires_at) <= Date.now())
  ) {
    const prepared = assertPreparedUpload(await client.ai.uploads.prepare(metadata));
    receipt = { prepared, uploaded: false };
    map.set(key, receipt);
    if (map.size > 20) map.delete(map.keys().next().value!);
  }
  if (typeof input.onUploadPrepared === "function")
    await input.onUploadPrepared({ upload_id: receipt.prepared.upload_id });
  if (!receipt.uploaded) {
    await client.putArtifact(
      receipt.prepared.upload_url,
      receipt.prepared.headers["Content-Type"],
      file,
    );
    receipt.uploaded = true;
  }
  try {
    const result = await client.ai.uploads.complete({
      customer_id: metadata.customer_id,
      id: receipt.prepared.upload_id,
    });
    map.delete(key);
    return result as T;
  } catch (error) {
    if (error instanceof BotoZapError && error.code === "upload_expired")
      map.delete(key);
    throw error;
  }
}
