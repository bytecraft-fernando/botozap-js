---
"@botozap/sdk": patch
---

`client.ai.files.upload`, `client.ai.knowledge.upload` e `client.ai.skills.importZip` conferem o preparo do `POST /ai/uploads` antes de subir o arquivo. Sem `headers` (ou sem `headers["Content-Type"]` em texto), o upload caía com `TypeError`; sem `upload_id`, o arquivo subia e o `complete` recusava com `invalid_request`, como se o erro fosse de quem chamou; sem `upload_url`, saía `invalid_upload_url`; e sem `expires_at` em data, um preparo guardado nunca vencia. Agora qualquer um desses casos sai como `BotoZapError` com `code: "malformed_response"` e `status: 0`, como o COMPATIBILITY.md promete para resposta fora do formato, sem PUT ao armazenamento, sem `complete` e sem chamar o `onUploadPrepared` (botozap#423). A resposta da API não muda: ela sempre mandou os quatro campos.
