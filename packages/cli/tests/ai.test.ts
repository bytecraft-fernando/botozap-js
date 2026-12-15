import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { registerAi } from "../src/commands/ai.js";
import { renderErrorJson, renderErrorText } from "../src/render-error.js";
import { run } from "./helpers.js";
let directory: string;
const fetch = vi.fn(),
  id = "11111111-1111-4111-8111-111111111111";
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "botozap-ai-"));
  fetch
    .mockReset()
    .mockImplementation(async () => Response.json({ data: { id } }));
  vi.stubGlobal("fetch", fetch);
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await rm(directory, { recursive: true, force: true });
});
async function call(group: string, command: string, input: unknown) {
  const file = join(directory, "input.json");
  await writeFile(file, JSON.stringify(input));
  return run(registerAi, [
    "ai",
    group,
    command,
    "--input-file",
    file,
    "--api-key",
    "bz_live_fake",
    "--api-url",
    "https://example.test/v1",
    "-o",
    "json",
  ]);
}
for (const command of ["search", "search-diagnostics"]) {
  it.each([
    [422, "insufficient_credit", "O saldo de IA acabou."],
    [422, "budget_exceeded", "O limite mensal de gasto de IA deste Cliente foi atingido."],
    [503, "embedding_unavailable", "A busca no conhecimento não está disponível agora. Tente de novo em alguns minutos."],
  ] as const)(`ai knowledge ${command} mostra %i %s e a mensagem da API`, async (status, code, message) => {
    fetch.mockResolvedValueOnce(Response.json({ error: { code, message } }, { status }));
    const result = await call("knowledge", command, { customer_id: id, source_ids: [id], query: "Horários" });
    expect(renderErrorJson(result.error)).toEqual({ error: { status, code, message } });
    const suffix = status === 422 ? " — HTTP 422" : "";
    expect(renderErrorText(result.error)).toBe(`Erro [${code}]: ${message}${suffix}`);
    expect(fetch).toHaveBeenCalledOnce();
  });
}

it.each(["insufficient_credit", "budget_exceeded"])("ai knowledge get e list preservam last_error %s", async (last_error) => {
  const source = { id, status: "failed", last_error };
  fetch.mockResolvedValueOnce(Response.json({ data: { source } }));
  fetch.mockResolvedValueOnce(Response.json({ data: [source] }));
  const detail = await call("knowledge", "get", { customer_id: id, id });
  const list = await call("knowledge", "list", { customer_id: id });
  expect(JSON.parse(detail.stdout).source).toEqual(source);
  expect(JSON.parse(list.stdout)).toEqual([source]);
});

it("preserves opaque revisions and does not retry conflict", async () => {
  fetch.mockImplementation(async () =>
    Response.json(
      { error: { code: "revision_conflict", message: "Mudou" } },
      { status: 409 },
    ),
  );
  const body = {
    id,
    customer_id: id,
    expected_revision: "9007199254740993",
    name: "Agente",
    config: { system_prompt: "Olá\n😀" },
  };
  const result = await call("agents", "save-draft", body);
  expect(result.error).toMatchObject({ code: "revision_conflict" });
  expect(fetch).toHaveBeenCalledOnce();
  expect(JSON.parse(fetch.mock.calls[0]![1].body).expected_revision).toBe(
    body.expected_revision,
  );
});
it("requires attempt UUID input and explicit real-send confirmation", async () => {
  const result = await call("agents", "preview", {
    customer_id: id,
    id,
    version_id: id,
    messages: [{ role: "user", content: "Oi" }],
  });
  expect(String(result.error)).toContain("operation_key");
  const send = await call("notices", "test", {
    customer_id: id,
    operation_key: id,
    confirm_send: false,
  });
  expect(String(send.error)).toContain("confirm_send");
  expect(fetch).not.toHaveBeenCalled();
});
it("atualiza sem enviar classifier e mostra a credencial nula do roteador", async () => {
  const classifier = { provider: "openai", model: "", credential_id: null };
  fetch.mockResolvedValueOnce(Response.json({ data: { id, classifier } }));
  const config = {
    name: "Entrada", channel_account_id: id,
    members: [{ agent_id: id, intent_name: "vendas", intent_description: "Quer comprar" }],
  };
  const result = await call("routers", "update", { id, customer_id: id, expected_revision: "1", config });
  expect(result.error).toBeUndefined();
  expect(JSON.parse(fetch.mock.calls[0]![1].body).config).toEqual(config);
  expect(JSON.parse(result.stdout)).toEqual({ id, classifier });
});

