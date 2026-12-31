# Superfície pública dos pacotes

Gerado por `node scripts/superficie-publica.mjs` a partir dos pacotes construídos
(`pnpm build`). Não edite à mão: `node scripts/superficie-publica.mjs --acrescentar`
regrava esta lista junto com a base congelada (`scripts/superficie/`), e o
`pnpm gate:superficie` falha se ela estiver velha. O que desta lista é contrato, e o
que não é, está no [COMPATIBILITY.md](../COMPATIBILITY.md). O que é `@internal` no
SDK fica fora. A versão de cada pacote fica de fora: subir a versão não mexe nesta lista.

| Pacote | Superfície |
| --- | --- |
| `@botozap/sdk` | 524 exports, 63 recursos, 390 métodos |
| `@botozap/cli` | 377 comandos, 4 opções globais |
| `@botozap/mcp` | 368 ferramentas no catálogo completo (376 com MCP Apps, 44 no perfil `assistant`), 1 template de resource, 8 resources de UI |

## SDK

Node `>=22.12`. Entrada única `@botozap/sdk`, em ESM e CJS, com tipos:

```json
{
  ".": {
    "import": {
      "types": "./dist/index.d.ts",
      "default": "./dist/index.js"
    },
    "require": {
      "types": "./dist/index.d.cts",
      "default": "./dist/index.cjs"
    }
  }
}
```

### Exports

- **Classes (63):** `AgendaConfiguration`, `AgendaExceptions`, `Ai`, `AiAgentsResource`, `AiAlertsResource`, `AiCasesResource`, `AiCommercialProposalsResource`, `AiCredentialsResource`, `AiCreditResource`, `AiEligibilityResource`, `AiEvolutionResource`, `AiExecutionsResource`, `AiFilesResource`, `AiFollowupFlowsResource`, `AiFollowupsResource`, `AiInferencesResource`, `AiKnowledgeResource`, `AiMemoryResource`, `AiNoticesResource`, `AiOperatorResource`, `AiProposalsResource`, `AiProvidersResource`, `AiRoutersResource`, `AiSkillsResource`, `AiStyleAdjustmentsResource`, `AiUploadsResource`, `AiUsageResource`, `AiVoiceResource`, `ApiLogs`, `Appointments`, `BillingResource`, `BillingSlots`, `BotoZap`, `BotoZapError`, `Broadcasts`, `Calendar`, `ChannelAccounts`, `ContactFields`, `ContactStages`, `Contacts`, `Conversations`, `CrmResource`, `Customers`, `EmailCampaigns`, `EmailPacks`, `Events`, `Exports`, `Inbox`, `Journeys`, `MeResource`, `Media`, `Messages`, `PhoneNumberBlockedUsers`, `PhoneNumberQrCodes`, `PhoneNumbers`, `Radar`, `SavedReplies`, `TeamEvents`, `Templates`, `Usage`, `Users`, `WebhookDeliveries`, `Webhooks`
- **Funções (7):** `isBusinessPaymentRequired`, `isConsentOptedOut`, `isConsentRevoked`, `isFreeCap`, `isFreeNumberCap`, `isNotConnected`, `isPlanError`
- **Constantes (7):** `AI_CONFIGURABLE_PURPOSES`, `AI_CREDENTIAL_PROVIDERS`, `AI_OPERATIONS`, `AI_PURPOSES`, `AI_VOICE_MODELS`, `PLAN_ERROR_CODES`, `WEBHOOK_CATEGORIES`
- **Interfaces (241):** `AccountExport`, `AddRecipientsError`, `AddRecipientsResult`, `AiAgentConfig`, `AiAgentFile`, `AiAgentFileDetail`, `AiConversationCheckpoint`, `AiCreditEntries`, `AiCreditEntry`, `AiCreditOverview`, `AiCreditTopup`, `AiCreditTopupDetail`, `AiCreditTopupPix`, `AiField`, `AiOperation`, `AiPreparedUpload`, `ApiLog`, `Appointment`, `AppointmentAvailability`, `AppointmentExceptionInput`, `AppointmentFields`, `AppointmentHistory`, `AppointmentQuery`, `AppointmentScheduleInput`, `AppointmentServiceInput`, `Assignment`, `AvailabilityQuery`, `Billing`, `BillingGuarantee`, `BlockUserResult`, `BlockedUser`, `BotoZapEvent`, `BotoZapOptions`, `Broadcast`, `BroadcastRecipient`, `BroadcastRecipientInput`, `BusinessSlot`, `CalendarConnection`, `CalendarJob`, `CalendarSelection`, `ChannelAccount`, `ChannelAccountRef`, `CommentRule`, `CommentRuleCounters`, `CommentRuleMetrics`, `CommentRuleMetricsParams`, `ConnectEmailDomainParams`, `ConnectionBilling`, `ConnectionHealthAction`, `ConnectionHealthBilling`, `ConnectionHealthCheck`, `ConnectionHealthDiagnosis`, `ConnectionHealthPath`, `ConnectionHealthSituation`, `Consent`, `ConsentRequestResult`, `Contact`, `ContactConsents`, `ContactField`, `ContactStage`, `ContactWarning`, `Conversation`, `ConversationNote`, `ConversationReadResult`, `ConversationReferral`, `ConversationReminder`, `ConversationTypingResult`, `ConversationalAutomation`, `ConversationalCommand`, `CreateAssignmentParams`, `CreateBroadcastParams`, `CreateBusinessSlotOptions`, `CreateCommentRuleParams`, `CreateContactParams`, `CreateCustomerParams`, `CreateEmailCampaignParams`, `CreateEmailContactParams`, `CreateEmailPackParams`, `CreateExportParams`, `CreateMessageRuleParams`, `CreateQrCodeParams`, `CreateSetupLinkParams`, `CreateTemplateParams`, `CreateWebhookParams`, `CrmActivity`, `CrmConversation`, `CrmFields`, `CrmImport`, `CrmImportResult`, `CrmQuery`, `CursorList`, `CursorPaging`, `CursorParams`, `Customer`, `CustomerBusinessSlot`, `DeleteCommentRuleResult`, `DeleteMessageRuleResult`, `DeletedTemplate`, `DemandFields`, `EmailCampaign`, `EmailCampaignContent`, `EmailCampaignNumbers`, `EmailCampaignRecipient`, `EmailCampaignSummary`, `EmailDomain`, `EmailDomainDnsRecord`, `EmailPack`, `EmailPackPix`, `EnableJourneyModelParams`, `EventList`, `EventPaging`, `ExportDownload`, `HistoryImport`, `InboxState`, `InboxTools`, `InitialConsent`, `InstagramCommentAi`, `InstagramCommentAiAutomation`, `InstagramCommentAiRun`, `InstagramConnection`, `InstagramGenericElement`, `InstagramIceBreaker`, `InstagramInteractiveButtonPayload`, `InstagramInteractiveGenericPayload`, `InteractiveButtonPayload`, `InteractiveCtaUrlPayload`, `InteractiveListPayload`, `Journey`, `JourneyCatalogItem`, `JourneyConfig`, `JourneyEnrollment`, `JourneyModelEnableResult`, `JourneyQuery`, `JourneyRun`, `JourneyStep`, `ListApiLogsParams`, `ListBroadcastsParams`, `ListChannelAccountsParams`, `ListContactsParams`, `ListConversationsParams`, `ListEmailCampaignRecipientsParams`, `ListEmailCampaignsParams`, `ListEventsParams`, `ListMessagesParams`, `ListMetaHourlyParams`, `ListPhoneNumbersParams`, `ListRecipientsParams`, `ListTeamEventsParams`, `ListTemplatesParams`, `ListWebhookDeliveriesParams`, `Me`, `MediaAsset`, `MediaUploadResult`, `Message`, `MessageContent`, `MessageEdit`, `MessageReplyTo`, `MessageRule`, `MessageRuleQrParams`, `MessageVersion`, `MessengerProfile`, `MessengerProfileConfig`, `MetaCostCategory`, `MetaCostDay`, `MetaCostEstimate`, `MetaCostGroup`, `MetaCostReport`, `MetaCostSync`, `MetaCostsParams`, `MetaWebhookHour`, `OffsetList`, `OffsetMeta`, `OffsetParams`, `OpportunityFields`, `PendingSend`, `PendingSendMarkResult`, `PhoneNumber`, `PhoneNumberHealth`, `PhoneNumberSyncFailure`, `PhoneNumberSyncResult`, `RadarEntry`, `RadarQuery`, `RecordConsentParams`, `ReplyConversationParams`, `ReplyToParam`, `RequestConsentParams`, `RequestOptions`, `SavedReply`, `SavedReplyInput`, `SavedReplyQuery`, `ScheduleBroadcastParams`, `SendAudioParams`, `SendDocumentParams`, `SendImageParams`, `SendInteractiveParams`, `SendLocationParams`, `SendOptions`, `SendReactionParams`, `SendReactionResult`, `SendResult`, `SendTemplateParams`, `SendTextParams`, `SendVideoParams`, `SetHistoryImportParams`, `SetupLink`, `SetupLinkTheme`, `SetupLinkThemeConfig`, `StageRule`, `StageRuleInput`, `SyncPhoneNumbersParams`, `SyncTemplatesParams`, `TeamEvent`, `TeamEventActor`, `TeamEventTarget`, `Template`, `TemplatePayload`, `TemplateSyncResult`, `UnblockUserResult`, `UpdateBroadcastParams`, `UpdateCommentAiParams`, `UpdateContactParams`, `UpdateConversationalAutomationParams`, `UpdateCustomerParams`, `UpdateEmailCampaignParams`, `UpdateMessengerProfileParams`, `UpdatePhoneNumberParams`, `UpdateSetupLinkParams`, `UpdateTemplateParams`, `UpdateWebhookParams`, `UpdateWhatsAppProfileParams`, `UploadMediaParams`, `UploadProfilePhotoParams`, `User`, `Webhook`, `WebhookAuthorizationHeaders`, `WebhookChannelHealth`, `WebhookDelivery`, `WebhookDeliveryReplay`, `WebhookSubscription`, `WhatsAppBusinessProfile`, `WhatsAppQrCode`
- **Tipos (206):** `AgendaRecord`, `AiAgent`, `AiAgentChannelServing`, `AiAgentChannelSync`, `AiAgentConfigRead`, `AiAgentCoverage`, `AiAgentDiagnostic`, `AiAgentFileLookupQuery`, `AiAgentFilePatch`, `AiAgentInput`, `AiAgentSkippedChannel`, `AiAgentVersion`, `AiAlert`, `AiAlertBulkFilters`, `AiAlertListItem`, `AiArtifactUploadInput`, `AiAudioPricing`, `AiBinding`, `AiBindingTarget`, `AiBindingTargetRead`, `AiBudget`, `AiBudgetInput`, `AiCapabilitySignal`, `AiCapabilityUsage`, `AiCapabilityUsageList`, `AiCase`, `AiCaseChat`, `AiCaseEvent`, `AiCaseKind`, `AiCaseReply`, `AiCaseReplyInput`, `AiCaseSource`, `AiCatalogItems`, `AiCatalogModel`, `AiCatalogProduct`, `AiCatalogSyncInput`, `AiCatalogSyncResult`, `AiChannelGate`, `AiCommercialDecision`, `AiCommercialEffect`, `AiCommercialJob`, `AiCommercialProposal`, `AiCommercialRequest`, `AiCommercialSettings`, `AiConfigurablePurpose`, `AiContactAuthorization`, `AiCredential`, `AiCreditDirection`, `AiCreditEntriesInput`, `AiCreditPack`, `AiCreditReplies`, `AiCreditTopupInput`, `AiDiagnosticCheck`, `AiDiagnosticStatus`, `AiDraftResult`, `AiEligibilityOverview`, `AiEligibilitySettings`, `AiEnabledProvider`, `AiEnrollment`, `AiEvolution`, `AiEvolutionSource`, `AiExecution`, `AiExecutionCitations`, `AiExecutionSecurity`, `AiFlow`, `AiFlowGraph`, `AiFlowInput`, `AiFlowSettings`, `AiFlowVersion`, `AiFollowupEffect`, `AiFollowupEvent`, `AiFollowupPromise`, `AiFollowupPromiseDetail`, `AiFollowupPromiseStatus`, `AiFollowupQueueFilters`, `AiFollowupQueuePage`, `AiFollowupQueueRow`, `AiGateMode`, `AiInference`, `AiInferenceOrigin`, `AiInferenceOutcome`, `AiInferenceSummary`, `AiInput`, `AiKnowledgeChunk`, `AiKnowledgeCitation`, `AiKnowledgeConversation`, `AiKnowledgeHit`, `AiKnowledgeImport`, `AiKnowledgePreview`, `AiKnowledgeSearchDiagnostics`, `AiKnowledgeSource`, `AiLockableToolId`, `AiMemory`, `AiMemoryEntry`, `AiMemoryEntryEvent`, `AiMethodName`, `AiModelCatalogSnapshot`, `AiModelCatalogSync`, `AiNoticeCheck`, `AiNoticeEffect`, `AiNoticeField`, `AiNoticeJob`, `AiNoticeSettings`, `AiOperatorMetrics`, `AiOutput`, `AiPage`, `AiPlatformSkill`, `AiPlatformSkillComposition`, `AiProposal`, `AiProvider`, `AiProviderInfo`, `AiProviderModel`, `AiPurpose`, `AiRate`, `AiRateInput`, `AiRecord`, `AiResourceName`, `AiRevision`, `AiRouter`, `AiRouterConfig`, `AiRouterTest`, `AiScope`, `AiSkill`, `AiSkillInput`, `AiSkillNearMiss`, `AiSkillVersion`, `AiSourceKind`, `AiStyleAdjustment`, `AiStyleAdjustmentId`, `AiToolId`, `AiTurnPromise`, `AiUploadReceiptCallback`, `AiUsageSummary`, `AiUsageTokens`, `AiVoice`, `AiVoiceModel`, `AiVoiceSettings`, `AiWindow`, `AppointmentStatus`, `BillingPlan`, `BlockUserParams`, `BotoZapErrorCode`, `CommentAiDeliveryStatus`, `CommentRuleStatus`, `ConnectionBillingOutcome`, `ConnectionBillingRefusal`, `ConnectionHealthCheckCode`, `ConnectionHealthCheckStatus`, `ConnectionHealthLocation`, `ConnectionHealthPoint`, `ConsentChannel`, `ConsentOrigin`, `ConsentPurpose`, `ConsentState`, `ConversationEntryPoint`, `CreateAppointment`, `CreateDemand`, `CreateOpportunity`, `CrmImportRow`, `CrmMetadata`, `CrmRecord`, `Demand`, `EmailCampaignAudience`, `EmailCampaignBlock`, `ExportFormat`, `ExportScope`, `ExportStatus`, `FixedRuleMessage`, `HistoryImportStatus`, `HistoryImportWindowDays`, `InboxMutation`, `InboxMutationResult`, `InstagramCommentAiRepliedEvent`, `InstagramInteractiveButton`, `InstagramInteractivePayload`, `InstagramPersistentMenuItem`, `InstagramTokenStatus`, `InteractiveHeader`, `InteractivePayload`, `JourneyCatalogSegment`, `JourneyCatalogTrigger`, `MessageChannel`, `MessageRuleAction`, `MessageRuleTrigger`, `MessageSort`, `MessageSource`, `MessageStatus`, `MetaCostSource`, `MetaCostUnavailableReason`, `Opportunity`, `QrImageFormat`, `QuickReply`, `RadarPage`, `SavedReplyMessage`, `ScheduleEmailCampaignParams`, `SendFailureDetails`, `SendMediaParams`, `StageColor`, `UpdateAppointment`, `UpdateCommentRuleParams`, `UpdateMessageRuleParams`, `WebhookCategory`, `WebhookChannelHealthStatus`, `WebhookDeliveryStatus`, `WebhookSubscriptionState`, `WhatsAppBusinessVertical`

### Métodos

#### `client`

- `request<T>(method: string, path: string, opts?: RequestOptions \| undefined): Promise<T>`

#### `client.messages`

- `send(params: SendTextParams, options?: SendOptions \| undefined): Promise<SendResult>`
- `sendTemplate(params: SendTemplateParams, options?: SendOptions \| undefined): Promise<SendResult>`
- `sendMedia(params: SendMediaParams, options?: SendOptions \| undefined): Promise<SendResult>`
- `sendInteractive(params: SendInteractiveParams, options?: SendOptions \| undefined): Promise<SendResult>`
- `sendLocation(params: SendLocationParams, options?: SendOptions \| undefined): Promise<SendResult>`
- `sendReaction(params: SendReactionParams, options?: SendOptions \| undefined): Promise<SendResult>`
- `list(params?: ListMessagesParams \| undefined): Promise<CursorList<Message>>`
- `get(id: string): Promise<Message>`

#### `client.customers`

- `list(params?: OffsetParams \| undefined): Promise<OffsetList<Customer>>`
- `get(id: string): Promise<Customer>`
- `create(params: CreateCustomerParams): Promise<Customer>`
- `update(id: string, params: UpdateCustomerParams): Promise<Customer>`
- `delete(id: string): Promise<void>`
- `listSetupLinks(customerId: string, params?: OffsetParams \| undefined): Promise<OffsetList<SetupLink>>`
- `createSetupLink(customerId: string, params?: CreateSetupLinkParams \| undefined): Promise<SetupLink>`
- `getEmailDomain(customerId: string): Promise<EmailDomain>`
- `connectEmailDomain(customerId: string, params: ConnectEmailDomainParams): Promise<EmailDomain>`
- `checkEmailDomain(customerId: string): Promise<EmailDomain>`
- `disconnectEmailDomain(customerId: string): Promise<void>`
- `updateSetupLink(customerId: string, linkId: string, params: UpdateSetupLinkParams): Promise<SetupLink>`

#### `client.templates`

- `list(params?: ListTemplatesParams \| undefined): Promise<OffsetList<Template>>`
- `get(id: string): Promise<Template>`
- `create(params: CreateTemplateParams): Promise<Template>`
- `update(id: string, params: UpdateTemplateParams): Promise<Template>`
- `sync(params?: SyncTemplatesParams \| undefined): Promise<TemplateSyncResult>`
- `delete(id: string): Promise<DeletedTemplate>`

#### `client.broadcasts`

- `list(params?: ListBroadcastsParams \| undefined): Promise<OffsetList<Broadcast>>`
- `get(id: string): Promise<Broadcast>`
- `create(params: CreateBroadcastParams): Promise<Broadcast>`
- `update(id: string, params: UpdateBroadcastParams): Promise<Broadcast>`
- `listRecipients(id: string, params?: ListRecipientsParams \| undefined): Promise<CursorList<BroadcastRecipient>>`
- `addRecipients(id: string, recipients: BroadcastRecipientInput[]): Promise<AddRecipientsResult>`
- `removeRecipients(id: string): Promise<void>`
- `schedule(id: string, params: ScheduleBroadcastParams): Promise<Broadcast>`
- `send(id: string): Promise<Broadcast>`
- `cancel(id: string): Promise<Broadcast>`

