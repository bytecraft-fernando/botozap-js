---
"@botozap/sdk": minor
"@botozap/mcp": minor
---

Régua com gatilho manual (`trigger_kind: "manual"`), como na API desde 22/12/2026: nenhum evento dispara a régua, o contato entra quando alguém o inscreve, e o alvo é `contact`. SDK: `manual` em `JourneyConfig.trigger_kind`. MCP: `manual` no `trigger_kind` de `create_journey` e `update_journey`. Na régua manual, a espera do primeiro passo conta a partir do `due_at` da inscrição (`journeys.enroll` e `enroll_journey`).
