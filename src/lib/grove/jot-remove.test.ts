import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  JOT_EXIT_MS,
  JOT_UNDO_MS,
  commitJotRemoval,
  createJotUndoSession,
  dismissJotUndo,
  jotExitDurationMs,
  jotMarkDoneLabel,
  mergeVisibleJots,
  prefersReducedMotion,
  removeJotAt,
  restoreJotAt,
  undoJotRemoval,
} from "./jot-remove.ts";
import { JotUndoToastTimer, type ToastClock } from "./jot-undo-toast.ts";
import type { Jot } from "./types.ts";

function jot(id: string, title: string): Jot {
  return { id, title, date: "2026-12-22", repeat: "none", done: false, completedOn: [] };
}

function fakeClock(): ToastClock & { advance: (ms: number) => void; nowMs: () => number } {
  let now = 0;
  let nextId = 1;
  const timers = new Map<number, { fn: () => void; at: number }>();
  return {
    now: () => now,
    nowMs: () => now,
    setTimeout: (fn, ms) => {
      const id = nextId++;
      timers.set(id, { fn, at: now + ms });
      return id;
    },
    clearTimeout: (id) => {
      timers.delete(id as number);
    },
    advance: (ms) => {
      now += ms;
      for (const [id, timer] of [...timers.entries()]) {
        if (timer.at <= now) {
          timers.delete(id);
          timer.fn();
        }
      }
    },
  };
}

describe("jot removal storage", () => {
  const books = jot("jot-books", "Return library books");
  const fern = jot("jot-fern", "Water the fern");
  const landlord = jot("jot-landlord", "Call the landlord");

  it("commits removal immediately by dropping the jot from the persisted list", () => {
    const memory = new Map<string, string>();
    const storage = {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => {
        memory.set(key, value);
      },
    };
    const start = [fern, books, landlord];
    const removed = removeJotAt(start, "jot-books");
    storage.setItem("grove-calendar-v1", JSON.stringify({ state: { jots: removed.jots }, version: 0 }));
    const persisted = JSON.parse(storage.getItem("grove-calendar-v1") ?? "{}") as {
      state: { jots: Jot[] };
    };
    assert.equal(removed.index, 1);
    assert.deepEqual(
      persisted.state.jots.map((item) => item.id),
      ["jot-fern", "jot-landlord"],
    );
    assert.equal(
      persisted.state.jots.some((item) => item.id === "jot-books"),
      false,
    );
  });

  it("restores a jot at its exact original index", () => {
    const start = [fern, books, landlord];
    const removed = removeJotAt(start, "jot-books");
    const restored = restoreJotAt(removed.jots, books, removed.index);
    assert.deepEqual(
      restored.map((item) => item.id),
      ["jot-fern", "jot-books", "jot-landlord"],
    );
  });

  it("keeps a second removal from reviving the first jot", () => {
    let session = createJotUndoSession();
    const first = commitJotRemoval(session, { jot: books, storeIndex: 1, displayIndex: 0 });
    session = first.session;
    const second = commitJotRemoval(session, { jot: fern, storeIndex: 0, displayIndex: 0 });
    assert.equal(second.committedPrevious?.jot.id, "jot-books");
    assert.equal(second.session.pending?.jot.id, "jot-fern");
    const undone = undoJotRemoval(second.session);
    assert.equal(undone.restored?.jot.id, "jot-fern");
    assert.equal(undone.session.pending, null);
  });
});

describe("jot undo toast timer", () => {
  it("auto-dismisses after 5 seconds", () => {
    const clock = fakeClock();
    const timer = new JotUndoToastTimer(JOT_UNDO_MS, clock);
    let expired = 0;
    timer.start(() => {
      expired += 1;
    });
    clock.advance(4999);
    assert.equal(expired, 0);
    clock.advance(1);
    assert.equal(expired, 1);
  });

  it("pauses while hovered or focused and resumes the remaining time", () => {
    const clock = fakeClock();
    const timer = new JotUndoToastTimer(JOT_UNDO_MS, clock);
    let expired = 0;
    timer.start(() => {
      expired += 1;
    });
    clock.advance(2000);
    timer.setHovered(true);
    clock.advance(4000);
    assert.equal(expired, 0);
    assert.equal(timer.paused, true);
    timer.setHovered(false);
    clock.advance(2999);
    assert.equal(expired, 0);
    clock.advance(1);
    assert.equal(expired, 1);

    expired = 0;
    timer.start(() => {
      expired += 1;
    });
    clock.advance(1000);
    timer.setFocused(true);
    clock.advance(8000);
    assert.equal(expired, 0);
    timer.setFocused(false);
    clock.advance(4000);
    assert.equal(expired, 1);
  });

  it("stays paused until both hover and focus have left", () => {
    const clock = fakeClock();
    const timer = new JotUndoToastTimer(JOT_UNDO_MS, clock);
    let expired = 0;
    timer.start(() => {
      expired += 1;
    });
    timer.setHovered(true);
    timer.setFocused(true);
    timer.setHovered(false);
    clock.advance(6000);
    assert.equal(expired, 0);
    timer.setFocused(false);
    clock.advance(5000);
    assert.equal(expired, 1);
  });

  it("dismisses without waiting out the timer", () => {
    const clock = fakeClock();
    const timer = new JotUndoToastTimer(JOT_UNDO_MS, clock);
    let expired = 0;
    timer.start(() => {
      expired += 1;
    });
    timer.dismiss();
    clock.advance(5000);
    assert.equal(expired, 0);
    assert.deepEqual(dismissJotUndo({ pending: { jot: jot("a", "A"), storeIndex: 0, displayIndex: 0 } }), {
      pending: null,
    });
  });
});