#### `client.emailCampaigns`

- `list(params?: ListEmailCampaignsParams \| undefined): Promise<CursorList<EmailCampaignSummary>>`
- `get(id: string): Promise<EmailCampaign>`
- `create(params: CreateEmailCampaignParams): Promise<EmailCampaign>`
- `update(id: string, params: UpdateEmailCampaignParams): Promise<EmailCampaign>`
- `delete(id: string): Promise<void>`
- `duplicate(id: string): Promise<EmailCampaign>`
- `sendTest(id: string, to: string): Promise<{ to: string; }>`
- `schedule(id: string, params: ScheduleEmailCampaignParams): Promise<EmailCampaign>`
- `unschedule(id: string): Promise<EmailCampaign>`
- `pause(id: string): Promise<EmailCampaign>`
- `resume(id: string): Promise<EmailCampaign>`
- `cancel(id: string): Promise<EmailCampaign>`
- `listRecipients(id: string, params?: ListEmailCampaignRecipientsParams \| undefined): Promise<CursorList<EmailCampaignRecipient>>`

#### `client.emailPacks`

- `list(customerId: string): Promise<EmailPack[]>`
- `create(customerId: string, params?: CreateEmailPackParams \| undefined): Promise<EmailPackPix>`
- `get(id: string): Promise<EmailPack>`
- `getPix(id: string): Promise<EmailPackPix>`
- `check(id: string): Promise<EmailPack>`

#### `client.contacts`

- `list(params?: ListContactsParams \| undefined): Promise<CursorList<Contact>>`
- `get(id: string): Promise<Contact>`
- `create(params: CreateContactParams \| CreateEmailContactParams): Promise<Contact>`
- `update(id: string, params: UpdateContactParams \| Record<string, unknown>): Promise<Contact>`
- `delete(id: string): Promise<void>`
- `listConsents(id: string): Promise<ContactConsents>`
- `recordConsent(id: string, params: RecordConsentParams): Promise<Consent>`

#### `client.conversations`

- `controlAgent(id: string, action: "pause" \| "resume"): Promise<{ conversation_id: string; paused: boolean; }>`
- `list(params?: ListConversationsParams \| undefined): Promise<CursorList<Conversation>>`
- `get(id: string): Promise<Conversation>`
- `reply(id: string, params: ReplyConversationParams, options?: SendOptions \| undefined): Promise<SendResult>`
- `requestConsent(id: string, params?: RequestConsentParams \| undefined): Promise<ConsentRequestResult>`
- `typing(id: string): Promise<ConversationTypingResult>`
- `markRead(id: string): Promise<ConversationReadResult>`
- `listPendingSends(id: string): Promise<PendingSend[]>`
- `markPendingSend(id: string, sendId: string, outcome: "sent" \| "not_sent"): Promise<PendingSendMarkResult>`
- `delete(id: string): Promise<void>`
- `update(id: string, params: Record<string, unknown>): Promise<Conversation>`
- `listAssignments(id: string, params?: OffsetParams \| undefined): Promise<OffsetList<Assignment>>`
- `createAssignment(id: string, params: CreateAssignmentParams): Promise<Assignment>`
- `getAssignment(id: string, assignmentId: string): Promise<Assignment>`
- `updateAssignment(id: string, assignmentId: string, params: Record<string, unknown>): Promise<Assignment>`

#### `client.webhooks`

- `list(params?: CursorParams \| undefined): Promise<CursorList<Webhook>>`
- `get(id: string): Promise<Webhook>`
- `create(params: CreateWebhookParams): Promise<Webhook>`
- `update(id: string, params: UpdateWebhookParams): Promise<Webhook>`
- `delete(id: string): Promise<void>`
- `test(id: string): Promise<{ success: boolean; }>`

#### `client.phoneNumbers`

- `list(params?: ListPhoneNumbersParams \| undefined): Promise<OffsetList<PhoneNumber>>`
- `get(id: string): Promise<PhoneNumber>`
- `sync(params?: SyncPhoneNumbersParams \| undefined): Promise<PhoneNumberSyncResult>`
- `update(id: string, params: UpdatePhoneNumberParams): Promise<PhoneNumber>`
- `delete(id: string): Promise<void>`
- `getProfile(id: string): Promise<WhatsAppBusinessProfile>`
- `updateProfile(id: string, params: UpdateWhatsAppProfileParams): Promise<WhatsAppBusinessProfile>`
- `uploadProfilePhoto(id: string, params: UploadProfilePhotoParams): Promise<WhatsAppBusinessProfile>`
- `getConversationalAutomation(id: string): Promise<ConversationalAutomation>`
- `updateConversationalAutomation(id: string, params: UpdateConversationalAutomationParams): Promise<ConversationalAutomation>`
- `clearConversationalAutomation(id: string): Promise<ConversationalAutomation>`
- `getHistoryImport(id: string): Promise<HistoryImport>`
- `setHistoryImport(id: string, params: SetHistoryImportParams): Promise<HistoryImport>`
- `health(id: string): Promise<PhoneNumberHealth>`
- `resubscribeWebhooks(id: string): Promise<WebhookSubscription>`

#### `client.phoneNumbers.qrCodes`

- `list(id: string): Promise<WhatsAppQrCode[]>`
- `create(id: string, params: CreateQrCodeParams): Promise<WhatsAppQrCode>`
- `get(id: string, code: string, params?: { image_format?: QrImageFormat \| undefined; } \| undefined): Promise<WhatsAppQrCode>`
- `update(id: string, code: string, params: { prefilled_message: string; }): Promise<WhatsAppQrCode>`
- `delete(id: string, code: string): Promise<void>`

#### `client.phoneNumbers.blockedUsers`

- `list(id: string, params?: { after?: string \| undefined; } \| undefined): Promise<CursorList<BlockedUser>>`
- `block(id: string, params: BlockUserParams): Promise<BlockUserResult>`
- `unblock(id: string, user: string): Promise<UnblockUserResult>`

#### `client.channelAccounts`

- `list(params?: ListChannelAccountsParams \| undefined): Promise<OffsetList<ChannelAccount>>`
- `get(id: string): Promise<ChannelAccount>`
- `getConnection(id: string): Promise<InstagramConnection>`
- `resubscribeConnection(id: string): Promise<InstagramConnection>`
- `disconnect(id: string): Promise<InstagramConnection>`
- `getCommentAi(channelAccountId: string): Promise<InstagramCommentAi>`
- `updateCommentAi(channelAccountId: string, params: UpdateCommentAiParams): Promise<InstagramCommentAi>`
- `listCommentAiRuns(channelAccountId: string, params?: OffsetParams \| undefined): Promise<OffsetList<InstagramCommentAiRun>>`
- `getMessageRuleQr(id: string, ruleId: string, params?: MessageRuleQrParams \| undefined): Promise<ArrayBuffer>`
- `listCommentRules(channelAccountId: string, params?: OffsetParams \| undefined): Promise<OffsetList<CommentRule>>`
- `getCommentRule(channelAccountId: string, ruleId: string): Promise<CommentRule>`
- `createCommentRule(channelAccountId: string, params: CreateCommentRuleParams): Promise<CommentRule>`
- `updateCommentRule(channelAccountId: string, ruleId: string, params: Partial<CreateCommentRuleParams>): Promise<CommentRule>`
- `deleteCommentRule(channelAccountId: string, ruleId: string): Promise<DeleteCommentRuleResult>`
- `getCommentRuleMetrics(channelAccountId: string, ruleId: string, params: CommentRuleMetricsParams): Promise<CommentRuleMetrics>`
- `listMessageRules(channelAccountId: string, params?: OffsetParams \| undefined): Promise<OffsetList<MessageRule>>`
- `getMessageRule(channelAccountId: string, ruleId: string): Promise<MessageRule>`
- `createMessageRule(channelAccountId: string, params: CreateMessageRuleParams): Promise<MessageRule>`
- `updateMessageRule(channelAccountId: string, ruleId: string, params: Partial<CreateMessageRuleParams>): Promise<MessageRule>`
- `deleteMessageRule(channelAccountId: string, ruleId: string): Promise<DeleteMessageRuleResult>`
- `getMessengerProfile(channelAccountId: string): Promise<MessengerProfile>`
- `updateMessengerProfile(channelAccountId: string, params: UpdateMessengerProfileParams): Promise<MessengerProfile>`
- `deleteMessengerProfile(channelAccountId: string): Promise<MessengerProfile>`
- `syncMessengerProfile(channelAccountId: string): Promise<MessengerProfile>`

#### `client.contactStages`

- `list(params?: { customer_id?: string \| undefined; } \| undefined): Promise<ContactStage[]>`
- `create(input: { customer_id?: string \| undefined; label: string; color: StageColor; }): Promise<ContactStage>`
- `update(id: string, input: { customer_id?: string \| undefined; label?: string \| undefined; color?: StageColor \| undefined; position?: number \| undefined; on_reply_stage_id?: string \| null \| undefined; }): Promise<ContactStage>`
- `delete(id: string, params?: { customer_id?: string \| undefined; } \| undefined): Promise<void>`
- `reorder(input: { customer_id?: string \| undefined; stage_ids: string[]; }): Promise<ContactStage[]>`

#### `client.contactFields`

- `list(): Promise<ContactField[]>`
- `create(input: { label: string; type?: "number" \| "boolean" \| (string & {}) \| "text" \| "date" \| undefined; key?: string \| undefined; }): Promise<ContactField>`
- `update(id: string, input: { label?: string \| undefined; position?: number \| undefined; }): Promise<ContactField>`
- `delete(id: string): Promise<void>`

#### `client.calendar`

- `connections(params?: OffsetParams \| undefined): Promise<OffsetList<CalendarConnection>>`
- `disconnect(id: string): Promise<void>`
- `calendars(connectionId: string): Promise<CalendarSelection[]>`
- `refresh(connectionId: string): Promise<CalendarSelection[]>`
- `select(id: string, input: { destination: boolean; include_busy: boolean; expected_revision: number; }): Promise<{ updated: true; }>`
- `jobs(params?: (OffsetParams & { connection_id?: string \| undefined; }) \| undefined): Promise<OffsetList<CalendarJob>>`
- `retryJob(id: string): Promise<{ queued: true; }>`
- `resolveConflict(appointmentId: string, input: { expected_revision: number; choice: "local" \| "remote"; }): Promise<Appointment>`

#### `client.ai`

- `invoke(group: string, name: string, input: Record<string, unknown>): Promise<unknown>`

#### `client.ai.credit`

- `get(): Promise<AiCreditOverview>`
- `entries(input?: AiCreditEntriesInput \| undefined): Promise<AiCreditEntries>`
- `listTopups(): Promise<AiCreditTopup[]>`
- `createTopup(input: AiCreditTopupInput): Promise<AiCreditTopupPix>`
- `getTopup(input: { id: string; }): Promise<AiCreditTopupDetail>`
- `getTopupPix(input: { id: string; }): Promise<AiCreditTopupPix>`
- `checkTopup(input: { id: string; }): Promise<AiCreditTopupDetail>`

#### `client.ai.uploads`

- `prepare(input: AiArtifactUploadInput): Promise<AiPreparedUpload>`
- `complete(input: AiScope & { id: string; }): Promise<AiKnowledgeSource \| AiSkill \| AiAgentFile>`

#### `client.ai.voice`

- `get(input: AiScope): Promise<AiVoiceSettings \| null>`
- `saveKey(input: AiScope & { key: string; }): Promise<AiVoiceSettings>`
- `setModel(input: AiScope & { model: "eleven_flash_v2_5" \| "eleven_multilingual_v2" \| "eleven_v4_turbo" \| "eleven_v4"; }): Promise<AiVoiceSettings>`
- `revalidate(input: AiScope): Promise<AiVoiceSettings>`
- `remove(input: AiScope): Promise<void>`
- `voices(input: AiScope): Promise<AiVoice[]>`

#### `client.ai.files`

- `list(input: AiScope \| (AiScope & AiAgentFileLookupQuery)): Promise<AiAgentFile[]>`
- `get(input: AiScope & { id: string; }): Promise<AiAgentFileDetail>`
- `update(input: AiScope & { expected_revision: string; } & { id: string; } & AiAgentFilePatch): Promise<AiAgentFile>`
- `remove(input: AiScope & { expected_revision: string; } & { id: string; }): Promise<void>`
- `upload(input: AiScope & { file: Blob; file_name: string; name: string; description: string; caption?: string \| null \| undefined; lookup?: boolean \| undefined; onUploadPrepared?: AiUploadReceiptCallback \| undefined; }): Promise<AiAgentFile>`

#### `client.ai.agents`

- `list(input: AiPage): Promise<OffsetList<AiAgent>>`
- `get(input: AiScope & { id: string; }): Promise<{ agent: AiAgent; versions: AiAgentVersion[]; }>`
- `create(input: AiAgentInput): Promise<AiDraftResult>`
- `saveDraft(input: AiScope & { name: string; description?: string \| undefined; config?: AiAgentConfig<never> \| undefined; } & { id: string; expected_revision?: string \| undefined; }): Promise<AiDraftResult>`
- `publish(input: AiScope & { expected_revision: string; } & { id: string; } & { version_id: string; }): Promise<{ version_id: string; number: number; channel_sync?: AiAgentChannelSync \| undefined; }>`
- `restore(input: AiScope & { id: string; } & { version_id: string; expected_draft_revision?: string \| undefined; }): Promise<AiDraftResult>`
- `duplicate(input: AiScope & { id: string; } & { name: string; }): Promise<AiDraftResult>`
- `operation(input: AiScope & { expected_revision: string; } & { id: string; } & { mode: "automatic" \| "assisted"; paused: boolean; }): Promise<{ revision: string; paused: boolean; mode: (string & {}) \| "automatic" \| "assisted"; skipped?: AiAgentSkippedChannel[] \| undefined; }>`
- `archive(input: AiScope & { expected_revision: string; } & { id: string; } & { archived: boolean; }): Promise<{ id: string; revision: string; archived: boolean; }>`
- `preview(input: AiScope & { id: string; } & { version_id: string; operation_key: string; messages: { role: "user" \| "assistant"; content: string; }[]; }): Promise<AiExecution>`
- `capabilityUsage(input: AiScope & { id: string; days?: number \| undefined; }): Promise<AiCapabilityUsage>`
- `diagnostic(input: AiScope & { id: string; }): Promise<AiAgentDiagnostic>`

#### `client.ai.credentials`

- `list(input: AiScope): Promise<AiCredential[]>`
- `get(input: AiScope & { id: string; }): Promise<AiCredential>`
- `create(input: AiScope & { provider: "openai" \| "anthropic"; label: string; key: string; }): Promise<AiCredential>`
- `update(input: AiScope & { expected_revision: string; } & ({ id: string; } & ({ key: string; label?: undefined; active?: undefined; } \| { key?: undefined; label?: string \| undefined; active?: boolean \| undefined; }))): Promise<AiCredential>`
- `revalidate(input: AiScope & { expected_revision: string; } & { id: string; }): Promise<AiCredential>`
- `remove(input: AiScope & { expected_revision: string; } & { id: string; }): Promise<void>`

#### `client.ai.providers`

- `get(input: AiScope): Promise<{ providers: AiProviderInfo[]; purposes: Record<string, string>; credentials: AiCredential[]; bindings: AiBinding[]; configurable_purposes: ((string & {}) \| AiConfigurablePurpose)[]; configuration_sources: Record<"agent_turn" \| "agent_operator" \| "router", string>; }>`
- `saveBinding(input: AiScope & AiBindingTarget & { purpose: AiConfigurablePurpose; fallback?: AiBindingTarget \| null \| undefined; }): Promise<AiBinding>`
- `removeBinding(input: AiScope & { purpose: AiConfigurablePurpose; }): Promise<void>`
- `models(input: AiScope & { provider: "openai" \| "anthropic"; credential_id: string; }): Promise<AiProviderModel[]>`
- `catalog(input: AiScope): Promise<AiModelCatalogSnapshot[]>`
- `syncCatalog(input: AiScope & { expected_revision: string; } & { credential_id: string; }): Promise<AiModelCatalogSync>`

#### `client.ai.executions`

- `list(input: AiScope & { page?: number \| undefined; per_page?: number \| undefined; } & { agent_id?: string \| undefined; status?: "running" \| "waiting" \| "completed" \| "awaiting_approval" \| "failed" \| "unknown" \| "superseded" \| "rejected" \| undefined; }): Promise<OffsetList<AiExecution>>`
- `get(input: AiScope & { id: string; } & { agent_id: string; }): Promise<AiExecution>`
- `decide(input: AiScope & { id: string; } & { agent_id: string; decision: "approve" \| "reject"; }): Promise<AiExecution>`

#### `client.ai.knowledge`

- `importSource(input: AiKnowledgeImport): Promise<AiKnowledgeSource>`
- `conversations(input: AiScope): Promise<AiKnowledgeConversation[]>`
- `conversationPermission(input: AiScope & { id: string; expected_revision: string; allowed: boolean; }): Promise<{ conversation_id: string; allowed: boolean; revision: string; }>`
- `conversationPreview(input: AiScope & { id: string; }): Promise<AiKnowledgePreview>`
- `list(input: AiScope): Promise<AiKnowledgeSource[]>`
- `get(input: AiScope & { id: string; }): Promise<{ source: AiKnowledgeSource; text: string \| null; file_name: string \| null; versions: AiRecord[]; usages: AiRecord[]; }>`
- `create(input: AiScope & { name: string; kind: AiSourceKind; text: string; }): Promise<AiKnowledgeSource>`
- `update(input: AiScope & { expected_revision: string; } & { id: string; } & { name?: string \| undefined; active?: boolean \| undefined; text?: string \| undefined; }): Promise<AiKnowledgeSource>`
- `remove(input: AiScope & { expected_revision: string; } & { id: string; }): Promise<void>`
- `reindex(input: AiScope & { expected_revision: string; } & { id: string; }): Promise<AiKnowledgeSource>`
- `chunks(input: AiScope & { id: string; }): Promise<AiKnowledgeChunk[]>`
- `search(input: AiScope & { source_ids: string[]; query: string; top_k?: number \| undefined; threshold?: number \| undefined; }): Promise<AiKnowledgeHit[]>`
- `searchDiagnostics(input: AiScope & { source_ids: string[]; query: string; top_k?: number \| undefined; threshold?: number \| undefined; }): Promise<AiKnowledgeSearchDiagnostics>`
- `catalogItems(input: AiScope & { id: string; }): Promise<AiCatalogItems>`
- `syncCatalog(input: AiCatalogSyncInput): Promise<AiCatalogSyncResult>`
- `citations(input: AiScope & ({ execution_id: string; conversation_id?: undefined; } \| { conversation_id: string; execution_id?: undefined; })): Promise<AiExecutionCitations[]>`
- `coverage(input: AiScope & { knowledge_source_ids?: string[] \| undefined; skill_ids?: string[] \| undefined; allowed_stage_ids?: string[] \| undefined; tool_ids?: ((string & {}) \| AiToolId)[] \| undefined; }): Promise<AiAgentCoverage>`
- `upload(input: AiScope & { name: string; file: Blob; file_name: string; onUploadPrepared?: AiUploadReceiptCallback \| undefined; }): Promise<AiKnowledgeSource>`

