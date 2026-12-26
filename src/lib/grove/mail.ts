export const MAIL_ACCOUNT_EMAILS = [
  "jesusschool711@gmail.com",
  "jesus913@ucsb.edu",
  "doulakit@vigilplace.com",
] as const;

export type MailAccountEmail = (typeof MAIL_ACCOUNT_EMAILS)[number];

export const MAIL_PERSONAS = ["everyday", "scholar", "studio"] as const;
export type MailPersona = (typeof MAIL_PERSONAS)[number];

export const MAIL_ACTION_TYPES = [
  "mark_read",
  "mark_unread",
  "star",
  "unstar",
  "archive",
  "unarchive",
  "reply_draft",
  "sync_now",
] as const;
export type MailActionType = (typeof MAIL_ACTION_TYPES)[number];

export const MAIL_ACTION_STATUSES = ["pending", "applied", "failed"] as const;
export type MailActionStatus = (typeof MAIL_ACTION_STATUSES)[number];

export const MAIL_FILTERS = ["all", "unread", "starred", "archived"] as const;
export type MailFilter = (typeof MAIL_FILTERS)[number];

/** How many inbox rows stay visible before the Mailroom list scrolls inside. */
export const MAIL_LIST_VISIBLE_ROWS = 8;

export type CourierPose = "sleep" | "idle" | "busy" | "selected" | "wave" | "hop";

export type InboxUrgency = "empty" | "calm" | "active" | "urgent";

export type MailAccountSeed = {
  email: MailAccountEmail;
  label: string;
  persona: MailPersona;
};

export const MAIL_ACCOUNT_SEEDS: MailAccountSeed[] = [
  { email: "jesusschool711@gmail.com", label: "Everyday Courier", persona: "everyday" },
  { email: "jesus913@ucsb.edu", label: "Campus Scholar", persona: "scholar" },
  { email: "doulakit@vigilplace.com", label: "Studio Partner", persona: "studio" },
];

export type MailAccount = {
  email: string;
  label: string;
  persona: MailPersona;
  connected: boolean;
  lastSyncedAt: string | null;
  unreadCount: number;
  updatedAt: string | null;
  displayName: string;
};

export type MailMessage = {
  id: string;
  accountEmail: string;
  externalId: string;
  threadId: string | null;
  fromName: string;
  fromEmail: string;
  toEmail: string;
  subject: string;
  snippet: string;
  bodyText: string;
  receivedAt: string;
  isUnread: boolean;
  isStarred: boolean;
  isArchived: boolean;
  updatedAt: string | null;
};

export type MailAction = {
  id: string;
  accountEmail: string;
  messageId: string | null;
  externalId: string | null;
  actionType: MailActionType;
  payload: Record<string, unknown>;
  status: MailActionStatus;
  createdAt: string;
  appliedAt: string | null;
};

export type MailState = {
  accounts: MailAccount[];
  messages: MailMessage[];
  pendingActions: MailAction[];
  pendingActionCount: number;
};

export type MailSyncAccountInput = {
  email: string;
  label?: string;
  persona?: MailPersona;
  connected?: boolean;
  lastSyncedAt?: string;
  unreadCount?: number;
};

export type MailSyncMessageInput = {
  id?: string;
  accountEmail: string;
  externalId: string;
  threadId?: string;
  fromName?: string;
  fromEmail?: string;
  toEmail?: string;
  subject?: string;
  snippet?: string;
  bodyText?: string;
  receivedAt?: string;
  isUnread?: boolean;
  isStarred?: boolean;
  isArchived?: boolean;
};

export type MailSyncPush = {
  accounts: MailSyncAccountInput[];
  messages: MailSyncMessageInput[];
  appliedActionIds: string[];
  pullOnly?: boolean;
};

