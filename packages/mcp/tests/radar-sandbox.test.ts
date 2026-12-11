/**
 * Com a chave sandbox, o catálogo só traz o que a API aceita no sandbox. A regra
 * da etapa do Radar (`PUT /v1/radar/stage-rules/:id`) vale para o Cliente nos
 * dois ambientes, e a API recusa a chave sandbox com 403 `sandbox_forbidden`:
 * `configure_radar_stage_rule` aparecia no catálogo e falhava ao ser chamada.
 */
import { describe, expect, it } from "vitest";
import type { ApiIdentity } from "../src/server.js";
import { MCP_TOOL_POLICIES } from "../src/permissions.js";
import { fullAccessIdentity } from "./helpers/identity.js";
import { connectWithFakeApi } from "./helpers/fake-api.js";

const sandbox: ApiIdentity = { ...fullAccessIdentity, environment: "sandbox" };

describe("Radar com a chave sandbox", () => {
  it("lê o Radar e as regras, e não mostra a ferramenta que configura a regra", async () => {
    const { client } = await connectWithFakeApi(() => Response.json({ data: [] }), sandbox);
    const names = (await client.listTools()).tools.map((tool) => tool.name);
    expect(names).toContain("list_radar");
    expect(names).toContain("list_radar_stage_rules");
    expect(names).not.toContain("configure_radar_stage_rule");
  });

  it("configure_radar_stage_rule fica fora do sandbox com o mesmo escopo e as mesmas dicas", () => {
    expect(MCP_TOOL_POLICIES.configure_radar_stage_rule).toMatchObject({
      requiredScopes: ["crm:write"],
      sandbox: false,
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: false,
    });
  });

  it("com a chave de produção, a ferramenta continua no catálogo", async () => {
    const { client } = await connectWithFakeApi(() => Response.json({ data: [] }));
    const names = (await client.listTools()).tools.map((tool) => tool.name);
    expect(names).toContain("configure_radar_stage_rule");
  });
});
