// Checagem só de compilação (`pnpm typecheck`): o vitest não roda este arquivo.
import { BotoZap, type Calendar, type Conversations, type Messages, type MeResource } from "../../src/index.js";

const client = new BotoZap({ apiKey: "bz_sandbox_tipos" });

// Item 9 da #423: toda classe de recurso pode ser nomeada para tipar.
export const recursos: [Messages, Conversations, MeResource, Calendar] = [
  client.messages,
  client.conversations,
  client.me,
  client.calendar,
];

// As que não eram exportadas saem só como tipo: criar à mão não compila.
// @ts-expect-error Messages é exportada só como tipo; use client.messages.
export const manual = new Messages(client);
