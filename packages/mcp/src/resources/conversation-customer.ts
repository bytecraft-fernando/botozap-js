import { getToolPolicy, isToolAllowed } from "../permissions.js";
import { BotoZapError, type Client } from "../client.js";
import type { ApiIdentity } from "../server.js";
import type { Conversation } from "@botozap/sdk";

/**
 * Negócio (Cliente) dono da conversa, pela conta de canal dela: o Número no
 * WhatsApp ou, nos outros canais, a Conta de canal por `channelAccounts.get`. `null` quando o
 * canal não tem negócio. Ler a Conta de canal exige a permissão de
 * `get_channel_account`.
 */
export async function conversationCustomerId(
  client: Client,
  conversation: Conversation,
  identity: ApiIdentity,
): Promise<string | null> {
  const byAccount = (conversation.channel ?? "whatsapp") !== "whatsapp";
  if (byAccount && !isToolAllowed(getToolPolicy("get_channel_account"), identity)) {
    throw new BotoZapError("forbidden_scope", "Esta autorização não permite consultar a conta de canal.", 403);
  }
  const channelAccountId = conversation.channel_account?.id;
  const account = byAccount && channelAccountId
    ? await client.channelAccounts.get(channelAccountId)
    : conversation.phone_number_id ? await client.phoneNumbers.get(conversation.phone_number_id) : null;
  if (!account) throw new BotoZapError("unsupported_channel", "Conta de canal indisponível.", 422);
  return typeof account.customer_id === "string" && account.customer_id ? account.customer_id : null;
}
