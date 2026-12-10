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

// Os envios sem confirmação também ganharam nome.
export const pendentes: [PendingSend["preview"], PendingSendMarkResult["id"]] = [null, "id"];

// Nenhum método de client.ai fica sem entrada ou resultado nomeável.
type SemNome<G extends AiResourceName> = {
  [M in AiMethodName<G>]: [AiInput<G, M>] extends [never] ? `${G}.${M & string}` : [AiOutput<G, M>] extends [never] ? `${G}.${M & string}` : never;
}[AiMethodName<G>];
expectTypeOf<{ [G in AiResourceName]: SemNome<G> }[AiResourceName]>().toBeNever();
