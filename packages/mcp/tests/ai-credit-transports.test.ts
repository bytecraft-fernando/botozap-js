import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { getDefaultEnvironment, StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { expect, it } from "vitest";
import { startStreamableHttpServer } from "../src/http.js";
import { fullAccessIdentity } from "./helpers/identity.js";
import { validadorSobDemanda } from "./helpers/validador-sob-demanda.js";

const key = "bz_live_fake";
const id = "11111111-1111-4111-8111-111111111111";
const payer = { pack: "20", email: "teste@example.invalid", cpf_cnpj: "DOC-FICTICIO" };
const create = "ai_credit_create_topup";
const check = "ai_credit_check_topup";

it.each(["stdio", "Streamable HTTP"])("%s recusa campos extras antes da escrita e protege dados de quem paga", async (mode) => {
  const calls: string[] = [];
  const api = createServer((req, res) => {
    req.resume();
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/me") {
      res.end(JSON.stringify({ data: fullAccessIdentity }));
      return;
    }
    calls.push(`${req.method} ${req.url}`);
    if (req.url === `/ai/credit/topups/${id}/check`) {
      res.end(JSON.stringify({ data: { id, status: "paid", amount_cents: 2000, balance_brl: 20, expires_at: "2026-01-02T00:00:00Z" } }));
      return;
    }
    res.statusCode = 422;
    const message = `Recusa de ${payer.email} e ${payer.cpf_cnpj}. Confira ${payer.email}.`;
    res.end(JSON.stringify({ error: { code: "invalid_email", message } }));
  });
  await new Promise<void>((resolve) => api.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
  const client = new Client({ name: "credit-test", version: "1" }, { jsonSchemaValidator: validadorSobDemanda() });
  let remote;
  try {
    if (mode === "stdio") {
      await client.connect(new StdioClientTransport({
        command: process.execPath,
        args: [fileURLToPath(new URL("../dist/index.js", import.meta.url))],
        env: { ...getDefaultEnvironment(), BOTOZAP_API_KEY: key, BOTOZAP_API_URL: baseUrl, BOTOZAP_MCP_UI_ENABLED: "false" },
        stderr: "pipe",
      }));
    } else {
      remote = await startStreamableHttpServer({
        baseUrl, host: "127.0.0.1", port: 0, eventSignal: { subscribe: () => () => {} },
      });
      await client.connect(new StreamableHTTPClientTransport(remote.url, {
        requestInit: { headers: { Authorization: `Bearer ${key}` } },
      }));
    }

    const names = (await client.listTools()).tools.map((t) => t.name);
    expect(names).toEqual(expect.arrayContaining([create, check]));
    for (const [name, args] of [[create, payer], [check, { id }]] as const) {
      const denied = await client.callTool({ name, arguments: { ...args, account_id: id } });
      expect(denied.isError).toBe(true);
      expect(JSON.stringify(denied)).not.toContain(payer.email);
      expect(JSON.stringify(denied)).not.toContain(payer.cpf_cnpj);
      expect(calls).toEqual([]);
    }

    const result = await client.callTool({ name: create, arguments: payer });
    expect(calls).toEqual(["POST /ai/credit/topups"]);
    expect(result.isError).toBe(true);
    expect(JSON.stringify(result)).not.toContain(payer.email);
    expect(JSON.stringify(result)).not.toContain(payer.cpf_cnpj);
    const message = "Recusa de [dado removido] e [dado removido]. Confira [dado removido].";
    expect(result.structuredContent).toMatchObject({ error: { code: "invalid_email", message, status: 422 } });
    expect(result.content).toEqual([{ type: "text", text: `Erro [invalid_email]: ${message}` }]);

    const checked = await client.callTool({ name: check, arguments: { id } });
    expect(checked.structuredContent).toMatchObject({ data: { id, status: "paid" } });
    expect(calls).toEqual(["POST /ai/credit/topups", `POST /ai/credit/topups/${id}/check`]);
  } finally {
    await client.close();
    await remote?.close();
    await new Promise<void>((resolve) => api.close(() => resolve()));
  }
}, 30_000);
