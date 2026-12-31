import { afterEach, expect, it, vi } from "vitest";
import { registerConversations } from "../src/commands/conversations.js";
import { run } from "./helpers.js";

const id = "00000000-0000-4000-8000-000000000001";
const at = "2026-12-01T12:00:00.000Z";
const base = ["--api-key", "bz_live_fake", "--api-url", "https://example.test/v1"];

afterEach(() => vi.unstubAllGlobals());

it.each([
  ["whatsapp", "app_echo", "Motivo: alguém respondeu pelo app do WhatsApp Business."],
  ["instagram", "app_echo", "Motivo: alguém respondeu direto pelo Instagram, fora do BotoZap."],
  ["messenger", "app_echo", "Motivo: alguém respondeu direto pela Página do Facebook, fora do BotoZap."],
  ["whatsapp", "panel", "Motivo: uma mensagem foi enviada ou tentada pelo painel ou pela API, ou alguém pausou a IA."],
  ["instagram", "handoff", "Motivo: a IA passou a conversa para a equipe."],
  ["whatsapp", null, ""],
  ["whatsapp", "valor_novo", ""],
  ["canal_novo", "app_echo", ""],
])("conversas de %s com motivo %s mostram a pausa em texto e preservam o JSON", async (channel, agent_paused_reason, reason) => {
  const row = { id, channel, agent_paused_at: at, agent_paused_reason };
  const page = { data: [row], paging: {} };
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) =>
    Response.json(String(input).endsWith("/conversations") ? page : { data: row }),
  );
  for (const command of [["list"], ["get", id], ["update", id, "--status", "active"]]) {
    const args = ["conversations", ...command, ...base];
    const { stdout } = await run(registerConversations, args);
    expect(stdout).toContain(at);
    if (reason) expect(stdout).toContain(`${at} ${reason}`);
    else expect(stdout).not.toContain("Motivo:");
    expect(stdout).not.toMatch(/agent_paused_reason|valor_novo|app_echo/);
    const json = await run(registerConversations, [...args, "-o", "json"]);
    expect(JSON.parse(json.stdout)).toEqual(command[0] === "list" ? page : row);
  }
});
