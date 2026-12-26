import { formatDistanceToNowStrict, parseISO } from "date-fns";
import { CalendarPlus, Mail, MailOpen, MoreHorizontal, NotebookPen, RefreshCw, Reply, Star, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { isStaticPagesRuntime } from "@/lib/grove/google-calendar";
import {
  MAIL_FILTERS,
  MAIL_LIST_VISIBLE_ROWS,
  applyDisplayedMarkRead,
  calendarNotesFromMail,
  courierSpeech,
  filterMailMessages,
  jotTitleFromMail,
  latestUnreadMessage,
  markAllReadDisabled,
  markReadActionsForDisplayed,
  replySubject,
  unreadCountFor,
  type MailAccount,
  type MailAction,
  type MailFilter,
  type MailMessage,
  type MailPersona,
  type MailState,
} from "@/lib/grove/mail";
import { defaultMailCharacterName } from "@/lib/grove/mail-character-name";
import {
  idleMailSearchPulse,
  MAIL_SEARCH_PULSE_MS,
  settleMailSearchPulse,
  triggerMailSearchPulse,
} from "@/lib/grove/mail-search-pulse";
import { useGrove } from "@/lib/grove/store";
import { MailStage } from "./mail-stage";
import { Button, fieldClass, useEscape } from "./ui";

const EMPTY_STATE: MailState = { accounts: [], messages: [], pendingActions: [], pendingActionCount: 0 };

const FALLBACK_ACCOUNTS: MailAccount[] = [
  fallbackAccount("jesusschool711@gmail.com", "Everyday Courier", "everyday"),
  fallbackAccount("jesus913@ucsb.edu", "Campus Scholar", "scholar"),
  fallbackAccount("doulakit@vigilplace.com", "Studio Partner", "studio"),
];

export function Mailroom({
  selectedDay,
  onSendToCalendar,
}: {
  selectedDay: string;
  onSendToCalendar: (draft: { title: string; description: string }) => void;
}) {
  const addJot = useGrove((state) => state.addJot);
  const [state, setState] = useState<MailState>(EMPTY_STATE);
  const [status, setStatus] = useState<"loading" | "ready" | "error" | "pages">("loading");
  const [error, setError] = useState("");
  const [selectedEmail, setSelectedEmail] = useState<string | null>(null);
  const [openMessageId, setOpenMessageId] = useState<string | null>(null);
  const [filter, setFilter] = useState<MailFilter>("all");
  const [query, setQuery] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [jotNote, setJotNote] = useState("");
  const [searchPulse, setSearchPulse] = useState(idleMailSearchPulse);
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyFocusToken, setReplyFocusToken] = useState(0);
  const [markingAll, setMarkingAll] = useState(false);
  const [markAllDone, setMarkAllDone] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const staticSite = isStaticPagesRuntime();

  useEffect(() => {
    if (!searchPulse.active) return;
    const timer = window.setTimeout(() => {
      setSearchPulse((current) => settleMailSearchPulse(current));
    }, MAIL_SEARCH_PULSE_MS);
    return () => window.clearTimeout(timer);
  }, [searchPulse.active, searchPulse.token]);

  useEffect(() => {
    const node = searchInputRef.current;
    if (!node) return;
    node.classList.remove("mail-search-pulse");
    if (!searchPulse.active) return;
    void node.offsetWidth;
    node.classList.add("mail-search-pulse");
  }, [searchPulse.active, searchPulse.token, selectedEmail]);

  async function load() {
    if (staticSite) {
      setStatus("pages");
      return;
    }
    try {
      const response = await fetch("/api/mail/state", { headers: { accept: "application/json" } });
      const body = (await response.json()) as MailState & { ok?: boolean; error?: string };
      if (!response.ok || body.ok === false) throw new Error(body.error || "Could not load the mailroom.");
      setState({
        accounts: body.accounts ?? [],
        messages: body.messages ?? [],
        pendingActions: body.pendingActions ?? [],
        pendingActionCount: body.pendingActionCount ?? 0,
      });
      setStatus("ready");
      setError("");
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "Could not load the mailroom.");
    }
  }

  useEffect(() => {
    void load();
  }, [staticSite]);

  useEffect(() => {
    if (!markAllDone) return;
    const timer = window.setTimeout(() => setMarkAllDone(false), 1600);
    return () => window.clearTimeout(timer);
  }, [markAllDone]);

  const accounts = state.accounts.length ? state.accounts : FALLBACK_ACCOUNTS;

  const selectedAccount = accounts.find((account) => account.email === selectedEmail) ?? null;
  const visible = selectedAccount
    ? filterMailMessages(state.messages, { accountEmail: selectedAccount.email, filter, query })
    : [];
  const openMessage = state.messages.find((message) => message.id === openMessageId) ?? null;
  const pendingReplyIds = useMemo(
    () => new Set(state.pendingActions.filter((action) => action.actionType === "reply_draft").map((action) => action.messageId)),
    [state.pendingActions],
  );

  async function postMailAction(
    action:
      | {
          accountEmail: string;
          messageId?: string;
          actionType: MailAction["actionType"];
          payload?: Record<string, unknown>;
        }
      | {
          actions: Array<{
            accountEmail: string;
            messageId?: string;
            actionType: MailAction["actionType"];
            payload?: Record<string, unknown>;
          }>;
        },
  ): Promise<MailState> {
    const response = await fetch("/api/mail/action", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(action),
    });
    const body = (await response.json()) as MailState & { ok?: boolean; error?: string };
    if (!response.ok || body.ok === false) throw new Error(body.error || "Could not save that mail action.");
    return {
      accounts: body.accounts ?? [],
      messages: body.messages ?? [],
      pendingActions: body.pendingActions ?? [],
      pendingActionCount: body.pendingActionCount ?? 0,
    };
  }

  async function queue(action: {
    accountEmail: string;
    messageId?: string;
    actionType: MailAction["actionType"];
    payload?: Record<string, unknown>;
  }) {
    setState(await postMailAction(action));
  }

  async function triage(message: MailMessage, actionType: MailAction["actionType"]) {
    setState((current) => optimistic(current, message.id, actionType));
    try {
      await queue({ accountEmail: message.accountEmail, messageId: message.id, actionType });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save that mail action.");
      await load();
    }
  }

  async function markDisplayedRead() {
    const displayed = visible;
    const actions = markReadActionsForDisplayed(displayed);
    if (actions.length === 0 || markingAll || staticSite) return;
    const snapshot = state;
    setMarkingAll(true);
    setMarkAllDone(false);
    setState((current) => applyDisplayedMarkRead(current, displayed));
    try {
      const next = await postMailAction({ actions });
      setState(next);
      setError("");
      setMarkAllDone(true);
    } catch (err) {
      setState(snapshot);
      setMarkAllDone(false);
      setError(err instanceof Error ? err.message : "Could not mark those letters read.");
      await load();
    } finally {
      setMarkingAll(false);
    }
  }

  function openReplyComposer() {
    setReplyOpen(true);
    setReplyFocusToken((token) => token + 1);
  }

  return (
    <section className="mailroom mt-4 rounded-3xl bg-paper p-4 shadow-card sm:p-5" data-mailroom="true">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.18em] text-mute">Mailroom</p>
          <h2 className="font-display text-3xl">Three couriers, one neighborhood</h2>
          <p className="mt-1 max-w-xl text-sm text-mute">
            They share the lane below the calendar. Pick one to read, triage, jot, or send a letter onward.
          </p>
        </div>
        {state.pendingActionCount > 0 ? (
          <span className="rounded-full bg-sand px-3 py-1 text-xs text-clay" data-mail-pending="true">
            {state.pendingActionCount} queued for review
          </span>
        ) : null}
      </div>

      {status === "pages" ? (
        <p className="mt-3 text-sm text-mute">This published copy waits for the live Grove app to sync mail.</p>
      ) : null}
      {status === "error" ? <p className="mt-3 text-sm text-clay">{error}</p> : null}

      <div className="mt-5">
        <MailStage
          accounts={accounts}
          selectedEmail={selectedEmail}
          unreadFor={(email) => {
            const account = accounts.find((item) => item.email === email);
            return unreadCountFor(state.messages, email) || account?.unreadCount || 0;
          }}
          speechFor={(email) => {
            const account = accounts.find((item) => item.email === email);
            const unread = unreadCountFor(state.messages, email) || account?.unreadCount || 0;
            return courierSpeech(unread, latestUnreadMessage(state.messages, email));
          }}
          onSelect={(email) => {
            setSearchPulse((current) => triggerMailSearchPulse(current));
            setSelectedEmail(email);
            setOpenMessageId(null);
            setFilter("all");
            setQuery("");
            setReplyOpen(false);
            setJotNote("");
            setMarkAllDone(false);
          }}
          onRename={async (persona, name) => {
            if (staticSite) return;
            const snapshot = state;
            setState((current) => ({
              ...current,
              accounts: (current.accounts.length ? current.accounts : FALLBACK_ACCOUNTS).map((account) =>
                account.persona === persona
                  ? { ...account, displayName: name ?? defaultMailCharacterName(persona) }
                  : account,
              ),
            }));
            try {
              const response = await fetch("/api/mail/rename", {
                method: "POST",
                headers: { "content-type": "application/json", accept: "application/json" },
                body: JSON.stringify(name == null ? { persona, reset: true } : { persona, name }),
              });
              const body = (await response.json()) as MailState & { ok?: boolean; error?: string };
              if (!response.ok || body.ok === false) throw new Error(body.error || "Could not rename that courier.");
              setState({
                accounts: body.accounts ?? [],
                messages: body.messages ?? [],
                pendingActions: body.pendingActions ?? [],
                pendingActionCount: body.pendingActionCount ?? 0,
              });
              setError("");
            } catch (err) {
              setState(snapshot);
              setError(err instanceof Error ? err.message : "Could not rename that courier.");
              throw err;
            }
          }}
        />
        <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-mute">
          {accounts.map((account) => (
            <span key={account.email} data-sync-status={account.lastSyncedAt ? "synced" : "waiting"}>
              {account.label}: {account.lastSyncedAt ? `Synced ${relative(account.lastSyncedAt)}` : "Waiting for sync"}
            </span>
          ))}
        </p>
      </div>

      {selectedAccount ? (
        <div className="mt-4 rounded-[1.4rem] bg-cream p-3 sm:p-4" data-mail-panel={selectedAccount.email}>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <input
              ref={searchInputRef}
              className={cn(fieldClass, "min-w-0 flex-1", searchPulse.active && "mail-search-pulse")}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setMarkAllDone(false);
              }}
              placeholder="Search this inbox"
              aria-label="Search this inbox"
              data-mail-search="true"
              data-mail-search-pulse={searchPulse.active ? String(searchPulse.token) : "false"}
            />
            <Button
              variant="quiet"
              className="shrink-0"
              disabled={syncing || staticSite}
              onClick={() => {
                setSyncing(true);
                void queue({ accountEmail: selectedAccount.email, actionType: "sync_now" })
                  .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not queue a sync."))
                  .finally(() => setSyncing(false));
              }}
            >
              <RefreshCw className={cn("size-4", syncing && "animate-spin")} aria-hidden="true" />
              Sync now
            </Button>
          </div>

          {openMessage ? (
            <MailActionBar
              message={openMessage}
              onCloseInbox={() => {
                setSelectedEmail(null);
                setOpenMessageId(null);
                setFilter("all");
                setQuery("");
                setReplyOpen(false);
                setSearchPulse((current) => settleMailSearchPulse(current));
              }}
              onTriage={(actionType) => void triage(openMessage, actionType)}
              onJot={() => {
                addJot(jotTitleFromMail(openMessage), selectedDay, "none");
                setJotNote("Saved as a jot on the selected day.");
              }}
              onCalendar={() =>
                onSendToCalendar({
                  title: openMessage.subject.trim() || "Mail event",
                  description: calendarNotesFromMail(openMessage),
                })
              }
              onReply={openReplyComposer}
            />
          ) : null}

          <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Mail filters">
            {MAIL_FILTERS.filter((item) => item !== "archived").map((item) => (
              <button
                key={item}
                type="button"
                className={cn("h-9 rounded-full px-3 text-sm capitalize", filter === item ? "bg-teal text-paper" : "bg-paper text-mute")}
                aria-pressed={filter === item}
                onClick={() => {
                  setFilter(item);
                  setMarkAllDone(false);
                }}
              >
                {item}
              </button>
            ))}
            <button
              type="button"
              className={cn(
                "h-9 shrink-0 rounded-full px-2 text-sm sm:px-3",
                markAllDone ? "bg-mist text-teal-deep" : "bg-paper text-ink",
                (markAllReadDisabled(visible) || markingAll || staticSite) && !markAllDone && "opacity-40",
              )}
              disabled={markAllReadDisabled(visible) || markingAll || staticSite}
              aria-label={markAllDone ? "Marked read" : "Mark all read"}
              data-mail-mark-all-read="true"
              onClick={() => void markDisplayedRead()}
            >
              {markAllDone ? "Marked read" : "Mark all read"}
            </button>
          </div>

          {openMessage ? (
            <MailReader
              message={openMessage}
              queuedReply={pendingReplyIds.has(openMessage.id)}
              replyOpen={replyOpen || pendingReplyIds.has(openMessage.id)}
              replyFocusToken={replyFocusToken}
              onBack={() => {
                setOpenMessageId(null);
                setReplyOpen(false);
              }}
              onReply={async (draft) => {
                await queue({
                  accountEmail: openMessage.accountEmail,
                  messageId: openMessage.id,
                  actionType: "reply_draft",
                  payload: draft,
                });
              }}
            />
          ) : visible.length === 0 ? (
            <p className="mt-4 text-sm text-mute" data-mail-empty="true">
              {selectedAccount.lastSyncedAt ? "No letters match this view." : "Waiting for the first inbox sync. The courier is ready when letters arrive."}
            </p>
          ) : (
            <ul
              className="rail-panel mail-list mt-3 divide-y divide-line/80"
              data-mail-list="true"
              data-mail-list-visible={MAIL_LIST_VISIBLE_ROWS}
              style={
                {
                  "--mail-list-visible": MAIL_LIST_VISIBLE_ROWS,
                  minHeight: 0,
                  overflowY: "auto",
                } as CSSProperties
              }
            >
              {visible.map((message) => (
                <li key={message.id}>
                  <button
                    type="button"
                    className="flex h-full min-h-[5.25rem] w-full items-start gap-3 py-3 text-left"
                    onClick={() => {
                      setOpenMessageId(message.id);
                      setReplyOpen(false);
                    }}
                  >
                    <span className={cn("mt-2 size-2 shrink-0 rounded-full", message.isUnread ? "bg-teal" : "bg-transparent")} aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className={cn("truncate text-sm", message.isUnread ? "font-semibold" : "font-medium")}>
                          {message.fromName || message.fromEmail || "Unknown sender"}
                        </span>
                        <span className="shrink-0 text-[11px] text-mute">{relative(message.receivedAt)}</span>
                      </span>
                      <span className="block truncate text-sm text-ink">{message.subject || "(no subject)"}</span>
                      <span className="block truncate text-xs text-mute">{message.snippet}</span>
                    </span>
                    {message.isStarred ? <Star className="mt-1 size-4 fill-clay text-clay" aria-label="Starred" /> : null}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {jotNote ? <p className="mt-2 text-xs text-teal-deep">{jotNote}</p> : null}
          <button
            type="button"
            className="mt-3 text-sm text-teal-deep"
            onClick={() => {
              setSelectedEmail(null);
              setOpenMessageId(null);
              setFilter("all");
              setQuery("");
              setReplyOpen(false);
              setSearchPulse((current) => settleMailSearchPulse(current));
            }}
          >
            Close inbox
          </button>
        </div>
      ) : null}
    </section>
  );
}

function MailActionBar({
  message,
  onCloseInbox,
  onTriage,
  onJot,
  onCalendar,
  onReply,
}: {
  message: MailMessage;
  onCloseInbox: () => void;
  onTriage: (actionType: MailAction["actionType"]) => void;
  onJot: () => void;
  onCalendar: () => void;
  onReply: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEscape(menuOpen, () => setMenuOpen(false));

  useEffect(() => {
    setMenuOpen(false);
  }, [message.id]);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointer = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    window.addEventListener("pointerdown", onPointer);
    return () => window.removeEventListener("pointerdown", onPointer);
  }, [menuOpen]);

  function run(action: () => void) {
    action();
    setMenuOpen(false);
  }

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2" data-mail-actions="true">
      <button
        type="button"
        className="mail-close-inbox inline-flex size-8 min-h-8 min-w-8 items-center justify-center rounded-full text-[#dc2626] hover:bg-red-50"
        aria-label="Close inbox"
        title="Close inbox"
        data-mail-close-inbox="true"
        onClick={onCloseInbox}
      >
        <X className="size-4" aria-hidden="true" />
      </button>
      <Button
        variant="quiet"
        data-mail-mark-read="true"
        onClick={() => onTriage(message.isUnread ? "mark_read" : "mark_unread")}
      >
        {message.isUnread ? <MailOpen className="size-4" /> : <Mail className="size-4" />}
        {message.isUnread ? "Mark as read" : "Mark as unread"}
      </Button>
      <div className="relative" ref={menuRef}>
        <button
          type="button"
          className="inline-flex size-11 items-center justify-center rounded-full bg-paper text-ink shadow-card hover:shadow-card-hover"
          aria-label="More mail actions"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          data-mail-more-actions="true"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <MoreHorizontal className="size-5" aria-hidden="true" />
        </button>
        {menuOpen ? (
          <div
            role="menu"
            aria-label="More mail actions"
            data-mail-action-menu="true"
            className="absolute right-0 z-30 mt-2 w-56 max-w-[min(14rem,calc(100vw-2rem))] rounded-2xl bg-paper p-1 shadow-card"
          >
            <MailMenuItem
              label={message.isStarred ? "Unstar" : "Star"}
              icon={<Star className={cn("size-4", message.isStarred && "fill-clay text-clay")} />}
              onClick={() => run(() => onTriage(message.isStarred ? "unstar" : "star"))}
            />
            <MailMenuItem label="Turn into Jot" icon={<NotebookPen className="size-4" />} onClick={() => run(onJot)} />
            <MailMenuItem label="Send to Calendar" icon={<CalendarPlus className="size-4" />} onClick={() => run(onCalendar)} />
            <MailMenuItem label="Reply" icon={<Reply className="size-4" />} onClick={() => run(onReply)} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function MailMenuItem({
  label,
  icon,
  onClick,
}: {
  label: string;
  icon: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      className="flex h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-sm text-ink hover:bg-mist"
      onClick={onClick}
    >
      {icon}
      {label}
    </button>
  );
}

function MailReader({
  message,
  queuedReply,
  replyOpen,
  replyFocusToken,
  onBack,
  onReply,
}: {
  message: MailMessage;
  queuedReply: boolean;
  replyOpen: boolean;
  replyFocusToken: number;
  onBack: () => void;
  onReply: (draft: { to: string; subject: string; body: string }) => Promise<void>;
}) {
  const [reply, setReply] = useState("");
  const [queued, setQueued] = useState(queuedReply);
  const [replyError, setReplyError] = useState("");
  const replyRef = useRef<HTMLTextAreaElement>(null);
  const thread = message.threadId ? `Thread ${message.threadId}` : "Single letter";

  useEffect(() => {
    setReply("");
    setQueued(queuedReply);
    setReplyError("");
  }, [message.id, queuedReply]);

  useEffect(() => {
    if (!replyOpen || replyFocusToken === 0) return;
    replyRef.current?.focus();
  }, [replyOpen, replyFocusToken]);

  return (
    <article className="mt-4 rounded-3xl bg-paper p-4 shadow-card" data-mail-reader={message.id}>
      <button type="button" className="text-sm text-teal-deep" onClick={onBack}>
        Back to inbox
      </button>
      <h3 className="mt-2 font-display text-2xl">{message.subject || "(no subject)"}</h3>
      <p className="mt-1 text-sm text-mute">
        From {message.fromName || message.fromEmail} · To {message.toEmail || message.accountEmail}
      </p>
      <p className="text-xs text-mute">
        {relative(message.receivedAt)} · {thread}
      </p>
      <p className="mt-4 whitespace-pre-wrap text-sm leading-6">{message.bodyText || message.snippet}</p>
      {queued && !replyOpen ? (
        <span className="mt-4 inline-flex rounded-full bg-sand px-3 py-1 text-xs text-clay" data-reply-queued="true">
          Queued for review
        </span>
      ) : null}
      {replyOpen ? (
        <form
          className="mt-4 space-y-2"
          data-mail-reply="true"
          onSubmit={(event) => {
            event.preventDefault();
            if (!reply.trim()) return;
            setReplyError("");
            void onReply({
              to: message.fromEmail,
              subject: replySubject(message.subject),
              body: reply.trim(),
            })
              .then(() => {
                setQueued(true);
                setReply("");
              })
              .catch((err: unknown) => setReplyError(err instanceof Error ? err.message : "Could not queue that reply."));
          }}
        >
          <p className="text-sm text-mute">
            Reply to {message.fromEmail || message.fromName} · {replySubject(message.subject)}
          </p>
          <textarea
            ref={replyRef}
            className="min-h-24 w-full rounded-2xl border border-line bg-cream px-3 py-2 text-sm text-ink"
            value={reply}
            onChange={(event) => setReply(event.target.value)}
            placeholder="Write a reply draft"
            aria-label="Reply draft"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={!reply.trim()}>
              <Reply className="size-4" />
              Queue reply draft
            </Button>
            {queued ? (
              <span className="rounded-full bg-sand px-3 py-1 text-xs text-clay" data-reply-queued="true">
                Queued for review
              </span>
            ) : null}
          </div>
          {replyError ? <p className="text-sm text-clay">{replyError}</p> : null}
        </form>
      ) : null}
    </article>
  );
}

function optimistic(state: MailState, messageId: string, actionType: MailAction["actionType"]): MailState {
  const messages = state.messages.map((message) => {
    if (message.id !== messageId) return message;
    if (actionType === "mark_read") return { ...message, isUnread: false };
    if (actionType === "mark_unread") return { ...message, isUnread: true };
    if (actionType === "star") return { ...message, isStarred: true };
    if (actionType === "unstar") return { ...message, isStarred: false };
    if (actionType === "archive") return { ...message, isArchived: true, isUnread: false };
    if (actionType === "unarchive") return { ...message, isArchived: false };
    return message;
  });
  const accounts = state.accounts.map((account) => ({
    ...account,
    unreadCount: unreadCountFor(messages, account.email),
  }));
  return { ...state, messages, accounts };
}

function fallbackAccount(email: string, label: string, persona: MailPersona): MailAccount {
  return {
    email,
    label,
    persona,
    connected: false,
    lastSyncedAt: null,
    unreadCount: 0,
    updatedAt: null,
    displayName: defaultMailCharacterName(persona),
  };
}

function relative(iso: string): string {
  const date = parseISO(iso);
  if (Number.isNaN(date.getTime())) return "just now";
  return formatDistanceToNowStrict(date, { addSuffix: true });
}