const budgetInput = { customer_id: id, expected_revision: 1, mode: "block", alarm_threshold_pct: 80 };

it("mostra gastos e reservas e reenvia o teto atual em dólar ao mudar só o de reais", async () => {
  const data = { monthly_limit_usd: 5, monthly_limit_brl: 50.55, spent_brl: 10.05, reserved_brl: 2, revision: 1 };
  fetch.mockResolvedValueOnce(Response.json({ data }));
  const read = await call("usage", "budget", { customer_id: id });
  const current = JSON.parse(read.stdout);
  expect(current).toEqual(data);
  const saved = await call("usage", "save-budget", {
    ...budgetInput, expected_revision: current.revision, monthly_limit_usd: current.monthly_limit_usd, monthly_limit_brl: 80,
  });
  expect(saved.error).toBeUndefined();
  expect(JSON.parse(fetch.mock.calls[1]![1].body)).toEqual({ ...budgetInput, monthly_limit_usd: 5, monthly_limit_brl: 80 });
});

it.each([{ monthly_limit_brl: 50 }, { mode: "off" }])("exige dólar explícito antes do HTTP %j", async (fields) => {
  const result = await call("usage", "save-budget", { ...budgetInput, ...fields });
  expect(String(result.error)).toContain("monthly_limit_usd");
  expect(fetch).not.toHaveBeenCalled();
});

it.each([{ monthly_limit_usd: null, monthly_limit_brl: 50 }, { mode: "off", monthly_limit_usd: 5 }])(
  "repassa a escolha explícita do teto em dólar %j", async (fields) => {
    const input = { ...budgetInput, ...fields };
    expect((await call("usage", "save-budget", input)).error).toBeUndefined();
    expect(JSON.parse(fetch.mock.calls[0]![1].body)).toEqual(input);
  },
);

it("devolve o conflito de revisão do teto sem repetir a gravação", async () => {
  fetch.mockResolvedValueOnce(Response.json({ error: { code: "revision_conflict", message: "Mudou" } }, { status: 409 }));
  const input = { ...budgetInput, monthly_limit_usd: 5, monthly_limit_brl: 50 };
  const result = await call("usage", "save-budget", input);
  expect(result.error).toMatchObject({ code: "revision_conflict", status: 409 });
  expect(fetch).toHaveBeenCalledOnce();
  expect(JSON.parse(fetch.mock.calls[0]![1].body)).toEqual(input);
});

it("keeps numeric budget CAS separate from opaque credential CAS", async () => {
  const result = await call("usage", "save-budget", {
    customer_id: id,
    expected_revision: 0,
    mode: "off",
    monthly_limit_usd: null,
    alarm_threshold_pct: 80,
  });
  expect(result.error).toBeUndefined();
  const bad = await call("credentials", "revalidate", {
    customer_id: id,
    id,
    expected_revision: 3,
  });
  expect(String(bad.error)).toContain("string");
});
it("reads only the explicitly supplied upload path and sends bytes directly", async () => {
  const path = join(directory, "skill.zip");
  await writeFile(path, Buffer.from([80, 75, 1]));
  fetch.mockImplementation(async (url, options) =>
    String(url).endsWith("/ai/uploads")
      ? Response.json({
          data: {
            upload_id: id,
            upload_url: "https://storage.test/file",
            headers: { "Content-Type": "application/zip" },
            expires_at: "2999-01-01T00:00:00Z",
          },
        })
      : String(url) === "https://storage.test/file"
        ? new Response(null, { status: 200 })
        : Response.json({ data: { id } }),
  );
  const result = await call("skills", "import-zip", {
    customer_id: id,
    file_path: path,
  });
  expect(result.error).toBeUndefined();
  expect(JSON.parse(String(fetch.mock.calls[0]![1].body))).toMatchObject({
    file_name: "skill.zip",
    customer_id: id,
    byte_size: 3,
  });
  expect(fetch.mock.calls[1]![1].headers).not.toHaveProperty("Authorization");
  expect(
    new Uint8Array(await (fetch.mock.calls[1]![1].body as Blob).arrayBuffer()),
  ).toEqual(new Uint8Array([80, 75, 1]));
});