#### `client.ai.memory`

- `checkpoints(input: AiScope & { agent_id?: string \| undefined; conversation_id?: string \| undefined; }): Promise<AiConversationCheckpoint[]>`
- `get(input: AiScope): Promise<AiMemory>`
- `publish(input: AiScope & { expected_revision: string; } & { content: string; }): Promise<AiMemory>`
- `setEnabled(input: AiScope & { expected_revision: string; } & { enabled: boolean; }): Promise<AiMemory>`
- `versions(input: AiScope): Promise<{ id: string; revision: string; content: string; created_at: string; }[]>`
- `entries(input: AiScope & { status?: "active" \| "pending" \| "archived" \| undefined; contact_id?: string \| undefined; }): Promise<AiMemoryEntry[]>`
- `createEntry(input: AiScope & { title: string; body: string; contact_id?: string \| undefined; }): Promise<AiMemoryEntry>`
- `updateEntry(input: AiScope & { expected_revision: string; } & { id: string; } & { title: string; body: string; }): Promise<AiMemoryEntry>`
- `archiveEntry(input: AiScope & { expected_revision: string; } & { id: string; }): Promise<AiMemoryEntry>`
- `approveEntry(input: AiScope & { expected_revision: string; } & { id: string; }): Promise<AiMemoryEntry>`
- `reactivateEntry(input: AiScope & { expected_revision: string; } & { id: string; }): Promise<AiMemoryEntry>`
- `entryEvents(input: AiScope & { id: string; }): Promise<AiMemoryEntryEvent[]>`

#### `client.ai.skills`

- `catalog(input: AiScope): Promise<AiPlatformSkill[]>`
- `install(input: AiScope & { slug: string; version_id: string; }): Promise<AiSkill>`
- `list(input: AiScope): Promise<AiSkill[]>`
- `get(input: AiScope & { id: string; }): Promise<{ skill: AiSkill; versions: AiSkillVersion[]; usages: AiRecord[]; }>`
- `create(input: AiScope & AiSkillInput): Promise<AiSkill>`
- `update(input: AiScope & { expected_revision: string; } & { id: string; } & AiSkillInput): Promise<AiSkill>`
- `remove(input: AiScope & { expected_revision: string; } & { id: string; }): Promise<void>`
- `versions(input: AiScope & { id: string; }): Promise<AiSkillVersion[]>`
- `reference(input: AiScope & { id: string; } & { version_id: string; path: string; }): Promise<{ content: string; }>`
- `importZip(input: AiScope & { id?: string \| undefined; expected_revision?: string \| undefined; file: Blob; file_name: string; onUploadPrepared?: AiUploadReceiptCallback \| undefined; }): Promise<AiSkill>`
- `nearMisses(input: AiScope & { status?: "pending" \| "accepted" \| "ignored" \| undefined; skill_id?: string \| undefined; }): Promise<AiSkillNearMiss[]>`
- `decideNearMiss(input: AiScope & { expected_revision: string; } & ({ id: string; } & ({ decision: "accept"; phrase: string; skill_revision: string; } \| { decision: "ignore"; phrase?: undefined; skill_revision?: undefined; }))): Promise<{ near_miss: AiSkillNearMiss; skill: AiSkill \| null; }>`
- `composition(input: AiScope): Promise<AiPlatformSkillComposition[]>`

#### `client.ai.followupFlows`

- `list(input: AiScope): Promise<AiFlow[]>`
- `get(input: AiScope & { id: string; }): Promise<AiFlow>`
- `create(input: AiFlowInput): Promise<AiFlow>`
- `update(input: AiScope & { name: string; graph: AiFlowGraph; settings: AiFlowSettings<never>; } & { id: string; expected_revision: string; }): Promise<AiFlow>`
- `control(input: AiScope & { expected_revision: string; } & { id: string; } & { status: "active" \| "archived" \| "paused"; }): Promise<AiFlow>`
- `publish(input: AiScope & { expected_revision: string; } & { id: string; }): Promise<AiFlow>`
- `versions(input: AiScope & { id: string; }): Promise<AiFlowVersion[]>`
- `rollback(input: AiScope & { expected_revision: string; } & { id: string; } & { version_id: string; }): Promise<AiFlow>`
- `models(input?: Record<string, never> \| undefined): Promise<AiRecord[]>`
- `installModel(input: AiScope & { model_id: string; name?: string \| undefined; stage_id?: string \| undefined; }): Promise<AiFlow>`

#### `client.ai.followups`

- `list(input: AiScope & { flow_id?: string \| undefined; contact_id?: string \| undefined; status?: string \| undefined; limit?: number \| undefined; }): Promise<AiEnrollment[]>`
- `get(input: AiScope & { id: string; }): Promise<{ enrollment: AiEnrollment; events: AiFollowupEvent[]; effects: AiFollowupEffect[]; }>`
- `enroll(input: AiScope & { flow_id: string; contact_id: string; conversation_id: string; operation_key: string; agent_id?: string \| undefined; appointment_id?: string \| undefined; }): Promise<AiEnrollment>`
- `control(input: AiScope & { expected_revision: string; } & { id: string; } & { action: "pause" \| "resume" \| "postpone" \| "skip" \| "cancel"; due_at?: string \| undefined; branch_id?: string \| undefined; note?: string \| undefined; }): Promise<AiEnrollment>`
- `decideEffect(input: AiScope & { id: string; } & { approve: boolean; }): Promise<AiRecord>`
- `resolveEffect(input: AiScope & { id: string; } & { outcome: "sent" \| "rejected" \| "cancelled"; note: string; wamid?: string \| undefined; }): Promise<{ resolved: true; }>`
- `queue(input: AiScope & AiFollowupQueueFilters & { kind?: "enrollment" \| "promise" \| undefined; flow_id?: string \| undefined; }): Promise<AiFollowupQueuePage>`
- `promises(input: AiScope & AiFollowupQueueFilters): Promise<AiFollowupQueuePage>`
- `schedulePromise(input: AiScope & { contact_id: string; conversation_id: string; agent_id: string; operation_key: string; reason: string; promise: string; context_snapshot?: string \| undefined; promised_at: string; outside_window?: "alert" \| "template" \| undefined; template_id?: string \| undefined; template_variables?: Record<string, string> \| undefined; }): Promise<AiFollowupPromise>`
- `getPromise(input: AiScope & { id: string; }): Promise<AiFollowupPromiseDetail>`
- `cancelPromise(input: AiScope & { id: string; reason?: string \| undefined; }): Promise<AiFollowupPromise>`
- `resolvePromise(input: AiScope & { id: string; outcome: "sent" \| "rejected"; note: string; wamid?: string \| undefined; }): Promise<{ ok: boolean; status?: string \| undefined; code?: string \| undefined; }>`

#### `client.ai.routers`

- `list(input: AiScope): Promise<AiRouter[]>`
- `get(input: AiScope & { id: string; }): Promise<AiRouter>`
- `create(input: AiScope & { config: AiRouterConfig; }): Promise<AiRouter>`
- `update(input: AiScope & { expected_revision: string; } & { id: string; } & { config: AiRouterConfig; }): Promise<AiRouter>`
- `archive(input: AiScope & { expected_revision: string; } & { id: string; }): Promise<{ archived: true; }>`
- `operation(input: AiScope & { expected_revision: string; } & { id: string; } & { active: boolean; replace_current?: boolean \| undefined; expected_owner_agent_id?: string \| null \| undefined; }): Promise<AiRouter>`
- `test(input: AiScope & { id: string; } & { text: string; request_key: string; sticky_agent_id?: string \| null \| undefined; sticky_intent?: string \| null \| undefined; last_sent_message?: string \| null \| undefined; }): Promise<AiRouterTest>`
- `activateMember(input: AiScope & { id: string; agent_id: string; mode: "automatic" \| "assisted"; expected_agent_revision: string; }): Promise<AiRecord>`

#### `client.ai.cases`

- `reply(input: AiCaseReplyInput): Promise<AiCaseReply>`
- `consult(input: AiScope & { id: string; operation_key: string; question: string; }): Promise<AiCaseChat>`
- `chatHistory(input: AiScope & { page?: number \| undefined; per_page?: number \| undefined; } & { id: string; }): Promise<OffsetList<AiCaseChat>>`
- `list(input: AiScope & { page?: number \| undefined; per_page?: number \| undefined; } & { status?: "waiting" \| "open" \| "resolved" \| "closed" \| undefined; kind?: AiCaseKind \| undefined; source?: AiCaseSource \| undefined; }): Promise<OffsetList<AiCase>>`
- `events(input: AiScope & { page?: number \| undefined; per_page?: number \| undefined; } & { id: string; }): Promise<OffsetList<AiCaseEvent>>`
- `get(input: AiScope & { id: string; }): Promise<AiCase>`
- `messages(input: AiScope & { page?: number \| undefined; per_page?: number \| undefined; } & { id: string; }): Promise<OffsetList<{ id: string; author_user_id: string \| null; author_agent_id: string \| null; body: string; created_at: string; }>>`
- `update(input: AiScope & { id: string; } & { expected_revision: number; status?: "waiting" \| "open" \| "resolved" \| "closed" \| undefined; assigned_user_id?: string \| null \| undefined; message?: string \| undefined; resume_agent?: boolean \| undefined; }): Promise<AiCase>`

#### `client.ai.alerts`

- `list(input: AiScope & { page?: number \| undefined; per_page?: number \| undefined; } & { status?: "open" \| "resolved" \| "acknowledged" \| undefined; kind?: string \| undefined; severity?: "info" \| "warning" \| "critical" \| undefined; }): Promise<OffsetList<AiAlertListItem>>`
- `resolveBulk(input: AiScope & { created_before: string; filters?: AiAlertBulkFilters \| undefined; }): Promise<{ resolved_count: number; remaining: number; }>`
- `update(input: AiScope & { id: string; } & { expected_revision: number; status: "open" \| "resolved" \| "acknowledged"; }): Promise<AiAlert>`

#### `client.ai.notices`

- `get(input: AiScope): Promise<AiNoticeSettings>`
- `update(input: AiScope & Omit<AiNoticeSettings, "revision" \| "consent_confirmed_at" \| "updated_at"> & { consent_confirmed: boolean; expected_revision: number; }): Promise<AiNoticeSettings>`
- `options(input: AiScope): Promise<AiRecord>`
- `jobs(input: AiPage): Promise<OffsetList<AiNoticeJob>>`
- `test(input: AiScope & { operation_key: string; confirm_send: true; }): Promise<{ id: string; }>`
- `retry(input: AiScope & { id: string; }): Promise<{ queued: true; }>`
- `diagnostics(input: AiScope): Promise<AiNoticeCheck[]>`
- `effect(input: AiScope & { days?: number \| undefined; }): Promise<AiNoticeEffect>`

#### `client.ai.proposals`

- `list(input: AiScope & { page?: number \| undefined; per_page?: number \| undefined; } & { agent_id?: string \| undefined; status?: "rejected" \| "pending" \| "applied" \| undefined; }): Promise<OffsetList<AiProposal>>`
- `decide(input: AiScope & { id: string; } & { expected_revision: number; decision: "reject" \| "apply"; reason?: string \| undefined; }): Promise<AiProposal>`
- `analyze(input: AiScope & { agent_id: string; limit?: number \| undefined; }): Promise<AiRecord>`
- `settings(input: AiScope): Promise<{ enabled: boolean; revision: number; }>`
- `saveSettings(input: AiScope & { enabled: boolean; expected_revision: number; }): Promise<{ enabled: boolean; revision: number; }>`

#### `client.ai.usage`

- `get(input: AiScope & { from?: string \| undefined; to?: string \| undefined; agent_id?: string \| undefined; purpose?: "default" \| "agent_turn" \| "agent_operator" \| "router" \| "followup" \| "proposal" \| "transcription" \| "embedding" \| "guard" \| "evaluator" \| "classification" \| "compaction" \| "case_chat" \| "learning_judge" \| "learning_distiller" \| "vision" \| "commercial_proposal" \| undefined; }): Promise<AiRecord>`
- `budget(input: AiScope): Promise<AiBudget>`
- `saveBudget(input: AiBudgetInput<never>): Promise<Omit<AiBudget, "spent_brl" \| "reserved_brl">>`
- `rates(input: AiScope): Promise<AiRate[]>`
- `saveRate(input: AiRateInput): Promise<AiRate>`
- `reprice(input: AiScope & { provider: "openai" \| "anthropic"; model: string; expected_revision: number; confirm: true; }): Promise<{ updated: number; }>`

#### `client.ai.commercialProposals`

- `list(input: AiScope & { page?: number \| undefined; per_page?: number \| undefined; } & { status?: "superseded" \| "pending" \| "approved" \| "dismissed" \| "decided" \| undefined; opportunity_id?: string \| undefined; }): Promise<OffsetList<AiCommercialProposal>>`
- `request(input: AiScope & { opportunity_id: string; request_key: string; }): Promise<AiCommercialRequest>`
- `decide(input: AiScope & { id: string; decision: "approve" \| "dismiss"; seq: number; note?: string \| undefined; apply_effect?: boolean \| undefined; }): Promise<AiCommercialDecision>`
- `jobs(input: AiScope): Promise<AiCommercialJob[]>`
- `settings(input: AiScope): Promise<AiCommercialSettings>`
- `saveSettings(input: AiScope & { enabled: boolean; expected_revision: number; }): Promise<AiCommercialSettings & { updated_at: string; }>`

#### `client.ai.eligibility`

- `get(input: AiScope): Promise<AiEligibilityOverview>`
- `saveSettings(input: AiScope & { expected_revision: string; } & { authorization_ttl_days: number; authorize_broadcast_replies: boolean; authorize_automation_replies: boolean; assignment_blocks_ai?: boolean \| undefined; }): Promise<AiEligibilitySettings>`
- `channel(input: AiScope & { id: string; }): Promise<AiChannelGate>`
- `saveChannel(input: AiScope & { expected_revision: string; } & { id: string; mode: AiGateMode; test_phone_numbers: string[]; confirm_open_to_all?: boolean \| undefined; }): Promise<AiChannelGate>`
- `authorizations(input: AiScope & { channel_account_id?: string \| undefined; status?: "active" \| "all" \| undefined; limit?: number \| undefined; }): Promise<AiContactAuthorization[]>`
- `revokeAuthorization(input: AiScope & { id: string; }): Promise<void>`

#### `client.ai.inferences`

- `list(input: AiScope & { page?: number \| undefined; per_page?: number \| undefined; } & { from?: string \| undefined; to?: string \| undefined; purpose?: "default" \| "agent_turn" \| "agent_operator" \| "router" \| "followup" \| "proposal" \| "transcription" \| "embedding" \| "guard" \| "evaluator" \| "classification" \| "compaction" \| "case_chat" \| "learning_judge" \| "learning_distiller" \| "vision" \| "commercial_proposal" \| undefined; point?: string \| undefined; outcome?: AiInferenceOutcome \| undefined; agent_id?: string \| undefined; }): Promise<{ data: AiInference[]; meta: OffsetMeta & { summary: AiInferenceSummary; }; }>`

#### `client.ai.operator`

- `metrics(input: AiScope & { agent_id?: string \| undefined; days?: number \| undefined; }): Promise<AiOperatorMetrics>`
- `promises(input: AiScope & { agent_id?: string \| undefined; status?: "pending" \| "dismissed" \| "owned" \| "unowned" \| undefined; limit?: number \| undefined; }): Promise<AiTurnPromise[]>`

#### `client.ai.evolution`

- `get(input: AiScope & { days?: 7 \| 30 \| 90 \| undefined; agent_id?: string \| undefined; }): Promise<AiEvolution>`

#### `client.ai.styleAdjustments`

- `list(input: AiScope): Promise<{ adjustments: AiStyleAdjustment[]; }>`
- `save(input: AiScope & { expected_revision: string; } & { adjustment: "sem_travessao_longo"; enabled: boolean; }): Promise<AiStyleAdjustment>`

#### `client.appointments`

- `list(params?: AppointmentQuery \| undefined): Promise<OffsetList<Appointment>>`
- `get(id: string): Promise<Appointment>`
- `create(input: CreateAppointment, options?: { idempotencyKey?: string \| undefined; } \| undefined): Promise<Appointment>`
- `update(id: string, input: UpdateAppointment): Promise<Appointment>`
- `delete(id: string): Promise<void>`
- `history(id: string, params?: { page?: number \| undefined; } \| undefined): Promise<OffsetList<AppointmentHistory>>`
- `availability(params: AvailabilityQuery): Promise<AppointmentAvailability>`

#### `client.appointments.services`

- `list(params: { customer_id: string; page?: number \| undefined; }): Promise<OffsetList<AgendaRecord<AppointmentServiceInput>>>`
- `create(input: AppointmentServiceInput): Promise<AgendaRecord<AppointmentServiceInput>>`
- `update(id: string, input: Partial<AppointmentServiceInput> & { expected_revision: number; }): Promise<AgendaRecord<AppointmentServiceInput>>`

#### `client.appointments.schedules`

- `list(params: { customer_id: string; page?: number \| undefined; }): Promise<OffsetList<AgendaRecord<AppointmentScheduleInput>>>`
- `create(input: AppointmentScheduleInput): Promise<AgendaRecord<AppointmentScheduleInput>>`
- `update(id: string, input: Partial<AppointmentScheduleInput> & { expected_revision: number; }): Promise<AgendaRecord<AppointmentScheduleInput>>`

#### `client.appointments.exceptions`

- `delete(id: string, expectedRevision: number): Promise<void>`
- `list(params: { customer_id: string; page?: number \| undefined; }): Promise<OffsetList<AgendaRecord<AppointmentExceptionInput<string & {}>>>>`
- `create(input: AppointmentExceptionInput<never>): Promise<AgendaRecord<AppointmentExceptionInput<string & {}>>>`
- `update(id: string, input: Partial<AppointmentExceptionInput<never>> & { expected_revision: number; }): Promise<AgendaRecord<AppointmentExceptionInput<string & {}>>>`

#### `client.journeys`

- `list(params?: JourneyQuery \| undefined): Promise<CursorList<Journey>>`
- `catalog(): Promise<JourneyCatalogItem[]>`
- `enableModel(key: string, params: EnableJourneyModelParams): Promise<JourneyModelEnableResult>`
- `get(id: string, params?: { customer_id?: string \| undefined; } \| undefined): Promise<Journey>`
- `create(input: JourneyConfig<never>): Promise<Journey>`
- `update(id: string, input: JourneyConfig<never> & { version: number; }): Promise<Journey>`
- `delete(id: string, version: number): Promise<Journey>`
- `control(id: string, input: { action: "pause" \| "resume" \| "archive"; version: number; }): Promise<Journey>`
- `runs(id: string, params?: JourneyQuery \| undefined): Promise<CursorList<JourneyRun>>`
- `enroll(id: string, input: JourneyEnrollment): Promise<{ id: string; }>`
- `getRun(id: string): Promise<JourneyRun>`
- `controlRun(id: string, input: { action: "stop"; } \| { action: "acknowledge"; note: string; }): Promise<JourneyRun>`

