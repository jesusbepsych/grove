import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import {
  JOT_EXIT_MS,
  commitJotRemoval,
  createJotUndoSession,
  dismissJotUndo,
  jotMarkDoneLabel,
  mergeVisibleJots,
  prefersReducedMotion,
  undoJotRemoval,
  type JotRemovalRecord,
} from "@/lib/grove/jot-remove";
import { JotUndoToastTimer } from "@/lib/grove/jot-undo-toast";
import { jotDoneOn, jotSwatch } from "@/lib/grove/model";
import { useGrove } from "@/lib/grove/store";
import type { Jot } from "@/lib/grove/types";
import { useEscape } from "./ui";

type ExitingJot = JotRemovalRecord & {
  dateKey: string;
  height: number;
  collapsing: boolean;
};

export function useDayInfoJotRemoval(dateKey: string) {
  const removeJot = useGrove((state) => state.removeJot);
  const restoreJot = useGrove((state) => state.restoreJot);
  const [exiting, setExiting] = useState<ExitingJot[]>([]);
  const [toast, setToast] = useState<JotRemovalRecord | null>(null);
  const sessionRef = useRef(createJotUndoSession());
  const timerRef = useRef(new JotUndoToastTimer());
  const exitTimers = useRef(new Map<string, number>());
  const rowRefs = useRef(new Map<string, HTMLDivElement>());

  useEffect(() => {
    setExiting((current) => current.filter((item) => item.dateKey === dateKey));
  }, [dateKey]);

  useEffect(() => {
    return () => {
      timerRef.current.dismiss();
      for (const id of exitTimers.current.values()) window.clearTimeout(id);
      exitTimers.current.clear();
    };
  }, []);

  useLayoutEffect(() => {
    const pending = exiting.filter((item) => !item.collapsing);
    if (pending.length === 0) return;
    const frame = window.requestAnimationFrame(() => {
      setExiting((current) =>
        current.map((item) => (item.collapsing ? item : { ...item, collapsing: true })),
      );
    });
    return () => window.cancelAnimationFrame(frame);
  }, [exiting]);

  const closeToast = () => {
    timerRef.current.dismiss();
    sessionRef.current = dismissJotUndo(sessionRef.current);
    setToast(null);
  };

  useEscape(Boolean(toast), closeToast);

  const finishExit = (id: string) => {
    const timer = exitTimers.current.get(id);
    if (timer != null) window.clearTimeout(timer);
    exitTimers.current.delete(id);
    setExiting((current) => current.filter((item) => item.jot.id !== id));
  };

  const showToast = (record: JotRemovalRecord) => {
    sessionRef.current = commitJotRemoval(sessionRef.current, record).session;
    setToast(record);
    timerRef.current.start(() => {
      sessionRef.current = dismissJotUndo(sessionRef.current);
      setToast(null);
    });
  };

  const beginRemove = (jot: Jot, displayIndex: number) => {
    if (exiting.some((item) => item.jot.id === jot.id)) return;
    const storeIndex = useGrove.getState().jots.findIndex((item) => item.id === jot.id);
    if (storeIndex < 0) return;
    const record: JotRemovalRecord = { jot, storeIndex, displayIndex };
    const reduced = prefersReducedMotion();
    const height = rowRefs.current.get(jot.id)?.getBoundingClientRect().height ?? 44;

    // Commit as the fade starts so a reload never resurrects the jot.
    removeJot(jot.id);
    showToast(record);

    if (reduced) return;

    setExiting((current) => [
      ...current.filter((item) => item.jot.id !== jot.id),
      { ...record, dateKey, height, collapsing: false },
    ]);
    const timer = window.setTimeout(() => finishExit(jot.id), JOT_EXIT_MS);
    exitTimers.current.set(jot.id, timer);
  };

  const undo = () => {
    const restored = undoJotRemoval(sessionRef.current).restored;
    timerRef.current.dismiss();
    sessionRef.current = { pending: null };
    setToast(null);
    if (!restored) return;
    finishExit(restored.jot.id);
    restoreJot(restored.jot, restored.storeIndex);
  };

  return {
    exiting,
    toast,
    rowRefs,
    beginRemove,
    undo,
    closeToast,
    pauseToast: () => timerRef.current.setHovered(true),
    resumeToastHover: () => timerRef.current.setHovered(false),
    focusToast: () => timerRef.current.setFocused(true),
    blurToast: (related: Node | null, current: Node) => {
      if (!current.contains(related)) timerRef.current.setFocused(false);
    },
  };
}