describe("jot row labels and motion", () => {
  it("labels the checkbox with the jot text and mark done", () => {
    assert.equal(jotMarkDoneLabel("Return library books"), "Return library books, mark done");
  });

  it("skips the 220ms exit when reduced motion is requested", () => {
    assert.equal(JOT_EXIT_MS, 220);
    assert.equal(jotExitDurationMs(false), 220);
    assert.equal(jotExitDurationMs(true), 0);
    assert.equal(prefersReducedMotion({ matches: true }), true);
    assert.equal(prefersReducedMotion({ matches: false }), false);
  });

  it("keeps an exiting jot visible at its original display index until unmount", () => {
    const live = [jot("jot-fern", "Water the fern")];
    const visible = mergeVisibleJots(live, [
      { jot: jot("jot-books", "Return library books"), displayIndex: 0 },
    ]);
    assert.deepEqual(
      visible.map((item) => item.id),
      ["jot-books", "jot-fern"],
    );
  });
});

describe("jot removal markup contract", () => {
  const board = readFileSync(new URL("../../components/grove/calendar-board.tsx", import.meta.url), "utf8");
  const jotsUi = readFileSync(new URL("../../components/grove/day-info-jots.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../../styles.css", import.meta.url), "utf8");
  const store = readFileSync(new URL("./store.ts", import.meta.url), "utf8");

  it("makes the checkbox the only jot-row control and drops Remove", () => {
    assert.match(jotsUi, /data-jot-check="true"/);
    assert.match(jotsUi, /aria-label=\{jotMarkDoneLabel\(jot\.title\)\}/);
    assert.match(jotsUi, /jotMarkDoneLabel/);
    assert.doesNotMatch(jotsUi, />\s*Remove\s*</);
    assert.doesNotMatch(board, />\s*Remove\s*</);
    assert.doesNotMatch(jotsUi, /toggleJot/);
  });

  it("commits removal when the fade starts and restores through the store", () => {
    assert.match(jotsUi, /removeJot\(jot\.id\)/);
    assert.match(jotsUi, /Commit as the fade starts/);
    assert.match(jotsUi, /restoreJot\(restored\.jot, restored\.storeIndex\)/);
    assert.match(store, /restoreJot:/);
    assert.match(store, /removeJotAt/);
    assert.match(store, /restoreJotAt/);
  });

  it("exposes a single polite live region on the undo toast", () => {
    const liveRegions = [...jotsUi.matchAll(/aria-live=/g)];
    assert.equal(liveRegions.length, 1);
    assert.match(jotsUi, /aria-live="polite"/);
    assert.match(jotsUi, /data-jot-undo-toast="true"/);
    assert.match(jotsUi, /Jot removed/);
    assert.match(jotsUi, />\s*Undo\s*</);
    assert.doesNotMatch(board, /aria-live=/);
    assert.match(jotsUi, /useEscape\(Boolean\(toast\), closeToast\)/);
    assert.match(jotsUi, /onMouseEnter=\{removal\.pauseToast\}/);
    assert.match(jotsUi, /onMouseLeave=\{removal\.resumeToastHover\}/);
    assert.match(jotsUi, /onFocus=\{removal\.focusToast\}/);
    assert.match(jotsUi, /onBlur=/);
  });

  it("anchors the toast inside the day card and honors reduced motion", () => {
    assert.match(board, /data-day-info-card="true"/);
    assert.match(board, /DayInfoUndoToast/);
    assert.match(board, /px-3 pb-3/);
    assert.match(css, /\.day-info-card \{[\s\S]*overflow:\s*hidden/);
    assert.match(css, /\.jot-check-hit \{[\s\S]*width:\s*44px/);
    assert.match(css, /\.jot-check-hit \{[\s\S]*height:\s*44px/);
    assert.match(css, /\.jot-check-box \{[\s\S]*width:\s*16px/);
    assert.match(css, /\.jot-row \{[\s\S]*height 220ms/);
    assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*\.jot-undo-toast \{[\s\S]*jot-toast-fade/);
    assert.match(css, /\.jot-check-input:focus-visible \+ \.jot-check-box \{[\s\S]*outline:\s*2px solid var\(--color-teal\)/);
  });
});
