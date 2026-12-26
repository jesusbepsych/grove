import { Link } from "@tanstack/react-router";
import { format, parseISO } from "date-fns";
import { ArrowUp, Check, Copy, NotebookPen, ScrollText } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/cn";
import {
  DISPATCH_BACK_TO_TOP_PX,
  dispatchSnippet,
  filterDispatchesByRoutine,
  jotTitleFromDispatch,
  routineNamesFor,
  type BotDispatch,
} from "@/lib/grove/dispatches";
import { poseWithLiveRun, type BotLiveStatusView } from "@/lib/grove/live-status";
import { dayKey, figurePose, rosterNextStatus } from "@/lib/grove/model";
import { useGrove } from "@/lib/grove/store";
import type { Bot } from "@/lib/grove/types";
import { DispatchMarkdown } from "./dispatch-markdown";
import { DispatchArrivedBadge, LiveRunBeacon, LiveRunQuestTag } from "./live-run";
import { Robot } from "./robot";
import { Button, useEscape } from "./ui";
import { matchDispatchInvoice } from "@/lib/grove/use-invoices";
import { resolveBotCharacter } from "@/lib/grove/bot-characters";

export function DispatchUnreadPip({
  count,
  onOpen,
  inline = false,
}: {
  count: number;
  onOpen: () => void;
  inline?: boolean;
}) {
  if (count <= 0) return null;
  return (
    <button
      type="button"
      onClick={onOpen}
      className={
        inline
          ? "dispatch-unread-pip inline-flex min-w-6 items-center justify-center gap-1 rounded-full bg-cream px-2 py-1 text-[11px] font-medium text-teal-deep tabular-nums ring-1 ring-teal/50"
          : "dispatch-unread-pip absolute top-12 left-3 z-10 inline-flex min-w-6 items-center justify-center gap-1 rounded-full bg-cream px-2 py-1 text-[11px] font-medium text-teal-deep tabular-nums ring-1 ring-teal/50"
      }
      aria-label={`${count} unread ${count === 1 ? "dispatch" : "dispatches"}`}
      data-dispatch-pip=""
    >
      <ScrollText className="size-3" aria-hidden="true" />
      <span>{count}</span>
    </button>
  );
}

