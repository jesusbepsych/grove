import type { Jot } from "./types.ts";

export const JOT_EXIT_MS = 220;
export const JOT_UNDO_MS = 5000;
export const JOT_UNDO_TOAST_INSET_PX = 12;

export function jotMarkDoneLabel(title: string): string {
  return `${title}, mark done`;
}

export function prefersReducedMotion(
  media: { matches: boolean } | null | undefined = typeof window === "undefined"
    ? null
    : window.matchMedia("(prefers-reduced-motion: reduce)"),
): boolean {
  return Boolean(media?.matches);
}

export function jotExitDurationMs(reducedMotion: boolean): number {
  return reducedMotion ? 0 : JOT_EXIT_MS;
}

export function removeJotAt(
  jots: Jot[],
  id: string,
): { jots: Jot[]; removed: Jot | null; index: number } {
  const index = jots.findIndex((jot) => jot.id === id);
  if (index < 0) return { jots, removed: null, index: -1 };
  return {
    jots: jots.filter((jot) => jot.id !== id),
    removed: jots[index] ?? null,
    index,
  };
}

export function restoreJotAt(jots: Jot[], jot: Jot, index: number): Jot[] {
  if (jots.some((item) => item.id === jot.id)) return jots;
  const next = [...jots];
  const clamped = Math.max(0, Math.min(index, next.length));
  next.splice(clamped, 0, jot);
  return next;
}

export function mergeVisibleJots<T extends { id: string }>(
  live: T[],
  exiting: { jot: T; displayIndex: number }[],
): T[] {
  const liveIds = new Set(live.map((jot) => jot.id));
  const extras = exiting
    .filter((item) => !liveIds.has(item.jot.id))
    .slice()
    .sort((a, b) => a.displayIndex - b.displayIndex);
  const next = [...live];
  for (const extra of extras) {
    const at = Math.max(0, Math.min(extra.displayIndex, next.length));
    next.splice(at, 0, extra.jot);
  }
  return next;
}

export type JotRemovalRecord = {
  jot: Jot;
  storeIndex: number;
  displayIndex: number;
};

export type JotUndoSession = {
  pending: JotRemovalRecord | null;
};

export function createJotUndoSession(): JotUndoSession {
  return { pending: null };
}

/** Commit a removal. A second removal permanently drops the previous undo. */
export function commitJotRemoval(
  session: JotUndoSession,
  record: JotRemovalRecord,
): { session: JotUndoSession; committedPrevious: JotRemovalRecord | null } {
  const committedPrevious = session.pending;
  return {
    session: { pending: record },
    committedPrevious,
  };
}

export function undoJotRemoval(session: JotUndoSession): {
  session: JotUndoSession;
  restored: JotRemovalRecord | null;
} {
  return {
    session: { pending: null },
    restored: session.pending,
  };
}

export function dismissJotUndo(session: JotUndoSession): JotUndoSession {
  return { pending: null };
}