#### `client.savedReplies`

- `list(params?: SavedReplyQuery \| undefined): Promise<OffsetList<SavedReply>>`
- `get(id: string): Promise<SavedReply>`
- `create(input: SavedReplyInput): Promise<SavedReply>`
- `update(id: string, input: Partial<SavedReplyInput> & { expected_updated_at: string; }): Promise<SavedReply>`
- `delete(id: string, input: { expected_updated_at: string; }): Promise<void>`

#### `client.inbox`

- `get(conversationId: string, params?: OffsetParams \| undefined): Promise<InboxTools>`
- `mutate(conversationId: string, input: InboxMutation): Promise<InboxMutationResult>`

#### `client.opportunities`

- `list(params: CrmQuery): Promise<OffsetList<Opportunity>>`
- `get(id: string): Promise<Opportunity>`
- `create(input: OpportunityFields<never> & { customer_id: string; contact_id: string; }): Promise<Opportunity>`
- `import(input: CrmImport<OpportunityFields<never>>): Promise<CrmImportResult>`
- `update(id: string, input: Partial<OpportunityFields<never>> & { expected_version: number; }): Promise<Opportunity>`
- `activities(id: string, params?: Pick<OffsetParams, "page"> \| undefined): Promise<OffsetList<CrmActivity>>`
- `conversations(id: string, params?: Pick<OffsetParams, "page"> \| undefined): Promise<OffsetList<CrmConversation>>`
- `linkConversation(id: string, conversationId: string): Promise<{ conversation_id: string; linked: boolean; }>`
- `unlinkConversation(id: string, conversationId: string): Promise<{ conversation_id: string; linked: boolean; }>`

#### `client.demands`

- `list(params: CrmQuery): Promise<OffsetList<Demand>>`
- `get(id: string): Promise<Demand>`
- `create(input: DemandFields<never> & { customer_id: string; contact_id: string; }): Promise<Demand>`
- `import(input: CrmImport<DemandFields<never>>): Promise<CrmImportResult>`
- `update(id: string, input: Partial<DemandFields<never>> & { expected_version: number; }): Promise<Demand>`
- `activities(id: string, params?: Pick<OffsetParams, "page"> \| undefined): Promise<OffsetList<CrmActivity>>`
- `conversations(id: string, params?: Pick<OffsetParams, "page"> \| undefined): Promise<OffsetList<CrmConversation>>`
- `linkConversation(id: string, conversationId: string): Promise<{ conversation_id: string; linked: boolean; }>`
- `unlinkConversation(id: string, conversationId: string): Promise<{ conversation_id: string; linked: boolean; }>`

#### `client.radar`

- `list(params: RadarQuery): Promise<RadarPage>`
- `stageRules(customerId: string): Promise<StageRule[]>`
- `configureStageRule(stageId: string, input: StageRuleInput): Promise<StageRule>`

#### `client.media`

- `upload(params: UploadMediaParams): Promise<MediaUploadResult>`
- `get(id: string): Promise<MediaAsset>`

#### `client.events`

- `list(params?: ListEventsParams \| undefined): Promise<EventList>`

#### `client.usage`

- `metaCosts(params?: MetaCostsParams \| undefined): Promise<MetaCostReport>`

#### `client.billing`

- `get(): Promise<Billing>`

#### `client.billing.slots`

- `create(options?: CreateBusinessSlotOptions \| undefined): Promise<BusinessSlot>`
- `cancel(id: string): Promise<void>`

#### `client.exports`

- `create(params?: CreateExportParams \| undefined): Promise<AccountExport>`
- `list(): Promise<AccountExport[]>`
- `get(id: string): Promise<AccountExport>`

#### `client.teamEvents`

- `list(params?: ListTeamEventsParams \| undefined): Promise<CursorList<TeamEvent>>`

#### `client.users`

- `list(params?: OffsetParams \| undefined): Promise<OffsetList<User>>`

#### `client.apiLogs`

- `metaHourly(params?: ListMetaHourlyParams \| undefined): Promise<CursorList<MetaWebhookHour>>`
- `list(params?: ListApiLogsParams \| undefined): Promise<CursorList<ApiLog>>`

#### `client.webhookDeliveries`

- `list(params?: ListWebhookDeliveriesParams \| undefined): Promise<CursorList<WebhookDelivery>>`
- `replay(id: string): Promise<WebhookDeliveryReplay>`

#### `client.me`

- `get(): Promise<Me>`

## CLI

Node `>=22.12`. Binário: `botozap`.

Opções globais: `-v, --version`, `--api-key <chave>`, `--api-url <url>`, `-o, --output <formato> (padrão: human) (valores: human, json)`.

