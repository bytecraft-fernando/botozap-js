import { readFile, stat } from "node:fs/promises";
import { basename } from "node:path";
import type { Command } from "commander";
import { AI_CONFIGURABLE_PURPOSES, AI_OPERATIONS, type AiOperation } from "@botozap/sdk";
import { creditPrinter } from "./ai-credit.js";
import { operation } from "./attendance.js";
import { DESTRUCTIVE_NAME } from "./shared.js";
const kebab = (value: string) =>
  value.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
/**
 * Operações que removem, cancelam, revogam ou arquivam sem comando de volta:
 * pedem `--yes`. Arquivar agente não pede: o próprio `agents archive` desarquiva,
 * com `"archived": false`. Arquivar entrada de memória também não:
 * `memory reactivate-entry` devolve a entrada.
 */
export const AI_CONFIRM: Readonly<Record<string, string>> = {
  "credentials.remove": "Isto remove a credencial do provedor de IA.",
  "providers.removeBinding":
    "Isto remove o provedor e o modelo configurados para a finalidade.",
  "knowledge.remove": "Isto remove a fonte de conhecimento.",
  "skills.remove": "Isto remove a skill.",
  "files.remove": "Isto remove o arquivo da biblioteca do agente.",
  "voice.remove": "Isto remove a chave da ElevenLabs guardada no BotoZap e o modelo escolhido (uma chave nova volta ao padrão). A conta na ElevenLabs não muda.",
  "followups.cancelPromise": "Isto cancela o retorno prometido.",
  "routers.archive": "Isto desativa e arquiva o roteador (o histórico fica).",
  "eligibility.revokeAuthorization":
    "Isto revoga a autorização na hora: resposta ainda não admitida para envio não sai.",
};
/** Arquivar com volta não pede `--yes` (ver `AI_CONFIRM`). */
const AI_REVERSIBLE: ReadonlySet<string> = new Set(["agents.archive", "memory.archiveEntry"]);
/** Comandos próprios da CLI dentro dos grupos de IA, fora do catálogo do SDK. */
const OWN_SUBCOMMANDS: Readonly<Record<string, readonly string[]>> = { files: ["upload"] };

/**
 * Aviso da confirmação de uma operação. Uma operação que chega com um SDK mais
 * novo, sem texto próprio em `AI_CONFIRM`, pede `--yes` se muda dado e o método
 * (DELETE) ou o nome (`DESTRUCTIVE_NAME`, em qualquer posição: `bulk-delete`,
 * `discard-draft`) disser que ela apaga. Uma leitura (GET) nunca pede, mesmo com
 * nome destrutivo (`drop-offs`). O que esta regra decidir fica até a 2.0: passar
 * a pedir `--yes`, ou deixar de pedir, quebra script.
 */
function confirmationFor(op: AiOperation): string | undefined {
  const key = `${op.group}.${op.name}`;
  if (key in AI_CONFIRM || AI_REVERSIBLE.has(key)) return AI_CONFIRM[key];
  if (op.method === "GET") return undefined;
  if (op.method === "DELETE" || DESTRUCTIVE_NAME.test(kebab(op.name)))
    return `Isto executa ai ${kebab(op.group)} ${kebab(op.name)}, que pode não ter volta.`;
  return undefined;
}

function operationDescription(op: AiOperation) {
  const fields = Object.keys(op.fields).filter((key) => key !== "file");
  if (op.shape === "multipart") fields.push("file_path (arquivo local)");
  const scope = op.group === "credit" ? ` (${op.scope})` : "";
  const input = fields.length ? `Campos: ${fields.join(", ")}.` : "Sem campos.";
  return `${op.method} ${op.path}${scope}. ${op.description} ${input}`;
}

/** Já existe um subcomando com este nome (o commander recusa nome repetido). */
const taken = (parent: Command, name: string) =>
  parent.commands.some((command) => command.name() === name);
/**
 * Every command maps to one declared /ai endpoint; inputs preserve exact revisions.
 *
 * Os comandos saem do `AI_OPERATIONS` do SDK instalado. Com `@botozap/sdk` em
 * `^1`, um SDK mais novo traz operações e tipos de campo que esta versão da CLI
 * não conhece: as operações viram comandos (os comandos `ai` crescem com o SDK),
 * e o campo de tipo novo segue sem validação local, para o SDK e a API validarem.
 * Uma operação ou um grupo com o nome de um comando próprio da CLI fica de fora:
 * o commander recusa nome repetido, e isso derrubaria a CLI inteira.
 */
