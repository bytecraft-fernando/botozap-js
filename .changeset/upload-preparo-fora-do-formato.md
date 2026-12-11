---
"@botozap/sdk": patch
---

`client.ai.files.upload`, `client.ai.knowledge.upload` e `client.ai.skills.importZip` conferem o preparo do `POST /ai/uploads` antes de subir o arquivo. Sem `headers` (ou sem `headers["Content-Type"]` em texto), o upload caía com `TypeError`; sem `upload_id`, o arquivo subia e o `complete` recusava com `invalid_request`, como se o erro fosse de quem chamou; sem `upload_url`, ou com ela vazia ou sem formato de URL, saía `invalid_upload_url` depois de chamar o `onUploadPrepared`; e sem `expires_at` em data, um preparo guardado nunca vencia. Agora qualquer um desses casos sai como `BotoZapError` com `code: "malformed_response"` e `status: 0`, como o COMPATIBILITY.md promete para resposta fora do formato, sem PUT ao armazenamento, sem `complete` e sem chamar o `onUploadPrepared` (botozap#423). URL que não é https continua recusada com `invalid_upload_url`, sem PUT. A resposta da API não muda: ela sempre mandou os quatro campos.
