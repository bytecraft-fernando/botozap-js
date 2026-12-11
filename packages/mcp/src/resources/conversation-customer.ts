import { getToolPolicy, isToolAllowed } from "../permissions.js";
import { BotoZapError, type Client } from "../client.js";
import type { ApiIdentity } from "../server.js";
import type { Conversation } from "@botozap/sdk";

/**
 * Negócio (Cliente) dono da conversa, pela conta de canal dela: a conta do
 * Instagram por `channelAccounts.get` ou o Número do WhatsApp. `null` quando o
 * canal não tem negócio. Ler a conta do Instagram exige a permissão de
 * `get_channel_account`.
 */
export async function conversationCustomerId(
  client: Client,
  conversation: Conversation,
  identity: ApiIdentity,
): Promise<string | null> {
  const instagram = conversation.channel === "instagram";
  if (instagram && !isToolAllowed(getToolPolicy("get_channel_account"), identity)) {
    throw new BotoZapError("forbidden_scope", "Esta autorização não permite consultar a conta de canal.", 403);
  }
  const channelAccountId = conversation.channel_account?.id;
  const account = instagram && channelAccountId
    ? await client.channelAccounts.get(channelAccountId)
    : conversation.phone_number_id ? await client.phoneNumbers.get(conversation.phone_number_id) : null;
  if (!account) throw new BotoZapError("unsupported_channel", "Conta de canal indisponível.", 422);
  return typeof account.customer_id === "string" && account.customer_id ? account.customer_id : null;
}