| Comando | Argumentos | Opções |
| --- | --- | --- |
| `botozap ai agents archive` | — | `--input-file <path>` |
| `botozap ai agents capability-usage` | — | `--input-file <path>` |
| `botozap ai agents create` | — | `--input-file <path>` |
| `botozap ai agents diagnostic` | — | `--input-file <path>` |
| `botozap ai agents duplicate` | — | `--input-file <path>` |
| `botozap ai agents get` | — | `--input-file <path>` |
| `botozap ai agents list` | — | `--input-file <path>` |
| `botozap ai agents operation` | — | `--input-file <path>` |
| `botozap ai agents preview` | — | `--input-file <path>` |
| `botozap ai agents publish` | — | `--input-file <path>` |
| `botozap ai agents restore` | — | `--input-file <path>` |
| `botozap ai agents save-draft` | — | `--input-file <path>` |
| `botozap ai alerts list` | — | `--input-file <path>` |
| `botozap ai alerts resolve-bulk` | — | `--input-file <path>` |
| `botozap ai alerts update` | — | `--input-file <path>` |
| `botozap ai cases chat-history` | — | `--input-file <path>` |
| `botozap ai cases consult` | — | `--input-file <path>` |
| `botozap ai cases events` | — | `--input-file <path>` |
| `botozap ai cases get` | — | `--input-file <path>` |
| `botozap ai cases list` | — | `--input-file <path>` |
| `botozap ai cases messages` | — | `--input-file <path>` |
| `botozap ai cases reply` | — | `--input-file <path>` |
| `botozap ai cases update` | — | `--input-file <path>` |
| `botozap ai commercial-proposals decide` | — | `--input-file <path>` |
| `botozap ai commercial-proposals jobs` | — | `--input-file <path>` |
| `botozap ai commercial-proposals list` | — | `--input-file <path>` |
| `botozap ai commercial-proposals request` | — | `--input-file <path>` |
| `botozap ai commercial-proposals save-settings` | — | `--input-file <path>` |
| `botozap ai commercial-proposals settings` | — | `--input-file <path>` |
| `botozap ai conversation-control` | `<id>` | `--input-file <path>` |
| `botozap ai credentials create` | — | `--input-file <path>` |
| `botozap ai credentials get` | — | `--input-file <path>` |
| `botozap ai credentials list` | — | `--input-file <path>` |
| `botozap ai credentials remove` | — | `--input-file <path>`, `--yes` |
| `botozap ai credentials revalidate` | — | `--input-file <path>` |
| `botozap ai credentials update` | — | `--input-file <path>` |
| `botozap ai credit check-topup` | — | `--input-file <path>` |
| `botozap ai credit create-topup` | — | `--input-file <path>` |
| `botozap ai credit entries` | — | `--input-file <path>` |
| `botozap ai credit get` | — | `--input-file <path>` |
| `botozap ai credit get-topup` | — | `--input-file <path>` |
| `botozap ai credit get-topup-pix` | — | `--input-file <path>` |
| `botozap ai credit list-topups` | — | `--input-file <path>` |
| `botozap ai eligibility authorizations` | — | `--input-file <path>` |
| `botozap ai eligibility channel` | — | `--input-file <path>` |
| `botozap ai eligibility get` | — | `--input-file <path>` |
| `botozap ai eligibility revoke-authorization` | — | `--input-file <path>`, `--yes` |
| `botozap ai eligibility save-channel` | — | `--input-file <path>` |
| `botozap ai eligibility save-settings` | — | `--input-file <path>` |
| `botozap ai evolution get` | — | `--input-file <path>` |
| `botozap ai executions decide` | — | `--input-file <path>` |
| `botozap ai executions get` | — | `--input-file <path>` |
| `botozap ai executions list` | — | `--input-file <path>` |
| `botozap ai files get` | — | `--input-file <path>` |
| `botozap ai files list` | — | `--input-file <path>` |
| `botozap ai files remove` | — | `--input-file <path>`, `--yes` |
| `botozap ai files update` | — | `--input-file <path>` |
| `botozap ai files upload` | — | `--input-file <path>` |
| `botozap ai followup-flows control` | — | `--input-file <path>` |
| `botozap ai followup-flows create` | — | `--input-file <path>` |
| `botozap ai followup-flows get` | — | `--input-file <path>` |
| `botozap ai followup-flows install-model` | — | `--input-file <path>` |
| `botozap ai followup-flows list` | — | `--input-file <path>` |
| `botozap ai followup-flows models` | — | `--input-file <path>` |
| `botozap ai followup-flows publish` | — | `--input-file <path>` |
| `botozap ai followup-flows rollback` | — | `--input-file <path>` |
| `botozap ai followup-flows update` | — | `--input-file <path>` |
| `botozap ai followup-flows versions` | — | `--input-file <path>` |
| `botozap ai followups cancel-promise` | — | `--input-file <path>`, `--yes` |
| `botozap ai followups control` | — | `--input-file <path>` |
| `botozap ai followups decide-effect` | — | `--input-file <path>` |
| `botozap ai followups enroll` | — | `--input-file <path>` |
| `botozap ai followups get` | — | `--input-file <path>` |
| `botozap ai followups get-promise` | — | `--input-file <path>` |
| `botozap ai followups list` | — | `--input-file <path>` |
| `botozap ai followups promises` | — | `--input-file <path>` |
| `botozap ai followups queue` | — | `--input-file <path>` |
| `botozap ai followups resolve-effect` | — | `--input-file <path>` |
| `botozap ai followups resolve-promise` | — | `--input-file <path>` |
| `botozap ai followups schedule-promise` | — | `--input-file <path>` |
| `botozap ai inferences list` | — | `--input-file <path>` |
| `botozap ai knowledge catalog-items` | — | `--input-file <path>` |
| `botozap ai knowledge chunks` | — | `--input-file <path>` |
| `botozap ai knowledge citations` | — | `--input-file <path>` |
| `botozap ai knowledge conversation-permission` | — | `--input-file <path>` |
| `botozap ai knowledge conversation-preview` | — | `--input-file <path>` |
| `botozap ai knowledge conversations` | — | `--input-file <path>` |
| `botozap ai knowledge coverage` | — | `--input-file <path>` |
| `botozap ai knowledge create` | — | `--input-file <path>` |
| `botozap ai knowledge get` | — | `--input-file <path>` |
| `botozap ai knowledge import-source` | — | `--input-file <path>` |
| `botozap ai knowledge list` | — | `--input-file <path>` |
| `botozap ai knowledge reindex` | — | `--input-file <path>` |
| `botozap ai knowledge remove` | — | `--input-file <path>`, `--yes` |
| `botozap ai knowledge search` | — | `--input-file <path>` |
| `botozap ai knowledge search-diagnostics` | — | `--input-file <path>` |
| `botozap ai knowledge sync-catalog` | — | `--input-file <path>` |
| `botozap ai knowledge update` | — | `--input-file <path>` |
| `botozap ai knowledge upload` | — | `--input-file <path>` |
| `botozap ai memory approve-entry` | — | `--input-file <path>` |
| `botozap ai memory archive-entry` | — | `--input-file <path>` |
| `botozap ai memory checkpoints` | — | `--input-file <path>` |
| `botozap ai memory create-entry` | — | `--input-file <path>` |
| `botozap ai memory entries` | — | `--input-file <path>` |
| `botozap ai memory entry-events` | — | `--input-file <path>` |
| `botozap ai memory get` | — | `--input-file <path>` |
| `botozap ai memory publish` | — | `--input-file <path>` |
| `botozap ai memory reactivate-entry` | — | `--input-file <path>` |
| `botozap ai memory set-enabled` | — | `--input-file <path>` |
| `botozap ai memory update-entry` | — | `--input-file <path>` |
| `botozap ai memory versions` | — | `--input-file <path>` |
| `botozap ai notices diagnostics` | — | `--input-file <path>` |
| `botozap ai notices effect` | — | `--input-file <path>` |
| `botozap ai notices get` | — | `--input-file <path>` |
| `botozap ai notices jobs` | — | `--input-file <path>` |
| `botozap ai notices options` | — | `--input-file <path>` |
| `botozap ai notices retry` | — | `--input-file <path>` |
| `botozap ai notices test` | — | `--input-file <path>` |
| `botozap ai notices update` | — | `--input-file <path>` |
| `botozap ai operator metrics` | — | `--input-file <path>` |
| `botozap ai operator promises` | — | `--input-file <path>` |
| `botozap ai proposals analyze` | — | `--input-file <path>` |
| `botozap ai proposals decide` | — | `--input-file <path>` |
| `botozap ai proposals list` | — | `--input-file <path>` |
| `botozap ai proposals save-settings` | — | `--input-file <path>` |
| `botozap ai proposals settings` | — | `--input-file <path>` |
| `botozap ai providers catalog` | — | `--input-file <path>` |
| `botozap ai providers get` | — | `--input-file <path>` |
| `botozap ai providers models` | — | `--input-file <path>` |
| `botozap ai providers remove-binding` | — | `--input-file <path>`, `--yes` |
| `botozap ai providers save-binding` | — | `--input-file <path>` |
| `botozap ai providers sync-catalog` | — | `--input-file <path>` |
| `botozap ai routers activate-member` | — | `--input-file <path>` |
| `botozap ai routers archive` | — | `--input-file <path>`, `--yes` |
| `botozap ai routers create` | — | `--input-file <path>` |
| `botozap ai routers get` | — | `--input-file <path>` |
| `botozap ai routers list` | — | `--input-file <path>` |
| `botozap ai routers operation` | — | `--input-file <path>` |
| `botozap ai routers test` | — | `--input-file <path>` |
| `botozap ai routers update` | — | `--input-file <path>` |
| `botozap ai skills catalog` | — | `--input-file <path>` |
| `botozap ai skills composition` | — | `--input-file <path>` |
| `botozap ai skills create` | — | `--input-file <path>` |
| `botozap ai skills decide-near-miss` | — | `--input-file <path>` |
| `botozap ai skills get` | — | `--input-file <path>` |
| `botozap ai skills import-zip` | — | `--input-file <path>` |
| `botozap ai skills install` | — | `--input-file <path>` |
| `botozap ai skills list` | — | `--input-file <path>` |
| `botozap ai skills near-misses` | — | `--input-file <path>` |
| `botozap ai skills reference` | — | `--input-file <path>` |
| `botozap ai skills remove` | — | `--input-file <path>`, `--yes` |
| `botozap ai skills update` | — | `--input-file <path>` |
| `botozap ai skills versions` | — | `--input-file <path>` |
| `botozap ai style-adjustments list` | — | `--input-file <path>` |
| `botozap ai style-adjustments save` | — | `--input-file <path>` |
| `botozap ai uploads complete` | — | `--input-file <path>` |
| `botozap ai uploads prepare` | — | `--input-file <path>` |
| `botozap ai usage budget` | — | `--input-file <path>` |
| `botozap ai usage get` | — | `--input-file <path>` |
| `botozap ai usage rates` | — | `--input-file <path>` |
| `botozap ai usage reprice` | — | `--input-file <path>` |
| `botozap ai usage save-budget` | — | `--input-file <path>` |
| `botozap ai usage save-rate` | — | `--input-file <path>` |
| `botozap ai voice get` | — | `--input-file <path>` |
| `botozap ai voice remove` | — | `--input-file <path>`, `--yes` |
| `botozap ai voice revalidate` | — | `--input-file <path>` |
| `botozap ai voice save-key` | — | `--input-file <path>` |
| `botozap ai voice set-model` | — | `--input-file <path>` |
| `botozap ai voice voices` | — | `--input-file <path>` |
| `botozap appointments availability` | — | `--input-file <path>` |
| `botozap appointments create` | — | `--input-file <path>` |
| `botozap appointments delete` | `<id>` | `--input-file <path>`, `--yes` |
| `botozap appointments exceptions create` | — | `--input-file <path>` |
| `botozap appointments exceptions delete` | `<id>` | `--input-file <path>`, `--yes` |
| `botozap appointments exceptions list` | — | `--input-file <path>` |
| `botozap appointments exceptions update` | `<id>` | `--input-file <path>` |
| `botozap appointments get` | `<id>` | `--input-file <path>` |
| `botozap appointments history` | `<id>` | `--input-file <path>` |
| `botozap appointments list` | — | `--input-file <path>` |
| `botozap appointments schedules create` | — | `--input-file <path>` |
| `botozap appointments schedules list` | — | `--input-file <path>` |
| `botozap appointments schedules update` | `<id>` | `--input-file <path>` |
| `botozap appointments services create` | — | `--input-file <path>` |
| `botozap appointments services list` | — | `--input-file <path>` |
| `botozap appointments services update` | `<id>` | `--input-file <path>` |
| `botozap appointments update` | `<id>` | `--input-file <path>` |
| `botozap assignments create` | `<id>` | `--input-file <path>` |
| `botozap assignments get` | `<id>` | `--input-file <path>` |
| `botozap assignments list` | `<id>` | `--input-file <path>` |
| `botozap assignments update` | `<id>` | `--input-file <path>` |
| `botozap billing` | — | — |
| `botozap billing slots cancel` | `<id>` | `--yes` |
| `botozap billing slots create` | — | `--idempotency-key <chave>` |
| `botozap calendar calendars` | `<id>` | `--input-file <path>` |
| `botozap calendar connections` | — | `--input-file <path>` |
| `botozap calendar disconnect` | `<id>` | `--input-file <path>`, `--yes` |
| `botozap calendar jobs` | — | `--input-file <path>` |
| `botozap calendar refresh` | `<id>` | `--input-file <path>` |
| `botozap calendar resolve-conflict` | `<id>` | `--input-file <path>` |
| `botozap calendar retry-job` | `<id>` | `--input-file <path>` |
| `botozap calendar select` | `<id>` | `--input-file <path>` |
| `botozap channel-accounts comment-ai get` | `<channel_account_id>` | — |
| `botozap channel-accounts comment-ai runs` | `<channel_account_id>` | `--page <n>`, `--per-page <n>` |
| `botozap channel-accounts comment-ai set` | `<channel_account_id>` | `--enabled <bool> (valores: true, false)`, `--agent <id>`, `--daily-limit <n>`, `--reply-mode <modo> (valores: base, instructions)`, `--instructions <texto>`, `--clear-instructions`, `--reply-in-threads <bool> (valores: true, false)`, `--ads-enabled <bool> (valores: true, false)`, `--ads-instructions <texto>`, `--clear-ads-instructions` |
| `botozap channel-accounts comment-rules create` | `<channel_account_id>` | `--dm-text <texto>`, `--keyword <palavra>`, `--match-mode <modo> (valores: word, exact)`, `--reply-text <texto>`, `--media-id <id>`, `--keywords <json>`, `--excluded-keywords <json>`, `--reply-variations <json>`, `--live <bool> (valores: true, false)`, `--require-follow <bool> (valores: true, false)`, `--non-follower-text <texto>`, `--clear-non-follower-text`, `--next-post <bool> (valores: true, false)`, `--dm-button-title <texto>`, `--delivery-text <texto>`, `--delivery-media <url>`, `--input-file <path>`, `--input <arquivo>`, `--json <objeto>`, `--stdin`, `--inactive` |
| `botozap channel-accounts comment-rules delete` | `<channel_account_id>`, `<rule_id>` | `--yes` |
| `botozap channel-accounts comment-rules get` | `<channel_account_id>`, `<rule_id>` | — |
| `botozap channel-accounts comment-rules list` | `<channel_account_id>` | `--page <n>`, `--per-page <n>` |
| `botozap channel-accounts comment-rules metrics` | `<channel_account_id>`, `<rule_id>` | `--from <iso> (obrigatória)`, `--to <iso> (obrigatória)` |
| `botozap channel-accounts comment-rules update` | `<channel_account_id>`, `<rule_id>` | `--dm-text <texto>`, `--clear-dm-text`, `--keyword <palavra>`, `--clear-keyword`, `--match-mode <modo> (valores: word, exact)`, `--reply-text <texto>`, `--clear-reply-text`, `--media-id <id>`, `--clear-media-id`, `--keywords <json>`, `--excluded-keywords <json>`, `--reply-variations <json>`, `--live <bool> (valores: true, false)`, `--require-follow <bool> (valores: true, false)`, `--non-follower-text <texto>`, `--clear-non-follower-text`, `--next-post <bool> (valores: true, false)`, `--active <bool> (valores: true, false)`, `--dm-button-title <texto>`, `--clear-dm-button-title`, `--delivery-text <texto>`, `--clear-delivery-text`, `--delivery-media <url>`, `--clear-delivery-media`, `--input-file <path>`, `--input <arquivo>`, `--json <objeto>`, `--stdin` |
| `botozap channel-accounts connection disconnect` | `<channel_account_id>` | `--yes` |
| `botozap channel-accounts connection get` | `<channel_account_id>` | — |
| `botozap channel-accounts connection resubscribe` | `<channel_account_id>` | — |
| `botozap channel-accounts get` | `<id>` | — |
| `botozap channel-accounts list` | — | `--channel <canal>`, `--customer-id <id>`, `--page <n>`, `--per-page <n>` |
| `botozap channel-accounts message-rules create` | `<channel_account_id>` | `--input-file <path>`, `--input <arquivo>`, `--json <objeto>`, `--stdin`, `--require-follow <bool> (valores: true, false)`, `--non-follower-text <texto>`, `--clear-non-follower-text` |
| `botozap channel-accounts message-rules delete` | `<channel_account_id>`, `<rule_id>` | `--yes` |
| `botozap channel-accounts message-rules get` | `<channel_account_id>`, `<rule_id>` | — |
| `botozap channel-accounts message-rules list` | `<channel_account_id>` | `--page <n>`, `--per-page <n>` |
| `botozap channel-accounts message-rules qr` | `<channel_account_id>`, `<rule_id>` | `--out <arquivo> (obrigatória)`, `--format <formato> (padrão: png) (valores: png, svg)` |
| `botozap channel-accounts message-rules update` | `<channel_account_id>`, `<rule_id>` | `--input-file <path>`, `--input <arquivo>`, `--json <objeto>`, `--stdin`, `--require-follow <bool> (valores: true, false)`, `--non-follower-text <texto>`, `--clear-non-follower-text` |
| `botozap channel-accounts messenger-profile delete` | — | `--channel-account-id <id> (obrigatória)`, `--yes` |
| `botozap channel-accounts messenger-profile get` | — | `--channel-account-id <id> (obrigatória)` |
| `botozap channel-accounts messenger-profile sync` | — | `--channel-account-id <id> (obrigatória)` |
| `botozap channel-accounts messenger-profile update` | — | `--channel-account-id <id> (obrigatória)`, `--input-file <path>`, `--input <arquivo>`, `--stdin`, `--json <patch>` |
| `botozap config get` | — | — |
| `botozap config path` | — | — |
| `botozap config set` | `<chave>`, `<valor>` | — |
| `botozap contact-fields create` | — | `--input-file <path>` |
| `botozap contact-fields delete` | `<id>` | `--input-file <path>`, `--yes` |
| `botozap contact-fields list` | — | `--input-file <path>` |
| `botozap contact-fields update` | `<id>` | `--input-file <path>` |
| `botozap contact-stages create` | — | `--input-file <path>` |
| `botozap contact-stages delete` | `<id>` | `--input-file <path>`, `--yes` |
| `botozap contact-stages list` | — | `--input-file <path>` |
| `botozap contact-stages reorder` | — | `--input-file <path>` |
| `botozap contact-stages update` | `<id>` | `--input-file <path>` |
| `botozap contacts consents` | `<id>` | — |
| `botozap contacts create` | — | `--wa-id <wa_id>`, `--email <endereço>`, `--consent-evidence <texto>`, `--profile-name <nome>`, `--display-name <nome>`, `--phone <telefone>`, `--user-id <id>`, `--username <username>`, `--customer-id <id>`, `--phone-number-id <id>`, `--tag <tag>` |
| `botozap contacts delete` | `<id>` | `--yes` |
| `botozap contacts get` | `<id>` | — |
| `botozap contacts list` | — | `--follows-business <bool> (valores: true, false)`, `--customer-id <id>`, `--profile-name-contains <texto>`, `--wa-id-contains <texto>`, `--has-customer <bool> (valores: true, false)`, `--created-after <data>`, `--created-before <data>`, `--limit <n>`, `--after <cursor>`, `--before <cursor>` |
| `botozap contacts record-consent` | `<id>` | `--channel <canal> (valores: whatsapp, instagram, messenger, email) (obrigatória)`, `--purpose <finalidade> (valores: marketing, utility) (obrigatória)`, `--state <estado> (valores: granted, revoked) (obrigatória)`, `--evidence <texto>` |
| `botozap contacts update` | `<id>` | `--profile-name <nome>`, `--display-name <nome>`, `--clear-display-name`, `--username <username>`, `--tag <tag>`, `--add-tag <tag>`, `--remove-tag <tag>` |
| `botozap conversations delete` | `<id>` | `--yes` |
| `botozap conversations get` | `<id>` | — |
| `botozap conversations list` | — | `--follows-business <bool> (valores: true, false)`, `--phone-number-id <id>`, `--status <status>`, `--phone-number <e164>`, `--channel <canal>`, `--channel-account-id <uuid>`, `--limit <n>`, `--after <cursor>`, `--before <cursor>` |
| `botozap conversations mark-send` | `<id>`, `<sendId>` | `--outcome <outcome> (valores: sent, not_sent) (obrigatória)` |
| `botozap conversations pending-sends` | `<id>` | — |
| `botozap conversations read` | `<id>` | — |
| `botozap conversations request-consent` | `<id>` | `--purpose <finalidade> (valores: marketing, utility)`, `--body <texto>` |
| `botozap conversations typing` | `<id>` | — |
| `botozap conversations update` | `<id>` | `--status <status> (obrigatória)` |
| `botozap customers create` | — | `--name <nome> (obrigatória)`, `--external-customer-id <id>` |
| `botozap customers delete` | `<id>` | `--yes` |
| `botozap customers get` | `<id>` | — |
| `botozap customers list` | — | `--page <n>`, `--per-page <n>` |
| `botozap customers update` | `<id>` | `--name <nome>`, `--external-customer-id <id>`, `--opt-out-keyword <palavra>`, `--clear-opt-out-keywords`, `--opt-in-keyword <palavra>`, `--clear-opt-in-keywords`, `--opt-out-confirmation <texto>`, `--opt-in-confirmation <texto>` |
| `botozap deliveries list` | — | `--endpoint-id <id>`, `--webhook-id <id>`, `--status <status>`, `--event-type <tipo>`, `--channel-account-id <id>`, `--limit <n>`, `--after <cursor>`, `--before <cursor>` |
| `botozap deliveries replay` | `<id>` | — |
| `botozap demands activities` | `<id>` | `--input-file <path>` |
| `botozap demands conversations` | `<id>` | `--input-file <path>` |
| `botozap demands create` | — | `--input-file <path>` |
| `botozap demands get` | `<id>` | `--input-file <path>` |
| `botozap demands import` | — | `--input-file <path>` |
| `botozap demands link-conversation` | `<id>` | `--input-file <path>` |
| `botozap demands list` | — | `--input-file <path>` |
| `botozap demands unlink-conversation` | `<id>` | `--input-file <path>` |
| `botozap demands update` | `<id>` | `--input-file <path>` |
| `botozap email-campaigns cancel` | `<id>` | `--yes` |
| `botozap email-campaigns create` | — | `--customer <id> (obrigatória)`, `--name <nome> (obrigatória)`, `--input-file <path>` |
| `botozap email-campaigns delete` | `<id>` | `--yes` |
| `botozap email-campaigns duplicate` | `<id>` | — |
| `botozap email-campaigns get` | `<id>` | — |
| `botozap email-campaigns list` | — | `--customer <id>`, `--status <status>`, `--limit <n>`, `--after <cursor>`, `--before <cursor>` |
| `botozap email-campaigns pause` | `<id>` | — |
| `botozap email-campaigns recipients` | `<id>` | `--filter <filtro>`, `--limit <n>`, `--after <cursor>` |
| `botozap email-campaigns resume` | `<id>` | — |
| `botozap email-campaigns schedule` | `<id>` | `--at <data>`, `--now`, `--revision <n>` |
| `botozap email-campaigns test` | `<id>` | `--to <email> (obrigatória)` |
| `botozap email-campaigns unschedule` | `<id>` | — |
| `botozap email-campaigns update` | `<id>` | `--input-file <path> (obrigatória)` |
| `botozap email-domain check` | — | `--customer <id> (obrigatória)` |
| `botozap email-domain connect` | — | `--customer <id> (obrigatória)`, `--domain <domínio> (obrigatória)`, `--from-local-part <parte> (obrigatória)`, `--from-name <nome> (obrigatória)`, `--reply-to <email> (obrigatória)` |
| `botozap email-domain disconnect` | — | `--customer <id> (obrigatória)`, `--yes` |
| `botozap email-domain get` | — | `--customer <id> (obrigatória)` |
| `botozap email-packs check` | `<id>` | — |
| `botozap email-packs create` | — | `--customer <id> (obrigatória)`, `--cpf-cnpj <documento>`, `--email <email>` |
| `botozap email-packs get` | `<id>` | — |
| `botozap email-packs list` | — | `--customer <id> (obrigatória)` |
| `botozap email-packs pix` | `<id>` | — |
| `botozap exports create` | — | `--customer-id <id>`, `--format <formato> (padrão: json) (valores: json, csv)` |
| `botozap exports get` | `<id>` | — |
| `botozap exports list` | — | — |
| `botozap inbox-tools get` | `<id>` | `--input-file <path>` |
| `botozap inbox-tools mutate` | `<id>` | `--input-file <path>` |
| `botozap journeys catalog` | — | — |
| `botozap journeys control` | `<id>` | `--input-file <path>` |
| `botozap journeys control-run` | `<id>` | `--input-file <path>` |
| `botozap journeys create` | — | `--input-file <path>` |
| `botozap journeys delete` | `<id>` | `--input-file <path>`, `--yes` |
| `botozap journeys enable-model` | `<key>` | `--customer-id <uuid> (obrigatória)`, `--waba-connection-id <uuid>`, `--phone-number-id <id>` |
| `botozap journeys enroll` | `<id>` | `--input-file <path>` |
| `botozap journeys get` | `<id>` | `--input-file <path>` |
| `botozap journeys get-run` | `<id>` | `--input-file <path>` |
| `botozap journeys list` | — | `--input-file <path>` |
| `botozap journeys runs` | `<id>` | `--input-file <path>` |
| `botozap journeys update` | `<id>` | `--input-file <path>` |
| `botozap login` | — | `--api-key <chave>` |
| `botozap logs list` | — | `--source <fonte>`, `--method <metodo>`, `--status-code <codigo>`, `--limit <n>`, `--after <cursor>`, `--before <cursor>` |
| `botozap logs meta` | — | `--channel-account-id <id>`, `--since <iso>`, `--until <iso>`, `--limit <n>`, `--after <cursor>`, `--before <cursor>` |
| `botozap media ingest` | — | `--phone-number-id <id> (obrigatória)`, `--source <url> (obrigatória)`, `--filename <nome>`, `--mime-type <tipo>`, `--delivery <modo>` |
| `botozap messages get` | `<id>` | — |
| `botozap messages list` | — | `--phone-number-id <id>`, `--conversation-id <id>`, `--direction <dir>`, `--status <status>`, `--message-type <tipo>`, `--has-media`, `--sort <campo> (valores: created_at, event_at)`, `--limit <n>`, `--after <cursor>`, `--before <cursor>` |
| `botozap messages react` | — | `--to <destinatario> (obrigatória)`, `--message-id <id> (obrigatória)`, `--emoji <emoji>`, `--remove`, `--from <origem>`, `--idempotency-key <chave>` |
| `botozap messages send` | — | `--to <destinatario>`, `--text <body>`, `--from <origem>`, `--quick-reply <titulo[=payload]>`, `--quick-replies-json <json>`, `--input-file <path>`, `--input <arquivo>`, `--stdin`, `--reply-to <message_id>`, `--idempotency-key <chave>` |
| `botozap messages send-interactive` | — | `--to <destinatario> (obrigatória)`, `--from <origem>`, `--input-file <path>`, `--input <arquivo>`, `--tag <tag> (valores: human_agent)`, `--stdin`, `--json <interactive>`, `--reply-to <message_id>`, `--idempotency-key <chave>` |
| `botozap messages send-location` | — | `--to <wa_id> (obrigatória)`, `--latitude <n> (obrigatória)`, `--longitude <n> (obrigatória)`, `--name <nome>`, `--address <endereco>`, `--from <phone_number_id>`, `--reply-to <message_id>`, `--idempotency-key <chave>` |
| `botozap messages send-media` | — | `--to <destinatario> (obrigatória)`, `--type <tipo> (valores: image, video, audio, document) (obrigatória)`, `--link <url>`, `--file-id <id>`, `--caption <texto>`, `--filename <nome>`, `--voice`, `--reply-to <message_id>`, `--from <origem>`, `--idempotency-key <chave>` |
| `botozap numbers blocked block` | `<id>` | `--contact-id <uuid>`, `--user <telefone>` |
| `botozap numbers blocked list` | `<id>` | `--after <cursor>` |
| `botozap numbers blocked unblock` | `<id>`, `<user>` | — |
| `botozap numbers get` | `<id>` | — |
| `botozap numbers health` | `<id>` | — |
| `botozap numbers history-import get` | `<id>` | — |
| `botozap numbers history-import set` | `<id>` | `--days <dias> (valores: 0, 30, 180) (obrigatória)` |
| `botozap numbers list` | — | `--customer-id <id>`, `--page <n>`, `--per-page <n>` |
| `botozap numbers profile get` | `<id>` | — |
| `botozap numbers profile photo` | `<id>`, `<arquivo>` | — |
| `botozap numbers profile update` | `<id>` | `--about <texto>`, `--description <texto>`, `--address <texto>`, `--email <email>`, `--website <url>`, `--clear-websites`, `--vertical <categoria>` |
| `botozap numbers prompts clear` | `<id>` | `--yes` |
| `botozap numbers prompts get` | `<id>` | — |
| `botozap numbers prompts update` | `<id>` | `--prompt <texto>`, `--clear-prompts`, `--command <nome=descrição>`, `--clear-commands` |
| `botozap numbers qr create` | `<id>` | `--message <texto> (obrigatória)`, `--format <formato> (valores: PNG, SVG)` |
| `botozap numbers qr delete` | `<id>`, `<code>` | `--yes` |
| `botozap numbers qr get` | `<id>`, `<code>` | `--format <formato> (valores: PNG, SVG)` |
| `botozap numbers qr list` | `<id>` | — |
| `botozap numbers qr update` | `<id>`, `<code>` | `--message <texto> (obrigatória)` |
| `botozap numbers resubscribe-webhooks` | `<id>` | — |
| `botozap numbers sync` | — | `--customer-id <id>` |
| `botozap numbers update` | `<id>` | `--label <nome>`, `--clear-label` |
| `botozap opportunities activities` | `<id>` | `--input-file <path>` |
| `botozap opportunities conversations` | `<id>` | `--input-file <path>` |
| `botozap opportunities create` | — | `--input-file <path>` |
| `botozap opportunities get` | `<id>` | `--input-file <path>` |
| `botozap opportunities import` | — | `--input-file <path>` |
| `botozap opportunities link-conversation` | `<id>` | `--input-file <path>` |
| `botozap opportunities list` | — | `--input-file <path>` |
| `botozap opportunities unlink-conversation` | `<id>` | `--input-file <path>` |
| `botozap opportunities update` | `<id>` | `--input-file <path>` |
| `botozap radar list` | — | `--input-file <path>` |
| `botozap radar stage-rule` | `<id>` | `--input-file <path>` |
| `botozap radar stage-rules` | — | `--input-file <path>` |
| `botozap saved-replies create` | — | `--input-file <path>` |
| `botozap saved-replies delete` | `<id>` | `--input-file <path>`, `--yes` |
| `botozap saved-replies get` | `<id>` | `--input-file <path>` |
| `botozap saved-replies list` | — | `--input-file <path>` |
| `botozap saved-replies update` | `<id>` | `--input-file <path>` |
| `botozap setup-links create` | — | `--customer <id> (obrigatória)`, `--channel <canal> (valores: whatsapp, instagram, messenger)`, `--connection-types <lista>`, `--language <código>`, `--success-redirect-url <url>`, `--failure-redirect-url <url>`, `--primary-color <hex>` |
| `botozap setup-links list` | — | `--customer <id> (obrigatória)`, `--page <n>`, `--per-page <n>` |
| `botozap setup-links update` | `<linkId>` | `--customer <id> (obrigatória)`, `--status <status>`, `--expires-at <data>`, `--primary-color <hex>`, `--clear-color` |
| `botozap status` | — | — |
| `botozap team-events list` | — | `--since <data>`, `--until <data>`, `--actor-id <id>`, `--action <ação>`, `--target-type <tipo>`, `--target-id <id>`, `--limit <n>`, `--after <cursor>`, `--before <cursor>` |
| `botozap templates create` | — | `--name <nome> (obrigatória)`, `--language <idioma> (obrigatória)`, `--category <categoria> (obrigatória)`, `--components <arquivo> (obrigatória)`, `--waba-connection-id <id>`, `--phone-number-id <id>`, `--opt-out-button <texto>` |
| `botozap templates delete` | `<id>` | `--yes` |
| `botozap templates get` | `<id>` | — |
| `botozap templates list` | — | `--status <status>`, `--category <categoria>`, `--phone-number-id <id>`, `--page <n>`, `--per-page <n>` |
| `botozap templates sync` | — | `--customer-id <id>` |
| `botozap templates update` | `<id>` | `--components <arquivo>`, `--category <categoria>`, `--opt-out-button <texto>`, `--clear-opt-out-buttons` |
| `botozap usage meta-costs` | — | `--customer-id <id>`, `--from <YYYY-MM-DD>`, `--to <YYYY-MM-DD>` |
| `botozap users list` | — | `--page <n>`, `--per-page <n>` |
| `botozap webhooks create` | — | `--url <url> (obrigatória)`, `--events <lista> (obrigatória)`, `--secret <segredo>`, `--active <bool> (valores: true, false)`, `--customer-id <id>`, `--channel-account-id <id>` |
| `botozap webhooks delete` | `<id>` | `--yes` |
| `botozap webhooks get` | `<id>` | — |
| `botozap webhooks list` | — | `--limit <n>`, `--after <cursor>`, `--before <cursor>` |
| `botozap webhooks test` | `<id>` | — |
| `botozap webhooks update` | `<id>` | `--url <url>`, `--events <lista>`, `--secret <segredo>`, `--active <bool> (valores: true, false)`, `--customer-id <id>`, `--clear-customer`, `--channel-account-id <id>`, `--all-channels` |