export function DayInfoJotList({
  date,
  dateKey,
  jots,
  dayJots,
  removal,
}: {
  date: Date;
  dateKey: string;
  jots: Jot[];
  dayJots: Jot[];
  removal: ReturnType<typeof useDayInfoJotRemoval>;
}) {
  const visible = mergeVisibleJots(
    dayJots,
    removal.exiting.filter((item) => item.dateKey === dateKey),
  );
  const swatchJots = [
    ...jots,
    ...removal.exiting.filter((item) => !jots.some((jot) => jot.id === item.jot.id)).map((item) => item.jot),
  ];

  return (
    <>
      {visible.map((jot, displayIndex) => {
        const leaving = removal.exiting.find((item) => item.jot.id === jot.id && item.dateKey === dateKey);
        const done = Boolean(leaving) || jotDoneOn(jot, date);
        const color = jotSwatch(swatchJots, jot, date);
        return (
          <div
            key={jot.id}
            ref={(node) => {
              if (node) removal.rowRefs.current.set(jot.id, node);
              else removal.rowRefs.current.delete(jot.id);
            }}
            className={cn("jot-row", leaving?.collapsing && "jot-row-exit")}
            data-jot-row="true"
            data-jot-id={jot.id}
            data-exiting={leaving ? "true" : "false"}
            style={leaving && !leaving.collapsing ? { height: leaving.height } : undefined}
          >
            <div className="jot-row-inner flex min-w-0 items-center">
              <label className="jot-check-hit">
                <input
                  type="checkbox"
                  className="jot-check-input"
                  checked={done}
                  aria-label={jotMarkDoneLabel(jot.title)}
                  data-jot-check="true"
                  onChange={() => removal.beginRemove(jot, displayIndex)}
                />
                <span
                  className="jot-check-box"
                  aria-hidden="true"
                  style={{
                    borderColor: color,
                    backgroundColor: done ? color : "transparent",
                  }}
                >
                  {done ? (
                    <svg viewBox="0 0 12 12" className="jot-check-mark" aria-hidden="true">
                      <path
                        d="M2.2 6.2 4.7 8.6 9.8 3.2"
                        fill="none"
                        stroke="white"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  ) : null}
                </span>
              </label>
              <span
                className={cn("jot-row-title min-w-0 flex-1 text-sm", done && "text-mute")}
                title={jot.title}
                style={done ? { textDecoration: "line-through" } : undefined}
              >
                {jot.title}
              </span>
            </div>
          </div>
        );
      })}
    </>
  );
}

export function DayInfoUndoToast({
  removal,
}: {
  removal: ReturnType<typeof useDayInfoJotRemoval>;
}) {
  if (!removal.toast) return null;
  return (
    <div
      className="jot-undo-toast"
      data-jot-undo-toast="true"
      tabIndex={-1}
      aria-live="polite"
      onMouseEnter={removal.pauseToast}
      onMouseLeave={removal.resumeToastHover}
      onFocus={removal.focusToast}
      onBlur={(event) => removal.blurToast(event.relatedTarget as Node | null, event.currentTarget)}
    >
      <p className="jot-undo-toast-copy">Jot removed</p>
      <button type="button" className="jot-undo-toast-action" onClick={removal.undo}>
        Undo
      </button>
    </div>
  );
}