export function DispatchCodex({
  bots,
  bot,
  now,
  feed,
  status,
  error,
  markRead,
  liveByBotId,
  liveNowMs,
  arrivedBotIds,
  onSelectBot,
  onClose,
}: {
  bots: Bot[];
  bot: Bot;
  now: Date;
  feed: { dispatches: BotDispatch[]; unreadByBotId: Record<string, number> };
  status: "loading" | "ready" | "error" | "pages";
  error: string;
  markRead: (input: { id?: string; botId?: string }) => Promise<void>;
  liveByBotId: Record<string, BotLiveStatusView>;
  liveNowMs: number;
  arrivedBotIds: Record<string, number>;
  onSelectBot: (botId: string) => void;
  onClose: () => void;
}) {
  const addJot = useGrove((state) => state.addJot);
  const [routineFilter, setRoutineFilter] = useState<string>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [jotNote, setJotNote] = useState("");
  const [actionError, setActionError] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [ledgerInvoiceId, setLedgerInvoiceId] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const readerRef = useRef<HTMLDivElement>(null);
  const unread = feed.unreadByBotId[bot.id] ?? 0;
  const liveStatus = liveByBotId[bot.id];
  const liveRunning = liveStatus?.status === "running";
  const arrived = Boolean(arrivedBotIds[bot.id]);
  const pose = poseWithLiveRun(figurePose(bot, now), liveRunning);
  const botDispatches = useMemo(
    () => feed.dispatches.filter((dispatch) => dispatch.botId === bot.id),
    [feed.dispatches, bot.id],
  );
  const routines = useMemo(() => routineNamesFor(botDispatches), [botDispatches]);
  const visible = useMemo(
    () => filterDispatchesByRoutine(botDispatches, routineFilter === "all" ? "all" : routineFilter),
    [botDispatches, routineFilter],
  );
  const selected = visible.find((dispatch) => dispatch.id === selectedId) ?? visible[0] ?? null;
  const isLedger = resolveBotCharacter({ name: bot.name, id: bot.id, grokId: bot.grokId }).id === "ledger";

  useEffect(() => {
    if (!selected || !isLedger) {
      setLedgerInvoiceId(null);
      return;
    }
    let cancelled = false;
    void matchDispatchInvoice({ id: selected.id, routineName: selected.routineName, runAt: selected.runAt }).then((invoice) => {
      if (!cancelled) setLedgerInvoiceId(invoice?.id ?? null);
    });
    return () => {
      cancelled = true;
    };
  }, [selected, isLedger]);

  useEscape(true, onClose);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setRoutineFilter("all");
    setSelectedId(null);
    setCopiedId(null);
    setJotNote("");
    setActionError("");
    setHistoryOpen(false);
    setShowBackToTop(false);
    readerRef.current?.scrollTo({ top: 0 });
  }, [bot.id]);

  useEffect(() => {
    if (!selected) {
      setSelectedId(null);
      return;
    }
    if (selected.id !== selectedId) setSelectedId(selected.id);
  }, [selected, selectedId]);

  useEffect(() => {
    readerRef.current?.scrollTo({ top: 0 });
    setShowBackToTop(false);
  }, [selected?.id]);

  useEffect(() => {
    if (!copiedId) return;
    const timer = window.setTimeout(() => setCopiedId(null), 1600);
    return () => window.clearTimeout(timer);
  }, [copiedId]);

  useEffect(() => {
    const main = document.querySelector("main");
    const html = document.documentElement;
    const body = document.body;
    const mainTop = main?.scrollTop ?? 0;
    const windowTop = window.scrollY;
    const previous = {
      mainOverflow: main?.style.overflow ?? "",
      htmlOverflow: html.style.overflow,
      bodyOverflow: body.style.overflow,
    };
    if (main) main.style.overflow = "hidden";
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const frame = window.requestAnimationFrame(() => {
      dialogRef.current?.querySelector<HTMLElement>("[data-dispatch-close]")?.focus();
    });
    return () => {
      window.cancelAnimationFrame(frame);
      if (main) {
        main.style.overflow = previous.mainOverflow;
        main.scrollTop = mainTop;
      }
      html.style.overflow = previous.htmlOverflow;
      body.style.overflow = previous.bodyOverflow;
      window.scrollTo(0, windowTop);
      previouslyFocused?.focus();
    };
  }, []);

  useEffect(() => {
    const root = dialogRef.current;
    if (!root) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const nodes = focusableNodes(root);
      if (nodes.length === 0) return;
      const first = nodes[0]!;
      const last = nodes[nodes.length - 1]!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    root.addEventListener("keydown", onKey);
    return () => root.removeEventListener("keydown", onKey);
  }, [mounted, bot.id]);

  async function copyDispatch(dispatch: BotDispatch) {
    try {
      await navigator.clipboard.writeText(dispatch.bodyMarkdown);
      setCopiedId(dispatch.id);
    } catch {
      setActionError("Could not copy that dispatch.");
    }
  }

  function selectDispatch(id: string) {
    setSelectedId(id);
    setHistoryOpen(false);
    setJotNote("");
    setActionError("");
  }

  if (!mounted) return null;

  return createPortal(
    <div
      className="dispatch-codex-backdrop fixed inset-0 z-50 flex items-stretch justify-center bg-ink/40 md:items-center md:px-5 md:py-6"
      data-dispatch-codex-backdrop=""
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <motion.div
        ref={dialogRef}
        className="dispatch-codex flex h-dvh w-full flex-col overflow-hidden bg-paper shadow-card md:h-[min(90dvh,52rem)] md:max-w-5xl md:rounded-[1.8rem]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dispatch-codex-title"
        data-dispatch-log={bot.id}
        data-dispatch-codex=""
        initial={reduce ? false : { opacity: 0, y: 16, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 360, damping: 30 }}
      >
        <header className="dispatch-codex-header shrink-0 border-b border-line/80 bg-paper">
          <div
            className="dispatch-codex-switcher flex gap-1.5 overflow-x-auto px-3 pt-3 pb-2"
            role="tablist"
            aria-label="Switch bot dispatches"
            data-dispatch-switcher=""
          >
            {bots.map((entry) => {
              const count = feed.unreadByBotId[entry.id] ?? 0;
              const running = liveByBotId[entry.id]?.status === "running";
              const selectedBot = entry.id === bot.id;
              return (
                <button
                  key={entry.id}
                  type="button"
                  role="tab"
                  aria-selected={selectedBot}
                  aria-label={`${entry.name}${count > 0 ? `, ${count} unread` : ""}${running ? ", on a run" : ""}`}
                  className={cn(
                    "dispatch-codex-tab relative flex size-11 shrink-0 items-center justify-center rounded-2xl bg-cream ring-1 ring-line/80",
                    selectedBot && "bg-mist ring-2 ring-teal",
                    running && "live-run-card",
                  )}
                  data-dispatch-bot-tab={entry.id}
                  onClick={() => onSelectBot(entry.id)}
                >
                  <Robot bot={entry} now={now} status={poseWithLiveRun(figurePose(entry, now), running)} className="h-9 w-8 max-h-full max-w-full" />
                  {count > 0 ? (
                    <span className="dispatch-codex-pip absolute -top-1 -right-1 inline-flex min-w-4 items-center justify-center rounded-full bg-teal px-1 text-[10px] font-medium text-paper tabular-nums">
                      {count}
                    </span>
                  ) : null}
                  {running ? <LiveRunBeacon className="absolute -bottom-0.5 -right-0.5" /> : null}
                </button>
              );
            })}
          </div>
          <div className="flex items-start gap-3 px-3 pb-3 sm:px-4">
            <motion.div
              key={bot.id}
              className="size-14 shrink-0 overflow-visible rounded-2xl bg-mist/70 ring-1 ring-teal/20"
              data-dispatch-emblem=""
              initial={reduce ? false : { opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 26 }}
            >
              <Robot bot={bot} now={now} status={pose} roam="portrait" className="h-14 w-14" />
            </motion.div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] uppercase tracking-[0.18em] text-mute">Field Dispatch Codex</p>
              <h2 id="dispatch-codex-title" className="font-display text-3xl leading-none">
                {bot.name}
              </h2>
              {isLedger ? (
                <Link to="/marketplace" className="mt-1 inline-flex text-sm text-teal-deep" data-open-market-row="">
                  Open Market Row
                </Link>
              ) : null}
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-mute">
                {liveRunning && liveStatus ? <LiveRunQuestTag status={liveStatus} nowMs={liveNowMs} /> : null}
                {arrived ? <DispatchArrivedBadge /> : null}
                {!liveRunning ? <span>{rosterNextStatus(bot, now)}</span> : null}
                <span>
                  {unread > 0
                    ? `${unread} unread ${unread === 1 ? "report" : "reports"}`
                    : "All field reports are caught up."}
                </span>
              </p>
            </div>
            <Button variant="ghost" className="h-10 shrink-0 px-3" onClick={onClose} data-dispatch-close="">
              Close
            </Button>
          </div>
        </header>

        {status === "pages" ? (
          <p className="px-4 pt-3 text-sm text-mute">This published copy waits for the live Grove app to collect field reports.</p>
        ) : null}
        {status === "error" || actionError ? (
          <p className="px-4 pt-3 text-sm text-clay">{actionError || error}</p>
        ) : null}

        <div className="dispatch-codex-body flex min-h-0 flex-1 flex-col md:flex-row">
          <aside
            className="dispatch-codex-rail flex min-h-0 shrink-0 flex-col border-b border-line/80 md:w-[16.5rem] md:border-r md:border-b-0"
            data-dispatch-rail=""
          >
            <div className="flex items-center justify-between gap-2 px-3 pt-3 md:hidden">
              <button
                type="button"
                className="flex min-h-11 min-w-0 flex-1 items-center justify-between rounded-2xl bg-cream px-3 text-left text-sm"
                aria-expanded={historyOpen}
                data-dispatch-history-toggle=""
                onClick={() => setHistoryOpen((open) => !open)}
              >
                <span className="min-w-0 truncate">
                  {selected
                    ? `${selected.routineName || "Routine report"} · ${format(parseISO(selected.runAt), "MMM d, h:mm a")}`
                    : "Choose a dispatch"}
                </span>
                <span className="ml-2 shrink-0 text-xs text-mute">{historyOpen ? "Hide" : "History"}</span>
              </button>
            </div>
            <div
              className={cn(
                "dispatch-codex-history min-h-0 flex-1 flex-col px-3 py-3",
                historyOpen ? "flex" : "hidden md:flex",
              )}
            >
              <div className="flex flex-wrap gap-2" role="group" aria-label="Routine filters">
                <FilterPill active={routineFilter === "all"} onClick={() => setRoutineFilter("all")}>
                  All
                </FilterPill>
                {routines.map((name) => (
                  <FilterPill key={name} active={routineFilter === name} onClick={() => setRoutineFilter(name)}>
                    {name}
                  </FilterPill>
                ))}
              </div>
              {status === "loading" ? <p className="mt-3 text-sm text-mute">Opening the field ledger…</p> : null}
              {status === "ready" && visible.length === 0 ? (
                <p className="mt-3 text-sm text-mute" data-dispatch-empty="">
                  No dispatches yet
                </p>
              ) : null}
              {visible.length > 0 ? (
                <ul className="rail-panel dispatch-codex-list mt-3 min-h-0 flex-1 space-y-1.5 overflow-y-auto" data-dispatch-list="">
                  {visible.map((dispatch) => {
                    const active = selected?.id === dispatch.id;
                    return (
                      <li key={dispatch.id}>
                        <button
                          type="button"
                          className={cn(
                            "w-full rounded-2xl px-3 py-2 text-left transition-colors",
                            active ? "bg-mist ring-1 ring-teal/40" : "bg-cream hover:bg-mist/70",
                          )}
                          aria-current={active ? "true" : undefined}
                          data-dispatch-entry={dispatch.id}
                          data-dispatch-active={active ? "true" : "false"}
                          onClick={() => selectDispatch(dispatch.id)}
                        >
                          <span className="flex items-center gap-2">
                            <span
                              className={cn("size-2 shrink-0 rounded-full", dispatch.isRead ? "bg-transparent" : "bg-teal")}
                              aria-hidden="true"
                            />
                            <span className="min-w-0 truncate text-sm font-medium">
                              {dispatch.routineName || "Routine report"}
                            </span>
                          </span>
                          <time className="mt-0.5 block text-[11px] text-mute" dateTime={dispatch.runAt}>
                            {format(parseISO(dispatch.runAt), "MMM d, h:mm a")}
                          </time>
                          <span className="mt-0.5 block truncate text-[12px] text-mute">
                            {dispatchSnippet(dispatch.bodyMarkdown) || "No written report"}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </div>
          </aside>

          <section className="dispatch-codex-reader relative flex min-h-0 min-w-0 flex-1 flex-col" data-dispatch-reader="">
            {selected ? (
              <>
                <div className="shrink-0 border-b border-line/70 px-4 py-3" data-dispatch-actions="">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn("size-2 shrink-0 rounded-full", selected.isRead ? "bg-transparent" : "bg-teal")}
                      aria-hidden="true"
                    />
                    <h3 className="font-display text-xl leading-none">{selected.routineName || "Routine report"}</h3>
                    <time className="text-[11px] text-mute" dateTime={selected.runAt}>
                      {format(parseISO(selected.runAt), "MMM d, h:mm a")}
                    </time>
                    {!selected.isRead ? <span className="text-[11px] text-teal-deep">Unread</span> : null}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      variant="quiet"
                      className="h-9 px-3 text-xs"
                      onClick={() => void copyDispatch(selected)}
                    >
                      <Copy className="size-3.5" aria-hidden="true" />
                      {copiedId === selected.id ? "Copied" : "Copy"}
                    </Button>
                    <Button
                      variant="quiet"
                      className="h-9 px-3 text-xs"
                      onClick={() => {
                        addJot(jotTitleFromDispatch(selected), dayKey(now), "none");
                        setJotNote("Saved as a jot for today.");
                        if (!selected.isRead) {
                          void markRead({ id: selected.id }).catch(() => undefined);
                        }
                      }}
                    >
                      <NotebookPen className="size-3.5" aria-hidden="true" />
                      Turn into Jot
                    </Button>
                    {!selected.isRead ? (
                      <Button
                        variant="ghost"
                        className="h-9 px-3 text-xs"
                        onClick={() => {
                          setActionError("");
                          void markRead({ id: selected.id }).catch((err: unknown) =>
                            setActionError(err instanceof Error ? err.message : "Could not mark that dispatch read."),
                          );
                        }}
                      >
                        Mark read
                      </Button>
                    ) : null}
                    <Button
                      variant="quiet"
                      className="h-9 px-3 text-xs"
                      disabled={unread === 0 || status === "pages"}
                      onClick={() => {
                        setActionError("");
                        void markRead({ botId: bot.id }).catch((err: unknown) =>
                          setActionError(err instanceof Error ? err.message : "Could not mark those dispatches read."),
                        );
                      }}
                      data-dispatch-mark-all=""
                    >
                      <Check className="size-4" aria-hidden="true" />
                      Mark all read
                    </Button>
                    {ledgerInvoiceId ? (
                      <Link
                        to="/marketplace"
                        search={{ invoice: ledgerInvoiceId, month: selected.runAt.slice(0, 7) }}
                        className="inline-flex h-9 items-center rounded-full bg-paper px-3 text-xs font-medium text-ink shadow-card"
                        data-view-in-ledger=""
                      >
                        View in Market Row
                      </Link>
                    ) : null}
                  </div>
                  {jotNote ? <p className="mt-2 text-xs text-teal-deep">{jotNote}</p> : null}
                </div>
                <div
                  ref={readerRef}
                  className="rail-panel min-h-0 flex-1 overflow-y-auto px-4 py-4"
                  data-dispatch-scroll=""
                  onScroll={(event) => {
                    setShowBackToTop(event.currentTarget.scrollTop > DISPATCH_BACK_TO_TOP_PX);
                  }}
                >
                  <DispatchMarkdown source={selected.bodyMarkdown} />
                </div>
                {showBackToTop ? (
                  <button
                    type="button"
                    className="dispatch-codex-top absolute right-4 bottom-4 inline-flex h-10 items-center gap-1.5 rounded-full bg-paper px-3 text-xs font-medium text-teal-deep shadow-card"
                    data-dispatch-back-to-top=""
                    onClick={() => {
                      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
                      readerRef.current?.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
                    }}
                  >
                    <ArrowUp className="size-3.5" aria-hidden="true" />
                    Back to top
                  </button>
                ) : null}
              </>
            ) : (
              <div className="flex flex-1 items-center justify-center px-6 py-10 text-center" data-dispatch-empty="">
                <div>
                  <p className="font-display text-2xl">No dispatches yet</p>
                  <p className="mt-1 max-w-sm text-sm text-mute">
                    When {bot.name} finishes a routine, the verbatim field report will land in this ledger.
                  </p>
                </div>
              </div>
            )}
          </section>
        </div>
      </motion.div>
    </div>,
    document.body,
  );
}

function FilterPill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      className={cn("h-9 rounded-full px-3 text-sm", active ? "bg-teal text-paper" : "bg-cream text-mute")}
      aria-pressed={active}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function focusableNodes(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])")].filter(
    (node) => !node.hasAttribute("disabled") && node.tabIndex !== -1 && node.offsetParent !== null,
  );
}
