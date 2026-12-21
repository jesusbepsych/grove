import { JOT_UNDO_MS } from "./jot-remove.ts";

export type ToastClock = {
  now: () => number;
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (id: unknown) => void;
};

const defaultClock: ToastClock = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
};

export class JotUndoToastTimer {
  readonly durationMs: number;
  private readonly clock: ToastClock;
  private remainingMs: number;
  private deadline: number | null = null;
  private timeoutId: unknown = null;
  private hovered = false;
  private focused = false;
  private active = false;
  private onExpire: (() => void) | null = null;

  constructor(durationMs = JOT_UNDO_MS, clock: ToastClock = defaultClock) {
    this.durationMs = durationMs;
    this.clock = clock;
    this.remainingMs = durationMs;
  }

  get remaining(): number {
    if (!this.active) return 0;
    if (this.isPaused()) return this.remainingMs;
    if (this.deadline == null) return this.remainingMs;
    return Math.max(0, this.deadline - this.clock.now());
  }

  get paused(): boolean {
    return this.active && this.isPaused();
  }

  start(onExpire: () => void): void {
    this.clearTimer();
    this.onExpire = onExpire;
    this.active = true;
    this.hovered = false;
    this.focused = false;
    this.remainingMs = this.durationMs;
    this.arm();
  }

  setHovered(hovered: boolean): void {
    this.hovered = hovered;
    this.syncPause();
  }

  setFocused(focused: boolean): void {
    this.focused = focused;
    this.syncPause();
  }

  dismiss(): void {
    this.clearTimer();
    this.active = false;
    this.deadline = null;
    this.onExpire = null;
    this.remainingMs = 0;
    this.hovered = false;
    this.focused = false;
  }

  private isPaused(): boolean {
    return this.hovered || this.focused;
  }

  private syncPause(): void {
    if (!this.active) return;
    if (this.isPaused()) this.pause();
    else this.resume();
  }

  private pause(): void {
    if (this.deadline == null) return;
    this.remainingMs = Math.max(0, this.deadline - this.clock.now());
    this.clearTimer();
    this.deadline = null;
  }

  private resume(): void {
    if (!this.active || this.isPaused() || this.deadline != null) return;
    this.arm();
  }

  private arm(): void {
    if (!this.active || this.isPaused()) return;
    if (this.remainingMs <= 0) {
      this.expire();
      return;
    }
    this.deadline = this.clock.now() + this.remainingMs;
    this.timeoutId = this.clock.setTimeout(() => this.expire(), this.remainingMs);
  }

  private expire(): void {
    const callback = this.onExpire;
    this.dismiss();
    callback?.();
  }

  private clearTimer(): void {
    if (this.timeoutId == null) return;
    this.clock.clearTimeout(this.timeoutId);
    this.timeoutId = null;
  }
}