## MCP

Node `>=22.12`. Binário: `botozap-mcp`. O pacote não declara `exports` nem `main`.

- **Versões do protocolo aceitas:** `2025-11-25`, `2025-06-18`, `2025-03-26`, `2024-11-05`, `2024-10-07`.
- **Capacidades anunciadas (catálogo completo):** `{"resources":{"subscribe":true,"listChanged":true},"tools":{"listChanged":true}}`.
- **Variáveis de ambiente do contrato (a tabela do README do pacote):** `BOTOZAP_API_KEY`, `BOTOZAP_API_URL`, `BOTOZAP_MCP_TRANSPORT`, `BOTOZAP_MCP_HOST`, `BOTOZAP_MCP_PORT`, `BOTOZAP_MCP_ALLOWED_HOSTS`, `BOTOZAP_MCP_ALLOWED_ORIGINS`, `BOTOZAP_MCP_RATE_LIMIT_PER_CLIENT`, `BOTOZAP_MCP_RATE_LIMIT_GLOBAL`, `BOTOZAP_MCP_AUTH_FAILURE_LIMIT_PER_CLIENT`, `BOTOZAP_MCP_MAX_SESSIONS_PER_ACCOUNT`, `BOTOZAP_MCP_MAX_HEAP_PERCENT`, `BOTOZAP_MCP_TRUSTED_PROXY_CIDRS`, `BOTOZAP_EVENT_BUS_DATABASE_URL`, `BOTOZAP_MCP_UI_ENABLED`.
- **Variáveis lidas só pelo MCP remoto do BotoZap, fora do contrato (COMPATIBILITY.md):** `BOTOZAP_MCP_OAUTH_CLIENT_PROFILES`, `BOTOZAP_MCP_UI_ACCOUNTS`, `BOTOZAP_MCP_UI_DOMAIN`, `OAUTH_ENABLED`, `OAUTH_ISSUER_URL`, `OAUTH_RESOURCE_URL`, `OPENAI_APPS_CHALLENGE`.
- **Templates de resource:** `botozap://events{?after,limit}` (`application/json`).
- **Resources de UI (só com MCP Apps):** `ui://botozap/booking/<hash>.html`, `ui://botozap/cases/<hash>.html`, `ui://botozap/global/<hash>.html`, `ui://botozap/live/<hash>.html`, `ui://botozap/radar-cards/<hash>.html`, `ui://botozap/reply/<hash>.html`, `ui://botozap/review/<hash>.html`, `ui://botozap/template/<hash>.html`; o `<hash>` muda com o conteúdo da tela.
- **Prompts:** —.

Catálogo: `completo` = chave de API, sem MCP Apps; `só com UI` = aparece quando o
cliente negocia MCP Apps; `assistant` = perfil OAuth do app no ChatGPT. Cada credencial
só vê as ferramentas dos seus escopos.

