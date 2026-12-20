import type {
  ConnectionHealthDiagnosis,
  ConnectionHealthLocation,
  PhoneNumberHealth,
} from "@botozap/sdk";
import { dim, printDetail, printLine, printTable } from "../output.js";

/**
 * Saída de `numbers health` para leitura: os campos de sempre e, quando o
 * servidor traz o diagnóstico da saúde da conexão (`diagnosis`), o mesmo
 * quadro do Início em texto: a situação, as três pistas, como resolver e as
 * verificações. No `-o json` a resposta sai inteira, como veio.
 */
export function printPhoneNumberHealth(data: PhoneNumberHealth): void {
  const { diagnosis, ...rest } = data;
  printDetail(rest);
  if (diagnosis === undefined) return;
  printLine("");
  if (diagnosis === null) {
    printLine("Saúde da conexão: não foi possível ler agora. Isso não quer dizer que está tudo certo.", dim);
    return;
  }
  printDiagnosis(diagnosis);
}

function printDiagnosis(d: ConnectionHealthDiagnosis): void {
  const s = d.situation;
  printLine(`Saúde da conexão: ${s.title} (${d.status})`);
  printLine(s.summary, dim);
  printLine("");
  printTable(
    d.paths.map((p) => ({ ...p, where: where(p.location), reason: p.reason ?? "" })),
    [
      { header: "PISTA", key: "id" },
      { header: "ESTADO", key: "state" },
      { header: "ONDE PARA", key: "where" },
      { header: "MOTIVO", key: "reason" },
    ],
  );
  if (s.steps.length > 0) {
    printLine("");
    printLine("Como resolver:");
    s.steps.forEach((step, i) => printLine(`${i + 1}. ${step}`));
  }
  for (const action of s.actions) {
    if (action.url) printLine(`${action.label}: ${action.url}`);
  }
  printLine("");
  printTable(
    d.checks.map((c) => ({ ...c })),
    [
      { header: "VERIFICAÇÃO", key: "code" },
      { header: "ESTADO", key: "status" },
      { header: "RESULTADO", key: "result" },
    ],
  );
}

function where(location: ConnectionHealthLocation | null): string {
  if (!location) return "";
  return "point" in location ? location.point : location.between.join(" → ");
}