export type MailActionInput = {
  accountEmail: string;
  messageId?: string;
  actionType: MailActionType;
  payload?: Record<string, unknown>;
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeMailEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function isKnownMailAccount(email: string): email is MailAccountEmail {
  return (MAIL_ACCOUNT_EMAILS as readonly string[]).includes(normalizeMailEmail(email));
}

export function seedForEmail(email: string): MailAccountSeed | undefined {
  const normalized = normalizeMailEmail(email);
  return MAIL_ACCOUNT_SEEDS.find((account) => account.email === normalized);
}

export function inboxUrgency(unreadCount: number, persona: MailPersona = "studio"): InboxUrgency {
  if (unreadCount <= 0) return "empty";
  if (persona === "everyday" || persona === "scholar") {
    if (unreadCount <= 9) return "calm";
    if (unreadCount <= 15) return "active";
    return "urgent";
  }
  if (unreadCount <= 3) return "calm";
  if (unreadCount <= 9) return "active";
  return "urgent";
}

export function courierPose(unreadCount: number, selected: boolean, persona: MailPersona = "studio"): CourierPose {
  if (selected) return "selected";
  const urgency = inboxUrgency(unreadCount, persona);
  if (urgency === "empty") return "sleep";
  if (urgency === "calm") return "idle";
  return "busy";
}

export function courierSpeech(
  unreadCount: number,
  latest?: { fromName?: string; fromEmail?: string; subject?: string } | null,
): string {
  if (unreadCount <= 0) return "All caught up";
  const from = latest?.fromName?.trim() || latest?.fromEmail?.trim() || "someone";
  const noun = unreadCount === 1 ? "new" : "new";
  return `${unreadCount} ${noun} — latest from ${from}`;
}

export function latestUnreadMessage(messages: MailMessage[], accountEmail: string): MailMessage | null {
  const email = normalizeMailEmail(accountEmail);
  const unread = messages
    .filter((message) => message.accountEmail === email && message.isUnread && !message.isArchived)
    .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
  return unread[0] ?? null;
}

export function unreadCountFor(messages: MailMessage[], accountEmail: string): number {
  const email = normalizeMailEmail(accountEmail);
  return messages.filter((message) => message.accountEmail === email && message.isUnread && !message.isArchived).length;
}

/** Unread letters in the inbox list currently on screen. Already-read letters are skipped. */
export function displayedUnreadMail(displayed: MailMessage[]): MailMessage[] {
  return displayed.filter((message) => message.isUnread);
}

export function markAllReadDisabled(displayed: MailMessage[]): boolean {
  return displayedUnreadMail(displayed).length === 0;
}

/** One mark_read action per unread displayed letter, matching single-letter triage. */
export function markReadActionsForDisplayed(displayed: MailMessage[]): MailActionInput[] {
  return displayedUnreadMail(displayed).map((message) => ({
    accountEmail: message.accountEmail,
    messageId: message.id,
    actionType: "mark_read",
  }));
}

/** Optimistic Mailroom state after marking every unread letter in the current view. */
export function applyDisplayedMarkRead(state: MailState, displayed: MailMessage[]): MailState {
  const ids = new Set(displayedUnreadMail(displayed).map((message) => message.id));
  if (ids.size === 0) return state;
  const messages = state.messages.map((message) => (ids.has(message.id) ? applyMailTriage(message, "mark_read") : message));
  const accounts = state.accounts.map((account) => ({
    ...account,
    unreadCount: unreadCountFor(messages, account.email),
  }));
  return { ...state, messages, accounts };
}

export function filterMailMessages(
  messages: MailMessage[],
  options: { accountEmail: string; filter: MailFilter; query: string },
): MailMessage[] {
  const email = normalizeMailEmail(options.accountEmail);
  const query = options.query.trim().toLowerCase();
  return messages
    .filter((message) => message.accountEmail === email)
    .filter((message) => {
      if (options.filter === "archived") return message.isArchived;
      if (message.isArchived) return false;
      if (options.filter === "unread") return message.isUnread;
      if (options.filter === "starred") return message.isStarred;
      return true;
    })
    .filter((message) => {
      if (!query) return true;
      const haystack = [message.fromName, message.fromEmail, message.subject, message.snippet, message.bodyText]
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    })
    .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
}

export function applyMailTriage(message: MailMessage, actionType: MailActionType): MailMessage {
  if (actionType === "mark_read") return { ...message, isUnread: false };
  if (actionType === "mark_unread") return { ...message, isUnread: true };
  if (actionType === "star") return { ...message, isStarred: true };
  if (actionType === "unstar") return { ...message, isStarred: false };
  if (actionType === "archive") return { ...message, isArchived: true, isUnread: false };
  if (actionType === "unarchive") return { ...message, isArchived: false };
  return message;
}

export function jotTitleFromMail(message: Pick<MailMessage, "subject" | "snippet">): string {
  const subject = message.subject.trim();
  const snippet = message.snippet.trim();
  if (subject && snippet && snippet !== subject) return `${subject} — ${snippet}`.slice(0, 180);
  return (subject || snippet || "Mail jot").slice(0, 180);
}

export function calendarNotesFromMail(message: Pick<MailMessage, "fromName" | "fromEmail" | "snippet" | "bodyText">): string {
  const from = message.fromName.trim() || message.fromEmail.trim();
  const body = message.snippet.trim() || message.bodyText.trim();
  return [from ? `From ${from}` : "", body].filter(Boolean).join("\n\n").slice(0, 2000);
}

export function replySubject(subject: string): string {
  const trimmed = subject.trim() || "(no subject)";
  return /^re:\s/i.test(trimmed) ? trimmed : `Re: ${trimmed}`;
}

/** Accept a single action body or `{ actions: [...] }` for a Mark-all-read batch. */
export function readMailActionsInput(input: unknown): MailActionInput[] {
  const body = asRecord(input);
  if (body && Array.isArray(body.actions)) {
    if (body.actions.length === 0) throw new Error("At least one mail action is required.");
    if (body.actions.length > 200) throw new Error("Mail action batch is too large.");
    return body.actions.map((item) => readMailActionInput(item));
  }
  return [readMailActionInput(input)];
}

export function readMailActionInput(input: unknown): MailActionInput {
  const body = asRecord(input);
  if (!body) throw new Error("Action body must be an object.");
  const accountEmail = normalizeMailEmail(text(body.accountEmail) || text(body.account_email));
  const actionType = text(body.actionType) || text(body.action_type);
  if (!isKnownMailAccount(accountEmail)) throw new Error("Unknown mail account.");
  if (!(MAIL_ACTION_TYPES as readonly string[]).includes(actionType)) throw new Error("Unknown mail action.");
  const messageId = text(body.messageId) || text(body.message_id) || undefined;
  if (actionType !== "sync_now" && !messageId) throw new Error("Message id is required.");
  const payload = asRecord(body.payload) ?? {};
  if (actionType === "reply_draft") {
    const replyBody = text(payload.body).trim();
    const to = text(payload.to).trim();
    if (!replyBody) throw new Error("Reply body is required.");
    if (!to) throw new Error("Reply recipient is required.");
  }
  return {
    accountEmail,
    messageId,
    actionType: actionType as MailActionType,
    payload,
  };
}

export function readMailSyncPush(input: unknown): MailSyncPush {
  const body = asRecord(input);
  if (!body) throw new Error("Sync body must be an object.");
  const accounts = Array.isArray(body.accounts) ? body.accounts.map(readSyncAccount) : [];
  const messages = Array.isArray(body.messages) ? body.messages.map(readSyncMessage) : [];
  const appliedActionIds = Array.isArray(body.appliedActionIds)
    ? body.appliedActionIds.map((value) => text(value).trim()).filter(Boolean)
    : Array.isArray(body.applied_action_ids)
      ? body.applied_action_ids.map((value) => text(value).trim()).filter(Boolean)
      : [];
  if (accounts.length > 20 || messages.length > 2000 || appliedActionIds.length > 500) {
    throw new Error("Sync payload is too large.");
  }
  const pullOnly = body.pullOnly === true || body.pull_only === true;
  return pullOnly ? { accounts, messages, appliedActionIds, pullOnly: true } : { accounts, messages, appliedActionIds };
}

function readSyncAccount(value: unknown): MailSyncAccountInput {
  const row = asRecord(value);
  if (!row) throw new Error("Invalid mail account.");
  const email = normalizeMailEmail(text(row.email));
  if (!EMAIL.test(email) || !isKnownMailAccount(email)) throw new Error("Unknown mail account.");
  const personaRaw = text(row.persona);
  const seed = seedForEmail(email);
  return {
    email,
    label: text(row.label) || seed?.label,
    persona: (MAIL_PERSONAS as readonly string[]).includes(personaRaw) ? (personaRaw as MailPersona) : seed?.persona,
    connected: row.connected === false ? false : true,
    lastSyncedAt: text(row.lastSyncedAt) || text(row.last_synced_at) || undefined,
    unreadCount: typeof row.unreadCount === "number" ? row.unreadCount : typeof row.unread_count === "number" ? row.unread_count : undefined,
  };
}

function readSyncMessage(value: unknown): MailSyncMessageInput {
  const row = asRecord(value);
  if (!row) throw new Error("Invalid mail message.");
  const accountEmail = normalizeMailEmail(text(row.accountEmail) || text(row.account_email));
  const externalId = text(row.externalId) || text(row.external_id) || text(row.id);
  if (!isKnownMailAccount(accountEmail) || !externalId) throw new Error("Message is missing required fields.");
  return {
    id: text(row.id) || undefined,
    accountEmail,
    externalId,
    threadId: text(row.threadId) || text(row.thread_id) || undefined,
    fromName: text(row.fromName) || text(row.from_name) || undefined,
    fromEmail: text(row.fromEmail) || text(row.from_email) || undefined,
    toEmail: text(row.toEmail) || text(row.to_email) || undefined,
    subject: text(row.subject) || undefined,
    snippet: text(row.snippet) || undefined,
    bodyText: text(row.bodyText) || text(row.body_text) || text(row.body) || undefined,
    receivedAt: text(row.receivedAt) || text(row.received_at) || undefined,
    isUnread: boolish(row.isUnread ?? row.is_unread),
    isStarred: boolish(row.isStarred ?? row.is_starred),
    isArchived: boolish(row.isArchived ?? row.is_archived),
  };
}

function boolish(value: unknown): boolean | undefined {
  if (value === true || value === "true" || value === 1) return true;
  if (value === false || value === "false" || value === 0) return false;
  return undefined;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}