| Ferramenta | Obrigatórios | Opcionais | Saída (`structuredContent`) | Dicas | Catálogo |
| --- | --- | --- | --- | --- | --- |
| `ai_agents_archive` | `customer_id`, `id`, `expected_revision`, `archived` | — | `data`, `error` | destrutiva, idempotente | completo |
| `ai_agents_capability_usage` | `customer_id`, `id` | `days` | `data`, `error` | leitura, idempotente | completo |
| `ai_agents_create` | `customer_id`, `name` | `description`, `config` | `data`, `error` | — | completo |
| `ai_agents_diagnostic` | `customer_id`, `id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_agents_duplicate` | `customer_id`, `id`, `name` | — | `data`, `error` | — | completo |
| `ai_agents_get` | `customer_id`, `id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_agents_list` | `customer_id` | `page`, `per_page` | `data`, `meta`, `error` | leitura, idempotente | completo |
| `ai_agents_operation` | `customer_id`, `id`, `expected_revision`, `mode`, `paused` | — | `data`, `error` | destrutiva, idempotente, fora da Conta | completo |
| `ai_agents_preview` | `customer_id`, `id`, `version_id`, `operation_key`, `messages` | — | `data`, `error` | fora da Conta | completo |
| `ai_agents_publish` | `customer_id`, `id`, `expected_revision`, `version_id` | — | `data`, `error` | destrutiva, fora da Conta | completo |
| `ai_agents_restore` | `customer_id`, `id`, `version_id` | `expected_draft_revision` | `data`, `error` | destrutiva | completo |
| `ai_agents_save_draft` | `customer_id`, `id`, `name` | `description`, `config`, `expected_revision` | `data`, `error` | destrutiva, idempotente | completo |
| `ai_alerts_list` | `customer_id` | `page`, `per_page`, `status`, `kind`, `severity` | `data`, `meta`, `error` | leitura, idempotente | completo, assistant |
| `ai_alerts_resolve_bulk` | `customer_id`, `created_before` | `filters` | `data`, `error` | destrutiva | completo |
| `ai_alerts_update` | `customer_id`, `id`, `expected_revision`, `status` | — | `data`, `error` | idempotente | completo, assistant |
| `ai_cases_chat_history` | `customer_id`, `id` | `page`, `per_page` | `data`, `meta`, `error` | leitura, idempotente | completo |
| `ai_cases_consult` | `customer_id`, `id`, `operation_key`, `question` | — | `data`, `error` | fora da Conta | completo |
| `ai_cases_events` | `customer_id`, `id` | `page`, `per_page` | `data`, `meta`, `error` | leitura, idempotente | completo |
| `ai_cases_get` | `customer_id`, `id` | — | `data`, `error` | leitura, idempotente | completo, assistant |
| `ai_cases_list` | `customer_id` | `page`, `per_page`, `status`, `kind`, `source` | `data`, `meta`, `error` | leitura, idempotente | completo, assistant |
| `ai_cases_messages` | `customer_id`, `id` | `page`, `per_page` | `data`, `meta`, `error` | leitura, idempotente | completo |
| `ai_cases_reply` | `customer_id`, `id`, `expected_revision`, `operation_key`, `action`, `body` | — | `data`, `error` | destrutiva, idempotente, fora da Conta | completo |
| `ai_cases_update` | `customer_id`, `id`, `expected_revision` | `status`, `assigned_user_id`, `message`, `resume_agent` | `data`, `error` | destrutiva, idempotente, fora da Conta | completo, assistant |
| `ai_commercial_proposals_decide` | `customer_id`, `id`, `decision`, `seq` | `note`, `apply_effect` | `data`, `error` | destrutiva | completo |
| `ai_commercial_proposals_jobs` | `customer_id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_commercial_proposals_list` | `customer_id` | `page`, `per_page`, `status`, `opportunity_id` | `data`, `meta`, `error` | leitura, idempotente | completo |
| `ai_commercial_proposals_request` | `customer_id`, `opportunity_id`, `request_key` | — | `data`, `error` | — | completo |
| `ai_commercial_proposals_save_settings` | `customer_id`, `enabled`, `expected_revision` | — | `data`, `error` | destrutiva, idempotente | completo |
| `ai_commercial_proposals_settings` | `customer_id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_credentials_create` | `customer_id`, `provider`, `label`, `key` | — | `data`, `error` | — | completo |
| `ai_credentials_get` | `customer_id`, `id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_credentials_list` | `customer_id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_credentials_remove` | `customer_id`, `id`, `expected_revision` | — | `success`, `error` | destrutiva, idempotente | completo |
| `ai_credentials_revalidate` | `customer_id`, `id`, `expected_revision` | — | `data`, `error` | fora da Conta | completo |
| `ai_credentials_update` | `customer_id`, `id`, `expected_revision` | `key`, `label`, `active` | `data`, `error` | destrutiva, idempotente | completo |
| `ai_credit_check_topup` | `id` | — | `data`, `error` | idempotente, fora da Conta | completo |
| `ai_credit_create_topup` | `pack` | `cpf_cnpj`, `email` | `data`, `error` | fora da Conta | completo |
| `ai_credit_entries` | — | `month`, `customer_id`, `type` | `data`, `error` | leitura, idempotente | completo |
| `ai_credit_get` | — | — | `data`, `error` | leitura, idempotente | completo |
| `ai_credit_get_topup` | `id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_credit_get_topup_pix` | `id` | — | `data`, `error` | leitura, idempotente, fora da Conta | completo |
| `ai_credit_list_topups` | — | — | `data`, `error` | leitura, idempotente | completo |
| `ai_eligibility_authorizations` | `customer_id` | `channel_account_id`, `status`, `limit` | `data`, `error` | leitura, idempotente | completo |
| `ai_eligibility_channel` | `customer_id`, `id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_eligibility_get` | `customer_id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_eligibility_revoke_authorization` | `customer_id`, `id` | — | `success`, `error` | destrutiva, idempotente | completo |
| `ai_eligibility_save_channel` | `customer_id`, `id`, `expected_revision`, `mode`, `test_phone_numbers` | `confirm_open_to_all` | `data`, `error` | destrutiva, idempotente | completo |
| `ai_eligibility_save_settings` | `customer_id`, `expected_revision`, `authorization_ttl_days`, `authorize_broadcast_replies`, `authorize_automation_replies` | `assignment_blocks_ai` | `data`, `error` | destrutiva, idempotente | completo |
| `ai_evolution_get` | `customer_id` | `days`, `agent_id` | `data`, `error` | leitura, idempotente | completo |
| `ai_executions_decide` | `customer_id`, `id`, `agent_id`, `decision` | — | `data`, `error` | destrutiva, fora da Conta | completo |
| `ai_executions_get` | `customer_id`, `id`, `agent_id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_executions_list` | `customer_id` | `page`, `per_page`, `agent_id`, `status` | `data`, `meta`, `error` | leitura, idempotente | completo |
| `ai_files_get` | `customer_id`, `id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_files_list` | `customer_id` | `lookup`, `q`, `limit` | `data`, `error` | leitura, idempotente | completo |
| `ai_files_remove` | `customer_id`, `id`, `expected_revision` | — | `success`, `error` | destrutiva, idempotente | completo |
| `ai_files_update` | `customer_id`, `id`, `expected_revision` | `name`, `description`, `caption`, `active` | `data`, `error` | destrutiva, idempotente | completo |
| `ai_files_upload` | `customer_id`, `file_name`, `file_base64`, `name`, `description` | `caption`, `lookup` | `data`, `error` | fora da Conta | completo |
| `ai_followup_flows_control` | `customer_id`, `id`, `expected_revision`, `status` | — | `data`, `error` | destrutiva, idempotente, fora da Conta | completo |
| `ai_followup_flows_create` | `customer_id`, `name`, `graph`, `settings` | — | `data`, `error` | — | completo |
| `ai_followup_flows_get` | `customer_id`, `id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_followup_flows_install_model` | `customer_id`, `model_id` | `name`, `stage_id` | `data`, `error` | — | completo |
| `ai_followup_flows_list` | `customer_id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_followup_flows_models` | — | — | `data`, `error` | leitura, idempotente | completo |
| `ai_followup_flows_publish` | `customer_id`, `id`, `expected_revision` | — | `data`, `error` | destrutiva, fora da Conta | completo |
| `ai_followup_flows_rollback` | `customer_id`, `id`, `expected_revision`, `version_id` | — | `data`, `error` | destrutiva | completo |
| `ai_followup_flows_update` | `customer_id`, `id`, `expected_revision`, `name`, `graph`, `settings` | — | `data`, `error` | destrutiva, idempotente | completo |
| `ai_followup_flows_versions` | `customer_id`, `id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_followups_cancel_promise` | `customer_id`, `id` | `reason` | `data`, `error` | destrutiva | completo |
| `ai_followups_control` | `customer_id`, `id`, `expected_revision`, `action` | `due_at`, `branch_id`, `note` | `data`, `error` | destrutiva | completo |
| `ai_followups_decide_effect` | `customer_id`, `id`, `approve` | — | `data`, `error` | destrutiva, fora da Conta | completo |
| `ai_followups_enroll` | `customer_id`, `flow_id`, `contact_id`, `conversation_id`, `operation_key` | `agent_id`, `appointment_id` | `data`, `error` | destrutiva, fora da Conta | completo |
| `ai_followups_get` | `customer_id`, `id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_followups_get_promise` | `customer_id`, `id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_followups_list` | `customer_id` | `flow_id`, `contact_id`, `status`, `limit` | `data`, `error` | leitura, idempotente | completo |
| `ai_followups_promises` | `customer_id` | `status`, `q`, `contact_id`, `cursor`, `limit` | `data`, `error` | leitura, idempotente | completo |
| `ai_followups_queue` | `customer_id` | `kind`, `flow_id`, `status`, `q`, `contact_id`, `cursor`, `limit` | `data`, `error` | leitura, idempotente | completo |
| `ai_followups_resolve_effect` | `customer_id`, `id`, `outcome`, `note` | `wamid` | `data`, `error` | destrutiva, fora da Conta | completo |
| `ai_followups_resolve_promise` | `customer_id`, `id`, `outcome`, `note` | `wamid` | `data`, `error` | destrutiva | completo |
| `ai_followups_schedule_promise` | `customer_id`, `contact_id`, `conversation_id`, `agent_id`, `operation_key`, `reason`, `promise`, `promised_at` | `context_snapshot`, `outside_window`, `template_id`, `template_variables` | `data`, `error` | destrutiva, fora da Conta | completo |
| `ai_inferences_list` | `customer_id` | `page`, `per_page`, `from`, `to`, `purpose`, `point`, `outcome`, `agent_id` | `data`, `meta`, `error` | leitura, idempotente | completo |
| `ai_knowledge_catalog_items` | `customer_id`, `id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_knowledge_chunks` | `customer_id`, `id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_knowledge_citations` | `customer_id` | `execution_id`, `conversation_id` | `data`, `error` | leitura, idempotente | completo |
| `ai_knowledge_conversation_permission` | `customer_id`, `id`, `expected_revision`, `allowed` | — | `data`, `error` | destrutiva, idempotente | completo |
| `ai_knowledge_conversation_preview` | `customer_id`, `id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_knowledge_conversations` | `customer_id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_knowledge_coverage` | `customer_id` | `knowledge_source_ids`, `skill_ids`, `allowed_stage_ids`, `tool_ids` | `data`, `error` | leitura, idempotente | completo |
| `ai_knowledge_create` | `customer_id`, `name`, `kind`, `text` | — | `data`, `error` | — | completo |
| `ai_knowledge_get` | `customer_id`, `id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_knowledge_import_source` | `customer_id`, `name`, `kind` | `source_id`, `expected_revision`, `products`, `conversation_id`, `permission_revision`, `preview_hash`, `reviewed` | `data`, `error` | fora da Conta | completo |
| `ai_knowledge_list` | `customer_id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_knowledge_reindex` | `customer_id`, `id`, `expected_revision` | — | `data`, `error` | destrutiva | completo |
| `ai_knowledge_remove` | `customer_id`, `id`, `expected_revision` | — | `success`, `error` | destrutiva, idempotente | completo |
| `ai_knowledge_search` | `customer_id`, `source_ids`, `query` | `top_k`, `threshold` | `data`, `error` | fora da Conta | completo |
| `ai_knowledge_search_diagnostics` | `customer_id`, `source_ids`, `query` | `top_k`, `threshold` | `data`, `error` | fora da Conta | completo |
| `ai_knowledge_sync_catalog` | `customer_id`, `id`, `event_key` | `integration`, `upserts`, `removals` | `data`, `error` | destrutiva | completo |
| `ai_knowledge_update` | `customer_id`, `id`, `expected_revision` | `name`, `active`, `text` | `data`, `error` | destrutiva, idempotente | completo |
| `ai_knowledge_upload` | `customer_id`, `name`, `file_name`, `file_base64` | — | `data`, `error` | fora da Conta | completo |
| `ai_memory_approve_entry` | `customer_id`, `id`, `expected_revision` | — | `data`, `error` | destrutiva | completo |
| `ai_memory_archive_entry` | `customer_id`, `id`, `expected_revision` | — | `data`, `error` | destrutiva, idempotente | completo |
| `ai_memory_checkpoints` | `customer_id` | `agent_id`, `conversation_id` | `data`, `error` | leitura, idempotente | completo |
| `ai_memory_create_entry` | `customer_id`, `title`, `body` | `contact_id` | `data`, `error` | destrutiva | completo |
| `ai_memory_entries` | `customer_id` | `status`, `contact_id` | `data`, `error` | leitura, idempotente | completo |
| `ai_memory_entry_events` | `customer_id`, `id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_memory_get` | `customer_id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_memory_publish` | `customer_id`, `expected_revision`, `content` | — | `data`, `error` | destrutiva, idempotente | completo |
| `ai_memory_reactivate_entry` | `customer_id`, `id`, `expected_revision` | — | `data`, `error` | destrutiva | completo |
| `ai_memory_set_enabled` | `customer_id`, `expected_revision`, `enabled` | — | `data`, `error` | idempotente | completo |
| `ai_memory_update_entry` | `customer_id`, `id`, `expected_revision`, `title`, `body` | — | `data`, `error` | destrutiva, idempotente | completo |
| `ai_memory_versions` | `customer_id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_notices_diagnostics` | `customer_id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_notices_effect` | `customer_id` | `days` | `data`, `error` | leitura, idempotente | completo |
| `ai_notices_get` | `customer_id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_notices_jobs` | `customer_id` | `page`, `per_page` | `data`, `meta`, `error` | leitura, idempotente | completo |
| `ai_notices_options` | `customer_id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_notices_retry` | `customer_id`, `id` | — | `data`, `error` | destrutiva, fora da Conta | completo |
| `ai_notices_test` | `customer_id`, `operation_key`, `confirm_send` | — | `data`, `error` | destrutiva, fora da Conta | completo |
| `ai_notices_update` | `customer_id`, `enabled`, `contact_id`, `template_id`, `variable_map`, `consent_confirmed`, `expected_revision` | — | `data`, `error` | destrutiva, idempotente | completo |
| `ai_operator_metrics` | `customer_id` | `agent_id`, `days` | `data`, `error` | leitura, idempotente | completo |
| `ai_operator_promises` | `customer_id` | `agent_id`, `status`, `limit` | `data`, `error` | leitura, idempotente | completo |
| `ai_proposals_analyze` | `customer_id`, `agent_id` | `limit` | `data`, `error` | fora da Conta | completo |
| `ai_proposals_decide` | `customer_id`, `id`, `expected_revision`, `decision` | `reason` | `data`, `error` | destrutiva, idempotente | completo |
| `ai_proposals_list` | `customer_id` | `page`, `per_page`, `agent_id`, `status` | `data`, `meta`, `error` | leitura, idempotente | completo |
| `ai_proposals_save_settings` | `customer_id`, `enabled`, `expected_revision` | — | `data`, `error` | destrutiva, idempotente | completo |
| `ai_proposals_settings` | `customer_id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_providers_catalog` | `customer_id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_providers_get` | `customer_id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_providers_models` | `customer_id`, `provider`, `credential_id` | — | `data`, `error` | leitura, idempotente, fora da Conta | completo |
| `ai_providers_remove_binding` | `customer_id`, `purpose` | — | `success`, `error` | destrutiva, idempotente | completo |
| `ai_providers_save_binding` | `customer_id`, `purpose`, `provider`, `model`, `credential_id` | `fallback` | `data`, `error` | destrutiva, idempotente | completo |
| `ai_providers_sync_catalog` | `customer_id`, `credential_id`, `expected_revision` | — | `data`, `error` | fora da Conta | completo |
| `ai_routers_activate_member` | `customer_id`, `id`, `expected_agent_revision`, `agent_id`, `mode` | — | `data`, `error` | destrutiva, fora da Conta | completo |
| `ai_routers_archive` | `customer_id`, `id`, `expected_revision` | — | `data`, `error` | destrutiva, idempotente | completo |
| `ai_routers_create` | `customer_id`, `config` | — | `data`, `error` | — | completo |
| `ai_routers_get` | `customer_id`, `id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_routers_list` | `customer_id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_routers_operation` | `customer_id`, `id`, `expected_revision`, `active` | `replace_current`, `expected_owner_agent_id` | `data`, `error` | destrutiva, idempotente, fora da Conta | completo |
| `ai_routers_test` | `customer_id`, `id`, `text`, `request_key` | `sticky_agent_id`, `sticky_intent`, `last_sent_message` | `data`, `error` | fora da Conta | completo |
| `ai_routers_update` | `customer_id`, `id`, `expected_revision`, `config` | — | `data`, `error` | destrutiva, idempotente | completo |
| `ai_skills_catalog` | `customer_id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_skills_composition` | `customer_id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_skills_create` | `customer_id`, `name`, `description`, `body`, `matcher` | `active` | `data`, `error` | — | completo |
| `ai_skills_decide_near_miss` | `customer_id`, `id`, `expected_revision`, `decision` | `phrase`, `skill_revision` | `data`, `error` | destrutiva | completo |
| `ai_skills_get` | `customer_id`, `id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_skills_import_zip` | `customer_id`, `file_name`, `file_base64` | `id`, `expected_revision` | `data`, `error` | — | completo |
| `ai_skills_install` | `customer_id`, `slug`, `version_id` | — | `data`, `error` | — | completo |
| `ai_skills_list` | `customer_id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_skills_near_misses` | `customer_id` | `status`, `skill_id` | `data`, `error` | leitura, idempotente | completo |
| `ai_skills_reference` | `customer_id`, `id`, `version_id`, `path` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_skills_remove` | `customer_id`, `id`, `expected_revision` | — | `success`, `error` | destrutiva, idempotente | completo |
| `ai_skills_update` | `customer_id`, `id`, `expected_revision`, `name`, `description`, `body`, `matcher` | `active` | `data`, `error` | destrutiva, idempotente | completo |
| `ai_skills_versions` | `customer_id`, `id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_style_adjustments_list` | `customer_id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_style_adjustments_save` | `customer_id`, `adjustment`, `enabled`, `expected_revision` | — | `data`, `error` | destrutiva, idempotente | completo |
| `ai_uploads_complete` | `customer_id`, `id` | — | `data`, `error` | fora da Conta | completo |
| `ai_uploads_prepare` | `customer_id`, `kind`, `file_name`, `mime_type`, `byte_size`, `sha256` | `name`, `description`, `caption`, `lookup`, `skill_id`, `expected_revision` | `data`, `error` | fora da Conta | completo |
| `ai_usage_budget` | `customer_id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_usage_get` | `customer_id` | `from`, `to`, `agent_id`, `purpose` | `data`, `error` | leitura, idempotente | completo |
| `ai_usage_rates` | `customer_id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_usage_reprice` | `customer_id`, `provider`, `model`, `expected_revision`, `confirm` | — | `data`, `error` | destrutiva | completo |
| `ai_usage_save_budget` | `customer_id`, `monthly_limit_usd`, `mode`, `alarm_threshold_pct`, `expected_revision` | `monthly_limit_brl` | `data`, `error` | destrutiva, idempotente | completo |
| `ai_usage_save_rate` | `customer_id`, `provider`, `model`, `input_usd_per_million`, `output_usd_per_million`, `cache_read_usd_per_million`, `cache_write_usd_per_million`, `expected_revision` | `audio_pricing` | `data`, `error` | destrutiva, idempotente | completo |
| `ai_voice_get` | `customer_id` | — | `data`, `error` | leitura, idempotente | completo |
| `ai_voice_remove` | `customer_id` | — | `success`, `error` | destrutiva, idempotente | completo |
| `ai_voice_revalidate` | `customer_id` | — | `data`, `error` | fora da Conta | completo |
| `ai_voice_save_key` | `customer_id`, `key` | — | `data`, `error` | destrutiva, fora da Conta | completo |
| `ai_voice_set_model` | `customer_id`, `model` | — | `data`, `error` | destrutiva, idempotente | completo |
| `ai_voice_voices` | `customer_id` | — | `data`, `error` | leitura, idempotente, fora da Conta | completo |
| `archive_journey` | `id`, `version` | — | `data`, `error` | destrutiva, idempotente, fora da Conta | completo |
| `block_contact` | `id` | `contact_id`, `user` | `data`, `error` | destrutiva, idempotente, fora da Conta | completo |
| `cancel_business_slot` | `slot_id` | — | `success`, `error` | destrutiva, idempotente | completo |
| `check_email_domain` | `customer_id` | — | `data`, `error` | idempotente, fora da Conta | completo |
| `check_email_pack` | `id` | — | `data`, `error` | idempotente, fora da Conta | completo |
| `clear_conversational_automation` | `id` | — | `data`, `error` | destrutiva, idempotente, fora da Conta | completo |
| `configure_radar_stage_rule` | `stage_id`, `customer_id`, `expected_version`, `cold_hours`, `critical_hours`, `require_owner`, `require_next_step` | — | `data`, `error` | destrutiva, idempotente | completo |
| `connect_email_domain` | `customer_id`, `domain`, `from_local_part`, `from_name`, `reply_to` | — | `data`, `error` | destrutiva, idempotente | completo |
| `control_conversation_agent` | `conversation_id`, `action` | — | `data`, `error` | destrutiva, idempotente, fora da Conta | completo, assistant |
| `control_email_campaign` | `id`, `action` | — | `data`, `error` | destrutiva, idempotente, fora da Conta | completo |
| `control_journey` | `id`, `action`, `version` | — | `data`, `error` | destrutiva, idempotente, fora da Conta | completo |
| `control_journey_run` | `id`, `input` | — | `data`, `error` | destrutiva, idempotente, fora da Conta | completo |
| `conversation_typing` | `conversation_id` | — | `data`, `error` | idempotente, fora da Conta | completo |
| `create_appointment` | `scheduled_at`, `contact_id` | `title`, `ends_at`, `time_zone`, `note`, `service_id`, `owner_user_id`, `status`, `conversation_id`, `opportunity_id`, `demand_id`, `cancellation_reason`, `location`, `meeting_requested`, `idempotency_key` | `data`, `error` | destrutiva, fora da Conta | completo, assistant |
| `create_appointment_exception` | `customer_id`, `owner_user_id`, `local_date`, `start_minute`, `end_minute`, `kind` | `reason` | `data`, `error` | — | completo |
| `create_appointment_schedule` | `customer_id`, `owner_user_id`, `time_zone`, `windows` | — | `data`, `error` | — | completo |
| `create_appointment_service` | `customer_id`, `name`, `duration_minutes`, `slot_minutes`, `buffer_before_minutes`, `buffer_after_minutes`, `minimum_notice_minutes`, `booking_horizon_days`, `active` | `description` | `data`, `error` | — | completo |
| `create_business_slot` | — | `idempotency_key` | `data`, `error` | — | completo |
| `create_comment_rule` | `channel_account_id` | `dm_text`, `require_follow`, `non_follower_text`, `live`, `dm_button_title`, `delivery_text`, `delivery_media`, `keywords`, `excluded_keywords`, `reply_variations`, `next_post`, `match_mode`, `keyword`, `reply_text`, `media_id`, `is_active` | `data`, `error` | destrutiva, fora da Conta | completo |
| `create_contact` | — | `wa_id`, `email`, `channel_account_id`, `consents`, `phone_number_id`, `customer_id`, `profile_name`, `display_name`, `phone`, `user_id`, `username`, `parent_user_id`, `tags` | `data`, `error` | — | completo |
| `create_contact_field` | `label` | `type`, `key` | `data`, `error` | — | completo |
| `create_contact_stage` | `label`, `color` | `customer_id` | `data`, `error` | — | completo |
| `create_conversation_assignment` | `conversation_id`, `user_id` | `notes` | `data`, `error` | — | completo |
| `create_customer` | `name` | `external_customer_id` | `data`, `error` | — | completo |
| `create_demand` | `title`, `customer_id`, `contact_id` | `owner_user_id`, `next_step`, `next_step_at`, `notes`, `metadata`, `opportunity_id`, `status`, `due_at`, `outcome` | `data`, `error` | — | completo |
| `create_email_campaign` | `customer_id`, `name` | `subject`, `preheader`, `blocks`, `button_color`, `audience` | `data`, `error` | — | completo |
| `create_email_pack` | `customer_id` | `cpf_cnpj`, `email` | `data`, `error` | fora da Conta | completo |
| `create_export` | — | `customer_id`, `format` | `data`, `error` | — | completo |
| `create_journey` | `customer_id`, `name`, `steps` | `status`, `target_kind`, `trigger_kind`, `appointment_service_id`, `date_field_key`, `stage_id`, `demand_status`, `offset_days`, `offset_hours`, `yearly`, `stop_on_reply`, `stop_on_exit`, `send_start_hour`, `send_end_hour` | `data`, `error` | destrutiva, fora da Conta | completo |
| `create_message_rule` | `channel_account_id`, `name`, `trigger`, `actions` | `require_follow`, `non_follower_text`, `keywords`, `excluded_keywords`, `story_contains`, `ref`, `ad_id`, `priority`, `is_active` | `data`, `error` | destrutiva, fora da Conta | completo |
| `create_opportunity` | `title`, `customer_id`, `contact_id` | `owner_user_id`, `next_step`, `next_step_at`, `notes`, `metadata`, `stage_id`, `status`, `value_cents`, `currency`, `outcome_reason` | `data`, `error` | — | completo |
| `create_qr_code` | `id`, `prefilled_message` | `image_format` | `data`, `error` | fora da Conta | completo |
| `create_saved_reply` | `title` | `body`, `messages`, `shortcut`, `customer_id` | `data`, `error` | — | completo |
| `create_setup_link` | `customer_id` | `channel`, `allowed_connection_types`, `language`, `success_redirect_url`, `failure_redirect_url`, `theme_config` | `data`, `error` | — | completo |
| `create_template` | `name`, `language`, `category`, `components` | `waba_connection_id`, `phone_number_id` | `data`, `error` | idempotente, fora da Conta | completo, assistant |
| `create_webhook` | `url`, `events` | `active`, `headers`, `customer_id`, `channel_account_ids` | `data`, `error` | fora da Conta | completo |
| `delete_appointment` | `id` | — | `success`, `error` | destrutiva, idempotente, fora da Conta | completo |
| `delete_appointment_exception` | `id`, `expected_revision` | — | `success`, `error` | destrutiva, idempotente | completo |
| `delete_comment_rule` | `channel_account_id`, `rule_id` | — | `data`, `error` | destrutiva, idempotente | completo |
| `delete_contact` | `id` | — | `success`, `error` | destrutiva, idempotente | completo |
| `delete_contact_field` | `id` | — | `success`, `error` | destrutiva, idempotente | completo |
| `delete_contact_stage` | `id` | `customer_id` | `success`, `error` | destrutiva, idempotente | completo |
| `delete_conversation` | `id` | — | `success`, `error` | destrutiva, idempotente | completo |
| `delete_customer` | `id` | — | `success`, `error` | destrutiva, idempotente | completo |
| `delete_email_campaign` | `id` | — | `success`, `error` | destrutiva, idempotente | completo |
| `delete_instagram_messenger_profile` | `channel_account_id` | — | `data`, `error` | destrutiva, idempotente, fora da Conta | completo |
| `delete_message_rule` | `channel_account_id`, `rule_id` | — | `data`, `error` | destrutiva, idempotente | completo |
| `delete_qr_code` | `id`, `code` | — | `success`, `error` | destrutiva, idempotente, fora da Conta | completo |
| `delete_saved_reply` | `id`, `expected_updated_at` | — | `success`, `error` | destrutiva, idempotente | completo |
| `delete_template` | `id` | — | `data`, `error` | destrutiva, idempotente, fora da Conta | completo |
| `delete_webhook` | `id` | — | `success`, `error` | destrutiva, idempotente | completo |
| `disconnect_calendar` | `id` | — | `success`, `error` | destrutiva, idempotente, fora da Conta | completo |
| `disconnect_email_domain` | `customer_id` | — | `success`, `error` | destrutiva, idempotente | completo |
| `disconnect_instagram_connection` | `channel_account_id` | — | `data`, `error` | destrutiva, idempotente, fora da Conta | completo |
| `duplicate_email_campaign` | `id` | — | `data`, `error` | — | completo |
| `enable_journey_model` | `key`, `customer_id` | `waba_connection_id`, `phone_number_id` | `data`, `error` | destrutiva, idempotente, fora da Conta | completo |
| `enroll_journey` | `id`, `contact_id`, `occurrence_key` | `due_at`, `opportunity_id`, `demand_id`, `appointment_id` | `data`, `error` | destrutiva, fora da Conta | completo |
| `get_appointment` | `id` | — | `data`, `error` | leitura, idempotente | completo, assistant |
| `get_appointment_availability` | `customer_id`, `owner_user_id`, `service_id`, `from`, `to` | `exclude_id` | `data`, `error` | leitura, idempotente | completo, assistant |
| `get_billing` | — | — | `data`, `error` | leitura, idempotente | completo |
| `get_channel_account` | `id` | — | `data`, `error` | leitura, idempotente | completo, assistant |
| `get_comment_rule` | `channel_account_id`, `rule_id` | — | `data`, `error` | leitura, idempotente | completo |
| `get_comment_rule_metrics` | `channel_account_id`, `rule_id`, `from`, `to` | — | `data`, `error` | leitura, idempotente | completo |
| `get_contact` | `id` | — | `data`, `error` | leitura, idempotente | completo, assistant |
| `get_conversation` | `id` | — | `data`, `error` | leitura, idempotente | completo, assistant |
| `get_conversation_assignment` | `conversation_id`, `assignment_id` | — | `data`, `error` | leitura, idempotente | completo |
| `get_conversational_automation` | `id` | — | `data`, `error` | leitura, idempotente | completo |
| `get_customer` | `id` | — | `data`, `error` | leitura, idempotente | completo, assistant |
| `get_demand` | `id` | — | `data`, `error` | leitura, idempotente | completo, assistant |
| `get_email_campaign` | `id` | — | `data`, `error` | leitura, idempotente | completo |
| `get_email_domain` | `customer_id` | — | `data`, `error` | leitura, idempotente | completo |
| `get_email_pack` | `id` | — | `data`, `error` | leitura, idempotente | completo |
| `get_email_pack_pix` | `id` | — | `data`, `error` | leitura, idempotente | completo |
| `get_export` | `id` | — | `data`, `error` | leitura, idempotente | completo |
| `get_inbox_tools` | `conversation_id` | `page`, `per_page` | `data`, `error` | leitura, idempotente | completo |
| `get_instagram_comment_ai` | `channel_account_id` | — | `data`, `error` | leitura, idempotente | completo |
| `get_instagram_connection` | `channel_account_id` | — | `data`, `error` | leitura, idempotente | completo |
| `get_instagram_messenger_profile` | `channel_account_id` | — | `data`, `error` | leitura, idempotente | completo |
| `get_journey` | `id` | `customer_id` | `data`, `error` | leitura, idempotente | completo |
| `get_journey_run` | `id` | — | `data`, `error` | leitura, idempotente | completo |
| `get_message` | `id` | — | `data`, `error` | leitura, idempotente | completo, assistant |
| `get_message_rule` | `channel_account_id`, `rule_id` | — | `data`, `error` | leitura, idempotente | completo |
| `get_message_rule_qr` | `channel_account_id`, `rule_id` | — | `data`, `error` | leitura, idempotente | completo |
| `get_meta_costs` | — | `customer_id`, `from`, `to` | `data`, `error` | leitura, idempotente | completo |
| `get_opportunity` | `id` | — | `data`, `error` | leitura, idempotente | completo, assistant |
| `get_phone_number` | `id` | — | `data`, `error` | leitura, idempotente | completo, assistant |
| `get_phone_number_history_import` | `id` | — | `data`, `error` | leitura, idempotente | completo |
| `get_phone_number_profile` | `id` | — | `data`, `error` | leitura, idempotente | completo |
| `get_profile` | — | — | `id`, `name`, `email`, `nickname` | leitura, idempotente | completo, assistant |
| `get_qr_code` | `id`, `code` | `image_format` | `data`, `error` | leitura, idempotente | completo |
| `get_saved_reply` | `id` | — | `data`, `error` | leitura, idempotente | completo |
| `get_template` | `id` | — | `data`, `error` | leitura, idempotente | completo, assistant |
| `get_webhook` | `id` | — | `data`, `error` | leitura, idempotente | completo |
| `import_demands` | `customer_id`, `rows` | `key_field`, `new_fields` | `data`, `error` | destrutiva | completo |
| `import_opportunities` | `customer_id`, `rows` | `key_field`, `new_fields` | `data`, `error` | destrutiva | completo |
| `ingest_media` | `phone_number_id`, `source` | `filename`, `mime_type`, `delivery` | `data`, `error` | fora da Conta | completo |
| `link_demand_conversation` | `id`, `conversation_id` | — | `data`, `error` | — | completo |
| `link_opportunity_conversation` | `id`, `conversation_id` | — | `data`, `error` | — | completo |
| `list_api_logs` | — | `source`, `method`, `status_code`, `limit`, `after`, `before` | `data`, `paging`, `error` | leitura, idempotente | completo |
| `list_appointment_exceptions` | `customer_id` | `page` | `data`, `meta`, `error` | leitura, idempotente | completo |
| `list_appointment_history` | `id` | `page` | `data`, `meta`, `error` | leitura, idempotente | completo |
| `list_appointment_schedules` | `customer_id` | `page` | `data`, `meta`, `error` | leitura, idempotente | completo |
| `list_appointment_services` | `customer_id` | `page` | `data`, `meta`, `error` | leitura, idempotente | completo, assistant |
| `list_appointments` | — | `customer_id`, `contact_id`, `owner_user_id`, `service_id`, `status`, `date`, `from`, `to`, `page`, `per_page` | `data`, `meta`, `error` | leitura, idempotente | completo, assistant |
| `list_blocked_users` | `id` | `after` | `data`, `paging`, `error` | leitura, idempotente | completo |
| `list_calendar_connections` | — | `page`, `per_page` | `data`, `meta`, `error` | leitura, idempotente | completo |
| `list_calendar_jobs` | — | `page`, `per_page`, `connection_id` | `data`, `meta`, `error` | leitura, idempotente | completo |
| `list_channel_accounts` | — | `channel`, `customer_id`, `page`, `per_page` | `data`, `meta`, `error` | leitura, idempotente | completo |
| `list_comment_rules` | `channel_account_id` | `page`, `per_page` | `data`, `meta`, `error` | leitura, idempotente | completo |
| `list_connection_calendars` | `connection_id` | — | `data`, `error` | leitura, idempotente | completo |
| `list_contact_consents` | `id` | — | `data`, `error` | leitura, idempotente | completo |
| `list_contact_fields` | — | — | `data`, `error` | leitura, idempotente | completo |
| `list_contact_stages` | — | `customer_id` | `data`, `error` | leitura, idempotente | completo |
| `list_contacts` | — | `ig_follows_business`, `customer_id`, `has_customer`, `profile_name_contains`, `wa_id_contains`, `created_after`, `created_before`, `limit`, `after`, `before` | `data`, `paging`, `error` | leitura, idempotente | completo, assistant |
| `list_conversation_assignments` | `conversation_id` | `page`, `per_page` | `data`, `meta`, `error` | leitura, idempotente | completo |
| `list_conversations` | — | `ig_follows_business`, `phone_number_id`, `status`, `contact`, `phone_number`, `limit`, `after`, `before` | `data`, `paging`, `error` | leitura, idempotente | completo, assistant |
| `list_customers` | — | `page`, `per_page` | `data`, `meta`, `error` | leitura, idempotente | completo, assistant |
| `list_demand_activities` | `id` | `page` | `data`, `meta`, `error` | leitura, idempotente | completo |
| `list_demand_conversations` | `id` | `page` | `data`, `meta`, `error` | leitura, idempotente | completo, assistant |
| `list_demands` | `customer_id` | `page`, `per_page`, `contact_id`, `owner_user_id`, `stage_id`, `status`, `q` | `data`, `meta`, `error` | leitura, idempotente | completo |
| `list_email_campaign_recipients` | `id` | `filter`, `limit`, `after` | `data`, `paging`, `error` | leitura, idempotente | completo |
| `list_email_campaigns` | — | `customer_id`, `status`, `limit`, `after`, `before` | `data`, `paging`, `error` | leitura, idempotente | completo |
| `list_email_packs` | `customer_id` | — | `data`, `error` | leitura, idempotente | completo |
| `list_exports` | — | — | `data`, `error` | leitura, idempotente | completo |
| `list_instagram_comment_ai_runs` | `channel_account_id` | `page`, `per_page` | `data`, `meta`, `error` | leitura, idempotente | completo |
| `list_journey_models` | — | — | `data`, `error` | leitura, idempotente | completo |
| `list_journey_runs` | `id` | `customer_id`, `limit`, `after` | `data`, `paging`, `error` | leitura, idempotente | completo |
| `list_journeys` | — | `customer_id`, `limit`, `after` | `data`, `paging`, `error` | leitura, idempotente | completo |
| `list_message_rules` | `channel_account_id` | `page`, `per_page` | `data`, `meta`, `error` | leitura, idempotente | completo |
| `list_messages` | — | `phone_number_id`, `conversation_id`, `direction`, `status`, `message_type`, `has_media`, `sort`, `limit`, `after`, `before` | `data`, `paging`, `error` | leitura, idempotente | completo, assistant |
| `list_meta_webhook_hourly` | — | `channel_account_id`, `since`, `until`, `limit`, `after`, `before` | `data`, `paging`, `error` | leitura, idempotente | completo |
| `list_opportunities` | `customer_id` | `page`, `per_page`, `contact_id`, `owner_user_id`, `stage_id`, `status`, `q` | `data`, `meta`, `error` | leitura, idempotente | completo |
| `list_opportunity_activities` | `id` | `page` | `data`, `meta`, `error` | leitura, idempotente | completo |
| `list_opportunity_conversations` | `id` | `page` | `data`, `meta`, `error` | leitura, idempotente | completo, assistant |
| `list_pending_sends` | `conversation_id` | — | `data`, `error` | leitura, idempotente | completo |
| `list_phone_numbers` | — | `customer_id`, `page`, `per_page` | `data`, `meta`, `error` | leitura, idempotente | completo, assistant |
| `list_qr_codes` | `id` | — | `data`, `error` | leitura, idempotente | completo |
| `list_radar` | `customer_id` | `page`, `per_page`, `bucket`, `entity_type`, `owner_user_id`, `reason` | `data`, `meta`, `error` | leitura, idempotente | completo, assistant |
| `list_radar_stage_rules` | `customer_id` | — | `data`, `error` | leitura, idempotente | completo |
| `list_saved_replies` | — | `page`, `per_page`, `query`, `customer_id`, `include_account` | `data`, `meta`, `error` | leitura, idempotente | completo |
| `list_setup_links` | `customer_id` | `page`, `per_page` | `data`, `meta`, `error` | leitura, idempotente | completo |
| `list_team_events` | — | `since`, `until`, `actor_id`, `action`, `target_type`, `target_id`, `limit`, `after`, `before` | `data`, `paging`, `error` | leitura, idempotente | completo |
| `list_templates` | — | `status`, `category`, `waba_connection_id`, `phone_number_id`, `page`, `per_page` | `data`, `meta`, `error` | leitura, idempotente | completo, assistant |
| `list_users` | — | `page`, `per_page` | `data`, `meta`, `error` | leitura, idempotente | completo, assistant |
| `list_webhook_deliveries` | — | `webhook_id`, `status`, `event_type`, `channel_account_id`, `limit`, `after`, `before` | `data`, `paging`, `error` | leitura, idempotente | completo |
| `list_webhooks` | — | `limit`, `after`, `before` | `data`, `paging`, `error` | leitura, idempotente | completo |
| `mark_conversation_read` | `conversation_id` | — | `data`, `error` | idempotente, fora da Conta | completo |
| `mark_pending_send` | `conversation_id`, `send_id`, `outcome` | — | `data`, `error` | — | completo |
| `mutate_inbox_tools` | `conversation_id`, `input` | — | `data`, `error` | destrutiva | completo |
| `open_agent_cases` | — | `customer_id` | `customer_id`, `businesses`, `cases`, `alerts`, `paused`, `usage`, `user_id`, `can_update`, `can_resume`, `summary`, `error` | leitura, idempotente | só com UI, assistant |
| `open_botozap` | — | — | `account_id`, `account_name`, `environment`, `customers`, `error` | leitura, idempotente | só com UI, assistant |
| `open_live_conversation` | `conversation_id` | `after`, `message_id` | `conversation_id`, `contact_name`, `session_active`, `receipt_found`, `message_id`, `receipt_status`, `cursor`, `has_more`, `events`, `error` | leitura, idempotente | só com UI, assistant |
| `open_review_panel` | — | `page`, `per_page` | `account_id`, `account_name`, `environment`, `customers`, `error` | leitura, idempotente | só com UI, assistant |
| `phone_number_health` | `id` | — | `data`, `error` | idempotente, fora da Conta | completo |
| `prepare_send_intent` | — | — | `idempotency_key`, `error` | leitura, idempotente | completo, assistant |
| `record_contact_consent` | `id`, `channel`, `purpose`, `state` | `evidence` | `data`, `error` | destrutiva | completo |
| `refresh_connection_calendars` | `connection_id` | — | `data`, `error` | idempotente, fora da Conta | completo |
| `reorder_contact_stages` | `stage_ids` | `customer_id` | `data`, `error` | destrutiva, idempotente | completo |
| `replay_webhook_delivery` | `id` | — | `data`, `error` | idempotente, fora da Conta | completo |
| `reply_to_conversation` | `conversation_id`, `text` | `idempotency_key`, `reply_to_message_id` | `id`, `wamid`, `external_id`, `channel`, `to`, `sent_to`, `status`, `sandbox`, `warnings`, `type`, `reaction`, `reply_to`, `error` | destrutiva, fora da Conta | completo, assistant |
| `request_consent` | `conversation_id` | `purposes`, `body` | `data`, `error` | destrutiva, fora da Conta | completo |
| `resolve_calendar_conflict` | `appointment_id`, `expected_revision`, `choice` | — | `data`, `error` | destrutiva, fora da Conta | completo |
| `resubscribe_instagram_connection` | `channel_account_id` | — | `data`, `error` | idempotente, fora da Conta | completo |
| `resubscribe_phone_number_webhooks` | `id` | — | `data`, `error` | idempotente, fora da Conta | completo |
| `retry_calendar_job` | `id` | — | `data`, `error` | destrutiva, fora da Conta | completo |
| `review_template_variables` | `template_id` | `variables` | `supported`, `action`, `variables`, `error` | leitura, idempotente | só com UI, assistant |
| `schedule_email_campaign` | `id`, `when` | `scheduled_at`, `revision` | `data`, `error` | destrutiva, idempotente, fora da Conta | completo |
| `select_calendar` | `id`, `destination`, `include_busy`, `expected_revision` | — | `data`, `error` | destrutiva, idempotente | completo |
| `send_media_message` | `to`, `type` | `idempotency_key`, `from`, `link`, `file_id`, `caption`, `filename`, `voice`, `reply_to` | `id`, `wamid`, `external_id`, `channel`, `to`, `sent_to`, `status`, `sandbox`, `warnings`, `type`, `reaction`, `reply_to`, `error` | destrutiva, fora da Conta | completo |
| `send_message` | `to`, `type` | `idempotency_key`, `text`, `template`, `interactive`, `location`, `reaction`, `tag`, `reply_to`, `from` | `id`, `wamid`, `external_id`, `channel`, `to`, `sent_to`, `status`, `sandbox`, `warnings`, `type`, `reaction`, `reply_to`, `error` | destrutiva, fora da Conta | completo, assistant |
| `set_phone_number_history_import` | `id`, `window_days` | — | `data`, `error` | destrutiva, idempotente, fora da Conta | completo |
| `stage_appointment_booking` | `conversation_id`, `service_id`, `owner_user_id`, `from`, `to` | `meeting_requested` | `conversation`, `customer_id`, `service`, `query`, `availability`, `meeting_requested`, `error` | leitura, idempotente | só com UI, assistant |
| `stage_review_reply` | `conversation_id`, `text` | — | `customer_id`, `conversation`, `draft`, `error` | leitura, idempotente | só com UI, assistant |
| `stage_review_template` | `conversation_id` | `template_id`, `suggested_values`, `media_metadata` | `conversation`, `customer_id`, `number`, `preferred_template_id`, `suggested_values`, `media_metadata`, `error` | leitura, idempotente | só com UI, assistant |
| `sync_instagram_messenger_profile` | `channel_account_id` | — | `data`, `error` | destrutiva, idempotente, fora da Conta | completo |
| `sync_phone_numbers` | — | `customer_id` | `data`, `error` | idempotente, fora da Conta | completo |
| `sync_templates` | — | `customer_id` | `data`, `error` | destrutiva, idempotente, fora da Conta | completo |
| `test_email_campaign` | `id`, `to` | — | `data`, `error` | fora da Conta | completo |
| `test_webhook` | `id` | — | `data`, `error` | destrutiva, fora da Conta | completo |
| `unblock_contact` | `id`, `user` | — | `data`, `error` | destrutiva, idempotente, fora da Conta | completo |
| `unlink_demand_conversation` | `id`, `conversation_id` | — | `data`, `error` | destrutiva, idempotente | completo |
| `unlink_opportunity_conversation` | `id`, `conversation_id` | — | `data`, `error` | destrutiva, idempotente | completo |
| `update_appointment` | `id` | `title`, `scheduled_at`, `ends_at`, `time_zone`, `note`, `service_id`, `owner_user_id`, `status`, `conversation_id`, `opportunity_id`, `demand_id`, `cancellation_reason`, `location`, `meeting_requested`, `expected_revision` | `data`, `error` | destrutiva, fora da Conta | completo, assistant |
| `update_appointment_exception` | `id`, `expected_revision` | `customer_id`, `owner_user_id`, `local_date`, `start_minute`, `end_minute`, `kind`, `reason` | `data`, `error` | destrutiva, idempotente | completo |
| `update_appointment_schedule` | `id`, `expected_revision` | `customer_id`, `owner_user_id`, `time_zone`, `windows` | `data`, `error` | destrutiva, idempotente | completo |
| `update_appointment_service` | `id`, `expected_revision` | `customer_id`, `name`, `description`, `duration_minutes`, `slot_minutes`, `buffer_before_minutes`, `buffer_after_minutes`, `minimum_notice_minutes`, `booking_horizon_days`, `active` | `data`, `error` | destrutiva, idempotente | completo |
| `update_comment_rule` | `channel_account_id`, `rule_id` | `dm_text`, `require_follow`, `non_follower_text`, `live`, `dm_button_title`, `delivery_text`, `delivery_media`, `keywords`, `excluded_keywords`, `reply_variations`, `next_post`, `match_mode`, `keyword`, `reply_text`, `media_id`, `is_active` | `data`, `error` | destrutiva, idempotente, fora da Conta | completo |
| `update_contact` | `id` | `profile_name`, `display_name`, `username`, `tags`, `add_tags`, `remove_tags` | `data`, `error` | destrutiva, idempotente | completo |
| `update_contact_field` | `id` | `label`, `position` | `data`, `error` | destrutiva, idempotente | completo |
| `update_contact_stage` | `id` | `customer_id`, `label`, `color`, `position`, `on_reply_stage_id` | `data`, `error` | destrutiva, idempotente | completo |
| `update_conversation` | `id`, `status` | — | `data`, `error` | destrutiva, idempotente | completo |
| `update_conversation_assignment` | `conversation_id`, `assignment_id` | `user_id`, `notes`, `active` | `data`, `error` | destrutiva, idempotente | completo |
| `update_conversational_automation` | `id` | `prompts`, `commands` | `data`, `error` | destrutiva, idempotente, fora da Conta | completo |
| `update_customer` | `id` | `name`, `external_customer_id`, `opt_out_keywords`, `opt_in_keywords`, `opt_out_confirmation`, `opt_in_confirmation` | `data`, `error` | destrutiva, idempotente | completo |
| `update_demand` | `id`, `expected_version` | `title`, `owner_user_id`, `next_step`, `next_step_at`, `notes`, `metadata`, `opportunity_id`, `status`, `due_at`, `outcome` | `data`, `error` | destrutiva, idempotente | completo |
| `update_email_campaign` | `id` | `name`, `subject`, `preheader`, `blocks`, `button_color`, `audience`, `revision` | `data`, `error` | destrutiva, idempotente | completo |
| `update_instagram_comment_ai` | `channel_account_id` | `enabled`, `agent_id`, `daily_limit`, `reply_mode`, `instructions`, `reply_in_threads`, `ads_enabled`, `ads_instructions` | `data`, `error` | destrutiva, idempotente, fora da Conta | completo |
| `update_instagram_messenger_profile` | `channel_account_id` | `ice_breakers`, `persistent_menu` | `data`, `error` | destrutiva, idempotente, fora da Conta | completo |
| `update_journey` | `id`, `customer_id`, `name`, `steps`, `version` | `status`, `target_kind`, `trigger_kind`, `appointment_service_id`, `date_field_key`, `stage_id`, `demand_status`, `offset_days`, `offset_hours`, `yearly`, `stop_on_reply`, `stop_on_exit`, `send_start_hour`, `send_end_hour` | `data`, `error` | destrutiva, idempotente, fora da Conta | completo |
| `update_message_rule` | `channel_account_id`, `rule_id` | `name`, `trigger`, `actions`, `require_follow`, `non_follower_text`, `keywords`, `excluded_keywords`, `story_contains`, `ref`, `ad_id`, `priority`, `is_active` | `data`, `error` | destrutiva, idempotente, fora da Conta | completo |
| `update_opportunity` | `id`, `expected_version` | `title`, `owner_user_id`, `next_step`, `next_step_at`, `notes`, `metadata`, `stage_id`, `status`, `value_cents`, `currency`, `outcome_reason` | `data`, `error` | destrutiva, idempotente | completo |
| `update_phone_number` | `id`, `label` | — | `data`, `error` | destrutiva, idempotente | completo |
| `update_phone_number_profile` | `id` | `about`, `description`, `address`, `email`, `websites`, `vertical` | `data`, `error` | destrutiva, idempotente, fora da Conta | completo |
| `update_qr_code` | `id`, `code`, `prefilled_message` | — | `data`, `error` | destrutiva, idempotente, fora da Conta | completo |
| `update_saved_reply` | `id`, `expected_updated_at` | `title`, `body`, `messages`, `shortcut`, `customer_id` | `data`, `error` | destrutiva, idempotente | completo |
| `update_setup_link` | `customer_id`, `link_id` | `status`, `expires_at`, `theme_config` | `data`, `error` | destrutiva, idempotente | completo |
| `update_template` | `id` | `components`, `category`, `opt_out_buttons` | `data`, `error` | destrutiva, idempotente, fora da Conta | completo |
| `update_webhook` | `id` | `url`, `events`, `active`, `headers`, `customer_id`, `channel_account_ids` | `data`, `error` | destrutiva, idempotente, fora da Conta | completo |