export function registerAi(program: Command) {
  const root = program
    .command("ai")
    .description(
      "IA com chave própria ou no crédito. Agentes, bibliotecas, roteamento, operação e crédito de IA (agents:read/write e billing:read/write).",
    );
  operation(
    root,
    "conversation-control <id>",
    "Pausa/retoma agente na conversa; resume pode gerar respostas.",
    (client, id, input) =>
      client.conversations.controlAgent(
        id!,
        input.action as "pause" | "resume",
      ),
    ["action"],
  );
  for (const group of new Set(AI_OPERATIONS.map((o) => o.group))) {
    if (taken(root, kebab(group))) continue;
    const command = root
      .command(kebab(group))
      .description(group === "credit" ? "Saldo, extrato e recarga por Pix do crédito de IA" : `Operações de ${group}`);
    for (const op of AI_OPERATIONS.filter((o) => o.group === group)) {
      const name = kebab(op.name);
      if (OWN_SUBCOMMANDS[group]?.includes(name) || taken(command, name)) continue;
      const required = Object.entries(op.fields)
        .filter(([, v]) => !v.optional)
        .map(([k]) => k);
      const fields =
        op.shape === "multipart"
          ? required
              .filter((k) => k !== "file" && k !== "file_name")
              .concat("file_path")
          : required;
      operation(
        command,
        name,
        operationDescription(op),
        async (client, _id, raw) => {
          const input = { ...raw };
          if (op.shape === "multipart") {
            const path = String(input.file_path);
            const limit =
              op.group === "skills" ? 5 * 1024 * 1024 : 20 * 1024 * 1024;
            const size = (await stat(path)).size;
            if (!size || size > limit)
              throw new Error("Arquivo vazio ou acima do limite de upload.");
            const bytes = await readFile(path);
            if (!bytes.length || bytes.length > limit)
              throw new Error("Arquivo vazio ou acima do limite de upload.");
            delete input.file_path;
            input.file = new Blob([bytes], {
              type:
                typeof input.mime_type === "string"
                  ? input.mime_type
                  : /\.pdf$/i.test(String(input.file_name ?? path))
                    ? "application/pdf"
                    : "application/octet-stream",
            });
            delete input.mime_type;
            input.file_name ??= basename(path);
          }
          return client.ai.invoke(group, op.name, input);
        },
        fields,
        {
          maxBytes: 1024 * 1024,
          confirm: confirmationFor(op),
          printHuman: group === "credit" ? creditPrinter(op.name) : undefined,
          validate(input) {
            for (const [name, field] of Object.entries(op.fields)) {
              const value = input[name];
              if (value === undefined) continue;
              if (
                field.type === "configurablePurpose" &&
                !(AI_CONFIGURABLE_PURPOSES as readonly string[]).includes(
                  String(value),
                )
              )
                throw new Error(
                  "Esta finalidade é configurada na versão do agente ou no roteador.",
                );
              if (
                (field.type === "revision" || field.type === "revisionZero") &&
                (typeof value !== "string" || !/^\d+$/.test(value))
              )
                throw new Error(
                  `${name} deve ser a string de revisão recebida da API.`,
                );
              if (
                field.type === "number" &&
                (typeof value !== "number" || !Number.isFinite(value))
              )
                throw new Error(`${name} deve ser número.`);
              if (field.type === "true" && value !== true)
                throw new Error(`${name} exige confirmação true.`);
            }
          },
        },
      );
    }
    if (group === "files") registerFilesUpload(command);
  }
}

/** Arquivos do agente (#1447): o upload sobe pelo mesmo POST /ai/uploads (prepare, PUT, complete), fora
 * da tabela de operações; o arquivo é o indicado em `file_path`, nunca outro. */
function registerFilesUpload(command: Command) {
  operation(
    command,
    "upload",
    "POST /ai/uploads (kind=file) + PUT + complete. Sobe foto (JPG/PNG), vídeo (MP4/MOV) ou PDF de até 25 MiB para a biblioteca do agente. Campos: customer_id, file_path (arquivo local), name (até 80), description (quando o agente deve mandar, até 500), caption (opcional), file_name (opcional; padrão o nome do arquivo), lookup (opcional; true sobe como arquivo achado pelo nome, até 5.000 por cliente).",
    async (client, _id, raw) => {
      const path = String(raw.file_path);
      const limit = 25 * 1024 * 1024, size = (await stat(path)).size;
      if (!size || size > limit) throw new Error("Arquivo vazio ou acima de 25 MiB.");
      const bytes = await readFile(path);
      return client.ai.files.upload({
        customer_id: String(raw.customer_id), file: new Blob([bytes]), file_name: String(raw.file_name ?? basename(path)),
        name: String(raw.name), description: String(raw.description), caption: raw.caption === undefined ? undefined : String(raw.caption),
        lookup: raw.lookup === true,
      });
    },
    ["customer_id", "file_path", "name", "description"],
  );
}
