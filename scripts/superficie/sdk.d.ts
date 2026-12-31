type MessageStatus = "sent" | "delivered" | "read" | "failed" | (string & {});
interface MessageReplyTo {
    message_id: string | null;
    external_id: string;
}
interface ReplyToParam {
    message_id: string;
}
type Known<T> = T extends string ? (string extends T ? never : T) : T;
type MessageChannel = "whatsapp" | "instagram" | "messenger" | (string & {});
interface SendResult {
    id: string | null;
    wamid: string | null;
    external_id?: string | null;
    channel?: MessageChannel;
    to: string;
    sent_to?: string;
    status: MessageStatus;
    sandbox?: boolean;
    warnings?: {
        code: string;
        message: string;
    }[];
    type?: "reaction" | "interactive" | "text" | "image" | "video" | "audio" | "document" | (string & {});
    reaction?: SendReactionResult;
    reply_to?: {
        message_id: string;
        external_id: string;
    };
}
interface SendReactionResult {
    message_id: string;
    wamid?: string;
    emoji: string;
    action: "react" | "unreact" | (string & {});
}
type QuickReply = {
    content_type?: "text";
    title: string;
    payload?: string;
} | {
    content_type: "user_phone_number" | "user_email";
};
interface TemplatePayload {
    name: string;
    language: {
        code: string;
    };
    components?: unknown[];
}
interface CursorPaging {
    cursors: {
        before: string | null;
        after: string | null;
    };
    next: string | null;
    previous: string | null;
}
interface OffsetMeta {
    page: number;
    per_page: number;
    total_pages: number;
    total_count: number;
}
interface CursorList<T> {
    data: T[];
    paging: CursorPaging;
}
interface OffsetList<T> {
    data: T[];
    meta: OffsetMeta;
}
interface CursorParams {
    limit?: number;
    after?: string;
    before?: string;
}
interface OffsetParams {
    page?: number;
    per_page?: number;
}
interface CustomerBusinessSlot {
    slot_id: string;
    paused: boolean;
}
interface Customer {
    id: string;
    name?: string;
    business_slot?: CustomerBusinessSlot | null;
    plan_suspended?: boolean;
    opt_out_keywords?: string[];
    opt_in_keywords?: string[];
    opt_out_confirmation?: string;
    opt_in_confirmation?: string;
    [key: string]: unknown;
}
type MessageSource = "api" | "app" | "history" | "broadcast" | (string & {});
interface MessageEdit {
    count: number;
    at: string;
}
interface MessageVersion {
    type: string;
    content: MessageContent;
    replaced_at: string;
    edited_by: "contact" | "team" | (string & {});
}
interface MessageContent {
    body?: string;
    edited?: MessageEdit;
    source?: string;
    ai_execution_id?: string;
    comment_id?: string;
    [key: string]: unknown;
}
interface Message {
    id: string;
    channel?: MessageChannel;
    external_id?: string | null;
    content?: MessageContent;
    revoked_at?: string | null;
    versions?: MessageVersion[];
    source?: MessageSource;
    created_at?: string;
    event_at?: string | null;
    reply_to?: MessageReplyTo | null;
    played_at?: string | null;
    transcription?: string | null;
    [key: string]: unknown;
}
interface Broadcast {
    id: string;
    [key: string]: unknown;
}
interface BroadcastRecipient {
    id: string;
    [key: string]: unknown;
}
interface Contact {
    readonly ig_follows_business?: boolean | null;
    readonly ig_followed_by_business?: boolean | null;
    readonly ig_follower_count?: number | null;
    readonly ig_verified?: boolean | null;
    readonly ig_follow_checked_at?: string | null;
    id: string;
    wa_id?: string;
    profile_name?: string | null;
    display_name?: string | null;
    tags?: string[];
    warnings?: ContactWarning[];
    [key: string]: unknown;
}
type ConsentChannel = "whatsapp" | "instagram" | "messenger" | "email";
type ConsentPurpose = "marketing" | "utility";
type ConsentState = "granted" | "revoked";
type ConsentOrigin = "manual" | "import" | "api" | "keyword" | "conversation_button" | "contact_keyword" | "template_button" | "meta_opt_out" | "owner_declaration" | (string & {});
interface Consent {
    id: string;
    channel: ConsentChannel | (string & {});
    purpose: ConsentPurpose | (string & {});
    state: ConsentState | (string & {});
    origin: ConsentOrigin;
    recorded_by: string | null;
    evidence: string;
    created_at: string;
}
interface ContactConsents {
    current: Consent[];
    history: Consent[];
}
interface ContactWarning {
    code: "consent_opted_out" | "consent_unconfirmed" | (string & {});
    message: string;
    channel: ConsentChannel | (string & {});
    purpose: ConsentPurpose | (string & {});
}
interface ConsentRequestResult {
    id: string | null;
    wamid: string | null;
    conversation_id: string;
    contact_id: string;
    channel: ConsentChannel | (string & {});
    type: "interactive" | (string & {});
    status: "sent" | (string & {});
    sent_to: string;
    purposes: (ConsentPurpose | (string & {}))[];
    body: string;
    warnings?: {
        code: string;
        message: string;
    }[];
}
type ConversationEntryPoint = "ctwa" | "organic";
interface ConversationReferral {
    source_id: string | null;
    source_url: string | null;
    headline: string | null;
    ctwa_clid: string | null;
    received_at: string | null;
}
interface ChannelAccountRef {
    id: string;
    channel: MessageChannel;
    display: string | null;
}
interface Conversation {
    id: string;
    agent_paused_at?: string | null;
    agent_paused_reason: "app_echo" | "panel" | "handoff" | (string & {}) | null;
    channel?: MessageChannel;
    channel_account?: ChannelAccountRef | null;
    phone_number_id?: string | null;
    contact?: {
        wa_id?: string | null;
        phone?: string | null;
        [key: string]: unknown;
    };
    entry_point?: ConversationEntryPoint | null | (string & {});
    referral?: ConversationReferral | null;
    fep_expires_at?: string | null;
    fep_reply_by?: string | null;
    last_message?: (Partial<Message> & {
        source?: MessageSource;
    }) | null;
    [key: string]: unknown;
}
interface Assignment {
    id: string;
    [key: string]: unknown;
}
type WebhookChannelHealthStatus = "degraded" | "paused" | (string & {});
interface WebhookChannelHealth {
    channel_account_id: string | null;
    health_status: WebhookChannelHealthStatus;
    failure_streak: number;
    next_attempt_at: string | null;
    paused_at: string | null;
    last_success_at: string | null;
    last_failure_at: string | null;
    last_response_code: number | null;
}
interface Webhook {
    id: string;
    customer_id?: string | null;
    channel_account_ids?: string[] | null;
    channels_health?: WebhookChannelHealth[];
    url: string;
    events?: (WebhookCategory | (string & {}))[];
    active?: boolean;
    has_authorization?: boolean;
    secret?: string;
    [key: string]: unknown;
}
interface PhoneNumber {
    id: string;
    label?: string | null;
    plan_suspended?: boolean;
    [key: string]: unknown;
}
interface User {
    id: string;
    [key: string]: unknown;
}
interface MetaWebhookHour {
    hour: string;
    received: number;
    failed: number;
    partial: boolean;
    channels: {
        channel_account_id: string;
        received: number;
        failed: number;
    }[];
}
interface ApiLog {
    id: string;
    request_id?: string | null;
    [key: string]: unknown;
}
type WebhookDeliveryStatus = "pending" | "success" | "failed" | "exhausted" | "limited";
interface WebhookDelivery {
    id: string;
    status?: WebhookDeliveryStatus | (string & {});
    [key: string]: unknown;
}
declare const WEBHOOK_CATEGORIES: readonly [
    "messages",
    "statuses",
    "crm",
    "account",
    "app_messages"
];
type WebhookCategory = (typeof WEBHOOK_CATEGORIES)[number];
interface BotoZapEvent {
    id: string;
    cursor: string;
    type: string;
    message_id: string | null;
    external_id: string | null;
    message_resource_id: string | null;
    occurred_at: string;
    created_at: string;
    data: Record<string, unknown>;
}
interface InstagramCommentAiAutomation {
    kind: "instagram_comment_ai" | (string & {});
    execution_id: string;
    comment_id: string;
}
type InstagramCommentAiRepliedEvent = BotoZapEvent & {
    type: "instagram.comment.replied";
    data: {
        channel: "instagram" | (string & {});
        channel_account: ChannelAccountRef;
        external_id: string;
        comment: {
            id: string;
            reply_id: string;
            text: string;
            timestamp: string;
        };
        automation: InstagramCommentAiAutomation;
        [key: string]: unknown;
    };
};
interface EventPaging {
    cursor: string;
    next: string | null;
    has_more: boolean;
}
interface EventList {
    data: BotoZapEvent[];
    paging: EventPaging;
}
interface MediaUploadResult {
    ingest_id: string;
    target: {
        kind: "meta_media" | "meta_resumable_asset" | (string & {});
        media_id?: string;
        handle?: string;
        [key: string]: unknown;
    };
    resource: {
        filename: string;
        mime_type: string;
        size_bytes: number;
        sha256: string;
        source_url: string;
        [key: string]: unknown;
    };
}
interface MediaAsset {
    id: string;
    mime_type: string | null;
    file_size: number | null;
    sha256: string | null;
    download_url: string;
    expires_at: string;
}
interface SetupLinkTheme {
    primary_color: string;
}
interface EmailDomainDnsRecord {
    key: "dkim1" | "dkim2" | "dkim3" | "mx" | "spf" | "dmarc" | "proof" | (string & {});
    type: "CNAME" | "MX" | "TXT" | (string & {});
    name: string;
    value: string;
    priority: number | null;
    found: boolean;
}
interface EmailDomain {
    id: string;
    customer_id: string;
    domain: string;
    status: "pending" | "active" | "error" | (string & {});
    sender: {
        address: string;
        local_part: string;
        name: string;
        reply_to: string;
    };
    dns_records: EmailDomainDnsRecord[];
    check_until: string;
    last_checked_at: string | null;
    verified_at: string | null;
}
type EmailCampaignBlock = {
    type: "title";
    text: string;
} | {
    type: "text";
    text: string;
} | {
    type: "image";
    url: string;
    alt?: string;
    link?: string;
} | {
    type: "button";
    text: string;
    url: string;
} | {
    type: "divider";
};
type EmailCampaignAudience = {
    kind: "all";
    except_tags?: string[];
} | {
    kind: "field";
    key: string;
    values: string[];
} | {
    kind: "selection";
    tags?: string[];
    contact_ids?: string[];
};
interface EmailCampaignNumbers {
    sent: number;
    delivered: number;
    bounced: number;
    complained: number;
    unsubscribed: number;
    clicked: number;
}
interface EmailCampaignSummary {
    id: string;
    customer_id: string;
    name: string;
    subject: string;
    preheader: string;
    button_color: string;
    audience: EmailCampaignAudience;
    status: "draft" | "scheduled" | "sending" | "paused" | "completed" | "canceled" | (string & {});
    revision: number;
    scheduled_at: string | null;
    started_at: string | null;
    finished_at: string | null;
    paused_at: string | null;
    pause_reason: "manual" | "bounce" | "complaint" | "domain" | "tenant" | "plan" | "content" | "quota" | (string & {}) | null;
    stopped: boolean;
    next_wave_at: string | null;
    created_at: string;
    updated_at: string;
    results: EmailCampaignNumbers;
}
interface EmailCampaign extends Omit<EmailCampaignSummary, "results"> {
    blocks: EmailCampaignBlock[];
    audience_count: number | null;
    results: EmailCampaignNumbers & {
        bounced_permanent: number;
        total: number;
        pending: number;
        failed: number;
        skipped: number;
        unknown: number;
    };
    links: {
        label: string;
        url: string;
        clicks: number;
    }[];
    sending: {
        daily_limit: number;
        sent_today: number;
        slow: boolean;
        held_reason: string | null;
    };
    quota: {
        monthly_limit: number;
        sent_this_month: number;
        included_left: number;
        pack_balance: number;
        available: number;
    };
}
interface EmailPack {
    id: string;
    customer_id: string | null;
    emails: number;
    amount_cents: number;
    status: "open" | "paid" | "expired" | "refunded" | "failed" | (string & {});
    expires_at: string;
}
interface EmailPackPix extends EmailPack {
    pix: {
        payload: string;
        encoded_image: string;
    } | null;
}
interface EmailCampaignRecipient {
    id: string;
    contact_id: string | null;
    email: string | null;
    name: string | null;
    status: string;
    detail: string | null;
    sent_at: string | null;
    delivered_at: string | null;
    clicked_at: string | null;
    bounced_at: string | null;
    bounce_type: "permanent" | "transient" | (string & {}) | null;
    complained_at: string | null;
    unsubscribed_at: string | null;
    unsubscribe_reason: string | null;
}
interface SetupLink {
    id: string;
    channel: "whatsapp" | "instagram" | "messenger" | (string & {});
    status: string;
    whatsapp_setup_status: string;
    url: string;
    allowed_connection_types: string[];
    language: string | null;
    success_redirect_url: string | null;
    failure_redirect_url: string | null;
    theme_config: SetupLinkTheme | null;
    expires_at: string | null;
    created_at: string;
    updated_at: string;
    connection_billing?: ConnectionBilling | null;
    [key: string]: unknown;
}
type ConnectionBillingOutcome = "included" | "occupies_slot" | "creates_slot" | "refused" | (string & {});
type ConnectionBillingRefusal = "free_cap" | "slot_limit" | "billing_customer_required" | "capacity_required" | (string & {});
interface ConnectionBilling {
    outcome: ConnectionBillingOutcome;
    amount_cents: number | null;
    reason: ConnectionBillingRefusal | null;
    message: string;
}
declare const AI_CREDENTIAL_PROVIDERS: readonly [
    "openai",
    "anthropic"
];
type AiEnabledProvider = (typeof AI_CREDENTIAL_PROVIDERS)[number];
type AiProvider = AiEnabledProvider | "google" | "openrouter" | "deepseek" | "xai";
type AiProviderInfo = {
    id: AiProvider | (string & {});
    label: string;
    key_url: string | null;
    description: string | null;
    accepts_new_credentials: boolean;
    [key: string]: unknown;
};
declare const AI_PURPOSES: readonly [
    "default",
    "agent_turn",
    "agent_operator",
    "router",
    "followup",
    "proposal",
    "transcription",
    "embedding",
    "guard",
    "evaluator",
    "classification",
    "compaction",
    "case_chat",
    "learning_judge",
    "learning_distiller",
    "vision",
    "commercial_proposal"
];
type AiPurpose = (typeof AI_PURPOSES)[number];
declare const AI_CONFIGURABLE_PURPOSES: ("transcription" | "default" | "followup" | "proposal" | "embedding" | "guard" | "evaluator" | "classification" | "compaction" | "case_chat" | "learning_judge" | "learning_distiller" | "vision" | "commercial_proposal")[];
type AiConfigurablePurpose = Exclude<AiPurpose, "agent_turn" | "agent_operator" | "router">;
type AiScope = {
    customer_id: string;
};
type AiRevision = AiScope & {
    expected_revision: string;
};
type AiRecord = Record<string, unknown>;
type AiPage = AiScope & {
    page?: number;
    per_page?: number;
};
type AiBindingTarget = {
    provider: AiEnabledProvider;
    model: string;
    credential_id: string;
};
type AiBindingTargetRead = Omit<AiBindingTarget, "provider"> & {
    provider: AiProvider | (string & {});
};
type AiBinding = AiBindingTargetRead & {
    purpose: AiPurpose | (string & {});
    fallback: AiBindingTargetRead | null;
};
type AiCredential = {
    id: string;
    customer_id: string;
    provider: AiProvider | (string & {});
    label: string;
    last4: string;
    revision: string;
    active: boolean;
    validation_status: "pending" | "valid" | "invalid" | (string & {});
    validated_at: string | null;
    last_error: string | null;
    models: string[];
    usage_count: number;
    usages: {
        kind: string;
        id: string;
        label: string;
    }[];
};
declare const AI_VOICE_MODELS: readonly [
    "eleven_flash_v2_5",
    "eleven_multilingual_v2",
    "eleven_v4_turbo",
    "eleven_v4"
];
type AiVoiceModel = (typeof AI_VOICE_MODELS)[number];
type AiVoiceSettings = {
    customer_id: string;
    provider: "elevenlabs" | (string & {});
    model: AiVoiceModel | (string & {});
    last4: string;
    revision: string;
    validation_status: "pending" | "valid" | "invalid" | (string & {});
    validated_at: string | null;
    last_error: string | null;
    last_error_message: string | null;
    updated_at: string;
};
type AiVoice = {
    voice_id: string;
    name: string;
    category: string | null;
    preview_url: string | null;
};
type AiWindow = {
    start: string;
    end: string;
    weekdays: number[];
};
type AiToolId = "contacts.read" | "contacts.update" | "conversations.read" | "conversations.note" | "crm.opportunities.read" | "crm.opportunities.write" | "crm.demands.read" | "crm.demands.write" | "crm.stages.read" | "crm.stages.write" | "agenda.availability" | "agenda.propose" | "agenda.appointments.read" | "agenda.appointments.reschedule" | "agenda.appointments.cancel" | "knowledge.search" | "memory.read" | "memory.propose" | "skills.read" | "followups.enroll" | "followups.pause" | "followups.cancel" | "cases.open" | "cases.update" | "followups.schedule" | "followups.list" | "handoff" | "alerts.create" | "contacts.search" | "contacts.get" | "contacts.propose_update" | "conversations.list" | "conversations.get" | "conversations.history" | "conversations.assign" | "team.members.read" | "inbox.queue.read" | "tags.read" | "tags.manage" | "saved_replies.read" | "saved_replies.render" | "automations.read" | "automations.runs.read" | "radar.read" | "radar.propose_reactivation" | "catalog.products.search" | "privacy.consent.read" | "knowledge.sources.read" | "proposals.read" | "cases.read" | "crm.search" | "agenda.schedule.read" | "agenda.appointments.confirm" | "cases.note" | "cases.close" | "conversations.reply_options" | "conversations.attach_files";
type AiLockableToolId = "crm.demands.read" | "crm.opportunities.read";
interface AiAgentConfig<V extends string = never> {
    system_prompt?: string;
    provider?: AiEnabledProvider;
    model?: string;
    credential_id?: string | null;
    channel_account_id?: string | null;
    channel_account_ids?: string[];
    tool_ids?: (AiToolId | V)[];
    operator?: {
        enabled?: boolean;
        provider?: AiEnabledProvider | null;
        model?: string | null;
        credential_id?: string | null;
        tool_ids?: (AiToolId | V)[];
    };
    trigger?: {
        keywords?: string[];
        match?: "any" | "all" | V;
        ignore_groups?: true;
        ignore_self?: true;
    };
    time_zone?: string;
    business_hours?: AiWindow | null;
    extra_business_hours?: AiWindow[];
    outside_hours?: "respond" | "wait" | "handoff" | V;
    max_steps?: number;
    token_budget?: number;
    estimated_cost_limit_usd?: number | null;
    history_message_window?: number;
    history_token_window?: number;
    handoff_keywords?: string[];
    handoff_enabled?: boolean;
    cases_enabled?: boolean;
    split_messages?: boolean;
    split_max_chars?: number;
    crm_scopes?: ("contacts" | "opportunities" | "demands" | V)[];
    allowed_stage_ids?: string[];
    knowledge_source_ids?: string[];
    skill_ids?: string[];
    file_ids?: string[];
    file_lookup?: boolean;
    idle_close_hours?: 1 | 2 | 4 | 8 | 12 | 24 | 48 | 72;
    resume_after_team_hours?: 1 | 2 | 4 | 8 | 12 | 24 | 48 | 72;
    voice_reply?: {
        mode: "off" | "when_audio" | "always" | V;
        voice_id?: string | null;
        voice_name?: string | null;
    };
    platform_skills?: "none" | "all" | V;
    memory_enabled?: boolean;
    tool_conditions?: {
        tool_id: AiLockableToolId | V;
        field_key: string;
        equals: boolean;
    }[];
    data_access?: {
        other_contacts?: boolean;
    };
    accountability?: {
        enabled?: boolean;
        classification?: boolean;
    };
    media?: {
        images_enabled?: boolean;
        documents_enabled?: boolean;
        video_frames_enabled?: boolean;
    };
    followup?: {
        enabled?: boolean;
        flow_ids?: string[];
        send_window?: AiWindow | null;
        return_template?: {
            template_id: string;
            variable_map?: Record<string, string>;
        } | null;
    };
    safety?: {
        disclose_ai?: boolean;
        prohibited_claims?: string[];
        escalation_instructions?: string;
        additional_rules?: string[];
        disclosure_text?: string;
        commercial_limits?: {
            min_price_brl?: number | null;
            max_discount_percent?: number | null;
            max_installments?: number | null;
        };
        guard_sensitivity?: "standard" | "strict" | V;
        semantic_evaluator?: boolean;
    };
    style?: {
        tone?: "professional" | "friendly" | "direct" | V;
        verbosity?: "concise" | "balanced" | "detailed" | V;
        use_emojis?: boolean;
        instructions?: string;
    };
}
type AiAgentConfigRead = Omit<AiAgentConfig<string & {}>, "provider" | "operator" | "idle_close_hours" | "resume_after_team_hours"> & {
    provider?: AiProvider | (string & {});
    idle_close_hours?: NonNullable<AiAgentConfig["idle_close_hours"]> | (number & {});
    resume_after_team_hours?: NonNullable<AiAgentConfig["resume_after_team_hours"]> | (number & {});
    operator?: Omit<NonNullable<AiAgentConfig<string & {}>["operator"]>, "provider"> & {
        provider?: AiProvider | null | (string & {});
    };
};
type AiAgentInput = AiScope & {
    name: string;
    description?: string;
    config?: AiAgentConfig;
};
type AiAgent = {
    id: string;
    customer_id: string;
    name: string;
    description: string;
    operation_mode: "automatic" | "assisted" | (string & {});
    operation_revision: string;
    paused: boolean;
    archived: boolean;
    published_version_id: string | null;
    updated_at: string;
    lifecycle?: "draft" | "published" | "active" | "paused" | "archived" | (string & {});
    serving?: boolean;
    serving_via?: "direct" | "router" | null | (string & {});
    channel_account_id?: string | null;
    channels?: AiAgentChannelServing[];
};
type AiAgentChannelServing = {
    channel_account_id: string;
    serving: boolean;
    serving_via: "direct" | "router" | null | (string & {});
};
type AiAgentSkippedChannel = {
    channel_account_id: string;
    reason: "agent" | "router" | "missing" | (string & {});
};
type AiAgentChannelSync = {
    status: "unchanged";
} | {
    status: "synced";
    skipped: AiAgentSkippedChannel[];
} | {
    status: "failed";
    code: string;
};
type AiAgentVersion = {
    id: string;
    agent_id: string;
    number: number;
    revision: string;
    status: "draft" | "published" | (string & {});
    config: AiAgentConfigRead;
    created_at: string;
    published_at: string | null;
    created_by: string | null;
};
type AiDraftResult = {
    agent_id: string;
    version_id: string;
    revision: string;
};
type AiUsageTokens = {
    input_tokens?: number;
    output_tokens?: number;
    cache_read_tokens?: number;
    cache_write_tokens?: number;
    reasoning_tokens?: number;
};
type AiExecution = {
    id: string;
    source: "preview" | "live" | "operator" | "assisted" | (string & {});
    provider: string;
    model: string;
    latency_ms: number | null;
    agent_id: string;
    version_id: string;
    mode: "preview" | "automatic" | "assisted" | (string & {});
    status: "running" | "waiting" | "completed" | "awaiting_approval" | "failed" | "unknown" | "superseded" | "rejected" | (string & {});
    reply: string | null;
    tool_trace: {
        call_id: string;
        name: string;
        [key: string]: unknown;
    }[];
    usage?: AiUsageTokens | null;
    measurement_status: "measured" | "partial" | "unavailable" | (string & {});
    finish_reason: string | null;
    estimated_cost_usd?: number | null;
    error_code: string | null;
    created_at: string;
    completed_at: string | null;
    run_id: string | null;
    conversation_id: string | null;
    operator_execution?: AiExecution;
    security?: AiExecutionSecurity | null;
};
type AiExecutionSecurity = {
    summary: {
        hold: string | null;
        guard: {
            verdict: "pass" | "flagged" | "blocked" | "unavailable" | (string & {});
            level: "none" | "low" | "high" | (string & {});
            layer: "heuristic" | "model" | (string & {});
            codes: string[];
        } | null;
        evaluation: {
            verdict: "pass" | "vetoed" | "unavailable" | (string & {});
            attempts: number;
            codes: string[];
        } | null;
        disclosure_version: number | null;
    } | null;
    events: {
        stage: "input_guard" | "before_send" | "checkpoint_policy" | "approval" | "style_adjustments" | "urgency_signal" | (string & {});
        attempt: number;
        verdict: string;
        layer: string;
        codes: string[];
        detail: AiRecord;
        policy_version: number;
        created_at: string;
    }[] | null;
    events_unavailable: boolean;
};
type AiSourceKind = "text" | "faq" | "document" | "catalog" | "conversation";
type AiKnowledgeSource = {
    id: string;
    name: string;
    kind: AiSourceKind | (string & {});
    active: boolean;
    revision: string;
    status: "queued" | "indexing" | "ready" | "failed" | (string & {});
    last_error: string | null;
    active_version_id: string | null;
    pending_version_id: string | null;
    created_at: string;
    updated_at: string;
};
type AiKnowledgeChunk = {
    id: string;
    source_id: string;
    version_id: string;
    ordinal: number;
    content: string;
    hash: string;
};
type AiMemory = {
    enabled: boolean;
    revision: string;
    content: string;
    version_id: string | null;
};
type AiMemoryEntry = {
    id: string;
    title: string;
    body: string;
    contact_id: string | null;
    source: "manual" | "proposal" | (string & {});
    proposal_id: string | null;
    provenance: AiRecord;
    status: "active" | "pending" | "archived" | (string & {});
    revision: string;
};
type AiSkillInput = {
    name: string;
    description: string;
    body: string;
    matcher: {
        any_keywords: string[];
        probe_keywords?: string[];
    };
    active?: boolean;
};
type AiSkill = {
    id: string;
    name: string;
    description: string;
    active: boolean;
    revision: string;
    version_id: string | null;
};
type AiRouterConfig = {
    name: string;
    channel_account_id: string;
    classifier?: AiBindingTarget | {
        provider: AiEnabledProvider;
        model: "";
        credential_id: "" | null;
    } | null;
    sticky?: boolean;
    min_confidence?: number;
    fallback_agent_id?: string | null;
    members: {
        agent_id: string;
        intent_name: string;
        intent_description: string;
        examples?: string[];
        position?: number;
        keep_until_closed?: boolean;
    }[];
};
type AiRouter = Omit<AiRouterConfig, "classifier"> & {
    classifier: Omit<AiBindingTargetRead, "credential_id"> & {
        credential_id: string | null;
    };
    id: string;
    revision: string;
    active: boolean;
    archived: boolean;
    channel_owner: {
        kind: "agent" | "router" | (string & {});
        id: string;
    } | null;
    created_at: string;
    updated_at: string;
};
type AiFlowGraph = {
    nodes: {
        id: string;
        type: string;
        label: string;
        position: {
            x: number;
            y: number;
        };
        config: AiRecord;
    }[];
    edges: {
        id: string;
        source: string;
        target: string;
        priority: number;
        condition: AiRecord;
        [key: string]: unknown;
    }[];
};
type AiFlowSettings<V extends string = never> = {
    trigger: ({
        kind: "manual" | "webhook";
    } | {
        kind: "stage_change";
        params: {
            stage_id: string;
        };
    } | {
        kind: "silence";
        params: {
            threshold_minutes: number;
            segments?: string[];
        };
    } | {
        kind: "case_opened";
        params?: Record<string, never>;
    } | {
        kind: "appointment_no_show";
        params?: {
            event_type_ids?: string[];
        };
    }) & {
        cancel_on_reply?: boolean;
    };
    handoff_policy: "pause" | "cancel" | "allow" | V;
    send_start_hour: number;
    send_end_hour: number;
    send_days: number[];
    timezone: string;
    purpose: "utility" | "marketing" | V;
    marketing_consent?: "required" | "declared" | V;
    environment: "live" | "sandbox" | V;
    trigger_agent_id?: string | null;
};
type AiFlowInput = AiScope & {
    name: string;
    graph: AiFlowGraph;
    settings: AiFlowSettings;
};
type AiFlow = AiRecord & {
    id: string;
    name: string;
    revision: string;
    status: "active" | "paused" | "archived" | (string & {});
    graph: AiFlowGraph;
    settings: AiFlowSettings<string & {}>;
};
type AiEnrollment = AiRecord & {
    id: string;
    revision: string;
    status: string;
    flow_id: string;
    contact_id: string;
    conversation_id: string;
};
type AiCase = {
    id: string;
    agent_id: string | null;
    conversation_id: string;
    contact_id: string;
    title: string;
    summary: string;
    status: "open" | "waiting" | "resolved" | "closed" | (string & {});
    assigned_user_id: string | null;
    revision: number;
    created_at: string;
    updated_at: string;
    resolved_at: string | null;
    opened_operator_version: number | null;
    last_human_action: "resolved" | "need_lead_info" | "escalate" | null | (string & {});
    last_human_body: string | null;
    last_human_at: string | null;
    last_human_revision: number | null;
    reply_operator_version: number | null;
    kind?: AiCaseKind | (string & {});
    blocker?: string | null;
    source?: AiCaseSource | (string & {});
    outcome?: "resolved" | "no_action_needed" | "escalated" | "cancelled" | (string & {}) | null;
    last_action_at?: string;
    stale_reminders?: number;
    contact_name?: string | null;
};
type AiCaseKind = "agendamento" | "duvida" | "problema" | "financeiro" | "acesso" | "outro";
type AiCaseSource = "agent" | "guardrail" | "human" | "operator" | "followup";
type AiCaseEvent = {
    id: string;
    case_id: string;
    kind: string;
    actor_kind: "agent" | "human" | "api_key" | "system" | "contact" | (string & {});
    actor_user_id: string | null;
    actor_api_key_id: string | null;
    actor_agent_id: string | null;
    body: string | null;
    details: AiRecord;
    created_at: string;
    label: string;
};
type AiAlert = {
    id: string;
    agent_id: string | null;
    conversation_id: string | null;
    case_id: string | null;
    title: string;
    detail: string;
    severity: "info" | "warning" | "critical" | (string & {});
    status: "open" | "acknowledged" | "resolved" | (string & {});
    revision: number;
    created_at: string;
    resolved_at: string | null;
    kind?: string;
    reminder_count?: number;
    last_reminded_at?: string | null;
    case_status?: AiCase["status"] | null;
    resolved_by?: string | null;
    resolved_by_api_key?: string | null;
};
type AiAlertListItem = AiAlert & {
    kind: string;
    kind_label: string;
    guidance: string;
    links: {
        href: string;
        label: string;
    }[];
};
type AiAlertBulkFilters = {
    kind?: string;
    severity?: Known<AiAlert["severity"]>;
    status?: "open" | "acknowledged";
};
type AiNoticeField = "case_title" | "case_summary" | "case_url" | "contact_name" | "contact_phone" | "contact_name_and_phone" | "agent_name";
type AiNoticeSettings = {
    enabled: boolean;
    contact_id: string | null;
    template_id: string | null;
    variable_map: Record<string, AiNoticeField>;
    revision: number;
    consent_confirmed_at: string | null;
    updated_at: string | null;
};
type AiNoticeJob = {
    id: string;
    case_id: string | null;
    kind: "case" | "test" | (string & {});
    status: "pending" | "claimed" | "sent" | "failed" | "unknown" | "cancelled" | (string & {});
    last_error: string | null;
    meta_error_code: number | null;
    created_at: string;
    finished_at: string | null;
    external_id: string | null;
    destination_masked?: string | null;
    case_title?: string | null;
    case_status?: string | null;
};
type AiProposal = {
    id: string;
    agent_id: string;
    execution_id: string;
    base_version_id: string;
    type: "playbook_bullet" | "memory_entry" | (string & {});
    content: string;
    reason: string;
    evidence: string[];
    status: "pending" | "applied" | "rejected" | (string & {});
    revision: number;
    created_at: string;
    decided_at: string | null;
    decision_reason: string | null;
    applied_version_id: string | null;
    memory_entry_id: string | null;
};
type AiAudioPricing = {
    unit: "tokens";
    input_audio_usd_per_million: number;
    input_text_usd_per_million: number;
    output_text_usd_per_million: number;
    max_input_tokens: number;
    max_output_tokens: number;
} | {
    unit: "duration";
    usd_per_minute: number;
};
type AiRateInput = AiScope & {
    provider: AiEnabledProvider;
    model: string;
    input_usd_per_million: number;
    output_usd_per_million: number;
    cache_read_usd_per_million: number;
    cache_write_usd_per_million: number;
    audio_pricing?: AiAudioPricing | null;
    expected_revision: number;
};
type AiBudgetInput<V extends string = never> = AiScope & {
    monthly_limit_usd: number | null;
    monthly_limit_brl?: number | null;
    mode: "off" | "warn" | "block" | V;
    alarm_threshold_pct: number;
    expected_revision: number;
};
type AiFlowVersion = {
    id: string;
    flow_id: string;
    version: number;
    graph: AiFlowGraph;
    settings: AiFlowSettings<string & {}>;
    created_at: string;
};
type AiFollowupEffect = {
    id: string;
    node_id: string;
    purpose: "send_message" | "classify" | "plan_timing" | (string & {});
    status: string;
    reply: string | null;
    template_id: string | null;
    template_snapshot: {
        name: string;
        language: string;
        components: unknown;
    } | null;
    classification: string | null;
    timing_plan: AiRecord | null;
    provider: string | null;
    model: string | null;
    measurement_status: string;
    last_error: string | null;
    created_at: string;
    completed_at: string | null;
    dispatch_id: string | null;
    approved_by: string | null;
    approved_by_api_key: string | null;
};
type AiFollowupEvent = {
    id: string;
    node_id: string | null;
    type: string;
    payload: AiRecord;
    created_at: string;
};
type AiSkillVersion = {
    id: string;
    skill_id: string;
    revision: string;
    body: string;
    matcher: AiSkillInput["matcher"];
    manifest: {
        path: string;
        size: number;
        sha256: string;
        kind: "reference" | "asset" | (string & {});
    }[];
    created_at: string;
};
type AiRouterTest = {
    id: string;
    router_id: string;
    revision: string;
    status: "completed" | "failed" | "unknown" | "superseded" | (string & {});
    agent_id: string | null;
    intent_name: string | null;
    confidence: number | null;
    outcome: "classified" | "sticky" | "reclassified" | "fallback" | "session" | "no_match" | "classifier_failed" | (string & {});
    error_code: string | null;
    usage?: AiUsageTokens;
    measurement_status: "measured" | "partial" | "unavailable" | (string & {});
    created_at: string;
};
type AiProviderModel = {
    id: string;
    provider: AiProvider | (string & {});
    capabilities: ("text" | "embedding" | "transcription" | (string & {}))[];
};
type AiUsageSummary = {
    from: string;
    to: string;
    totals: {
        calls: number;
        input_audio_tokens: number | null;
        input_text_tokens: number | null;
        audio_seconds: number | null;
        input_tokens: number | null;
        output_tokens: number | null;
        estimated_cost_usd: number | null;
        reserved_usd: number | null;
        unmeasured_calls: number;
        failed_calls: number;
        p50_latency_ms: number | null;
        p95_latency_ms: number | null;
    };
    series: {
        usage_day: string;
        calls: number;
        input_audio_tokens: number | null;
        input_text_tokens: number | null;
        audio_seconds: number | null;
        input_tokens: number | null;
        output_tokens: number | null;
        estimated_cost_usd: number | null;
        unmeasured_calls: number;
    }[];
    models: {
        provider: string;
        model: string;
        calls: number;
        input_audio_tokens: number | null;
        input_text_tokens: number | null;
        audio_seconds: number | null;
        estimated_cost_usd: number | null;
        unmeasured_calls: number;
    }[];
    purposes: {
        purpose: string;
        calls: number;
        input_audio_tokens: number | null;
        input_text_tokens: number | null;
        audio_seconds: number | null;
        estimated_cost_usd: number | null;
    }[];
    agents?: {
        agent_id: string | null;
        calls: number;
        estimated_cost_usd: number | null;
        unmeasured_calls: number;
    }[];
    handoff?: {
        conversations: number;
        handoffs: number;
        rate: number | null;
        purpose_filter_applied: false;
        agent_filter_applied: boolean;
    };
};
type AiBudget = Omit<AiBudgetInput<string & {}>, "customer_id" | "expected_revision" | "monthly_limit_brl"> & {
    monthly_limit_brl: number | null;
    spent_brl: number | null;
    reserved_brl: number | null;
    revision: number;
    updated_at: string | null;
};
type AiRate = Omit<AiRateInput, "customer_id" | "expected_revision" | "audio_pricing" | "provider"> & {
    provider: AiProvider | (string & {});
    audio_pricing: AiAudioPricing | null;
    revision: number;
    updated_at: string;
};
type AiCaseReplyInput = AiScope & {
    id: string;
    expected_revision: number;
    operation_key: string;
    action: "resolved" | "need_lead_info" | "escalate";
    body: string;
};
type AiCaseReply = {
    case_id: string;
    revision: number;
    status: AiCase["status"];
    queued: boolean;
    queue_reason: string | null;
    run_id: string | null;
    service_stale: boolean;
};
type AiCaseChat = {
    id: string;
    operation_key: string;
    question: string;
    reply: string | null;
    status: "running" | "completed" | "failed" | "unknown" | (string & {});
    actor_user_id: string | null;
    actor_api_key_id: string | null;
    persona: {
        source: "case_agent" | "customer_default" | (string & {});
        name: string | null;
        reason: "no_agent" | "paused" | "archived" | "unpublished" | null | (string & {});
        agent_id: string | null;
        version_id: string | null;
        binding?: "purpose" | "customer_default" | null | (string & {});
    } | null;
    usage: {
        input_tokens: number | null;
        output_tokens: number | null;
        cache_read_tokens: number | null;
        cache_write_tokens: number | null;
        reasoning_tokens: number | null;
    } | null;
    measurement_status: "measured" | "partial" | "unavailable" | (string & {}) | null;
    provider: string | null;
    model: string | null;
    error_code: string | null;
    created_at: string;
    completed_at: string | null;
};
type AiCatalogProduct = {
    id: string;
    name: string | {
        pt: string;
    };
    description?: string;
    price?: string;
    sku?: string;
    permalink?: string;
    variants?: {
        price?: string;
        sku?: string;
    }[];
    categories?: {
        name: string | {
            pt: string;
        };
    }[];
};
type AiKnowledgeImport = AiScope & {
    name: string;
    source_id?: string;
    expected_revision?: string;
} & ({
    kind: "services";
} | {
    kind: "products";
    products: AiCatalogProduct[];
} | {
    kind: "conversation";
    conversation_id: string;
    permission_revision: string;
    preview_hash: string;
    reviewed: true;
});
type AiKnowledgeConversation = {
    id: string;
    contact_name: string;
    closed_at: string;
    allowed: boolean;
    revision: string;
    source_id: string | null;
};
type AiKnowledgePreview = {
    conversation_id: string;
    permission_revision: string;
    preview_hash: string;
    source_fingerprint: string;
    text: string;
    message_count: number;
    redactions: Record<string, number>;
    review_required: boolean;
};
type AiPlatformSkill = {
    slug: string;
    version_id: string;
    version: number;
    name: string;
    description: string;
    body: string;
    matcher: AiSkillInput["matcher"];
    manifest: {
        path: string;
        size: number;
        sha256: string;
        kind: "reference" | "asset" | (string & {});
    }[];
    source: string;
    installed_skill_id: string | null;
    installed_version_id: string | null;
};
type AiArtifactUploadInput = AiScope & {
    kind: "knowledge" | "skill" | "file";
    file_name: string;
    mime_type: string;
    byte_size: number;
    sha256: string;
    name?: string;
    description?: string;
    caption?: string | null;
    lookup?: boolean;
    skill_id?: string;
    expected_revision?: string;
};
interface AiAgentFile {
    id: string;
    customer_id: string;
    name: string;
    description: string;
    caption: string | null;
    media_type: "image" | "video" | "document" | (string & {});
    mime_type: string;
    file_name: string;
    byte_size: number;
    status: "processing" | "ready" | "failed" | (string & {});
    last_error: string | null;
    active: boolean;
    lookup: boolean;
    revision: string;
    created_at: string;
    updated_at: string;
}
type AiAgentFileLookupQuery = {
    lookup: true;
    q: string;
    limit?: number;
};
interface AiAgentFileDetail extends AiAgentFile {
    usages: {
        agent_id: string;
        name: string;
        version_number: number;
        published: boolean;
    }[];
    preview_url: string | null;
    preview_expires_at: string | null;
}
type AiAgentFilePatch = {
    name?: string;
    description?: string;
    caption?: string | null;
    active?: boolean;
};
interface AiPreparedUpload {
    upload_id: string;
    upload_url: string;
    headers: {
        "Content-Type": string;
    };
    expires_at: string;
}
interface AiConversationCheckpoint {
    id: string;
    agent_id: string;
    conversation_id: string;
    execution_id: string;
    status: "ready" | "flush_started" | "flushed" | "summary_started" | "completed" | "failed" | "unknown" | (string & {});
    input_hash: string;
    summary: null | {
        rolling_summary: string;
        commitments: string[];
        objections: string[];
        personal_data: string[];
        stage: string | null;
        evidence: string[];
    };
    through_message_id: string;
    through_at: string;
    closed_at: string | null;
    message_count: number;
    flushed_entry_ids: string[];
    error_code: string | null;
    created_at: string;
}
type AiUploadReceiptCallback = (receipt: {
    upload_id: string;
}) => void | Promise<void>;
type AiCommercialEffect = {
    kind: "none";
} | {
    kind: "schedule_follow_up";
    at: string;
} | {
    kind: "move_stage";
    stage_id: string;
} | {
    kind: "create_task";
    title: string;
    due_at: string | null;
};
type AiCommercialProposal = {
    id: string;
    opportunity_id: string;
    opportunity_title: string;
    opportunity_status: string;
    stage_id: string | null;
    stage_label: string | null;
    contact_id: string;
    contact_name: string | null;
    seq: number;
    status: "pending" | "approved" | "dismissed" | "superseded" | (string & {});
    next_action: string;
    rationale: string;
    evidence: string[];
    effect: AiCommercialEffect;
    effect_stage_label: string | null;
    provider: string;
    model: string;
    binding_source: string | null;
    created_at: string;
    decided_at: string | null;
    decided_by: string | null;
    decided_by_label: string | null;
    decided_by_api_key: string | null;
    decision_note: string | null;
    effect_applied: boolean | null;
    effect_result: AiRecord | null;
};
type AiCommercialJob = {
    id: string;
    opportunity_id: string;
    opportunity_title: string | null;
    reason: "manual" | "automatic" | (string & {});
    status: string;
    last_error: string | null;
    proposal_id: string | null;
    created_at: string;
    finished_at: string | null;
};
type AiCommercialRequest = {
    job_id: string;
    status: string;
    queued: boolean;
    replayed: boolean;
};
type AiCommercialDecision = {
    id: string;
    status: "approved" | "dismissed" | (string & {});
    seq: number;
    effect_applied: boolean | null;
    effect_result: AiRecord | null;
    replayed: boolean;
};
type AiCommercialSettings = {
    enabled: boolean;
    revision: number;
    updated_at: string | null;
};
type AiGateMode = "open" | "allowlist" | "pre_go_live";
type AiChannelGate = {
    channel_account_id: string;
    channel_name: string;
    channel: string;
    mode: AiGateMode | (string & {});
    origin: "default" | "legacy" | "user" | "api" | (string & {});
    test_phone_numbers: string[];
    revision: string;
    opened_at: string | null;
    updated_at: string | null;
    ai_owner: {
        kind: "agent" | "router" | (string & {});
        id: string;
        name: string;
        automatic: boolean;
    } | null;
};
type AiEligibilitySettings = {
    authorization_ttl_days: number;
    authorize_broadcast_replies: boolean;
    authorize_automation_replies: boolean;
    assignment_blocks_ai: boolean;
    revision: string;
};
type AiEligibilityOverview = {
    settings: AiEligibilitySettings;
    channels: AiChannelGate[];
};
type AiContactAuthorization = {
    id: string;
    channel_account_id: string;
    contact_id: string;
    contact_name: string | null;
    contact_phone: string | null;
    kind: "broadcast_reply" | "journey_reply" | "followup_reply" | "manual_resume" | (string & {});
    reason: string;
    source_id: string | null;
    authorized_at: string;
    expires_at: string;
    status: "active" | "expired" | "revoked" | (string & {});
    revoked_at: string | null;
    revoked_reason: string | null;
};
type AiInferenceOutcome = "ok" | "failed" | "unknown" | "in_progress";
type AiInferenceOrigin = "purpose" | "inherited_proposal" | "customer_default" | "fallback" | "agent_version" | "router_config" | "unrecorded";
type AiInferenceExplanation = {
    point_label: string;
    origin_explanation: string;
    cause?: string;
    consequence?: string;
    suggested_action?: string;
};
type AiInference = AiInferenceExplanation & {
    id: string;
    created_at: string;
    completed_at: string | null;
    purpose: string;
    point: string;
    provider: string;
    model: string;
    status: "started" | "completed" | "failed" | "unknown" | (string & {});
    outcome: AiInferenceOutcome | (string & {});
    measurement_status: string;
    error_code: string | null;
    http_status: number | null;
    origin: AiInferenceOrigin | (string & {});
    agent_id: string | null;
    execution_id: string | null;
    latency_ms: number | null;
    input_tokens: number | null;
    output_tokens: number | null;
    estimated_cost_usd: number | null;
    reserved_usd: number | null;
};
type AiInferenceSummary = {
    failures: (AiInferenceExplanation & {
        code: string;
        point: string;
        origin: AiInferenceOrigin | (string & {});
        calls: number;
        last_at: string;
    })[];
    points: {
        point: string;
        point_label: string;
        calls: number;
        failed: number;
        unknown: number;
        in_progress: number;
        fallback_calls: number;
        estimated_cost_usd: number | null;
        unmeasured_calls: number;
    }[];
};
type AiKnowledgeHit = AiKnowledgeChunk & {
    source_name: string;
    similarity: number | null;
    score: number;
    vector_rank: number | null;
    text_rank: number | null;
};
type AiKnowledgeSearchDiagnostics = {
    hits: AiKnowledgeHit[];
    diagnostics: {
        reason: "ok" | "below_threshold" | "not_indexed" | "inactive" | "no_candidates" | (string & {});
        explanation: string;
        threshold: number;
        best: {
            chunk_id: string;
            source_id: string;
            source_name: string;
            similarity: number;
        } | null;
        sources: {
            id: string;
            name: string;
            active: boolean;
            status: AiKnowledgeSource["status"];
            has_active_version: boolean;
            pending: boolean;
            chunk_count: number | null;
            last_error: string | null;
        }[];
    };
};
type AiCatalogItems = {
    items: {
        id: string;
        hash: string;
        updated_at: string;
        source_updated_at: string | null;
    }[];
    last_events: {
        event_key: string;
        integration: string;
        created_at: string;
        result: unknown;
    }[];
};
type AiCatalogSyncInput = AiScope & {
    id: string;
    event_key: string;
    integration?: string;
    upserts?: (AiCatalogProduct & {
        updated_at?: string;
    })[];
    removals?: {
        id: string;
        updated_at?: string;
    }[];
};
type AiCatalogSyncResult = {
    source_id: string;
    revision: string;
    active: boolean;
    status: string;
    changed: number;
    removed: number;
    unchanged: number;
    stale: number;
    missing: number;
    items: number;
    reindex_queued: boolean;
    emptied: boolean;
    reactivated: boolean;
    replayed: boolean;
};
type AiKnowledgeCitation = {
    chunk_id: string;
    source_id: string;
    source_name: string;
    version_id?: string | null;
    ordinal?: number | null;
    snippet: string;
    score: number;
    query?: string | null;
};
type AiExecutionCitations = {
    execution_id: string;
    agent_id: string;
    conversation_id: string | null;
    citations: AiKnowledgeCitation[];
    updated_at: string;
};
type AiAgentCoverage = {
    sources: {
        id: string;
        name: string | null;
        status: AiKnowledgeSource["status"] | null;
        active: boolean;
        ready: boolean;
        issue: "missing" | "inactive" | "not_indexed" | "failed" | "reindexing" | null | (string & {});
    }[];
    skills: {
        id: string;
        name: string | null;
        ready: boolean;
        issue: "missing" | "inactive" | null | (string & {});
    }[];
    embedding_ready: boolean;
    funnel: {
        stages: {
            id: string;
            label: string;
            position: number;
            allowed: boolean;
        }[];
        allowed_count: number;
        total_count: number;
        can_move: boolean;
        mute: boolean;
        unknown_allowed_ids: string[];
    };
    issues: string[];
};
type AiMemoryEntryEvent = {
    id: string;
    action: "archived" | "reactivated" | "approved" | "status_changed" | (string & {});
    from_status: string;
    to_status: string;
    entry_revision: string;
    actor_user_id: string | null;
    actor_api_key_id: string | null;
    created_at: string;
};
type AiNoticeCheck = {
    id: string;
    status: "ok" | "warning" | "error" | (string & {});
    message: string;
};
type AiNoticeEffect = {
    days: number;
    sampled: number;
    total: number;
    with_notice: {
        cases: number;
        answered: number;
        median_minutes: number | null;
    };
    without_notice: {
        cases: number;
        answered: number;
        median_minutes: number | null;
    };
    median_to_notice_minutes: number | null;
};
type AiOperatorMetrics = {
    days: number;
    agents: {
        agent_id: string;
        turns: number;
        turns_absent: number;
        turns_with_promises: number;
        turns_not_delivered: number;
        promises: number;
        owned: number;
        owned_by_agent: number;
        owned_by_operator: number;
        owned_by_human: number;
        unowned: number;
        dismissed: number;
        pending: number;
        corrections: number;
        corrections_by_operator: number;
        corrections_by_human: number;
        unowned_reasons: Record<string, number>;
        ownership_rate: number | null;
    }[];
};
type AiTurnPromise = {
    id: string;
    declaration_id: string;
    agent_id: string;
    conversation_id: string | null;
    contact_id: string | null;
    description: string;
    due_at: string | null;
    due_text: string | null;
    status: "pending" | "owned" | "unowned" | "dismissed" | (string & {});
    owner_kind: string | null;
    owner_source: string | null;
    unowned_reason: string | null;
    corrected_by_kind: string | null;
    correction_note: string | null;
    revision: number;
    created_at: string;
};
type AiCatalogModel = {
    model: string;
    label: string | null;
    context_tokens: number | null;
    max_output_tokens: number | null;
    tools: boolean | null;
    vision: boolean | null;
    pricing: {
        input_usd_per_million: number;
        output_usd_per_million: number;
        cache_read_usd_per_million: number | null;
        cache_write_usd_per_million: number | null;
        notes: ("request_fee" | "long_context" | "image_input" | "variable" | (string & {}))[];
        source?: "openrouter" | (string & {});
    } | null;
};
type AiModelCatalogSnapshot = {
    id: string;
    credential_id: string;
    provider: string;
    version: number;
    credential_revision: string;
    model_count: number;
    fetched_at: string;
    models: AiCatalogModel[];
};
type AiModelCatalogSync = Omit<AiModelCatalogSnapshot, "credential_revision" | "models">;
type AiSkillNearMiss = {
    id: string;
    skill_id: string;
    skill_name: string;
    skill_revision: string | null;
    probe: string;
    excerpt: string;
    occurrences: number;
    status: "pending" | "accepted" | "ignored" | (string & {});
    revision: string;
    agent_id: string | null;
    conversation_id: string | null;
    accepted_phrase: string | null;
    first_seen_at: string;
    last_seen_at: string;
    decided_at: string | null;
};
type AiPlatformSkillComposition = {
    slug: string;
    name: string;
    description: string;
    version: number;
    state: "available" | "overridden_by_copy" | "overridden_by_name" | (string & {});
    customer_skill_id: string | null;
    customer_skill_active: boolean | null;
};
type AiFollowupPromiseStatus = "scheduled" | "turn_enqueued" | "template_pending" | "template_dispatching" | "alerted" | "completed" | "skipped" | "failed" | "unknown" | "cancelled";
type AiFollowupPromise = {
    id: string;
    contact_id: string;
    conversation_id: string;
    agent_id: string;
    source: "agent" | "human" | "api" | (string & {});
    reason: string;
    promise: string;
    context_snapshot: string | null;
    promised_at: string;
    due_at: string;
    time_zone: string;
    outside_window: "alert" | "template" | (string & {});
    template_id: string | null;
    status: AiFollowupPromiseStatus | (string & {});
    revision: string;
    fired_at: string | null;
    fired_run_id: string | null;
    alert_id: string | null;
    outcome_reason: string | null;
    last_error: string | null;
    cancelled_at: string | null;
    cancel_reason: string | null;
    cancelled_by_kind: "user" | "api_key" | "agent" | (string & {}) | null;
    created_by_kind: "user" | "api_key" | "agent" | (string & {});
    origin_run_id: string | null;
    external_id: string | null;
    completed_at: string | null;
    created_at: string;
    updated_at: string;
};
type AiFollowupPromiseDetail = AiFollowupPromise & {
    contact: {
        id: string;
        name: string | null;
        phone: string | null;
    };
    agent: {
        id: string;
        name: string;
    } | null;
    run: {
        id: string;
        status: string;
        skip_reason: string | null;
        execution_id: string | null;
        execution_status: string | null;
    } | null;
    alert: {
        id: string;
        status: string;
    } | null;
};
type AiFollowupQueueRow = {
    kind: "enrollment" | "promise" | (string & {});
    id: string;
    contact_id: string;
    contact_name: string | null;
    contact_phone: string | null;
    conversation_id: string;
    flow_id: string | null;
    flow_name: string | null;
    agent_id: string | null;
    agent_name: string | null;
    status: string;
    node_id: string | null;
    next_fire_at: string | null;
    reason: string | null;
    updated_at: string;
    created_at: string;
    last_error: string | null;
};
type AiFollowupQueuePage = {
    data: AiFollowupQueueRow[];
    next_cursor: string | null;
};
type AiFollowupQueueFilters = {
    status?: string;
    q?: string;
    contact_id?: string;
    cursor?: string;
    limit?: number;
};
type AiCapabilitySignal = "only_failures" | "failing" | "outside_config" | "never_used" | "recently_enabled" | "test_only" | "healthy";
type AiCapabilityUsageList = {
    summary: {
        uses: number;
        failures: number;
        needs_attention: number;
    };
    items: {
        tool: string;
        label: string;
        enabled: boolean;
        signal: AiCapabilitySignal | (string & {});
        recommendation: string;
        total: number;
        failures: number;
        unknown: number;
        test: number;
        last_at: string | null;
    }[];
};
type AiCapabilityUsage = {
    agent_id: string;
    since: string;
    days: number;
    source: "published" | "draft" | (string & {});
    configured_at: string | null;
    agent: AiCapabilityUsageList;
    operator: AiCapabilityUsageList & {
        enabled: boolean;
    };
};
type AiDiagnosticStatus = "ok" | "warning" | "blocked" | "unknown";
type AiDiagnosticCheck = {
    id: string;
    title: string;
    status: AiDiagnosticStatus | (string & {});
    detail: string;
    blocking: boolean;
    action: {
        href: string;
        label: string;
    } | null;
};
type AiAgentDiagnostic = {
    agent_id: string;
    version_id: string | null;
    version_number: number | null;
    version_status: string | null;
    ready: boolean;
    checks: AiDiagnosticCheck[];
    generation_proof: {
        status: "never" | "ok" | "failed" | "unknown" | "running" | "stale" | (string & {});
        at: string | null;
        detail: string;
    };
};
type AiEvolutionSource<T> = {
    status: "ok";
    data: T;
    error: null;
} | {
    status: "error";
    data: null;
    error: string;
};
type AiSearchEvolution = {
    total: number;
    failures: number;
    empty: number;
    with_results: number;
    series: {
        day: string;
        total: number;
        empty: number;
    }[];
    empty_samples: {
        at: string;
        query: string | null;
    }[];
    by_name: Record<string, number> | null;
    sources: {
        ready: number;
        indexing: number;
        failed: number;
        inactive: number;
    } | null;
};
type AiEvolution = {
    from: string;
    to: string;
    days: 7 | 30 | 90 | (number & {});
    agent_id: string | null;
    sources: {
        learning: AiEvolutionSource<{
            memory: {
                created: number;
                created_manual: number;
                created_from_proposals: number;
                active: number;
                pending: number;
                archived: number;
            };
            proposals: {
                created: number;
                applied: number;
                rejected: number;
                pending: number;
            };
            skills: {
                updated: number;
                installed: number;
            };
            timeline: {
                at: string;
                kind: "memory" | "proposal" | "skill" | (string & {});
                title: string;
            }[];
            timeline_total: number;
        }>;
        knowledge: AiEvolutionSource<AiSearchEvolution>;
        skills: AiEvolutionSource<AiSearchEvolution>;
        routing: AiEvolutionSource<{
            total: number;
            by_outcome: Record<string, number>;
            by_intent: Record<string, number>;
            failed: number;
            no_match: number;
        }>;
        crm: AiEvolutionSource<{
            opportunities: {
                created: number;
                won: number;
                lost: number;
                open: number;
            };
            stage_moves: number;
            cases_opened: number;
            inbound_messages: number;
            executions: {
                live: number;
                completed: number;
                failed: number;
                unknown: number;
                preview: number;
            };
        }>;
    };
};
type AiStyleAdjustmentId = "sem_travessao_longo";
type AiStyleAdjustment = {
    adjustment: AiStyleAdjustmentId | (string & {});
    enabled: boolean;
    revision: string;
    updated_at: string | null;
    updated_by: string | null;
    updated_by_api_key: string | null;
};
type AiCreditPack = "20" | "50" | "100";
type AiCreditDirection = "all" | "in" | "out";
type AiCreditReplies = {
    kind: "about";
    count: number;
} | {
    kind: "few";
};
interface AiCreditOverview {
    enabled: boolean;
    state: "credit" | "empty" | "own" | (string & {});
    wallet: {
        courtesy_brl: number;
        paid_brl: number;
        reserved_brl: number;
        available_brl: number;
        balance_brl: number;
        updated_at: string;
    } | null;
    month: {
        from: string;
        spent_brl: number;
        absorbed_brl: number;
        per_day_brl: number;
        lasts_days: number | null;
        customers: {
            customer_id: string;
            name: string | null;
            spent_brl: number;
            absorbed_brl: number;
            limit_brl: number | null;
            limit_usd: number | null;
            limit_mode: "off" | "warn" | "block" | (string & {});
            alarm_pct: number | null;
        }[];
    } | null;
    estimate: {
        quality: "standard" | (string & {});
        reply_cost_brl: number;
        source: "history" | "reference" | (string & {});
        replies: AiCreditReplies | null;
        minimum_brl: number | null;
    } | null;
    packs: {
        pack: AiCreditPack | (string & {});
        amount_cents: number;
        recommended: boolean;
        replies: AiCreditReplies | null;
    }[];
    exchange: {
        usd_brl: number;
        quote_date: string;
    } | null;
    prices: {
        provider: string;
        model: string;
        kind: "text" | "embedding" | "transcription" | (string & {});
        unit: "token" | "minute" | (string & {});
        input_brl_per_million: number | null;
        cache_read_brl_per_million: number | null;
        cache_write_brl_per_million: number | null;
        output_brl_per_million: number | null;
        brl_per_minute: number | null;
        effective_from: string;
    }[];
}
type AiCreditEntriesInput = {
    month?: string;
    customer_id?: string;
    type?: AiCreditDirection;
};
interface AiCreditEntry {
    day: string;
    at: string;
    kind: "debit" | "topup" | "courtesy" | "refund" | "reversal" | (string & {});
    customer_id: string | null;
    customer_name: string | null;
    agent_id: string | null;
    agent_name: string | null;
    origin: "reply" | "test" | "followup" | "comment" | "other" | (string & {}) | null;
    unmeasured: boolean;
    amount_brl: number;
    absorbed_brl: number;
    uses: number | null;
    calls: number | null;
    reverses: "topup" | "courtesy" | "debit" | (string & {}) | null;
    depth: number | null;
}
interface AiCreditEntries {
    month: string;
    customer_id: string | null;
    type: AiCreditDirection | (string & {});
    truncated: boolean;
    entries: AiCreditEntry[];
}
type AiCreditTopupInput = {
    pack: AiCreditPack;
    cpf_cnpj?: string;
    email?: string;
};
interface AiCreditTopup {
    id: string;
    amount_cents: number;
    status: "open" | "paid" | "expired" | "refunded" | "failed" | (string & {});
    expires_at: string;
}
interface AiCreditTopupDetail extends AiCreditTopup {
    balance_brl: number | null;
}
interface AiCreditTopupPix extends AiCreditTopup {
    pix: {
        payload: string;
        encoded_image: string;
    } | null;
}
declare class AiCreditResource {
    private readonly client;
    private call;
    get(): Promise<AiCreditOverview>;
    entries(input?: AiCreditEntriesInput): Promise<AiCreditEntries>;
    listTopups(): Promise<AiCreditTopup[]>;
    createTopup(input: AiCreditTopupInput): Promise<AiCreditTopupPix>;
    getTopup(input: {
        id: string;
    }): Promise<AiCreditTopupDetail>;
    getTopupPix(input: {
        id: string;
    }): Promise<AiCreditTopupPix>;
    checkTopup(input: {
        id: string;
    }): Promise<AiCreditTopupDetail>;
}
interface AiField {
    type: string;
    optional: boolean;
}
interface AiOperation {
    group: string;
    name: string;
    method: string;
    path: string;
    shape: string;
    scope?: "agents:read" | "agents:write" | "billing:read" | "billing:write";
    description: string;
    fields: Record<string, AiField>;
}
declare const AI_OPERATIONS: readonly AiOperation[];
declare class AiAgentsResource {
    private readonly client;
    list(input: AiPage): Promise<OffsetList<AiAgent>>;
    get(input: AiScope & {
        id: string;
    }): Promise<{
        agent: AiAgent;
        versions: AiAgentVersion[];
    }>;
    create(input: AiAgentInput): Promise<AiDraftResult>;
    saveDraft(input: AiAgentInput & {
        id: string;
        expected_revision?: string;
    }): Promise<AiDraftResult>;
    publish(input: AiRevision & {
        id: string;
    } & {
        version_id: string;
    }): Promise<{
        version_id: string;
        number: number;
        channel_sync?: AiAgentChannelSync;
    }>;
    restore(input: AiScope & {
        id: string;
    } & {
        version_id: string;
        expected_draft_revision?: string;
    }): Promise<AiDraftResult>;
    duplicate(input: AiScope & {
        id: string;
    } & {
        name: string;
    }): Promise<AiDraftResult>;
    operation(input: AiRevision & {
        id: string;
    } & {
        mode: "automatic" | "assisted";
        paused: boolean;
    }): Promise<{
        revision: string;
        paused: boolean;
        mode: "automatic" | "assisted" | (string & {});
        skipped?: AiAgentSkippedChannel[];
    }>;
    archive(input: AiRevision & {
        id: string;
    } & {
        archived: boolean;
    }): Promise<{
        id: string;
        revision: string;
        archived: boolean;
    }>;
    preview(input: AiScope & {
        id: string;
    } & {
        version_id: string;
        operation_key: string;
        messages: {
            role: "user" | "assistant";
            content: string;
        }[];
    }): Promise<AiExecution>;
    capabilityUsage(input: AiScope & {
        id: string;
        days?: number;
    }): Promise<AiCapabilityUsage>;
    diagnostic(input: AiScope & {
        id: string;
    }): Promise<AiAgentDiagnostic>;
}
declare class AiCredentialsResource {
    private readonly client;
    list(input: AiScope): Promise<AiCredential[]>;
    get(input: AiScope & {
        id: string;
    }): Promise<AiCredential>;
    create(input: AiScope & {
        provider: AiEnabledProvider;
        label: string;
        key: string;
    }): Promise<AiCredential>;
    update(input: AiRevision & {
        id: string;
    } & ({
        key: string;
        label?: never;
        active?: never;
    } | {
        key?: never;
        label?: string;
        active?: boolean;
    })): Promise<AiCredential>;
    revalidate(input: AiRevision & {
        id: string;
    }): Promise<AiCredential>;
    remove(input: AiRevision & {
        id: string;
    }): Promise<void>;
}
declare class AiProvidersResource {
    private readonly client;
    get(input: AiScope): Promise<{
        providers: AiProviderInfo[];
        purposes: Record<string, string>;
        credentials: AiCredential[];
        bindings: AiBinding[];
        configurable_purposes: (AiConfigurablePurpose | (string & {}))[];
        configuration_sources: Record<"agent_turn" | "agent_operator" | "router", string>;
    }>;
    saveBinding(input: AiScope & AiBindingTarget & {
        purpose: AiConfigurablePurpose;
        fallback?: AiBindingTarget | null;
    }): Promise<AiBinding>;
    removeBinding(input: AiScope & {
        purpose: AiConfigurablePurpose;
    }): Promise<void>;
    models(input: AiScope & {
        provider: AiEnabledProvider;
        credential_id: string;
    }): Promise<AiProviderModel[]>;
    catalog(input: AiScope): Promise<AiModelCatalogSnapshot[]>;
    syncCatalog(input: AiRevision & {
        credential_id: string;
    }): Promise<AiModelCatalogSync>;
}
declare class AiExecutionsResource {
    private readonly client;
    list(input: AiPage & {
        agent_id?: string;
        status?: Known<AiExecution["status"]>;
    }): Promise<OffsetList<AiExecution>>;
    get(input: AiScope & {
        id: string;
    } & {
        agent_id: string;
    }): Promise<AiExecution>;
    decide(input: AiScope & {
        id: string;
    } & {
        agent_id: string;
        decision: "approve" | "reject";
    }): Promise<AiExecution>;
}
declare class AiKnowledgeResource {
    private readonly client;
    importSource(input: AiKnowledgeImport): Promise<AiKnowledgeSource>;
    conversations(input: AiScope): Promise<AiKnowledgeConversation[]>;
    conversationPermission(input: AiScope & {
        id: string;
        expected_revision: string;
        allowed: boolean;
    }): Promise<{
        conversation_id: string;
        allowed: boolean;
        revision: string;
    }>;
    conversationPreview(input: AiScope & {
        id: string;
    }): Promise<AiKnowledgePreview>;
    list(input: AiScope): Promise<AiKnowledgeSource[]>;
    get(input: AiScope & {
        id: string;
    }): Promise<{
        source: AiKnowledgeSource;
        text: string | null;
        file_name: string | null;
        versions: AiRecord[];
        usages: AiRecord[];
    }>;
    create(input: AiScope & {
        name: string;
        kind: AiSourceKind;
        text: string;
    }): Promise<AiKnowledgeSource>;
    update(input: AiRevision & {
        id: string;
    } & {
        name?: string;
        active?: boolean;
        text?: string;
    }): Promise<AiKnowledgeSource>;
    remove(input: AiRevision & {
        id: string;
    }): Promise<void>;
    reindex(input: AiRevision & {
        id: string;
    }): Promise<AiKnowledgeSource>;
    chunks(input: AiScope & {
        id: string;
    }): Promise<AiKnowledgeChunk[]>;
    search(input: AiScope & {
        source_ids: string[];
        query: string;
        top_k?: number;
        threshold?: number;
    }): Promise<AiKnowledgeHit[]>;
    searchDiagnostics(input: AiScope & {
        source_ids: string[];
        query: string;
        top_k?: number;
        threshold?: number;
    }): Promise<AiKnowledgeSearchDiagnostics>;
    catalogItems(input: AiScope & {
        id: string;
    }): Promise<AiCatalogItems>;
    syncCatalog(input: AiCatalogSyncInput): Promise<AiCatalogSyncResult>;
    citations(input: AiScope & ({
        execution_id: string;
        conversation_id?: never;
    } | {
        conversation_id: string;
        execution_id?: never;
    })): Promise<AiExecutionCitations[]>;
    coverage(input: AiScope & {
        knowledge_source_ids?: string[];
        skill_ids?: string[];
        allowed_stage_ids?: string[];
        tool_ids?: (AiToolId | (string & {}))[];
    }): Promise<AiAgentCoverage>;
    upload(input: AiScope & {
        name: string;
        file: Blob;
        file_name: string;
        onUploadPrepared?: AiUploadReceiptCallback;
    }): Promise<AiKnowledgeSource>;
}
declare class AiMemoryResource {
    private readonly client;
    checkpoints(input: AiScope & {
        agent_id?: string;
        conversation_id?: string;
    }): Promise<AiConversationCheckpoint[]>;
    get(input: AiScope): Promise<AiMemory>;
    publish(input: AiRevision & {
        content: string;
    }): Promise<AiMemory>;
    setEnabled(input: AiRevision & {
        enabled: boolean;
    }): Promise<AiMemory>;
    versions(input: AiScope): Promise<{
        id: string;
        revision: string;
        content: string;
        created_at: string;
    }[]>;
    entries(input: AiScope & {
        status?: "active" | "pending" | "archived";
        contact_id?: string;
    }): Promise<AiMemoryEntry[]>;
    createEntry(input: AiScope & {
        title: string;
        body: string;
        contact_id?: string;
    }): Promise<AiMemoryEntry>;
    updateEntry(input: AiRevision & {
        id: string;
    } & {
        title: string;
        body: string;
    }): Promise<AiMemoryEntry>;
    archiveEntry(input: AiRevision & {
        id: string;
    }): Promise<AiMemoryEntry>;
    approveEntry(input: AiRevision & {
        id: string;
    }): Promise<AiMemoryEntry>;
    reactivateEntry(input: AiRevision & {
        id: string;
    }): Promise<AiMemoryEntry>;
    entryEvents(input: AiScope & {
        id: string;
    }): Promise<AiMemoryEntryEvent[]>;
}
declare class AiSkillsResource {
    private readonly client;
    catalog(input: AiScope): Promise<AiPlatformSkill[]>;
    install(input: AiScope & {
        slug: string;
        version_id: string;
    }): Promise<AiSkill>;
    list(input: AiScope): Promise<AiSkill[]>;
    get(input: AiScope & {
        id: string;
    }): Promise<{
        skill: AiSkill;
        versions: AiSkillVersion[];
        usages: AiRecord[];
    }>;
    create(input: AiScope & AiSkillInput): Promise<AiSkill>;
    update(input: AiRevision & {
        id: string;
    } & AiSkillInput): Promise<AiSkill>;
    remove(input: AiRevision & {
        id: string;
    }): Promise<void>;
    versions(input: AiScope & {
        id: string;
    }): Promise<AiSkillVersion[]>;
    reference(input: AiScope & {
        id: string;
    } & {
        version_id: string;
        path: string;
    }): Promise<{
        content: string;
    }>;
    importZip(input: AiScope & {
        id?: string;
        expected_revision?: string;
        file: Blob;
        file_name: string;
        onUploadPrepared?: AiUploadReceiptCallback;
    }): Promise<AiSkill>;
    nearMisses(input: AiScope & {
        status?: Known<AiSkillNearMiss["status"]>;
        skill_id?: string;
    }): Promise<AiSkillNearMiss[]>;
    decideNearMiss(input: AiRevision & {
        id: string;
    } & ({
        decision: "accept";
        phrase: string;
        skill_revision: string;
    } | {
        decision: "ignore";
        phrase?: never;
        skill_revision?: never;
    })): Promise<{
        near_miss: AiSkillNearMiss;
        skill: AiSkill | null;
    }>;
    composition(input: AiScope): Promise<AiPlatformSkillComposition[]>;
}
declare class AiFollowupFlowsResource {
    private readonly client;
    list(input: AiScope): Promise<AiFlow[]>;
    get(input: AiScope & {
        id: string;
    }): Promise<AiFlow>;
    create(input: AiFlowInput): Promise<AiFlow>;
    update(input: AiFlowInput & {
        id: string;
        expected_revision: string;
    }): Promise<AiFlow>;
    control(input: AiRevision & {
        id: string;
    } & {
        status: "active" | "paused" | "archived";
    }): Promise<AiFlow>;
    publish(input: AiRevision & {
        id: string;
    }): Promise<AiFlow>;
    versions(input: AiScope & {
        id: string;
    }): Promise<AiFlowVersion[]>;
    rollback(input: AiRevision & {
        id: string;
    } & {
        version_id: string;
    }): Promise<AiFlow>;
    models(input?: Record<string, never>): Promise<AiRecord[]>;
    installModel(input: AiScope & {
        model_id: string;
        name?: string;
        stage_id?: string;
    }): Promise<AiFlow>;
}
declare class AiFollowupsResource {
    private readonly client;
    list(input: AiScope & {
        flow_id?: string;
        contact_id?: string;
        status?: string;
        limit?: number;
    }): Promise<AiEnrollment[]>;
    get(input: AiScope & {
        id: string;
    }): Promise<{
        enrollment: AiEnrollment;
        events: AiFollowupEvent[];
        effects: AiFollowupEffect[];
    }>;
    enroll(input: AiScope & {
        flow_id: string;
        contact_id: string;
        conversation_id: string;
        operation_key: string;
        agent_id?: string;
        appointment_id?: string;
    }): Promise<AiEnrollment>;
    control(input: AiRevision & {
        id: string;
    } & {
        action: "pause" | "resume" | "postpone" | "skip" | "cancel";
        due_at?: string;
        branch_id?: string;
        note?: string;
    }): Promise<AiEnrollment>;
    decideEffect(input: AiScope & {
        id: string;
    } & {
        approve: boolean;
    }): Promise<AiRecord>;
    resolveEffect(input: AiScope & {
        id: string;
    } & {
        outcome: "sent" | "rejected" | "cancelled";
        note: string;
        wamid?: string;
    }): Promise<{
        resolved: true;
    }>;
    queue(input: AiScope & AiFollowupQueueFilters & {
        kind?: "enrollment" | "promise";
        flow_id?: string;
    }): Promise<AiFollowupQueuePage>;
    promises(input: AiScope & AiFollowupQueueFilters): Promise<AiFollowupQueuePage>;
    schedulePromise(input: AiScope & {
        contact_id: string;
        conversation_id: string;
        agent_id: string;
        operation_key: string;
        reason: string;
        promise: string;
        context_snapshot?: string;
        promised_at: string;
        outside_window?: "alert" | "template";
        template_id?: string;
        template_variables?: Record<string, string>;
    }): Promise<AiFollowupPromise>;
    getPromise(input: AiScope & {
        id: string;
    }): Promise<AiFollowupPromiseDetail>;
    cancelPromise(input: AiScope & {
        id: string;
        reason?: string;
    }): Promise<AiFollowupPromise>;
    resolvePromise(input: AiScope & {
        id: string;
        outcome: "sent" | "rejected";
        note: string;
        wamid?: string;
    }): Promise<{
        ok: boolean;
        status?: string;
        code?: string;
    }>;
}
declare class AiRoutersResource {
    private readonly client;
    list(input: AiScope): Promise<AiRouter[]>;
    get(input: AiScope & {
        id: string;
    }): Promise<AiRouter>;
    create(input: AiScope & {
        config: AiRouterConfig;
    }): Promise<AiRouter>;
    update(input: AiRevision & {
        id: string;
    } & {
        config: AiRouterConfig;
    }): Promise<AiRouter>;
    archive(input: AiRevision & {
        id: string;
    }): Promise<{
        archived: true;
    }>;
    operation(input: AiRevision & {
        id: string;
    } & {
        active: boolean;
        replace_current?: boolean;
        expected_owner_agent_id?: string | null;
    }): Promise<AiRouter>;
    test(input: AiScope & {
        id: string;
    } & {
        text: string;
        request_key: string;
        sticky_agent_id?: string | null;
        sticky_intent?: string | null;
        last_sent_message?: string | null;
    }): Promise<AiRouterTest>;
    activateMember(input: AiScope & {
        id: string;
        agent_id: string;
        mode: "automatic" | "assisted";
        expected_agent_revision: string;
    }): Promise<AiRecord>;
}
declare class AiCasesResource {
    private readonly client;
    reply(input: AiCaseReplyInput): Promise<AiCaseReply>;
    consult(input: AiScope & {
        id: string;
        operation_key: string;
        question: string;
    }): Promise<AiCaseChat>;
    chatHistory(input: AiPage & {
        id: string;
    }): Promise<OffsetList<AiCaseChat>>;
    list(input: AiPage & {
        status?: Known<AiCase["status"]>;
        kind?: AiCaseKind;
        source?: AiCaseSource;
    }): Promise<OffsetList<AiCase>>;
    events(input: AiPage & {
        id: string;
    }): Promise<OffsetList<AiCaseEvent>>;
    get(input: AiScope & {
        id: string;
    }): Promise<AiCase>;
    messages(input: AiPage & {
        id: string;
    }): Promise<OffsetList<{
        id: string;
        author_user_id: string | null;
        author_agent_id: string | null;
        body: string;
        created_at: string;
    }>>;
    update(input: AiScope & {
        id: string;
    } & {
        expected_revision: number;
        status?: Known<AiCase["status"]>;
        assigned_user_id?: string | null;
        message?: string;
        resume_agent?: boolean;
    }): Promise<AiCase>;
}
declare class AiAlertsResource {
    private readonly client;
    list(input: AiPage & {
        status?: Known<AiAlert["status"]>;
        kind?: string;
        severity?: Known<AiAlert["severity"]>;
    }): Promise<OffsetList<AiAlertListItem>>;
    resolveBulk(input: AiScope & {
        created_before: string;
        filters?: AiAlertBulkFilters;
    }): Promise<{
        resolved_count: number;
        remaining: number;
    }>;
    update(input: AiScope & {
        id: string;
    } & {
        expected_revision: number;
        status: Known<AiAlert["status"]>;
    }): Promise<AiAlert>;
}
declare class AiNoticesResource {
    private readonly client;
    get(input: AiScope): Promise<AiNoticeSettings>;
    update(input: AiScope & Omit<AiNoticeSettings, "revision" | "consent_confirmed_at" | "updated_at"> & {
        consent_confirmed: boolean;
        expected_revision: number;
    }): Promise<AiNoticeSettings>;
    options(input: AiScope): Promise<AiRecord>;
    jobs(input: AiPage): Promise<OffsetList<AiNoticeJob>>;
    test(input: AiScope & {
        operation_key: string;
        confirm_send: true;
    }): Promise<{
        id: string;
    }>;
    retry(input: AiScope & {
        id: string;
    }): Promise<{
        queued: true;
    }>;
    diagnostics(input: AiScope): Promise<AiNoticeCheck[]>;
    effect(input: AiScope & {
        days?: number;
    }): Promise<AiNoticeEffect>;
}
declare class AiProposalsResource {
    private readonly client;
    list(input: AiPage & {
        agent_id?: string;
        status?: Known<AiProposal["status"]>;
    }): Promise<OffsetList<AiProposal>>;
    decide(input: AiScope & {
        id: string;
    } & {
        expected_revision: number;
        decision: "apply" | "reject";
        reason?: string;
    }): Promise<AiProposal>;
    analyze(input: AiScope & {
        agent_id: string;
        limit?: number;
    }): Promise<AiRecord>;
    settings(input: AiScope): Promise<{
        enabled: boolean;
        revision: number;
    }>;
    saveSettings(input: AiScope & {
        enabled: boolean;
        expected_revision: number;
    }): Promise<{
        enabled: boolean;
        revision: number;
    }>;
}
declare class AiUsageResource {
    private readonly client;
    get(input: AiScope & {
        from?: string;
        to?: string;
        agent_id?: string;
        purpose?: AiPurpose;
    }): Promise<AiRecord>;
    budget(input: AiScope): Promise<AiBudget>;
    saveBudget(input: AiBudgetInput): Promise<Omit<AiBudget, "spent_brl" | "reserved_brl">>;
    rates(input: AiScope): Promise<AiRate[]>;
    saveRate(input: AiRateInput): Promise<AiRate>;
    reprice(input: AiScope & {
        provider: AiEnabledProvider;
        model: string;
        expected_revision: number;
        confirm: true;
    }): Promise<{
        updated: number;
    }>;
}
declare class AiUploadsResource {
    private readonly client;
    prepare(input: AiArtifactUploadInput): Promise<AiPreparedUpload>;
    complete(input: AiScope & {
        id: string;
    }): Promise<AiKnowledgeSource | AiSkill | AiAgentFile>;
}
declare class AiCommercialProposalsResource {
    private readonly client;
    list(input: AiPage & {
        status?: Known<AiCommercialProposal["status"] | "decided">;
        opportunity_id?: string;
    }): Promise<OffsetList<AiCommercialProposal>>;
    request(input: AiScope & {
        opportunity_id: string;
        request_key: string;
    }): Promise<AiCommercialRequest>;
    decide(input: AiScope & {
        id: string;
        decision: "approve" | "dismiss";
        seq: number;
        note?: string;
        apply_effect?: boolean;
    }): Promise<AiCommercialDecision>;
    jobs(input: AiScope): Promise<AiCommercialJob[]>;
    settings(input: AiScope): Promise<AiCommercialSettings>;
    saveSettings(input: AiScope & {
        enabled: boolean;
        expected_revision: number;
    }): Promise<AiCommercialSettings & {
        updated_at: string;
    }>;
}
declare class AiEligibilityResource {
    private readonly client;
    get(input: AiScope): Promise<AiEligibilityOverview>;
    saveSettings(input: AiRevision & {
        authorization_ttl_days: number;
        authorize_broadcast_replies: boolean;
        authorize_automation_replies: boolean;
        assignment_blocks_ai?: boolean;
    }): Promise<AiEligibilitySettings>;
    channel(input: AiScope & {
        id: string;
    }): Promise<AiChannelGate>;
    saveChannel(input: AiRevision & {
        id: string;
        mode: AiGateMode;
        test_phone_numbers: string[];
        confirm_open_to_all?: boolean;
    }): Promise<AiChannelGate>;
    authorizations(input: AiScope & {
        channel_account_id?: string;
        status?: "active" | "all";
        limit?: number;
    }): Promise<AiContactAuthorization[]>;
    revokeAuthorization(input: AiScope & {
        id: string;
    }): Promise<void>;
}
declare class AiInferencesResource {
    private readonly client;
    list(input: AiPage & {
        from?: string;
        to?: string;
        purpose?: AiPurpose;
        point?: string;
        outcome?: AiInferenceOutcome;
        agent_id?: string;
    }): Promise<{
        data: AiInference[];
        meta: OffsetMeta & {
            summary: AiInferenceSummary;
        };
    }>;
}
declare class AiOperatorResource {
    private readonly client;
    metrics(input: AiScope & {
        agent_id?: string;
        days?: number;
    }): Promise<AiOperatorMetrics>;
    promises(input: AiScope & {
        agent_id?: string;
        status?: Known<AiTurnPromise["status"]>;
        limit?: number;
    }): Promise<AiTurnPromise[]>;
}
declare class AiEvolutionResource {
    private readonly client;
    get(input: AiScope & {
        days?: 7 | 30 | 90;
        agent_id?: string;
    }): Promise<AiEvolution>;
}
declare class AiStyleAdjustmentsResource {
    private readonly client;
    list(input: AiScope): Promise<{
        adjustments: AiStyleAdjustment[];
    }>;
    save(input: AiRevision & {
        adjustment: AiStyleAdjustmentId;
        enabled: boolean;
    }): Promise<AiStyleAdjustment>;
}
declare class AiFilesResource {
    private readonly client;
    list(input: AiScope | (AiScope & AiAgentFileLookupQuery)): Promise<AiAgentFile[]>;
    get(input: AiScope & {
        id: string;
    }): Promise<AiAgentFileDetail>;
    update(input: AiRevision & {
        id: string;
    } & AiAgentFilePatch): Promise<AiAgentFile>;
    remove(input: AiRevision & {
        id: string;
    }): Promise<void>;
    upload(input: AiScope & {
        file: Blob;
        file_name: string;
        name: string;
        description: string;
        caption?: string | null;
        lookup?: boolean;
        onUploadPrepared?: AiUploadReceiptCallback;
    }): Promise<AiAgentFile>;
}
declare class AiVoiceResource {
    private readonly client;
    get(input: AiScope): Promise<AiVoiceSettings | null>;
    saveKey(input: AiScope & {
        key: string;
    }): Promise<AiVoiceSettings>;
    setModel(input: AiScope & {
        model: AiVoiceModel;
    }): Promise<AiVoiceSettings>;
    revalidate(input: AiScope): Promise<AiVoiceSettings>;
    remove(input: AiScope): Promise<void>;
    voices(input: AiScope): Promise<AiVoice[]>;
}
declare class Ai {
    private readonly client;
    readonly credit: AiCreditResource;
    readonly uploads: AiUploadsResource;
    readonly voice: AiVoiceResource;
    readonly files: AiFilesResource;
    readonly agents: AiAgentsResource;
    readonly credentials: AiCredentialsResource;
    readonly providers: AiProvidersResource;
    readonly executions: AiExecutionsResource;
    readonly knowledge: AiKnowledgeResource;
    readonly memory: AiMemoryResource;
    readonly skills: AiSkillsResource;
    readonly followupFlows: AiFollowupFlowsResource;
    readonly followups: AiFollowupsResource;
    readonly routers: AiRoutersResource;
    readonly cases: AiCasesResource;
    readonly alerts: AiAlertsResource;
    readonly notices: AiNoticesResource;
    readonly proposals: AiProposalsResource;
    readonly usage: AiUsageResource;
    readonly commercialProposals: AiCommercialProposalsResource;
    readonly eligibility: AiEligibilityResource;
    readonly inferences: AiInferencesResource;
    readonly operator: AiOperatorResource;
    readonly evolution: AiEvolutionResource;
    readonly styleAdjustments: AiStyleAdjustmentsResource;
    invoke(group: string, name: string, input: Record<string, unknown>): Promise<unknown>;
}
type AiResourceName = {
    [K in keyof Ai]: Ai[K] extends (...args: never) => unknown ? never : K;
}[keyof Ai];
type AiMethodName<G extends AiResourceName> = {
    [K in keyof Ai[G]]: Ai[G][K] extends (...args: never) => unknown ? K : never;
}[keyof Ai[G]];
type AiInput<G extends AiResourceName, M extends AiMethodName<G>> = Ai[G][M & keyof Ai[G]] extends (input: infer I) => unknown ? I : never;
type AiOutput<G extends AiResourceName, M extends AiMethodName<G>> = Ai[G][M & keyof Ai[G]] extends (...args: never) => Promise<infer O> ? O : never;
type AppointmentStatus = "pending" | "confirmed" | "cancelled" | "completed" | "no_show";
interface AppointmentFields<V extends string = never> {
    title?: string;
    scheduled_at: string;
    ends_at?: string;
    time_zone?: string;
    note?: string | null;
    service_id?: string | null;
    owner_user_id?: string | null;
    status?: AppointmentStatus | V;
    conversation_id?: string | null;
    opportunity_id?: string | null;
    demand_id?: string | null;
    cancellation_reason?: string | null;
    location?: string | null;
    meeting_requested?: boolean;
}
type CreateAppointment = AppointmentFields & {
    contact_id: string;
};
type UpdateAppointment = Partial<AppointmentFields> & {
    expected_revision?: number;
};
interface Appointment extends Required<AppointmentFields<string & {}>> {
    id: string;
    account_id: string;
    customer_id: string;
    contact_id: string;
    revision: number;
    meeting_url: string | null;
    google_sync_error: string | null;
    google_conflict: Record<string, unknown> | null;
    google_event_id: string | null;
    google_selection_id: string | null;
    google_synced_revision: number | null;
    buffer_before_minutes: number;
    buffer_after_minutes: number;
    created_at: string;
    updated_at: string;
}
interface AppointmentQuery extends OffsetParams {
    customer_id?: string;
    contact_id?: string;
    owner_user_id?: string | "unassigned";
    service_id?: string;
    status?: AppointmentStatus;
    date?: string;
    from?: string;
    to?: string;
}
interface AppointmentServiceInput {
    customer_id: string;
    name: string;
    description?: string | null;
    duration_minutes: number;
    slot_minutes: number;
    buffer_before_minutes: number;
    buffer_after_minutes: number;
    minimum_notice_minutes: number;
    booking_horizon_days: number;
    active: boolean;
}
interface AppointmentScheduleInput {
    customer_id: string;
    owner_user_id: string;
    time_zone: string;
    windows: Array<{
        dow: number;
        start: string;
        end: string;
    }>;
}
interface AppointmentExceptionInput<V extends string = never> {
    customer_id: string;
    owner_user_id: string;
    local_date: string;
    start_minute: number;
    end_minute: number;
    kind: "available" | "busy" | V;
    reason?: string | null;
}
type AgendaRecord<T> = T & {
    id: string;
    account_id: string;
    revision: number;
};
declare class AgendaConfiguration<T, R = T> {
    protected readonly client: BotoZap;
    private readonly kind;
    list(params: {
        customer_id: string;
        page?: number;
    }): Promise<OffsetList<AgendaRecord<R>>>;
    create(input: T): Promise<AgendaRecord<R>>;
    update(id: string, input: Partial<T> & {
        expected_revision: number;
    }): Promise<AgendaRecord<R>>;
}
declare class AgendaExceptions extends AgendaConfiguration<AppointmentExceptionInput, AppointmentExceptionInput<string & {}>> {
    delete(id: string, expectedRevision: number): Promise<void>;
}
interface AvailabilityQuery {
    customer_id: string;
    owner_user_id: string;
    service_id: string;
    from: string;
    to: string;
    exclude_id?: string;
}
interface AppointmentAvailability {
    time_zone: string;
    slots: Array<{
        starts_at: string;
        ends_at: string;
    }>;
    schedule_published: boolean;
}
interface AppointmentHistory {
    id: string;
    appointment_id: string;
    event_type: string;
    created_at: string;
    [key: string]: unknown;
}
declare class Appointments {
    private readonly client;
    readonly services: AgendaConfiguration<AppointmentServiceInput>;
    readonly schedules: AgendaConfiguration<AppointmentScheduleInput>;
    readonly exceptions: AgendaExceptions;
    list(params?: AppointmentQuery): Promise<OffsetList<Appointment>>;
    get(id: string): Promise<Appointment>;
    create(input: CreateAppointment, options?: {
        idempotencyKey?: string;
    }): Promise<Appointment>;
    update(id: string, input: UpdateAppointment): Promise<Appointment>;
    delete(id: string): Promise<void>;
    history(id: string, params?: {
        page?: number;
    }): Promise<OffsetList<AppointmentHistory>>;
    availability(params: AvailabilityQuery): Promise<AppointmentAvailability>;
}
interface CalendarConnection {
    id: string;
    owner_user_id: string;
    label: string;
    status: string;
    last_error: string | null;
    last_synced_at: string | null;
    created_at: string;
}
interface CalendarSelection {
    id: string;
    connection_id: string;
    external_calendar_id: string;
    summary: string;
    time_zone: string;
    access_role: string;
    destination: boolean;
    include_busy: boolean;
    conference_supported: boolean;
    synced_at: string | null;
    revision: number;
}
interface CalendarJob {
    id: string;
    connection_id: string;
    selection_id: string | null;
    appointment_id: string | null;
    kind: string;
    status: string;
    attempts: number;
    last_error: string | null;
    available_at: string;
    updated_at: string;
}
declare class Calendar {
    private readonly client;
    connections(params?: OffsetParams): Promise<OffsetList<CalendarConnection>>;
    disconnect(id: string): Promise<void>;
    calendars(connectionId: string): Promise<CalendarSelection[]>;
    refresh(connectionId: string): Promise<CalendarSelection[]>;
    select(id: string, input: {
        destination: boolean;
        include_busy: boolean;
        expected_revision: number;
    }): Promise<{
        updated: true;
    }>;
    jobs(params?: OffsetParams & {
        connection_id?: string;
    }): Promise<OffsetList<CalendarJob>>;
    retryJob(id: string): Promise<{
        queued: true;
    }>;
    resolveConflict(appointmentId: string, input: {
        expected_revision: number;
        choice: "local" | "remote";
    }): Promise<Appointment>;
}
type StageColor = "zinc" | "green" | "amber" | "pink";
interface ContactStage {
    id: string;
    key: string | null;
    label: string;
    color: StageColor | (string & {});
    position: number;
    on_reply_stage_id: string | null;
}
interface ContactField {
    id: string;
    key: string;
    label: string;
    type: "text" | "number" | "boolean" | "date" | (string & {});
    position: number;
    created_at: string;
}
declare class ContactStages {
    private readonly client;
    list(params?: {
        customer_id?: string;
    }): Promise<ContactStage[]>;
    create(input: {
        customer_id?: string;
        label: string;
        color: StageColor;
    }): Promise<ContactStage>;
    update(id: string, input: {
        customer_id?: string;
        label?: string;
        color?: StageColor;
        position?: number;
        on_reply_stage_id?: string | null;
    }): Promise<ContactStage>;
    delete(id: string, params?: {
        customer_id?: string;
    }): Promise<void>;
    reorder(input: {
        customer_id?: string;
        stage_ids: string[];
    }): Promise<ContactStage[]>;
}
declare class ContactFields {
    private readonly client;
    list(): Promise<ContactField[]>;
    create(input: {
        label: string;
        type?: ContactField["type"];
        key?: string;
    }): Promise<ContactField>;
    update(id: string, input: {
        label?: string;
        position?: number;
    }): Promise<ContactField>;
    delete(id: string): Promise<void>;
}
interface JourneyStep {
    template_id: string;
    delay_minutes: number;
    variable_map?: Record<string, string>;
}
interface JourneyConfig<V extends string = never> {
    customer_id: string;
    name: string;
    status?: "active" | "paused" | V;
    target_kind?: "contact" | "opportunity" | "demand" | V;
    trigger_kind?: "contact_date" | "stage_entered" | "appointment" | "demand_status" | "manual" | V;
    date_field_key?: string | null;
    stage_id?: string | null;
    demand_status?: "open" | "in_progress" | "waiting_customer" | V | null;
    appointment_service_id?: string | null;
    offset_days?: number;
    offset_hours?: number;
    yearly?: boolean;
    stop_on_reply?: boolean;
    stop_on_exit?: boolean;
    send_start_hour?: number;
    send_end_hour?: number;
    steps: JourneyStep[];
}
interface Journey extends Required<Omit<JourneyConfig<string & {}>, "steps" | "appointment_service_id">> {
    appointment_service_id?: string | null;
    id: string;
    version: number;
    archived_at: string | null;
    pause_reason: string | null;
    environment: "live" | "sandbox" | (string & {});
    catalog_key?: string | null;
    created_at?: string;
    steps?: JourneyStep[];
}
interface JourneyRun {
    id: string;
    contact_id: string;
    occurrence_key: string;
    status: string;
    stop_reason: string | null;
    opportunity_id: string | null;
    demand_id: string | null;
    finished_at: string | null;
    created_at: string;
    steps?: Array<{
        id: string;
        position: number;
        due_at: string;
        status: string;
        error: string | null;
        skip_reason: string | null;
        external_id: string | null;
        message_id: string | null;
        delivered_at: string | null;
        read_at: string | null;
        snapshot: unknown;
    }>;
    [key: string]: unknown;
}
interface JourneyEnrollment {
    contact_id: string;
    occurrence_key: string;
    due_at?: string;
    opportunity_id?: string | null;
    demand_id?: string | null;
    appointment_id?: string | null;
}
interface JourneyQuery extends Pick<CursorParams, "limit" | "after"> {
    customer_id?: string;
}
type JourneyCatalogSegment = "geral" | "salao" | "clinica" | "loja" | "oficina" | "servicos" | (string & {});
type JourneyCatalogTrigger = {
    kind: "contact_date";
    dateFieldKey: string;
    dateFieldLabel: string;
    offsetDays: number;
    yearly: boolean;
} | {
    kind: "stage_entered";
    stageKey: string;
    waitDays: number;
} | {
    kind: "appointment";
    offsetHours: number;
};
interface JourneyCatalogItem {
    key: string;
    name: string;
    description: string;
    segments: JourneyCatalogSegment[];
    trigger: JourneyCatalogTrigger;
    category: "UTILITY" | "MARKETING" | (string & {});
    template_name: string;
    template_language: string;
    body: string;
    variable_map: Record<string, string>;
    examples: Record<string, string>;
}
interface EnableJourneyModelParams {
    customer_id: string;
    waba_connection_id?: string;
    phone_number_id?: string;
}
interface JourneyModelEnableResult {
    journey_id: string;
    created: boolean;
    template_submitted: boolean;
    resubmitted: boolean;
    active: boolean;
}
declare class Journeys {
    private readonly client;
    list(params?: JourneyQuery): Promise<CursorList<Journey>>;
    catalog(): Promise<JourneyCatalogItem[]>;
    enableModel(key: string, params: EnableJourneyModelParams): Promise<JourneyModelEnableResult>;
    get(id: string, params?: {
        customer_id?: string;
    }): Promise<Journey>;
    create(input: JourneyConfig): Promise<Journey>;
    update(id: string, input: JourneyConfig & {
        version: number;
    }): Promise<Journey>;
    delete(id: string, version: number): Promise<Journey>;
    control(id: string, input: {
        action: "pause" | "resume" | "archive";
        version: number;
    }): Promise<Journey>;
    runs(id: string, params?: JourneyQuery): Promise<CursorList<JourneyRun>>;
    enroll(id: string, input: JourneyEnrollment): Promise<{
        id: string;
    }>;
    getRun(id: string): Promise<JourneyRun>;
    controlRun(id: string, input: {
        action: "stop";
    } | {
        action: "acknowledge";
        note: string;
    }): Promise<JourneyRun>;
}
type SavedReplyMessage = {
    type: "text";
    text: string;
} | {
    type: "file";
    file_id: string;
    caption?: string | null;
};
interface SavedReply {
    id: string;
    customer_id: string | null;
    owner_user_id: null;
    title: string;
    body: string;
    messages: SavedReplyMessage[] | null;
    shortcut: string | null;
    created_at: string;
    updated_at: string;
}
interface SavedReplyInput {
    title: string;
    body?: string;
    messages?: SavedReplyMessage[];
    shortcut?: string | null;
    customer_id?: string | null;
}
interface SavedReplyQuery extends OffsetParams {
    query?: string;
    customer_id?: string | "account";
    include_account?: boolean;
}
declare class SavedReplies {
    private readonly client;
    list(params?: SavedReplyQuery): Promise<OffsetList<SavedReply>>;
    get(id: string): Promise<SavedReply>;
    create(input: SavedReplyInput): Promise<SavedReply>;
    update(id: string, input: Partial<SavedReplyInput> & {
        expected_updated_at: string;
    }): Promise<SavedReply>;
    delete(id: string, input: {
        expected_updated_at: string;
    }): Promise<void>;
}
interface ConversationNote {
    id: string;
    conversation_id: string;
    author_user_id: string | null;
    author_api_key_id: string | null;
    author_agent_id?: string | null;
    body: string;
    version: number;
    created_at: string;
    updated_at: string;
    deleted_at: string | null;
}
interface ConversationReminder {
    id: string;
    conversation_id: string;
    assigned_user_id: string | null;
    body: string;
    due_at: string;
    status: "pending" | "done" | "cancelled" | (string & {});
    completed_at: string | null;
    version: number;
    created_at: string;
    updated_at: string;
}
interface InboxState {
    id: string;
    archived_at: string | null;
    snoozed_until: string | null;
    operator_version: number;
}
interface InboxTools {
    state: InboxState;
    notes: ConversationNote[];
    reminders: ConversationReminder[];
    page: number;
    per_page: number;
    notes_total: number;
    reminders_total: number;
}
type InboxMutation = {
    operation: "archive" | "unarchive" | "unsnooze";
    expected_version: number;
} | {
    operation: "snooze";
    expected_version: number;
    until: string;
} | {
    operation: "note_create";
    body: string;
} | {
    operation: "note_update";
    id: string;
    body: string;
    expected_version: number;
} | {
    operation: "note_delete";
    id: string;
    expected_version: number;
} | {
    operation: "reminder_create";
    body: string;
    due_at: string;
    assigned_user_id?: string | null;
} | {
    operation: "reminder_update";
    id: string;
    expected_version: number;
    body?: string;
    due_at?: string;
    assigned_user_id?: string | null;
    status?: "pending" | "done" | "cancelled";
};
type InboxMutationResult = Omit<InboxState, "id"> | ConversationNote | ConversationReminder;
declare class Inbox {
    private readonly client;
    get(conversationId: string, params?: OffsetParams): Promise<InboxTools>;
    mutate(conversationId: string, input: InboxMutation): Promise<InboxMutationResult>;
}
type CrmMetadata = Record<string, string | number | boolean | null>;
interface CrmFields {
    title: string;
    owner_user_id?: string | null;
    next_step?: string | null;
    next_step_at?: string | null;
    notes?: string | null;
    metadata?: CrmMetadata;
}
interface OpportunityFields<V extends string = never> extends CrmFields {
    stage_id?: string | null;
    status?: "open" | "won" | "lost" | V;
    value_cents?: number;
    currency?: string;
    outcome_reason?: string | null;
}
interface DemandFields<V extends string = never> extends CrmFields {
    opportunity_id?: string | null;
    status?: "open" | "in_progress" | "waiting_customer" | "resolved" | "closed" | V;
    due_at?: string | null;
    outcome?: "resolved" | "converted" | "not_applicable" | "customer_cancelled" | "lost" | "no_response" | V | null;
}
type CreateOpportunity = OpportunityFields & {
    customer_id: string;
    contact_id: string;
};
type CreateDemand = DemandFields & {
    customer_id: string;
    contact_id: string;
};
type CrmRecord<F> = Required<F> & {
    id: string;
    account_id: string;
    customer_id: string;
    contact_id: string;
    version: number;
    closed_at: string | null;
    created_at: string;
    updated_at: string;
    last_activity_at: string;
};
type Opportunity = CrmRecord<OpportunityFields<string & {}>> & {
    stage_entered_at: string;
};
type Demand = CrmRecord<DemandFields<string & {}>>;
interface CrmQuery extends OffsetParams {
    customer_id: string;
    contact_id?: string;
    owner_user_id?: string | "unassigned";
    stage_id?: string | "none";
    status?: string;
    q?: string;
}
interface CrmActivity {
    id: string;
    event_type: string;
    actor_user_id: string | null;
    before_data: Record<string, unknown> | null;
    after_data: Record<string, unknown>;
    created_at: string;
}
interface CrmConversation {
    conversation_id: string;
    [key: string]: unknown;
}
type CrmImportRow<F extends CrmFields> = F & ({
    phone: string;
    contact_id?: never;
} | {
    contact_id: string;
    phone?: never;
});
interface CrmImport<F extends CrmFields> {
    customer_id: string;
    key_field?: string;
    new_fields?: {
        key: string;
        label: string;
    }[];
    rows: CrmImportRow<F>[];
}
interface CrmImportResult {
    created: number;
    updated: number;
    refused: {
        line: number;
        code: "invalid_row" | "contact_not_found" | "contact_ambiguous" | "key_missing" | "key_repeated" | "duplicate_key" | "invalid_record" | (string & {});
        message: string;
    }[];
    records: {
        line: number;
        id: string;
        outcome: "created" | "updated" | (string & {});
    }[];
}
declare class CrmResource<F extends CrmFields, R> {
    private readonly client;
    private readonly path;
    list(params: CrmQuery): Promise<OffsetList<R>>;
    get(id: string): Promise<R>;
    create(input: F & {
        customer_id: string;
        contact_id: string;
    }): Promise<R>;
    import(input: CrmImport<F>): Promise<CrmImportResult>;
    update(id: string, input: Partial<F> & {
        expected_version: number;
    }): Promise<R>;
    activities(id: string, params?: Pick<OffsetParams, "page">): Promise<OffsetList<CrmActivity>>;
    conversations(id: string, params?: Pick<OffsetParams, "page">): Promise<OffsetList<CrmConversation>>;
    linkConversation(id: string, conversationId: string): Promise<{
        conversation_id: string;
        linked: boolean;
    }>;
    unlinkConversation(id: string, conversationId: string): Promise<{
        conversation_id: string;
        linked: boolean;
    }>;
}
interface RadarEntry {
    id: string;
    entity_type: "opportunity" | "demand" | "return" | "appointment" | (string & {});
    title: string;
    customer_id: string;
    contact_id: string;
    conversation_id: string | null;
    owner_user_id: string | null;
    stage_id: string | null;
    next_step: string | null;
    next_step_at: string | null;
    last_activity_at: string | null;
    bucket: "critical" | "at_risk" | "scheduled" | (string & {});
    reasons: string[];
    automation_due_at: string | null;
    automation_error: string | null;
    automation_run_id: string | null;
    automation_status: string | null;
}
interface StageRuleInput {
    customer_id: string;
    expected_version: number;
    cold_hours: number;
    critical_hours: number;
    require_owner: boolean;
    require_next_step: boolean;
}
interface StageRule extends Omit<StageRuleInput, "expected_version"> {
    account_id?: string;
    stage_id: string;
    version: number;
    updated_at: string;
}
interface RadarQuery extends OffsetParams {
    customer_id: string;
    bucket?: Known<RadarEntry["bucket"]>;
    entity_type?: Known<RadarEntry["entity_type"]>;
    owner_user_id?: string | "unassigned";
    reason?: "unassigned" | "missing_next_step" | "overdue" | "stalled_stage" | "inactive" | "automation_failed" | "automation_overdue" | "automation_paused" | "automation_stopped" | "confirmation_pending" | "appointment_outcome_missing" | "calendar_conflict" | "calendar_sync_failed";
}
type RadarPage = OffsetList<RadarEntry> & {
    meta: {
        counts: Record<RadarEntry["bucket"], number>;
    };
};
declare class Radar {
    private readonly client;
    list(params: RadarQuery): Promise<RadarPage>;
    stageRules(customerId: string): Promise<StageRule[]>;
    configureStageRule(stageId: string, input: StageRuleInput): Promise<StageRule>;
}
type MessageSort = "created_at" | "event_at";
interface ListMessagesParams extends CursorParams {
    sort?: MessageSort;
    phone_number_id?: string;
    conversation_id?: string;
    direction?: "inbound" | "outbound";
    status?: string;
    message_type?: string;
    has_media?: boolean;
}
interface SendTextParams {
    to: string;
    text: string;
    from?: string;
    quick_replies?: QuickReply[];
    reply_to?: ReplyToParam;
}
interface SendTemplateParams {
    to: string;
    template: TemplatePayload;
    from?: string;
    consent_basis?: string;
    reply_to?: ReplyToParam;
}
interface SendImageParams {
    to: string;
    type: "image";
    link?: string;
    file_id?: string;
    caption?: string;
    from?: string;
    reply_to?: ReplyToParam;
}
interface SendAudioParams {
    to: string;
    type: "audio";
    link: string;
    from?: string;
    voice?: boolean;
    reply_to?: ReplyToParam;
}
interface SendVideoParams {
    to: string;
    type: "video";
    link?: string;
    file_id?: string;
    caption?: string;
    from?: string;
    reply_to?: ReplyToParam;
}
interface SendDocumentParams {
    to: string;
    type: "document";
    link?: string;
    file_id?: string;
    caption?: string;
    filename?: string;
    from?: string;
    reply_to?: ReplyToParam;
}
type SendMediaParams = SendImageParams | SendVideoParams | SendAudioParams | SendDocumentParams;
type InteractiveHeader = {
    type: "text";
    text: string;
} | {
    type: "image";
    image: {
        link: string;
    };
} | {
    type: "video";
    video: {
        link: string;
    };
} | {
    type: "document";
    document: {
        link: string;
        filename?: string;
    };
};
interface InteractiveBase {
    header?: InteractiveHeader;
    body: {
        text: string;
    };
    footer?: {
        text: string;
    };
}
interface InteractiveButtonPayload extends InteractiveBase {
    type: "button";
    action: {
        buttons: {
            type?: "reply";
            reply: {
                id: string;
                title: string;
            };
        }[];
    };
}
interface InteractiveListPayload extends InteractiveBase {
    type: "list";
    header?: {
        type: "text";
        text: string;
    };
    action: {
        button: string;
        sections: {
            title?: string;
            rows: {
                id: string;
                title: string;
                description?: string;
            }[];
        }[];
    };
}
interface InteractiveCtaUrlPayload extends InteractiveBase {
    type: "cta_url";
    action: {
        name: "cta_url";
        parameters: {
            display_text: string;
            url: string;
        };
    };
}
type InstagramInteractiveButton = {
    type: "web_url";
    title: string;
    url: string;
} | {
    type: "postback";
    title: string;
    payload: string;
};
interface InstagramInteractiveButtonPayload {
    type: "button";
    body: {
        text: string;
    };
    action: {
        buttons: InstagramInteractiveButton[];
    };
}
interface InstagramGenericElement {
    title: string;
    subtitle?: string;
    image_url?: string;
    default_action?: {
        type: "web_url";
        url: string;
    };
    buttons?: InstagramInteractiveButton[];
}
interface InstagramInteractiveGenericPayload {
    type: "generic";
    elements: InstagramGenericElement[];
}
type InstagramInteractivePayload = InstagramInteractiveButtonPayload | InstagramInteractiveGenericPayload;
type InteractivePayload = InteractiveButtonPayload | InteractiveListPayload | InteractiveCtaUrlPayload | InstagramInteractivePayload;
interface SendInteractiveParams {
    to: string;
    interactive: InteractivePayload;
    from?: string;
    tag?: "human_agent";
    reply_to?: ReplyToParam;
}
interface SendLocationParams {
    to: string;
    latitude: number;
    longitude: number;
    name?: string;
    address?: string;
    from?: string;
    reply_to?: ReplyToParam;
}
interface SendReactionParams {
    to: string;
    message_id: string;
    emoji: string;
    from?: string;
}
interface SendOptions {
    idempotencyKey?: string;
}
declare class Messages {
    private readonly client;
    send(params: SendTextParams, options?: SendOptions): Promise<SendResult>;
    sendTemplate(params: SendTemplateParams, options?: SendOptions): Promise<SendResult>;
    sendMedia(params: SendMediaParams, options?: SendOptions): Promise<SendResult>;
    sendInteractive(params: SendInteractiveParams, options?: SendOptions): Promise<SendResult>;
    sendLocation(params: SendLocationParams, options?: SendOptions): Promise<SendResult>;
    sendReaction(params: SendReactionParams, options?: SendOptions): Promise<SendResult>;
    list(params?: ListMessagesParams): Promise<CursorList<Message>>;
    get(id: string): Promise<Message>;
}
interface CreateCustomerParams {
    name: string;
    external_customer_id?: string;
    [key: string]: unknown;
}
interface UpdateCustomerParams {
    name?: string;
    external_customer_id?: string;
    opt_out_keywords?: string[];
    opt_in_keywords?: string[];
    opt_out_confirmation?: string;
    opt_in_confirmation?: string;
}
interface SetupLinkThemeConfig {
    primary_color?: string | null;
    [key: string]: unknown;
}
interface CreateSetupLinkParams {
    channel?: "whatsapp" | "instagram" | "messenger";
    allowed_connection_types?: string[];
    language?: string;
    success_redirect_url?: string;
    failure_redirect_url?: string;
    theme_config?: SetupLinkThemeConfig | null;
}
interface UpdateSetupLinkParams {
    status?: string;
    expires_at?: string;
    theme_config?: SetupLinkThemeConfig | null;
}
interface ConnectEmailDomainParams {
    domain: string;
    from_local_part: string;
    from_name: string;
    reply_to: string;
}
declare class Customers {
    private readonly client;
    list(params?: OffsetParams): Promise<OffsetList<Customer>>;
    get(id: string): Promise<Customer>;
    create(params: CreateCustomerParams): Promise<Customer>;
    update(id: string, params: UpdateCustomerParams): Promise<Customer>;
    delete(id: string): Promise<void>;
    listSetupLinks(customerId: string, params?: OffsetParams): Promise<OffsetList<SetupLink>>;
    createSetupLink(customerId: string, params?: CreateSetupLinkParams): Promise<SetupLink>;
    getEmailDomain(customerId: string): Promise<EmailDomain>;
    connectEmailDomain(customerId: string, params: ConnectEmailDomainParams): Promise<EmailDomain>;
    checkEmailDomain(customerId: string): Promise<EmailDomain>;
    disconnectEmailDomain(customerId: string): Promise<void>;
    updateSetupLink(customerId: string, linkId: string, params: UpdateSetupLinkParams): Promise<SetupLink>;
}
interface Template {
    id: string;
    name?: string;
    opt_out_buttons?: string[];
    [key: string]: unknown;
}
interface ListTemplatesParams extends OffsetParams {
    status?: string;
    category?: string;
    waba_connection_id?: string;
    phone_number_id?: string;
}
interface CreateTemplateParams {
    name: string;
    language: string;
    category: string;
    components: unknown[];
    waba_connection_id?: string;
    phone_number_id?: string;
    opt_out_buttons?: string[];
}
interface SyncTemplatesParams {
    customer_id?: string;
}
interface TemplateSyncResult {
    connections: number;
    synced: number;
    removed: number;
    skipped_without_token: number;
    automations_outdated: boolean;
}
interface UpdateTemplateParams {
    components?: unknown[];
    category?: string;
    opt_out_buttons?: string[];
}
interface DeletedTemplate {
    id: string;
    deleted: true;
}
declare class Templates {
    private readonly client;
    list(params?: ListTemplatesParams): Promise<OffsetList<Template>>;
    get(id: string): Promise<Template>;
    create(params: CreateTemplateParams): Promise<Template>;
    update(id: string, params: UpdateTemplateParams): Promise<Template>;
    sync(params?: SyncTemplatesParams): Promise<TemplateSyncResult>;
    delete(id: string): Promise<DeletedTemplate>;
}
interface ListBroadcastsParams extends OffsetParams {
    status?: string;
    customer_id?: string;
    phone_number_id?: string;
}
interface CreateBroadcastParams {
    name?: string;
    phone_number_id?: string;
    waba_connection_id?: string;
    template_name: string;
    template_language: string;
    template_id?: string;
}
interface UpdateBroadcastParams {
    status: "stopped" | "draft";
}
interface ScheduleBroadcastParams {
    scheduled_at: string;
    [key: string]: unknown;
}
interface ListRecipientsParams extends CursorParams {
    status?: string;
}
interface BroadcastRecipientInput {
    to_recipient: string;
    components?: Record<string, unknown>[];
}
interface AddRecipientsError {
    index: number;
    to_recipient?: string;
    reason: string;
}
interface AddRecipientsResult {
    added: number;
    duplicates: number;
    errors: AddRecipientsError[];
}
declare class Broadcasts {
    private readonly client;
    list(params?: ListBroadcastsParams): Promise<OffsetList<Broadcast>>;
    get(id: string): Promise<Broadcast>;
    create(params: CreateBroadcastParams): Promise<Broadcast>;
    update(id: string, params: UpdateBroadcastParams): Promise<Broadcast>;
    listRecipients(id: string, params?: ListRecipientsParams): Promise<CursorList<BroadcastRecipient>>;
    addRecipients(id: string, recipients: BroadcastRecipientInput[]): Promise<AddRecipientsResult>;
    removeRecipients(id: string): Promise<void>;
    schedule(id: string, params: ScheduleBroadcastParams): Promise<Broadcast>;
    send(id: string): Promise<Broadcast>;
    cancel(id: string): Promise<Broadcast>;
}
interface ListEmailCampaignsParams extends CursorParams {
    customer_id?: string;
    status?: "draft" | "scheduled" | "sending" | "paused" | "completed" | "canceled";
}
interface EmailCampaignContent {
    subject?: string;
    preheader?: string;
    blocks?: EmailCampaignBlock[];
    button_color?: string;
    audience?: EmailCampaignAudience;
}
interface CreateEmailCampaignParams extends EmailCampaignContent {
    customer_id: string;
    name: string;
}
interface UpdateEmailCampaignParams extends EmailCampaignContent {
    name?: string;
    revision?: number;
}
type ScheduleEmailCampaignParams = {
    revision?: number;
} & ({
    scheduled_at: string;
    start_now?: never;
} | {
    start_now: true;
    scheduled_at?: never;
});
interface ListEmailCampaignRecipientsParams extends Omit<CursorParams, "before"> {
    filter?: "all" | "delivered" | "bounced" | "complained" | "unsubscribed" | "clicked" | "problem";
}
declare class EmailCampaigns {
    private readonly client;
    list(params?: ListEmailCampaignsParams): Promise<CursorList<EmailCampaignSummary>>;
    get(id: string): Promise<EmailCampaign>;
    create(params: CreateEmailCampaignParams): Promise<EmailCampaign>;
    update(id: string, params: UpdateEmailCampaignParams): Promise<EmailCampaign>;
    delete(id: string): Promise<void>;
    duplicate(id: string): Promise<EmailCampaign>;
    sendTest(id: string, to: string): Promise<{
        to: string;
    }>;
    schedule(id: string, params: ScheduleEmailCampaignParams): Promise<EmailCampaign>;
    unschedule(id: string): Promise<EmailCampaign>;
    pause(id: string): Promise<EmailCampaign>;
    resume(id: string): Promise<EmailCampaign>;
    cancel(id: string): Promise<EmailCampaign>;
    listRecipients(id: string, params?: ListEmailCampaignRecipientsParams): Promise<CursorList<EmailCampaignRecipient>>;
}
interface CreateEmailPackParams {
    cpf_cnpj?: string;
    email?: string;
}
declare class EmailPacks {
    private readonly client;
    list(customerId: string): Promise<EmailPack[]>;
    create(customerId: string, params?: CreateEmailPackParams): Promise<EmailPackPix>;
    get(id: string): Promise<EmailPack>;
    getPix(id: string): Promise<EmailPackPix>;
    check(id: string): Promise<EmailPack>;
}
interface ListContactsParams extends CursorParams {
    ig_follows_business?: boolean;
    customer_id?: string;
    has_customer?: boolean;
    profile_name_contains?: string;
    wa_id_contains?: string;
    created_after?: string;
    created_before?: string;
}
interface InitialConsent {
    channel: ConsentChannel;
    purpose: ConsentPurpose;
    state: ConsentState;
    evidence?: string;
}
interface RecordConsentParams {
    channel: ConsentChannel;
    purpose: ConsentPurpose;
    state: ConsentState;
    evidence?: string;
}
interface CreateContactParams {
    wa_id: string;
    phone_number_id?: string;
    display_name?: string | null;
    tags?: string[];
    consents?: InitialConsent[];
    [key: string]: unknown;
}
interface CreateEmailContactParams {
    email: string;
    customer_id?: string;
    channel_account_id?: string;
    display_name?: string | null;
    metadata?: Record<string, unknown>;
    tags?: string[];
    consents?: InitialConsent[];
}
interface UpdateContactParams {
    profile_name?: string;
    display_name?: string | null;
    username?: string;
    notes?: string | null;
    stage_id?: string | null;
    metadata?: Record<string, unknown>;
    tags?: string[];
    add_tags?: string[];
    remove_tags?: string[];
    [key: string]: unknown;
}
declare class Contacts {
    private readonly client;
    list(params?: ListContactsParams): Promise<CursorList<Contact>>;
    get(id: string): Promise<Contact>;
    create(params: CreateContactParams | CreateEmailContactParams): Promise<Contact>;
    update(id: string, params: UpdateContactParams | Record<string, unknown>): Promise<Contact>;
    delete(id: string): Promise<void>;
    listConsents(id: string): Promise<ContactConsents>;
    recordConsent(id: string, params: RecordConsentParams): Promise<Consent>;
}
interface ListConversationsParams extends CursorParams {
    ig_follows_business?: boolean;
    customer_id?: string;
    agent_paused?: boolean;
    phone_number_id?: string;
    status?: string;
    contact?: string;
    phone_number?: string;
    channel?: MessageChannel;
    channel_account_id?: string;
}
interface CreateAssignmentParams {
    user_id: string;
    notes?: string;
}
interface ReplyConversationParams {
    text: string;
    quick_replies?: QuickReply[];
    reply_to?: ReplyToParam;
}
interface RequestConsentParams {
    purposes?: ConsentPurpose[];
    body?: string;
}
interface ConversationTypingResult {
    conversation_id: string;
    channel: MessageChannel;
    typing: true;
    repeated: boolean;
}
interface ConversationReadResult {
    conversation_id: string;
    last_read_at: string;
}
interface PendingSend {
    id: string;
    status: "unconfirmed" | (string & {});
    kind: string | null;
    preview: string | null;
    created_at: string;
}
interface PendingSendMarkResult {
    id: string;
    status: "sent" | "not_sent" | (string & {});
}
declare class Conversations {
    private readonly client;
    controlAgent(id: string, action: "pause" | "resume"): Promise<{
        conversation_id: string;
        paused: boolean;
    }>;
    list(params?: ListConversationsParams): Promise<CursorList<Conversation>>;
    get(id: string): Promise<Conversation>;
    reply(id: string, params: ReplyConversationParams, options?: SendOptions): Promise<SendResult>;
    requestConsent(id: string, params?: RequestConsentParams): Promise<ConsentRequestResult>;
    typing(id: string): Promise<ConversationTypingResult>;
    markRead(id: string): Promise<ConversationReadResult>;
    listPendingSends(id: string): Promise<PendingSend[]>;
    markPendingSend(id: string, sendId: string, outcome: "sent" | "not_sent"): Promise<PendingSendMarkResult>;
    delete(id: string): Promise<void>;
    update(id: string, params: Record<string, unknown>): Promise<Conversation>;
    listAssignments(id: string, params?: OffsetParams): Promise<OffsetList<Assignment>>;
    createAssignment(id: string, params: CreateAssignmentParams): Promise<Assignment>;
    getAssignment(id: string, assignmentId: string): Promise<Assignment>;
    updateAssignment(id: string, assignmentId: string, params: Record<string, unknown>): Promise<Assignment>;
}
interface WebhookAuthorizationHeaders {
    Authorization: string;
}
interface CreateWebhookParams {
    url: string;
    events?: string[];
    active?: boolean;
    secret?: string;
    headers?: WebhookAuthorizationHeaders;
    customer_id?: string | null;
    channel_account_ids?: string[] | null;
}
interface UpdateWebhookParams {
    secret?: string;
    url?: string;
    events?: string[];
    active?: boolean;
    headers?: {
        Authorization?: string | null;
    };
    customer_id?: string | null;
    channel_account_ids?: string[] | null;
}
declare class Webhooks {
    private readonly client;
    list(params?: CursorParams): Promise<CursorList<Webhook>>;
    get(id: string): Promise<Webhook>;
    create(params: CreateWebhookParams): Promise<Webhook>;
    update(id: string, params: UpdateWebhookParams): Promise<Webhook>;
    delete(id: string): Promise<void>;
    test(id: string): Promise<{
        success: boolean;
    }>;
}
interface ListPhoneNumbersParams extends OffsetParams {
    customer_id?: string;
}
interface UpdatePhoneNumberParams {
    label: string | null;
}
type WhatsAppBusinessVertical = "AUTO" | "ALCOHOL" | "BEAUTY" | "RESTAURANT" | "ONLINE_GAMBLING" | "PHYSICAL_GAMBLING" | "EDU" | "ENTERTAIN" | "EVENT_PLAN" | "FINANCE" | "GOVT" | "HOTEL" | "NONPROFIT" | "OTC_DRUGS" | "GROCERY" | "HEALTH" | "PROF_SERVICES" | "RETAIL" | "APPAREL" | "TRAVEL" | "OTHER";
interface WhatsAppBusinessProfile {
    about: string | null;
    address: string | null;
    description: string | null;
    email: string | null;
    websites: string[];
    vertical: WhatsAppBusinessVertical | null | (string & {});
    profile_picture_url: string | null;
    editable: boolean;
}
interface UpdateWhatsAppProfileParams {
    about?: string;
    address?: string;
    description?: string;
    email?: string;
    websites?: string[];
    vertical?: WhatsAppBusinessVertical;
}
interface UploadProfilePhotoParams {
    file: Blob;
    file_name?: string;
    mime_type?: "image/jpeg" | "image/png";
}
interface ConversationalCommand {
    command_name: string;
    command_description: string;
}
interface ConversationalAutomation {
    prompts: string[];
    commands: ConversationalCommand[];
}
interface UpdateConversationalAutomationParams {
    prompts?: string[];
    commands?: ConversationalCommand[];
}
type QrImageFormat = "PNG" | "SVG";
interface WhatsAppQrCode {
    code: string;
    prefilled_message: string;
    deep_link_url: string;
    qr_image_url?: string;
}
interface CreateQrCodeParams {
    prefilled_message: string;
    image_format?: QrImageFormat;
}
interface BlockedUser {
    wa_id: string;
    contact_id: string | null;
    name: string | null;
}
type BlockUserParams = {
    contact_id: string;
    user?: never;
} | {
    user: string;
    contact_id?: never;
};
interface BlockUserResult {
    blocked: true;
    wa_id: string | null;
    contact_id: string | null;
}
interface UnblockUserResult {
    blocked: false;
    wa_id: string | null;
}
type HistoryImportStatus = "awaiting_choice" | "queued" | "requested" | "declined" | "failed" | "expired" | "unconfirmed" | "skipped";
type WebhookSubscriptionState = "subscribed" | "missing" | "unknown";
interface WebhookSubscription {
    webhook_subscription: WebhookSubscriptionState | (string & {});
}
type ConnectionHealthCheckStatus = "healthy" | "warning" | "blocked" | "pending" | "unknown" | "not_applicable";
type ConnectionHealthCheckCode = "connection" | "authorization" | "app_permissions" | "phone_number_registration" | "receiving" | "meta_payment_method" | "business_initiated" | "meta_account" | "quality_rating" | "messaging_limit" | "last_delivery" | "templates" | "ai_balance" | "automations";
type ConnectionHealthPoint = "contact" | "channel" | "meta" | "botozap";
type ConnectionHealthLocation = {
    point: ConnectionHealthPoint | (string & {});
} | {
    between: Array<ConnectionHealthPoint | (string & {})>;
};
interface ConnectionHealthCheck {
    code: ConnectionHealthCheckCode | (string & {});
    group: "connection" | "sending" | "usage" | (string & {});
    status: ConnectionHealthCheckStatus | (string & {});
    severity: "info" | "warning" | "critical" | (string & {});
    title: string;
    result: string;
    description: string | null;
    impact: string | null;
    recommended_action: string | null;
    action_url: string | null;
    last_checked_at: string | null;
    last_error_at: string | null;
    evidence_source: string;
    affected_features: string[];
    can_retry: boolean;
    resolved_at: string | null;
    location: ConnectionHealthLocation | null;
}
interface ConnectionHealthPath {
    id: "receive" | "reply" | "start_conversations" | (string & {});
    direction: "inbound" | "outbound" | (string & {});
    state: "working" | "stopped" | "warning" | "unverified" | (string & {});
    location: ConnectionHealthLocation | null;
    label: string;
    reason: string | null;
}
interface ConnectionHealthAction {
    type: "open_url" | "recheck" | "reconnect" | "follow_steps" | (string & {});
    label: string;
    url: string | null;
    recommended_action: string;
}
interface ConnectionHealthSituation {
    type: string;
    check: ConnectionHealthCheckCode | (string & {}) | null;
    title: string;
    summary: string;
    description: string;
    steps: string[];
    who_acts: string | null;
    note: string | null;
    actions: ConnectionHealthAction[];
}
interface ConnectionHealthBilling {
    payer: "botozap_subscription" | "meta" | "ai_balance" | (string & {});
    title: string;
    description: string;
    state: string;
    tone: "ok" | "attention" | "unknown" | (string & {});
    url: string;
}
interface ConnectionHealthDiagnosis {
    status: "healthy" | "warning" | "blocked" | "unknown" | (string & {});
    situation: ConnectionHealthSituation;
    paths: ConnectionHealthPath[];
    checks: ConnectionHealthCheck[];
    billing: ConnectionHealthBilling[];
}
interface PhoneNumberHealth {
    status: string;
    timestamp: string;
    error?: string;
    checks?: Record<string, string>;
    diagnosis?: ConnectionHealthDiagnosis | null;
    [key: string]: unknown;
}
type HistoryImportWindowDays = 0 | 30 | 180;
interface HistoryImport {
    phone_id: string;
    status: HistoryImportStatus | (string & {});
    window_days: HistoryImportWindowDays | (number & {}) | null;
    window_source: "customer" | "default" | null | (string & {});
    window_set_at: string | null;
    can_choose: boolean;
    default_window_days: HistoryImportWindowDays | (number & {});
    default_at: string;
    deadline_at: string;
    onboarded_at: string;
}
interface SetHistoryImportParams {
    window_days: HistoryImportWindowDays;
}
declare class PhoneNumberQrCodes {
    private readonly client;
    list(id: string): Promise<WhatsAppQrCode[]>;
    create(id: string, params: CreateQrCodeParams): Promise<WhatsAppQrCode>;
    get(id: string, code: string, params?: {
        image_format?: QrImageFormat;
    }): Promise<WhatsAppQrCode>;
    update(id: string, code: string, params: {
        prefilled_message: string;
    }): Promise<WhatsAppQrCode>;
    delete(id: string, code: string): Promise<void>;
}
declare class PhoneNumberBlockedUsers {
    private readonly client;
    list(id: string, params?: {
        after?: string;
    }): Promise<CursorList<BlockedUser>>;
    block(id: string, params: BlockUserParams): Promise<BlockUserResult>;
    unblock(id: string, user: string): Promise<UnblockUserResult>;
}
interface SyncPhoneNumbersParams {
    customer_id?: string;
}
interface PhoneNumberSyncFailure {
    waba_connection_id: string;
    customer_id: string;
    code: "reconnect_required" | "meta_error" | (string & {});
    message: string;
}
interface PhoneNumberSyncResult {
    connections: number;
    synced: number;
    failed: number;
    updated: number;
    failures: PhoneNumberSyncFailure[];
}
declare class PhoneNumbers {
    private readonly client;
    readonly qrCodes: PhoneNumberQrCodes;
    readonly blockedUsers: PhoneNumberBlockedUsers;
    list(params?: ListPhoneNumbersParams): Promise<OffsetList<PhoneNumber>>;
    get(id: string): Promise<PhoneNumber>;
    sync(params?: SyncPhoneNumbersParams): Promise<PhoneNumberSyncResult>;
    update(id: string, params: UpdatePhoneNumberParams): Promise<PhoneNumber>;
    delete(id: string): Promise<void>;
    getProfile(id: string): Promise<WhatsAppBusinessProfile>;
    updateProfile(id: string, params: UpdateWhatsAppProfileParams): Promise<WhatsAppBusinessProfile>;
    uploadProfilePhoto(id: string, params: UploadProfilePhotoParams): Promise<WhatsAppBusinessProfile>;
    getConversationalAutomation(id: string): Promise<ConversationalAutomation>;
    updateConversationalAutomation(id: string, params: UpdateConversationalAutomationParams): Promise<ConversationalAutomation>;
    clearConversationalAutomation(id: string): Promise<ConversationalAutomation>;
    getHistoryImport(id: string): Promise<HistoryImport>;
    setHistoryImport(id: string, params: SetHistoryImportParams): Promise<HistoryImport>;
    health(id: string): Promise<PhoneNumberHealth>;
    resubscribeWebhooks(id: string): Promise<WebhookSubscription>;
}
type InstagramTokenStatus = "ok" | "expiring" | "expired" | "invalid" | "revoked" | "unknown" | (string & {});
interface ChannelAccount {
    id: string;
    channel: MessageChannel;
    customer_id: string;
    display: string | null;
    status: string;
    sandbox: boolean;
    external_id: string;
    created_at: string;
    updated_at: string;
    whatsapp?: {
        id: string | null;
        phone_number_id: string;
        display_phone_number: string | null;
        verified_name: string | null;
        quality_rating: string | null;
        type: string | null;
        waba_connection_id: string | null;
        waba_id: string | null;
        connection_status: string | null;
        token_status: string | null;
    };
    instagram?: {
        instagram_account_id: string;
        username: string | null;
        name: string | null;
        instagram_connection_id: string | null;
        connection_status: string | null;
        token_status: InstagramTokenStatus | null;
        token_expires_at: string | null;
        token_refreshed_at: string | null;
    };
    [key: string]: unknown;
}
interface ListChannelAccountsParams extends OffsetParams {
    channel?: MessageChannel;
    customer_id?: string;
}
interface InstagramConnection {
    status: string;
    username: string | null;
    subscribed_at: string | null;
    token_expires_at: string | null;
    revoked_reason: string | null;
    health: "conectado" | "pendente" | "reconexao_necessaria" | "revogado" | (string & {});
    subscribed_fields: string[];
    diagnostic: {
        code: string;
        message: string;
        next_step: string;
        help_url: string;
    };
}
interface MessageRuleQrParams {
    format?: "png" | "svg";
}
interface InstagramCommentAi {
    enabled: boolean;
    agent_id: string | null;
    daily_limit: number;
    reply_mode?: "base" | "instructions" | (string & {});
    instructions?: string | null;
    reply_in_threads?: boolean;
    ads_enabled?: boolean;
    ads_instructions?: string | null;
    status: "inactive" | "active" | "testing" | "paused" | (string & {});
    answered_today: number;
    reserved_today: number;
    timezone: "America/Sao_Paulo" | (string & {});
    gate_mode: "pre_go_live" | "allowlist" | "open" | (string & {});
    readiness: string[];
}
interface UpdateCommentAiParams {
    enabled?: boolean;
    agent_id?: string | null;
    daily_limit?: number;
    reply_mode?: "base" | "instructions";
    instructions?: string | null;
    reply_in_threads?: boolean;
    ads_enabled?: boolean;
    ads_instructions?: string | null;
}
type CommentAiDeliveryStatus = "pending" | "sending" | "sent" | "failed" | "unknown" | "skipped" | (string & {});
interface InstagramCommentAiRun {
    id: string;
    comment_id: string;
    comment_text: string | null;
    author_username: string | null;
    media_id: string | null;
    execution_id: string | null;
    status: "processing" | "ready" | "completed" | "skipped" | "failed" | "unknown" | (string & {});
    action: "public" | "private" | "ignore" | (string & {}) | null;
    reason: string | null;
    reason_message: string;
    reply_text: string | null;
    dm_status: CommentAiDeliveryStatus;
    reply_status: CommentAiDeliveryStatus;
    created_at: string;
    completed_at: string | null;
}
type CommentRuleStatus = "active" | "inactive" | "paused_plan" | (string & {});
interface CommentRule {
    id: string;
    channel_account_id: string;
    keyword: string | null;
    keywords?: string[];
    excluded_keywords?: string[];
    reply_variations?: string[];
    next_post?: boolean;
    live?: boolean;
    next_post_activated_at?: string | null;
    dm_text: string | null;
    match_mode?: "word" | "exact" | (string & {});
    require_follow?: boolean;
    non_follower_text?: string | null;
    dm_button_title?: string | null;
    delivery_text?: string | null;
    delivery_media?: string | null;
    reply_text: string | null;
    media_id: string | null;
    is_active: boolean;
    status: CommentRuleStatus;
    paused_by_plan: boolean;
    notice: string | null;
    created_at: string;
    updated_at: string;
    [key: string]: unknown;
}
interface CreateCommentRuleParams {
    dm_text?: string | null;
    match_mode?: "word" | "exact";
    require_follow?: boolean;
    non_follower_text?: string | null;
    dm_button_title?: string | null;
    delivery_text?: string | null;
    delivery_media?: string | null;
    keyword?: string | null;
    keywords?: string[];
    excluded_keywords?: string[];
    reply_variations?: string[];
    next_post?: boolean;
    live?: boolean;
    reply_text?: string | null;
    media_id?: string | null;
    is_active?: boolean;
}
type UpdateCommentRuleParams = Partial<CreateCommentRuleParams>;
interface DeleteCommentRuleResult {
    id: string;
    deleted: true;
}
type MessageRuleTrigger = "keyword" | "story_reply" | "story_mention" | "share" | "ref" | "ad";
type FixedRuleMessage = {
    type: "text";
    text: string;
    quick_replies?: QuickReply[];
} | {
    type: "image" | "video" | "audio" | "document";
    link: string;
    filename?: string;
} | {
    type: "interactive";
    interactive: InstagramInteractivePayload;
};
type MessageRuleAction = {
    type: "message";
    message: FixedRuleMessage;
} | {
    type: "agent";
    agent_id: string;
    router_id?: never;
} | {
    type: "agent";
    router_id: string;
    agent_id?: never;
} | {
    type: "stage";
    stage_id: string | null;
} | {
    type: "tags";
    add?: string[];
    remove?: string[];
} | {
    type: "assign";
    user_id: string;
};
interface CreateMessageRuleParams {
    name: string;
    trigger: MessageRuleTrigger;
    keywords?: string[];
    excluded_keywords?: string[];
    story_contains?: string | null;
    ref?: string | null;
    ad_id?: string | null;
    priority?: number;
    is_active?: boolean;
    actions: MessageRuleAction[];
    require_follow?: boolean;
    non_follower_text?: string | null;
}
type UpdateMessageRuleParams = Partial<CreateMessageRuleParams>;
interface MessageRule {
    id: string;
    account_id: string;
    channel_account_id: string;
    name: string;
    trigger: MessageRuleTrigger | (string & {});
    keywords: string[];
    excluded_keywords: string[];
    story_contains: string | null;
    ref: string | null;
    ref_link: string | null;
    ad_id: string | null;
    priority: number;
    is_active: boolean;
    actions: MessageRuleAction[];
    require_follow?: boolean;
    non_follower_text?: string | null;
    created_at: string;
    updated_at: string;
}
interface DeleteMessageRuleResult {
    id: string;
    deleted: true;
}
interface CommentRuleMetricsParams {
    from: string;
    to: string;
}
interface CommentRuleCounters {
    comments_matched: number;
    dms_delivered: number;
    public_replies: number;
    dm_touches: number;
    conversations_opened: number;
    touch_rate: number | null;
}
interface CommentRuleMetrics extends CommentRuleMetricsParams {
    rule_id: string;
    channel_account_id: string;
    totals: CommentRuleCounters;
    posts: (CommentRuleCounters & {
        media_id: string | null;
        live: boolean;
    })[];
}
interface InstagramIceBreaker {
    question: string;
    payload: string;
}
type InstagramPersistentMenuItem = {
    type: "postback";
    title: string;
    payload: string;
} | {
    type: "web_url";
    title: string;
    url: string;
};
interface MessengerProfileConfig {
    ice_breakers: InstagramIceBreaker[];
    persistent_menu: InstagramPersistentMenuItem[];
}
interface UpdateMessengerProfileParams {
    ice_breakers?: InstagramIceBreaker[] | null;
    persistent_menu?: InstagramPersistentMenuItem[] | null;
}
interface MessengerProfile {
    channel_account_id: string;
    config: MessengerProfileConfig;
    revision: number;
    sync_status: string;
    synced_at: string | null;
    last_error_code: number | null;
    updated_at: string | null;
}
declare class ChannelAccounts {
    private readonly client;
    list(params?: ListChannelAccountsParams): Promise<OffsetList<ChannelAccount>>;
    get(id: string): Promise<ChannelAccount>;
    getConnection(id: string): Promise<InstagramConnection>;
    resubscribeConnection(id: string): Promise<InstagramConnection>;
    disconnect(id: string): Promise<InstagramConnection>;
    getCommentAi(channelAccountId: string): Promise<InstagramCommentAi>;
    updateCommentAi(channelAccountId: string, params: UpdateCommentAiParams): Promise<InstagramCommentAi>;
    listCommentAiRuns(channelAccountId: string, params?: OffsetParams): Promise<OffsetList<InstagramCommentAiRun>>;
    getMessageRuleQr(id: string, ruleId: string, params?: MessageRuleQrParams): Promise<ArrayBuffer>;
    listCommentRules(channelAccountId: string, params?: OffsetParams): Promise<OffsetList<CommentRule>>;
    getCommentRule(channelAccountId: string, ruleId: string): Promise<CommentRule>;
    createCommentRule(channelAccountId: string, params: CreateCommentRuleParams): Promise<CommentRule>;
    updateCommentRule(channelAccountId: string, ruleId: string, params: UpdateCommentRuleParams): Promise<CommentRule>;
    deleteCommentRule(channelAccountId: string, ruleId: string): Promise<DeleteCommentRuleResult>;
    getCommentRuleMetrics(channelAccountId: string, ruleId: string, params: CommentRuleMetricsParams): Promise<CommentRuleMetrics>;
    listMessageRules(channelAccountId: string, params?: OffsetParams): Promise<OffsetList<MessageRule>>;
    getMessageRule(channelAccountId: string, ruleId: string): Promise<MessageRule>;
    createMessageRule(channelAccountId: string, params: CreateMessageRuleParams): Promise<MessageRule>;
    updateMessageRule(channelAccountId: string, ruleId: string, params: UpdateMessageRuleParams): Promise<MessageRule>;
    deleteMessageRule(channelAccountId: string, ruleId: string): Promise<DeleteMessageRuleResult>;
    getMessengerProfile(channelAccountId: string): Promise<MessengerProfile>;
    updateMessengerProfile(channelAccountId: string, params: UpdateMessengerProfileParams): Promise<MessengerProfile>;
    deleteMessengerProfile(channelAccountId: string): Promise<MessengerProfile>;
    syncMessengerProfile(channelAccountId: string): Promise<MessengerProfile>;
}
interface UploadMediaParams {
    source: string;
    phone_number_id: string;
    filename?: string;
    mime_type?: string;
    delivery?: "meta_media" | "meta_resumable_asset";
    [key: string]: unknown;
}
declare class Media {
    private readonly client;
    upload(params: UploadMediaParams): Promise<MediaUploadResult>;
    get(id: string): Promise<MediaAsset>;
}
interface ListEventsParams {
    after?: string;
    limit?: number;
    signal?: AbortSignal;
}
declare class Events {
    private readonly client;
    list(params?: ListEventsParams): Promise<EventList>;
}
interface MetaCostsParams {
    customer_id?: string;
    from?: string;
    to?: string;
}
type MetaCostSource = "meta" | "estimate" | "mixed";
type MetaCostUnavailableReason = "not_synced" | "cost_not_returned";
interface MetaCostGroup {
    currency: string | null;
    volume: number;
    cost: number | null;
    estimated_cost: number | null;
    cost_source: MetaCostSource | null | (string & {});
}
interface MetaCostDay extends MetaCostGroup {
    day: string;
}
interface MetaCostCategory extends MetaCostGroup {
    pricing_category: string;
    pricing_type: string;
}
interface MetaCostEstimate {
    available: boolean;
    basis: "published_rates" | (string & {});
    market: "BR" | (string & {});
    rates_effective_from: string;
    rates_as_of: string;
    source_url: string;
    excludes: Array<"volume_tiers" | "non_brazil_recipients" | (string & {})>;
}
interface MetaCostSync {
    connections: number;
    synced_connections: number;
    last_synced_at: string | null;
    covered_from: string | null;
}
interface MetaCostReport {
    customer_id: string | null;
    source: "meta_pricing_analytics" | (string & {});
    approximate: true;
    from: string;
    to: string;
    unavailable: boolean;
    unavailable_reason: MetaCostUnavailableReason | null | (string & {});
    totals: MetaCostGroup[];
    by_day: MetaCostDay[];
    by_category: MetaCostCategory[];
    estimate: MetaCostEstimate;
    sync: MetaCostSync;
}
declare class Usage {
    private readonly client;
    metaCosts(params?: MetaCostsParams): Promise<MetaCostReport>;
}
type BillingPlan = "paid" | "free" | "trial" | "courtesy" | (string & {});
interface BusinessSlot {
    id: string;
    status: "open" | "canceled" | (string & {});
    customer_id: string | null;
    customer_name: string | null;
    amount_cents: number;
    paid: boolean;
    next_due_date: string;
    invoice_url: string | null;
    paused: boolean;
    created_at: string;
}
interface BillingGuarantee {
    term: "monthly" | "annual" | (string & {});
    amount_cents: number;
    deadline: string;
}
interface Billing {
    plan: BillingPlan;
    included_businesses: number | null;
    legacy_extra_businesses: number;
    slot_amount_cents: number;
    can_add_slot: boolean;
    slots: BusinessSlot[];
    guarantee?: BillingGuarantee | null | undefined;
}
interface CreateBusinessSlotOptions {
    idempotencyKey?: string;
}
declare class BillingSlots {
    private readonly client;
    create(options?: CreateBusinessSlotOptions): Promise<BusinessSlot>;
    cancel(id: string): Promise<void>;
}
declare class BillingResource {
    private readonly client;
    readonly slots: BillingSlots;
    get(): Promise<Billing>;
}
type ExportFormat = "json" | "csv";
type ExportStatus = "pending" | "processing" | "ready" | "failed" | "expired" | (string & {});
type ExportScope = {
    type: "account";
    customer_id: null;
    customer_name: null;
} | {
    type: "customer";
    customer_id: string;
    customer_name: string | null;
};
interface ExportDownload {
    url: string;
    expires_in: number;
}
interface AccountExport {
    id: string;
    status: ExportStatus;
    format: ExportFormat | (string & {});
    scope: ExportScope;
    requested_by: string;
    requested_via: "painel" | "api" | (string & {});
    created_at: string;
    finished_at: string | null;
    expires_at: string | null;
    size_bytes: number | null;
    counts: Record<string, number> | null;
    error: {
        code: string;
        message: string;
    } | null;
    download: ExportDownload | null;
}
interface CreateExportParams {
    customer_id?: string;
    format?: ExportFormat;
}
declare class Exports {
    private readonly client;
    create(params?: CreateExportParams): Promise<AccountExport>;
    list(): Promise<AccountExport[]>;
    get(id: string): Promise<AccountExport>;
}
interface TeamEventActor {
    type: "user" | "api_key" | "system" | (string & {});
    user_id: string | null;
    api_key_id: string | null;
    label: string | null;
}
interface TeamEventTarget {
    type: string | null;
    type_label: string | null;
    id: string | null;
    label: string | null;
}
interface TeamEvent {
    id: string;
    created_at: string;
    actor: TeamEventActor;
    action: string;
    action_label: string;
    target: TeamEventTarget;
    before: unknown;
    after: unknown;
    ip_address: string | null;
}
interface ListTeamEventsParams extends CursorParams {
    since?: string;
    until?: string;
    actor_id?: string;
    action?: string;
    target_type?: string;
    target_id?: string;
}
declare class TeamEvents {
    private readonly client;
    list(params?: ListTeamEventsParams): Promise<CursorList<TeamEvent>>;
}
declare class Users {
    private readonly client;
    list(params?: OffsetParams): Promise<OffsetList<User>>;
}
interface ListApiLogsParams extends CursorParams {
    source?: string;
    method?: string;
    status_code?: number;
}
interface ListMetaHourlyParams extends CursorParams {
    channel_account_id?: string;
    since?: string;
    until?: string;
}
declare class ApiLogs {
    private readonly client;
    metaHourly(params?: ListMetaHourlyParams): Promise<CursorList<MetaWebhookHour>>;
    list(params?: ListApiLogsParams): Promise<CursorList<ApiLog>>;
}
interface ListWebhookDeliveriesParams extends CursorParams {
    webhook_id?: string;
    status?: WebhookDeliveryStatus | (string & {});
    event_type?: string;
    channel_account_id?: string;
}
interface WebhookDeliveryReplay {
    id: string;
    status: "pending" | (string & {});
    replayed: true;
}
declare class WebhookDeliveries {
    private readonly client;
    list(params?: ListWebhookDeliveriesParams): Promise<CursorList<WebhookDelivery>>;
    replay(id: string): Promise<WebhookDeliveryReplay>;
}
interface Me {
    account_id: string;
    account_name?: string;
    environment: "live" | "sandbox" | (string & {});
    scopes: string[];
    auth_type?: "api_key" | "oauth" | (string & {});
    user_id?: string;
    client_id?: string;
    grant_id?: string;
    allowed_routes?: string[];
}
declare class MeResource {
    private readonly client;
    get(): Promise<Me>;
}
interface BotoZapOptions {
    apiKey?: string;
    accessToken?: string | (() => string | Promise<string>);
    baseUrl?: string;
    fetch?: typeof fetch;
}
interface RequestOptions {
    idempotencyKey?: string;
    query?: Record<string, string | number | undefined>;
    body?: unknown;
    signal?: AbortSignal;
}
declare class BotoZap {
    readonly messages: Messages;
    readonly customers: Customers;
    readonly templates: Templates;
    readonly broadcasts: Broadcasts;
    readonly emailCampaigns: EmailCampaigns;
    readonly emailPacks: EmailPacks;
    readonly contacts: Contacts;
    readonly conversations: Conversations;
    readonly webhooks: Webhooks;
    readonly phoneNumbers: PhoneNumbers;
    readonly channelAccounts: ChannelAccounts;
    readonly contactStages: ContactStages;
    readonly contactFields: ContactFields;
    readonly calendar: Calendar;
    readonly ai: Ai;
    readonly appointments: Appointments;
    readonly journeys: Journeys;
    readonly savedReplies: SavedReplies;
    readonly inbox: Inbox;
    readonly opportunities: CrmResource<OpportunityFields, Opportunity>;
    readonly demands: CrmResource<DemandFields, Demand>;
    readonly radar: Radar;
    readonly media: Media;
    readonly events: Events;
    readonly usage: Usage;
    readonly billing: BillingResource;
    readonly exports: Exports;
    readonly teamEvents: TeamEvents;
    readonly users: Users;
    readonly apiLogs: ApiLogs;
    readonly webhookDeliveries: WebhookDeliveries;
    readonly me: MeResource;
    private readonly credential;
    private readonly baseUrl;
    private readonly fetchImpl;
    constructor(options: BotoZapOptions);
    request<T>(method: string, path: string, opts?: RequestOptions): Promise<T>;
    private requestResponse;
    private buildUrl;
    private resolveCredential;
}
type SendFailureDetails = {
    outcome?: "rejected" | "accepted" | "unknown";
    retry?: "backoff" | "after_correction" | "reconcile_first" | "unknown";
    metaCode?: number;
};
declare class BotoZapError extends Error {
    readonly code: string;
    readonly status: number;
    readonly outcome?: SendFailureDetails["outcome"];
    readonly retry?: SendFailureDetails["retry"];
    readonly metaCode?: SendFailureDetails["metaCode"];
    readonly headers?: Record<string, string>;
    constructor(code: string, message: string, status: number, headers?: Record<string, string>, details?: SendFailureDetails);
}
type BotoZapErrorCode = "network_error" | "timeout" | "aborted" | "malformed_response" | "http_error" | "invalid_credential" | "access_token_error" | "invalid_upload_url" | "upload_transport_error" | "invalid_request" | "unsupported_type" | "invalid_reaction" | "missing_reaction_target" | "reaction_target_not_found" | "reaction_target_invalid" | "reaction_target_expired" | "free_form_limit_reached" | "quota_exceeded" | "plan_restricted" | "free_number_cap" | "free_cap" | "feature_unavailable" | "provider_not_enabled" | "insufficient_credit" | "budget_exceeded" | "embedding_unavailable" | "consent_opted_out" | "consent_revoked" | "outside_window" | "window_closed" | "channel_not_supported" | "not_connected" | "ip_not_allowed" | "admin_required" | "gone" | "business_payment_required" | "plan_required" | "slot_limit" | "slot_in_use" | "billing_customer_required" | "sandbox_forbidden" | "forbidden_scope" | "forbidden_oauth_action" | "account_deletion_in_progress" | "invalid_json" | "invalid" | "invalid_pack" | "invalid_document" | "invalid_email" | "credit_not_enabled" | "not_found" | "rate_limited" | "provider_error" | "billing_not_configured" | "unavailable" | "no_inbound_message" | "meta_error" | "sandbox_not_supported" | "connection_inactive" | "reconnect_required" | "coexistence_not_supported" | "meta_rate_limited" | "meta_permission_denied" | "meta_invalid_parameter" | "meta_unavailable" | "meta_unconfirmed" | "saved_unread" | "invalid_picture" | "block_window_closed" | "cannot_block_self" | "blocklist_full" | "contact_other_number" | "reply_target_not_found" | "reply_target_unavailable" | "invalid_voice" | "unsupported_voice" | "history_import_not_available" | "history_import_locked" | "delivery_not_replayable" | "forward_limit_reached" | "replay_rate_limited" | (string & {});
declare const PLAN_ERROR_CODES: readonly [
    "plan_restricted",
    "free_form_limit_reached",
    "free_number_cap",
    "free_cap",
    "feature_unavailable"
];
declare function isPlanError(error: unknown): error is BotoZapError & {
    readonly code: (typeof PLAN_ERROR_CODES)[number];
};
declare function isBusinessPaymentRequired(error: unknown): error is BotoZapError & {
    readonly code: "business_payment_required";
};
declare function isFreeCap(error: unknown): error is BotoZapError & {
    readonly code: "free_cap";
};
declare function isFreeNumberCap(error: unknown): error is BotoZapError & {
    readonly code: "free_number_cap";
};
declare function isConsentOptedOut(error: unknown): error is BotoZapError & {
    readonly code: "consent_opted_out";
};
declare function isConsentRevoked(error: unknown): error is BotoZapError & {
    readonly code: "consent_revoked";
};
declare function isNotConnected(error: unknown): error is BotoZapError & {
    readonly code: "not_connected";
};
export { AI_CONFIGURABLE_PURPOSES, AI_CREDENTIAL_PROVIDERS, AI_OPERATIONS, AI_PURPOSES, AI_VOICE_MODELS, type AccountExport, type AddRecipientsError, type AddRecipientsResult, AgendaConfiguration, AgendaExceptions, type AgendaRecord, Ai, type AiAgent, type AiAgentChannelServing, type AiAgentChannelSync, type AiAgentConfig, type AiAgentConfigRead, type AiAgentCoverage, type AiAgentDiagnostic, type AiAgentFile, type AiAgentFileDetail, type AiAgentFileLookupQuery, type AiAgentFilePatch, type AiAgentInput, type AiAgentSkippedChannel, type AiAgentVersion, AiAgentsResource, type AiAlert, type AiAlertBulkFilters, type AiAlertListItem, AiAlertsResource, type AiArtifactUploadInput, type AiAudioPricing, type AiBinding, type AiBindingTarget, type AiBindingTargetRead, type AiBudget, type AiBudgetInput, type AiCapabilitySignal, type AiCapabilityUsage, type AiCapabilityUsageList, type AiCase, type AiCaseChat, type AiCaseEvent, type AiCaseKind, type AiCaseReply, type AiCaseReplyInput, type AiCaseSource, AiCasesResource, type AiCatalogItems, type AiCatalogModel, type AiCatalogProduct, type AiCatalogSyncInput, type AiCatalogSyncResult, type AiChannelGate, type AiCommercialDecision, type AiCommercialEffect, type AiCommercialJob, type AiCommercialProposal, AiCommercialProposalsResource, type AiCommercialRequest, type AiCommercialSettings, type AiConfigurablePurpose, type AiContactAuthorization, type AiConversationCheckpoint, type AiCredential, AiCredentialsResource, type AiCreditDirection, type AiCreditEntries, type AiCreditEntriesInput, type AiCreditEntry, type AiCreditOverview, type AiCreditPack, type AiCreditReplies, AiCreditResource, type AiCreditTopup, type AiCreditTopupDetail, type AiCreditTopupInput, type AiCreditTopupPix, type AiDiagnosticCheck, type AiDiagnosticStatus, type AiDraftResult, type AiEligibilityOverview, AiEligibilityResource, type AiEligibilitySettings, type AiEnabledProvider, type AiEnrollment, type AiEvolution, AiEvolutionResource, type AiEvolutionSource, type AiExecution, type AiExecutionCitations, type AiExecutionSecurity, AiExecutionsResource, type AiField, AiFilesResource, type AiFlow, type AiFlowGraph, type AiFlowInput, type AiFlowSettings, type AiFlowVersion, type AiFollowupEffect, type AiFollowupEvent, AiFollowupFlowsResource, type AiFollowupPromise, type AiFollowupPromiseDetail, type AiFollowupPromiseStatus, type AiFollowupQueueFilters, type AiFollowupQueuePage, type AiFollowupQueueRow, AiFollowupsResource, type AiGateMode, type AiInference, type AiInferenceOrigin, type AiInferenceOutcome, type AiInferenceSummary, AiInferencesResource, type AiInput, type AiKnowledgeChunk, type AiKnowledgeCitation, type AiKnowledgeConversation, type AiKnowledgeHit, type AiKnowledgeImport, type AiKnowledgePreview, AiKnowledgeResource, type AiKnowledgeSearchDiagnostics, type AiKnowledgeSource, type AiLockableToolId, type AiMemory, type AiMemoryEntry, type AiMemoryEntryEvent, AiMemoryResource, type AiMethodName, type AiModelCatalogSnapshot, type AiModelCatalogSync, type AiNoticeCheck, type AiNoticeEffect, type AiNoticeField, type AiNoticeJob, type AiNoticeSettings, AiNoticesResource, type AiOperation, type AiOperatorMetrics, AiOperatorResource, type AiOutput, type AiPage, type AiPlatformSkill, type AiPlatformSkillComposition, type AiPreparedUpload, type AiProposal, AiProposalsResource, type AiProvider, type AiProviderInfo, type AiProviderModel, AiProvidersResource, type AiPurpose, type AiRate, type AiRateInput, type AiRecord, type AiResourceName, type AiRevision, type AiRouter, type AiRouterConfig, type AiRouterTest, AiRoutersResource, type AiScope, type AiSkill, type AiSkillInput, type AiSkillNearMiss, type AiSkillVersion, AiSkillsResource, type AiSourceKind, type AiStyleAdjustment, type AiStyleAdjustmentId, AiStyleAdjustmentsResource, type AiToolId, type AiTurnPromise, type AiUploadReceiptCallback, AiUploadsResource, AiUsageResource, type AiUsageSummary, type AiUsageTokens, type AiVoice, type AiVoiceModel, AiVoiceResource, type AiVoiceSettings, type AiWindow, type ApiLog, ApiLogs, type Appointment, type AppointmentAvailability, type AppointmentExceptionInput, type AppointmentFields, type AppointmentHistory, type AppointmentQuery, type AppointmentScheduleInput, type AppointmentServiceInput, type AppointmentStatus, Appointments, type Assignment, type AvailabilityQuery, type Billing, type BillingGuarantee, type BillingPlan, BillingResource, BillingSlots, type BlockUserParams, type BlockUserResult, type BlockedUser, BotoZap, BotoZapError, type BotoZapErrorCode, type BotoZapEvent, type BotoZapOptions, type Broadcast, type BroadcastRecipient, type BroadcastRecipientInput, Broadcasts, type BusinessSlot, Calendar, type CalendarConnection, type CalendarJob, type CalendarSelection, type ChannelAccount, type ChannelAccountRef, ChannelAccounts, type CommentAiDeliveryStatus, type CommentRule, type CommentRuleCounters, type CommentRuleMetrics, type CommentRuleMetricsParams, type CommentRuleStatus, type ConnectEmailDomainParams, type ConnectionBilling, type ConnectionBillingOutcome, type ConnectionBillingRefusal, type ConnectionHealthAction, type ConnectionHealthBilling, type ConnectionHealthCheck, type ConnectionHealthCheckCode, type ConnectionHealthCheckStatus, type ConnectionHealthDiagnosis, type ConnectionHealthLocation, type ConnectionHealthPath, type ConnectionHealthPoint, type ConnectionHealthSituation, type Consent, type ConsentChannel, type ConsentOrigin, type ConsentPurpose, type ConsentRequestResult, type ConsentState, type Contact, type ContactConsents, type ContactField, ContactFields, type ContactStage, ContactStages, type ContactWarning, Contacts, type Conversation, type ConversationEntryPoint, type ConversationNote, type ConversationReadResult, type ConversationReferral, type ConversationReminder, type ConversationTypingResult, type ConversationalAutomation, type ConversationalCommand, Conversations, type CreateAppointment, type CreateAssignmentParams, type CreateBroadcastParams, type CreateBusinessSlotOptions, type CreateCommentRuleParams, type CreateContactParams, type CreateCustomerParams, type CreateDemand, type CreateEmailCampaignParams, type CreateEmailContactParams, type CreateEmailPackParams, type CreateExportParams, type CreateMessageRuleParams, type CreateOpportunity, type CreateQrCodeParams, type CreateSetupLinkParams, type CreateTemplateParams, type CreateWebhookParams, type CrmActivity, type CrmConversation, type CrmFields, type CrmImport, type CrmImportResult, type CrmImportRow, type CrmMetadata, type CrmQuery, type CrmRecord, CrmResource, type CursorList, type CursorPaging, type CursorParams, type Customer, type CustomerBusinessSlot, Customers, type DeleteCommentRuleResult, type DeleteMessageRuleResult, type DeletedTemplate, type Demand, type DemandFields, type EmailCampaign, type EmailCampaignAudience, type EmailCampaignBlock, type EmailCampaignContent, type EmailCampaignNumbers, type EmailCampaignRecipient, type EmailCampaignSummary, EmailCampaigns, type EmailDomain, type EmailDomainDnsRecord, type EmailPack, type EmailPackPix, EmailPacks, type EnableJourneyModelParams, type EventList, type EventPaging, Events, type ExportDownload, type ExportFormat, type ExportScope, type ExportStatus, Exports, type FixedRuleMessage, type HistoryImport, type HistoryImportStatus, type HistoryImportWindowDays, Inbox, type InboxMutation, type InboxMutationResult, type InboxState, type InboxTools, type InitialConsent, type InstagramCommentAi, type InstagramCommentAiAutomation, type InstagramCommentAiRepliedEvent, type InstagramCommentAiRun, type InstagramConnection, type InstagramGenericElement, type InstagramIceBreaker, type InstagramInteractiveButton, type InstagramInteractiveButtonPayload, type InstagramInteractiveGenericPayload, type InstagramInteractivePayload, type InstagramPersistentMenuItem, type InstagramTokenStatus, type InteractiveButtonPayload, type InteractiveCtaUrlPayload, type InteractiveHeader, type InteractiveListPayload, type InteractivePayload, type Journey, type JourneyCatalogItem, type JourneyCatalogSegment, type JourneyCatalogTrigger, type JourneyConfig, type JourneyEnrollment, type JourneyModelEnableResult, type JourneyQuery, type JourneyRun, type JourneyStep, Journeys, type ListApiLogsParams, type ListBroadcastsParams, type ListChannelAccountsParams, type ListContactsParams, type ListConversationsParams, type ListEmailCampaignRecipientsParams, type ListEmailCampaignsParams, type ListEventsParams, type ListMessagesParams, type ListMetaHourlyParams, type ListPhoneNumbersParams, type ListRecipientsParams, type ListTeamEventsParams, type ListTemplatesParams, type ListWebhookDeliveriesParams, type Me, MeResource, Media, type MediaAsset, type MediaUploadResult, type Message, type MessageChannel, type MessageContent, type MessageEdit, type MessageReplyTo, type MessageRule, type MessageRuleAction, type MessageRuleQrParams, type MessageRuleTrigger, type MessageSort, type MessageSource, type MessageStatus, type MessageVersion, Messages, type MessengerProfile, type MessengerProfileConfig, type MetaCostCategory, type MetaCostDay, type MetaCostEstimate, type MetaCostGroup, type MetaCostReport, type MetaCostSource, type MetaCostSync, type MetaCostUnavailableReason, type MetaCostsParams, type MetaWebhookHour, type OffsetList, type OffsetMeta, type OffsetParams, type Opportunity, type OpportunityFields, PLAN_ERROR_CODES, type PendingSend, type PendingSendMarkResult, type PhoneNumber, PhoneNumberBlockedUsers, type PhoneNumberHealth, PhoneNumberQrCodes, type PhoneNumberSyncFailure, type PhoneNumberSyncResult, PhoneNumbers, type QrImageFormat, type QuickReply, Radar, type RadarEntry, type RadarPage, type RadarQuery, type RecordConsentParams, type ReplyConversationParams, type ReplyToParam, type RequestConsentParams, type RequestOptions, SavedReplies, type SavedReply, type SavedReplyInput, type SavedReplyMessage, type SavedReplyQuery, type ScheduleBroadcastParams, type ScheduleEmailCampaignParams, type SendAudioParams, type SendDocumentParams, type SendFailureDetails, type SendImageParams, type SendInteractiveParams, type SendLocationParams, type SendMediaParams, type SendOptions, type SendReactionParams, type SendReactionResult, type SendResult, type SendTemplateParams, type SendTextParams, type SendVideoParams, type SetHistoryImportParams, type SetupLink, type SetupLinkTheme, type SetupLinkThemeConfig, type StageColor, type StageRule, type StageRuleInput, type SyncPhoneNumbersParams, type SyncTemplatesParams, type TeamEvent, type TeamEventActor, type TeamEventTarget, TeamEvents, type Template, type TemplatePayload, type TemplateSyncResult, Templates, type UnblockUserResult, type UpdateAppointment, type UpdateBroadcastParams, type UpdateCommentAiParams, type UpdateCommentRuleParams, type UpdateContactParams, type UpdateConversationalAutomationParams, type UpdateCustomerParams, type UpdateEmailCampaignParams, type UpdateMessageRuleParams, type UpdateMessengerProfileParams, type UpdatePhoneNumberParams, type UpdateSetupLinkParams, type UpdateTemplateParams, type UpdateWebhookParams, type UpdateWhatsAppProfileParams, type UploadMediaParams, type UploadProfilePhotoParams, Usage, type User, Users, WEBHOOK_CATEGORIES, type Webhook, type WebhookAuthorizationHeaders, type WebhookCategory, type WebhookChannelHealth, type WebhookChannelHealthStatus, WebhookDeliveries, type WebhookDelivery, type WebhookDeliveryReplay, type WebhookDeliveryStatus, type WebhookSubscription, type WebhookSubscriptionState, Webhooks, type WhatsAppBusinessProfile, type WhatsAppBusinessVertical, type WhatsAppQrCode, isBusinessPaymentRequired, isConsentOptedOut, isConsentRevoked, isFreeCap, isFreeNumberCap, isNotConnected, isPlanError };
