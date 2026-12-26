export const MOTION_STATES = [
  "idle",
  "idle_break",
  "walk",
  "run",
  "turn",
  "arrive",
  "work",
  "react_urgent",
  "carry",
] as const;

export type MotionState = (typeof MOTION_STATES)[number];

export type MotionEdge = {
  from: MotionState;
  to: MotionState;
  durationMs: number;
  blendMs: number;
  footfall: boolean;
  clip: "enter" | "exit" | "blend" | "interrupt";
};

const BLEND = 160;

function edge(from: MotionState, to: MotionState, partial: Partial<MotionEdge> = {}): MotionEdge {
  const interrupt = to === "react_urgent";
  return {
    from,
    to,
    durationMs: interrupt ? 0 : (partial.durationMs ?? BLEND),
    blendMs: interrupt ? 0 : (partial.blendMs ?? BLEND),
    footfall: partial.footfall ?? (from === "walk" || from === "run"),
    clip: interrupt ? "interrupt" : (partial.clip ?? "blend"),
  };
}

const LOCOMOTION: MotionState[] = ["walk", "run"];
const RESTING: MotionState[] = ["idle", "carry", "work", "idle_break"];

export const MOTION_EDGES: MotionEdge[] = [
  ...RESTING.flatMap((from) => [
    edge(from, "walk", { clip: "enter", durationMs: 180, footfall: false }),
    edge(from, "run", { clip: "enter", durationMs: 160, footfall: false }),
    edge(from, "turn", { durationMs: 180, footfall: false }),
    edge(from, "react_urgent"),
    edge(from, "work", { footfall: false }),
    edge(from, "carry", { footfall: false }),
    edge(from, "idle", { footfall: false }),
    edge(from, "idle_break", { durationMs: 200, footfall: false }),
  ]),
  ...LOCOMOTION.flatMap((from) => [
    edge(from, "arrive", { clip: "exit", durationMs: 180 }),
    edge(from, "turn", { durationMs: 180 }),
    edge(from, "react_urgent"),
    edge(from, "walk", { footfall: true }),
    edge(from, "run", { footfall: true }),
  ]),
  edge("turn", "walk", { clip: "enter", durationMs: 160, footfall: false }),
  edge("turn", "run", { clip: "enter", durationMs: 160, footfall: false }),
  edge("turn", "idle", { durationMs: 160, footfall: false }),
  edge("turn", "carry", { durationMs: 160, footfall: false }),
  edge("turn", "react_urgent"),
  edge("arrive", "idle", { durationMs: 180, footfall: false }),
  edge("arrive", "carry", { durationMs: 180, footfall: false }),
  edge("arrive", "work", { durationMs: 160, footfall: false }),
  edge("arrive", "walk", { clip: "enter", durationMs: 160, footfall: false }),
  edge("arrive", "react_urgent"),
  edge("react_urgent", "idle", { durationMs: 160, footfall: false }),
  edge("react_urgent", "carry", { durationMs: 160, footfall: false }),
  edge("react_urgent", "work", { durationMs: 160, footfall: false }),
  edge("react_urgent", "walk", { clip: "enter", durationMs: 160, footfall: false }),
  edge("idle_break", "idle", { durationMs: 180, footfall: false }),
  edge("idle_break", "carry", { durationMs: 180, footfall: false }),
];

export function findMotionEdge(from: MotionState, to: MotionState): MotionEdge | undefined {
  return MOTION_EDGES.find((item) => item.from === from && item.to === to);
}

export type MotionMachine = {
  state: MotionState;
  from: MotionState;
  queued: MotionState | null;
  blend: number;
  blendMs: number;
  holdMs: number;
  elapsedMs: number;
  reducedMotion: boolean;
};

export function createMotionMachine(state: MotionState = "idle", reducedMotion = false): MotionMachine {
  return { state, from: state, queued: null, blend: 1, blendMs: 0, holdMs: 0, elapsedMs: 0, reducedMotion };
}

export function requestMotion(machine: MotionMachine, to: MotionState, footfall: boolean): MotionMachine {
  if (to === machine.state && !machine.queued) return machine;
  const edgeDef = findMotionEdge(machine.state, to);
  if (!edgeDef) return machine;
  if (to === "react_urgent") {
    return {
      ...machine,
      from: machine.state,
      state: "react_urgent",
      queued: null,
      blend: 1,
      blendMs: 0,
      holdMs: 0,
      elapsedMs: 0,
    };
  }
  if (machine.state !== "react_urgent" && machine.elapsedMs < machine.holdMs && to !== machine.state) {
    return { ...machine, queued: to };
  }
  if (edgeDef.footfall && !footfall && (machine.state === "walk" || machine.state === "run")) {
    return { ...machine, queued: to };
  }
  const blendMs = machine.reducedMotion ? 0 : edgeDef.blendMs;
  const holdMs = machine.reducedMotion ? 0 : edgeDef.durationMs;
  return {
    ...machine,
    from: machine.state,
    state: to,
    queued: null,
    blend: blendMs <= 0 ? 1 : 0,
    blendMs,
    holdMs,
    elapsedMs: 0,
  };
}

export function tickMotionMachine(machine: MotionMachine, dtSec: number, footfall: boolean): MotionMachine {
  let next = machine;
  const dtMs = Math.max(0, dtSec) * 1000;
  next = { ...next, elapsedMs: next.elapsedMs + dtMs };
  const holdDone = next.elapsedMs >= next.holdMs;
  if (next.queued && (footfall || holdDone)) next = requestMotion({ ...next, holdMs: holdDone ? 0 : next.holdMs }, next.queued, true);
  const elapsedMs = next.elapsedMs;
  if (next.blend >= 1 || next.blendMs <= 0) {
    return { ...next, blend: 1, elapsedMs };
  }
  const blend = Math.min(1, next.blend + dtMs / next.blendMs);
  return { ...next, blend, elapsedMs };
}

export function smoothBlend(t: number): number {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}
