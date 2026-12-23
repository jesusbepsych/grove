import { format, parseISO } from "date-fns";
import { Check, Copy, NotebookPen, ScrollText } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import {
  DISPATCH_LOG_VISIBLE_ROWS,
  filterDispatchesByRoutine,
  jotTitleFromDispatch,
  routineNamesFor,
  type BotDispatch,
} from "@/lib/grove/dispatches";
import { dayKey } from "@/lib/grove/model";
import { useGrove } from "@/lib/grove/store";
import type { Bot } from "@/lib/grove/types";
import { DispatchMarkdown } from "./dispatch-markdown";
import { Robot } from "./robot";
import { Button } from "./ui";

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

export function DispatchLog({
  bot,
  now,
  feed,
  status,
  error,
  markRead,
  onClose,
}: {
  bot: Bot;
  now: Date;
  feed: { dispatches: BotDispatch[]; unreadByBotId: Record<string, number> };
  status: "loading" | "ready" | "error" | "pages";
  error: string;
  markRead: (input: { id?: string; botId?: string }) => Promise<void>;
  onClose: () => void;
}) {
  const addJot = useGrove((state) => state.addJot);
  const [routineFilter, setRoutineFilter] = useState<string>("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [jotNote, setJotNote] = useState("");
  const [actionError, setActionError] = useState("");
  const panelRef = useRef<HTMLElement>(null);
  const unread = feed.unreadByBotId[bot.id] ?? 0;
  const routines = useMemo(() => routineNamesFor(feed.dispatches), [feed.dispatches]);
  const visible = useMemo(
    () => filterDispatchesByRoutine(feed.dispatches, routineFilter === "all" ? "all" : routineFilter),
    [feed.dispatches, routineFilter],
  );

  useEffect(() => {
    setRoutineFilter("all");
    setCopiedId(null);
    setJotNote("");
    setActionError("");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    panelRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "nearest" });
  }, [bot.id]);

  useEffect(() => {
    if (!copiedId) return;
    const timer = window.setTimeout(() => setCopiedId(null), 1600);
    return () => window.clearTimeout(timer);
  }, [copiedId]);

  async function copyDispatch(dispatch: BotDispatch) {
    try {
      await navigator.clipboard.writeText(dispatch.bodyMarkdown);
      setCopiedId(dispatch.id);
    } catch {
      setActionError("Could not copy that dispatch.");
    }
  }

  return (
    <section
      ref={panelRef}
      className="dispatch-log mt-6 rounded-3xl bg-paper p-4 shadow-card sm:p-5"
      data-dispatch-log={bot.id}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="size-14 shrink-0 overflow-hidden rounded-2xl bg-mist/70 ring-1 ring-teal/20" data-dispatch-emblem="">
            <Robot bot={bot} now={now} className="h-14 w-14" />
          </div>
          <div className="min-w-0">
            <p className="text-xs uppercase tracking-[0.18em] text-mute">Field Dispatch Log</p>
            <h2 className="font-display text-3xl leading-none">{bot.name}</h2>
            <p className="mt-1 text-sm text-mute">
              {unread > 0 ? `${unread} unread ${unread === 1 ? "report" : "reports"} from the field.` : "All field reports are caught up."}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="quiet"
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
          <Button variant="ghost" onClick={onClose} data-dispatch-close="">
            Close log
          </Button>
        </div>
      </div>

      {status === "pages" ? (
        <p className="mt-4 text-sm text-mute">This published copy waits for the live Grove app to collect field reports.</p>
      ) : null}
      {status === "error" || actionError ? <p className="mt-3 text-sm text-clay">{actionError || error}</p> : null}

      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Routine filters">
        <FilterPill active={routineFilter === "all"} onClick={() => setRoutineFilter("all")}>
          All
        </FilterPill>
        {routines.map((name) => (
          <FilterPill key={name} active={routineFilter === name} onClick={() => setRoutineFilter(name)}>
            {name}
          </FilterPill>
        ))}
      </div>

      {status === "loading" ? <p className="mt-4 text-sm text-mute">Opening the field ledger…</p> : null}

      {status === "ready" && visible.length === 0 ? (
        <div className="mt-4 rounded-[1.4rem] bg-cream px-4 py-6 text-center" data-dispatch-empty="">
          <p className="font-display text-xl">No dispatches yet</p>
          <p className="mt-1 text-sm text-mute">
            When {bot.name} finishes a routine, the verbatim field report will land in this ledger.
          </p>
        </div>
      ) : null}

      {visible.length > 0 ? (
        <ul
          className="rail-panel dispatch-list mt-4 space-y-3"
          data-dispatch-list=""
          data-dispatch-list-visible={DISPATCH_LOG_VISIBLE_ROWS}
          style={{ ["--dispatch-list-visible" as string]: DISPATCH_LOG_VISIBLE_ROWS }}
        >
          {visible.map((dispatch) => (
            <li key={dispatch.id} className="rounded-[1.3rem] bg-cream p-3 sm:p-4" data-dispatch-entry={dispatch.id}>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={cn("size-2 shrink-0 rounded-full", dispatch.isRead ? "bg-transparent" : "bg-teal")}
                  aria-hidden="true"
                />
                <span className="rounded-full bg-paper px-2.5 py-1 text-[11px] font-medium text-teal-deep ring-1 ring-teal/30">
                  {dispatch.routineName || "Routine report"}
                </span>
                <time className="text-[11px] text-mute" dateTime={dispatch.runAt}>
                  {format(parseISO(dispatch.runAt), "MMM d, h:mm a")}
                </time>
                {!dispatch.isRead ? <span className="text-[11px] text-teal-deep">Unread</span> : null}
              </div>
              <div className="mt-3 min-w-0">
                <DispatchMarkdown source={dispatch.bodyMarkdown} />
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  variant="quiet"
                  className="h-9 px-3 text-xs"
                  onClick={() => {
                    addJot(jotTitleFromDispatch(dispatch), dayKey(now), "none");
                    setJotNote("Saved as a jot for today.");
                    if (!dispatch.isRead) {
                      void markRead({ id: dispatch.id }).catch(() => undefined);
                    }
                  }}
                >
                  <NotebookPen className="size-3.5" aria-hidden="true" />
                  Turn into Jot
                </Button>
                <Button variant="quiet" className="h-9 px-3 text-xs" onClick={() => void copyDispatch(dispatch)}>
                  <Copy className="size-3.5" aria-hidden="true" />
                  {copiedId === dispatch.id ? "Copied" : "Copy"}
                </Button>
                {!dispatch.isRead ? (
                  <Button
                    variant="ghost"
                    className="h-9 px-3 text-xs"
                    onClick={() => {
                      setActionError("");
                      void markRead({ id: dispatch.id }).catch((err: unknown) =>
                        setActionError(err instanceof Error ? err.message : "Could not mark that dispatch read."),
                      );
                    }}
                  >
                    Mark read
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {jotNote ? <p className="mt-2 text-xs text-teal-deep">{jotNote}</p> : null}
    </section>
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
