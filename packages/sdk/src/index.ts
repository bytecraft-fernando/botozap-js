export { BotoZap } from "./client.js";
export type { BotoZapOptions, RequestOptions } from "./client.js";
export {
  BotoZapError,
  PLAN_ERROR_CODES,
  isPlanError,
  isBusinessPaymentRequired,
  isFreeCap,
  isFreeNumberCap,
  isConsentOptedOut,
  isConsentRevoked,
  isNotConnected,
} from "./errors.js";
export type { SendFailureDetails, BotoZapErrorCode } from "./errors.js";
export { WEBHOOK_CATEGORIES } from "./types.js";
export type { Me } from "./resources/me.js";

export type {
  SendOptions,
  SendTextParams,
  SendTemplateParams,
  SendImageParams,
  SendVideoParams,
  SendAudioParams,
  SendDocumentParams,
  SendMediaParams,
  SendInteractiveParams,
  InteractivePayload,
  InteractiveButtonPayload,
  InteractiveListPayload,
  InteractiveCtaUrlPayload,
  InteractiveHeader,
  InstagramInteractiveButton,
  InstagramInteractiveButtonPayload,
  InstagramGenericElement,
  InstagramInteractiveGenericPayload,
  InstagramInteractivePayload,
  SendLocationParams,
  SendReactionParams,
  MessageSort,
  ListMessagesParams,
} from "./resources/messages.js";
export type {
  CreateCustomerParams,
  UpdateCustomerParams,
  CreateSetupLinkParams,
  UpdateSetupLinkParams,
  SetupLinkThemeConfig,
} from "./resources/customers.js";
export type {
  Template,
  ListTemplatesParams,
  CreateTemplateParams,
  UpdateTemplateParams,
  SyncTemplatesParams,
  TemplateSyncResult,
  DeletedTemplate,
} from "./resources/templates.js";
export type {
  ListBroadcastsParams,
  CreateBroadcastParams,
  UpdateBroadcastParams,
  ScheduleBroadcastParams,
  ListRecipientsParams,
  AddRecipientsResult,
  AddRecipientsError,
  BroadcastRecipientInput,
} from "./resources/broadcasts.js";
export type {
  ListContactsParams,
  CreateContactParams,
  UpdateContactParams,
  InitialConsent,
  RecordConsentParams,
} from "./resources/contacts.js";
export type {
  ListConversationsParams,
  CreateAssignmentParams,
  ReplyConversationParams,
  RequestConsentParams,
  ConversationTypingResult,
  ConversationReadResult,
  PendingSend,
  PendingSendMarkResult,
} from "./resources/conversations.js";
export type {
  CreateWebhookParams,
  UpdateWebhookParams,
  WebhookAuthorizationHeaders,
} from "./resources/webhooks.js";
export type {
  ListPhoneNumbersParams,
  UpdatePhoneNumberParams,
  SyncPhoneNumbersParams,
  PhoneNumberSyncResult,
  WhatsAppBusinessVertical,
  WhatsAppBusinessProfile,
  UpdateWhatsAppProfileParams,
  UploadProfilePhotoParams,
  ConversationalCommand,
  ConversationalAutomation,
  UpdateConversationalAutomationParams,
  QrImageFormat,
  WhatsAppQrCode,
  CreateQrCodeParams,
  BlockedUser,
  BlockUserParams,
  BlockUserResult,
  UnblockUserResult,
  PhoneNumberQrCodes,
  PhoneNumberBlockedUsers,
  HistoryImport,
  HistoryImportStatus,
  HistoryImportWindowDays,
  WebhookSubscription,
  WebhookSubscriptionState,
  SetHistoryImportParams,
} from "./resources/phone-numbers.js";
export type { UploadMediaParams } from "./resources/media.js";
export type { ListEventsParams } from "./resources/events.js";
export type {
  MetaCostsParams,
  MetaCostSource,
  MetaCostUnavailableReason,
  MetaCostGroup,
  MetaCostDay,
  MetaCostCategory,
  MetaCostEstimate,
  MetaCostSync,
  MetaCostReport,
} from "./resources/usage.js";
export type {
  Billing,
  BillingGuarantee,
  BillingPlan,
  BusinessSlot,
  CreateBusinessSlotOptions,
} from "./resources/billing.js";
export type {
  AccountExport,
  CreateExportParams,
  ExportDownload,
  ExportFormat,
  ExportScope,
  ExportStatus,
} from "./resources/exports.js";
export type {
  ListTeamEventsParams,
  TeamEvent,
  TeamEventActor,
  TeamEventTarget,
} from "./resources/team-events.js";
export type {
  ListApiLogsParams,
  ListMetaHourlyParams,
  ListWebhookDeliveriesParams,
  WebhookDeliveryReplay,
} from "./resources/read-only.js";

export type {
  MessageStatus,
  MessageChannel,
  SendResult,
  QuickReply,
  TemplatePayload,
  CursorPaging,
  OffsetMeta,
  CursorList,
  OffsetList,
  CursorParams,
  OffsetParams,
  Customer,
  CustomerBusinessSlot,
  ConnectionBilling,
  ConnectionBillingOutcome,
  ConnectionBillingRefusal,
  Message,
  MessageReplyTo,
  ReplyToParam,
  MessageContent,
  MessageEdit,
  Broadcast,
  BroadcastRecipient,
  Contact,
  ContactConsents,
  ContactWarning,
  Consent,
  ConsentChannel,
  ConsentOrigin,
  ConsentPurpose,
  ConsentRequestResult,
  ConsentState,
  Conversation,
  ChannelAccountRef,
  ConversationEntryPoint,
  ConversationReferral,
  Assignment,
  Webhook,
  WebhookChannelHealth,
  WebhookChannelHealthStatus,
  PhoneNumber,
  User,
  ApiLog,
  MetaWebhookHour,
  WebhookDelivery,
  WebhookDeliveryStatus,
  WebhookCategory,
  MessageSource,
  SendReactionResult,
  MediaUploadResult,
  MediaAsset,
  SetupLink,
  SetupLinkTheme,
  BotoZapEvent,
  InstagramCommentAiAutomation,
  InstagramCommentAiRepliedEvent,
  EventPaging,
  EventList,
} from "./types.js";

// Classes dos recursos que o `BotoZap` monta (`client.messages`, `client.ai`…),
// exportadas para tipar. O construtor delas é @internal: use o recurso do cliente.
export type { Messages } from "./resources/messages.js";
export type { Customers } from "./resources/customers.js";
export type { Templates } from "./resources/templates.js";
export type { Broadcasts } from "./resources/broadcasts.js";
export type { Contacts } from "./resources/contacts.js";
export type { Conversations } from "./resources/conversations.js";
export type { Webhooks } from "./resources/webhooks.js";
export type { PhoneNumbers } from "./resources/phone-numbers.js";
export type { Media } from "./resources/media.js";
export type { Events } from "./resources/events.js";
export type { Usage } from "./resources/usage.js";
export type { BillingResource, BillingSlots } from "./resources/billing.js";
export type { Exports } from "./resources/exports.js";
export type { TeamEvents } from "./resources/team-events.js";
export type { Users, ApiLogs, WebhookDeliveries } from "./resources/read-only.js";
export type { MeResource } from "./resources/me.js";

export * from "./resources/channel-accounts.js";
export * from "./resources/saved-replies.js";
export * from "./resources/inbox.js";
export * from "./resources/crm.js";
export * from "./resources/journeys.js";
export * from "./resources/appointments.js";
export * from "./resources/contact-configuration.js";
export * from "./resources/calendar.js";
export * from "./resources/ai/index.js";
