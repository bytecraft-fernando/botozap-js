// Checagem só de compilação (`pnpm typecheck`): o vitest não roda este arquivo.
import { expectTypeOf } from "vitest";
import type {
  AiAgent,
  AiAgentVersion,
  AiCase,
  AiInput,
  AiMethodName,
  AiOutput,
  AiResourceName,
  AiScope,
  OffsetList,
  PendingSend,
  PendingSendMarkResult,
} from "../../src/index.js";

// Item 10 da #423: a entrada e o resultado de todo método de client.ai têm nome.
expectTypeOf<AiInput<"agents", "get">>().toEqualTypeOf<AiScope & { id: string }>();
expectTypeOf<AiOutput<"agents", "get">>().toEqualTypeOf<{ agent: AiAgent; versions: AiAgentVersion[] }>();
expectTypeOf<AiOutput<"cases", "list">>().toEqualTypeOf<OffsetList<AiCase>>();
expectTypeOf<AiOutput<"agents", "publish">["version_id"]>().toEqualTypeOf<string>();

expectTypeOf<"agents">().toExtend<AiResourceName>();
expectTypeOf<"get">().toExtend<AiMethodName<"agents">>();
// invoke é método do client.ai, não grupo; `client` é privado.
expectTypeOf<"invoke">().not.toExtend<AiResourceName>();

export function entradaNomeada(input: AiInput<"cases", "update">) {
  return input.expected_revision;
}

// @ts-expect-error grupo que não existe
export type GrupoInexistente = AiInput<"nao_existe", "get">;
// @ts-expect-error método que não existe no grupo
export type MetodoInexistente = AiInput<"agents", "nao_existe">;

type RouterConfig = AiInput<"routers", "create">["config"];
expectTypeOf<AiInput<"routers", "update">["config"]>().toEqualTypeOf<RouterConfig>();
export const classificadores: Pick<RouterConfig, "classifier">[] = [
  {},
  { classifier: null },
  { classifier: { provider: "openai", model: "", credential_id: "" } },
  { classifier: { provider: "openai", model: "", credential_id: null } },
  { classifier: { provider: "anthropic", model: "modelo", credential_id: "id" } },
  // @ts-expect-error classificador parcial
  { classifier: { provider: "openai", model: "" } },
  // @ts-expect-error só o modelo vazio aceita credencial nula
  { classifier: { provider: "openai", model: "modelo", credential_id: null } },
];
expectTypeOf<AiOutput<"routers", "get">["classifier"]["credential_id"]>().toEqualTypeOf<string | null>();
expectTypeOf<AiInput<"providers", "saveBinding">["credential_id"]>().toEqualTypeOf<string>();

type Budget = AiOutput<"usage", "budget">;
expectTypeOf<Pick<Budget, "monthly_limit_brl" | "spent_brl" | "reserved_brl">>().toEqualTypeOf<{
  monthly_limit_brl: number | null;
  spent_brl: number | null;
  reserved_brl: number | null;
}>();
expectTypeOf<AiOutput<"usage", "saveBudget">>().not.toHaveProperty("spent_brl");
type BudgetInput = AiInput<"usage", "saveBudget">;
expectTypeOf<Pick<BudgetInput, "monthly_limit_usd" | "monthly_limit_brl">>().toEqualTypeOf<{
  monthly_limit_usd: number | null;
  monthly_limit_brl?: number | null;
}>();

// Os envios sem confirmação também ganharam nome.
export const pendentes: [PendingSend["preview"], PendingSendMarkResult["id"]] = [null, "id"];

// Nenhum método de client.ai fica sem entrada ou resultado nomeável.
type SemNome<G extends AiResourceName> = {
  [M in AiMethodName<G>]: [AiInput<G, M>] extends [never] ? `${G}.${M & string}` : [AiOutput<G, M>] extends [never] ? `${G}.${M & string}` : never;
}[AiMethodName<G>];
expectTypeOf<{ [G in AiResourceName]: SemNome<G> }[AiResourceName]>().toBeNever();
