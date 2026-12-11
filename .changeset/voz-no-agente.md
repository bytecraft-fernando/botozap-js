---
"@botozap/sdk": minor
"@botozap/mcp": minor
---

Resposta em áudio do agente (#2101): `voice_reply` (`mode`: `off`, `when_audio` ou `always`; `voice_id` de `ai.voice.voices`; `voice_name`) na configuração do agente. No SDK, `AiAgentConfig.voice_reply`; no MCP, a configuração de `ai_agents_create` e `ai_agents_save_draft`. Precisa da chave da ElevenLabs do Cliente (`ai.voice.saveKey`). O `transcription` das mensagens (SDK e `list_messages`/`get_message` no MCP) passa a trazer também o texto que o agente falou na resposta em áudio. Numa API sem a resposta em áudio, o campo é recusado como desconhecido: publique depois da API.
