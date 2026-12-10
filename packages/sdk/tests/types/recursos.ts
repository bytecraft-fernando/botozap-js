// Checagem só de compilação (`pnpm typecheck`): o vitest não roda este arquivo.
import { BotoZap, Calendar, Conversations, Messages, MeResource, PhoneNumberQrCodes } from "../../src/index.js";

const client = new BotoZap({ apiKey: "bz_sandbox_tipos" });

// Item 9 da #423: toda classe de recurso pode ser nomeada para tipar.
export const recursos: [Messages, Conversations, MeResource, Calendar, PhoneNumberQrCodes] = [
  client.messages,
  client.conversations,
  client.me,
  client.calendar,
  client.phoneNumbers.qrCodes,
];

// E é valor, como no JS publicado: `instanceof` compila e funciona.
export const ehMessages: boolean = client.messages instanceof Messages;