it("passes audio pricing JSON exactly and rejects mixed units before HTTP", async () => {
  const base = {
    customer_id: id,
    provider: "openai",
    model: "fixture-transcribe",
    input_usd_per_million: 0,
    output_usd_per_million: 0,
    cache_read_usd_per_million: 0,
    cache_write_usd_per_million: 0,
    expected_revision: 2,
  };
  const result = await call("usage", "save-rate", {
    ...base,
    audio_pricing: { unit: "duration", usd_per_minute: 0.004 },
  });
  expect(result.error).toBeUndefined();
  expect(JSON.parse(fetch.mock.calls[0]![1].body).audio_pricing).toEqual({
    unit: "duration",
    usd_per_minute: 0.004,
  });
  fetch.mockClear();
  const bad = await call("usage", "save-rate", {
    ...base,
    audio_pricing: {
      unit: "duration",
      usd_per_minute: 0.004,
      max_output_tokens: 2,
    },
  });
  expect(bad.error).toBeDefined();
  expect(fetch).not.toHaveBeenCalled();
});

it("exposes #498 commands with exact bodies and client-side revision checks", async () => {
  const gate = await call("eligibility", "save-channel", {
    customer_id: id,
    id,
    expected_revision: "0",
    mode: "open",
    test_phone_numbers: [],
    confirm_open_to_all: true,
  });
  expect(gate.error).toBeUndefined();
  expect(String(fetch.mock.calls[0]![0])).toBe(
    `https://example.test/v1/ai/eligibility/channels/${id}`,
  );
  expect(JSON.parse(fetch.mock.calls[0]![1].body)).toEqual({
    customer_id: id,
    expected_revision: "0",
    mode: "open",
    test_phone_numbers: [],
    confirm_open_to_all: true,
  });
  fetch.mockClear();
  const numeric = await call("memory", "reactivate-entry", {
    customer_id: id,
    id,
    expected_revision: 4,
  });
  expect(String(numeric.error)).toContain("string");
  const missing = await call("commercial-proposals", "decide", {
    customer_id: id,
    id,
    decision: "approve",
  });
  expect(String(missing.error)).toContain("seq");
  expect(fetch).not.toHaveBeenCalled();
  const decision = await call("commercial-proposals", "decide", {
    customer_id: id,
    id,
    decision: "dismiss",
    seq: 2,
  });
  expect(decision.error).toBeUndefined();
  expect(String(fetch.mock.calls[0]![0])).toContain(
    `/ai/commercial-proposals/${id}/decision`,
  );
});

it("accepts granular binding purposes but keeps version-owned purposes out", async () => {
  const ok = await call("providers", "save-binding", {
    customer_id: id,
    purpose: "commercial_proposal",
    provider: "openai",
    model: "gpt-4.1-mini",
    credential_id: id,
  });
  expect(ok.error).toBeUndefined();
  const owned = await call("providers", "save-binding", {
    customer_id: id,
    purpose: "router",
    provider: "openai",
    model: "gpt-4.1-mini",
    credential_id: id,
  });
  expect(String(owned.error)).toContain("finalidade");
  expect(fetch).toHaveBeenCalledOnce();
});
