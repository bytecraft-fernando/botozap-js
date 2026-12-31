import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerSetupLinks } from "../src/commands/setup-links.js";
import { buildProgram, run } from "./helpers.js";

const fetch = vi.fn();
const customerId = "33333333-3333-4333-8333-333333333333";
const linkId = "80000000-0000-4000-8000-000000000001";
const json = ["--api-key", "bz_live_fake", "--api-url", "https://example.test/v1", "-o", "json"];

function request(index = 0) {
  const [url, init] = fetch.mock.calls[index]!;
  const parsed = new URL(String(url));
  return {
    method: init?.method as string | undefined,
    path: parsed.pathname.replace(/^\/v1/, ""),
    body: init?.body === undefined ? undefined : JSON.parse(String(init.body)),
  };
}

beforeEach(() => {
  fetch
    .mockReset()
    .mockImplementation(async () =>
      Response.json({ data: { id: linkId, status: "active", theme_config: null } }, { status: 201 }),
    );
  vi.stubGlobal("fetch", fetch);
});
afterEach(() => vi.unstubAllGlobals());

describe("setup-links create", () => {
  it("sends an empty body when no option is given", async () => {
    const result = await run(registerSetupLinks, ["setup-links", "create", "--customer", customerId, ...json]);
    expect(result.error).toBeUndefined();
    expect(request()).toEqual({
      method: "POST",
      path: `/customers/${customerId}/setup_links`,
      body: {},
    });
  });

  it("sends connection types, language and redirect URLs as given", async () => {
    const result = await run(registerSetupLinks, [
      "setup-links", "create", "--customer", customerId,
      "--connection-types", "dedicated, coexistence",
      "--language", "pt_BR",
      "--success-redirect-url", "https://parceiro.example/ok?ref=42",
      "--failure-redirect-url", "https://parceiro.example/erro",
      ...json,
    ]);
    expect(result.error).toBeUndefined();
    expect(request().body).toEqual({
      allowed_connection_types: ["dedicated", "coexistence"],
      language: "pt_BR",
      success_redirect_url: "https://parceiro.example/ok?ref=42",
      failure_redirect_url: "https://parceiro.example/erro",
    });
  });

  it.each(["instagram", "messenger"])("sends --channel %s as channel", async (channel) => {
    const result = await run(registerSetupLinks, [
      "setup-links", "create", "--customer", customerId,
      "--channel", channel,
      "--success-redirect-url", "https://parceiro.example/ok",
      ...json,
    ]);
    expect(result.error).toBeUndefined();
    expect(request().body).toEqual({
      channel,
      success_redirect_url: "https://parceiro.example/ok",
    });
  });

  it("sends --primary-color as theme_config", async () => {
    const result = await run(registerSetupLinks, [
      "setup-links", "create", "--customer", customerId, "--primary-color", "#0A66C2", ...json,
    ]);
    expect(result.error).toBeUndefined();
    expect(request().body).toEqual({ theme_config: { primary_color: "#0A66C2" } });
  });

  it("rejects an unknown --channel before calling the API", async () => {
    const result = await run(registerSetupLinks, [
      "setup-links", "create", "--customer", customerId, "--channel", "telegram", ...json,
    ]);
    expect(result.error).toBeDefined();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("has no provision flag and documents the redirect statuses", () => {
    const program = buildProgram(registerSetupLinks);
    const create = program.commands
      .find((c) => c.name() === "setup-links")!
      .commands.find((c) => c.name() === "create")!;
    const flags = create.options.map((o) => o.long);
    expect(flags).not.toContain("--provision-phone-number");
    expect(flags).toContain("--channel");
    let help = "";
    create.configureOutput({ writeOut: (s) => (help += s) });
    create.outputHelp();
    expect(help).toContain("status=completed");
    expect(help).toContain("status=failed");
    expect(help).toContain("status=cancelled");
    expect(help).toContain("2048");
  });
});

describe("setup-links update", () => {
  const update = (...args: string[]) =>
    run(registerSetupLinks, ["setup-links", "update", linkId, "--customer", customerId, ...args, ...json]);

  it("--primary-color troca a cor e --clear-color volta às cores padrão", async () => {
    expect((await update("--primary-color", "#E91E63")).error).toBeUndefined();
    expect(request(0)).toEqual({
      method: "PATCH",
      path: `/customers/${customerId}/setup_links/${linkId}`,
      body: { theme_config: { primary_color: "#E91E63" } },
    });
    expect((await update("--clear-color", "--status", "active")).error).toBeUndefined();
    expect(request(1).body).toEqual({ status: "active", theme_config: null });
  });

  it("sem nenhum campo, ou com as duas opções de cor, recusa antes da API com a mensagem certa", async () => {
    expect(String((await update()).error)).toContain(
      "Informe ao menos --status, --expires-at, --primary-color ou --clear-color.",
    );
    expect(String((await update("--primary-color", "#E91E63", "--clear-color")).error)).toContain(
      "Use --primary-color OU --clear-color, não os dois.",
    );
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("setup-links list", () => {
  it("shows the channel column", async () => {
    fetch.mockImplementation(async () =>
      Response.json({
        data: [
          {
            id: linkId,
            channel: "instagram",
            status: "active",
            url: "https://botozap.com.br/instagram/setup/tok",
            expires_at: "2026-11-16T00:00:00.000Z",
          },
        ],
        meta: { page: 1, per_page: 20, total_pages: 1, total_count: 1 },
      }),
    );
    const result = await run(registerSetupLinks, [
      "setup-links", "list", "--customer", customerId,
      "--api-key", "bz_live_fake", "--api-url", "https://example.test/v1",
    ]);
    expect(result.error).toBeUndefined();
    expect(result.stdout).toContain("CANAL");
    expect(result.stdout).toContain("instagram");
  });
});
