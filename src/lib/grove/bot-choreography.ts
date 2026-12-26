import { BOT_CHARACTER_IDS, type BotCharacterId } from "./bot-characters.ts";
import { isBotCharacterId, type BotTapSample } from "./bot-rigs.ts";
import type { BotGaitKind, BotRoamMode, BotRoamStage } from "./bot-roam.ts";

export type BotParticleKind = "dust" | "glint" | "ember" | "shimmer" | "puff" | "pollen" | "gear" | "card";

export type BotInspectKind = "look" | "inspect" | "emote";

export type BotLandmark = {
  id: string;
  x: number;
  y: number;
  inspect: BotInspectKind;
  emote: string;
};

export type BotCueTween = {
  at: number | string;
  channel: "perf" | "stage" | "shadow" | "fx";
  duration: number;
  ease: string;
  vars: Record<string, number>;
};

export type BotPerformanceCue = {
  id: string;
  label: string;
  kind: "tap" | "depart" | "arrive" | "routine" | "turn";
  durationSec: number;
  labels: Record<string, number>;
  particle?: { at: string; kind: BotParticleKind };
  emote?: { at: string; text: string };
  tweens: BotCueTween[];
};

export type BotPerformanceState = BotTapSample & {
  dx: number;
  dy: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
  shadowScale: number;
  shadowOpacity: number;
  fx: number;
  sec0: number;
  sec1: number;
  sec2: number;
};

export type BotPersonalityMotion = {
  id: BotCharacterId;
  gait: BotGaitKind;
  particle: BotParticleKind;
  anticipateMs: number;
  inspectMs: [number, number];
  turnMs: number;
  inspectChance: number;
  breathPeriod: number;
  swayPeriod: number;
  landmarks: readonly BotLandmark[];
};

const REST_PERF: BotPerformanceState = {
  squashY: 1,
  hop: 0,
  headAngle: 0,
  lookX: 0,
  lookY: 0,
  secondary: [0, 0, 0],
  wingBoost: 0,
  blink: 0,
  pinScale: 1,
  dx: 0,
  dy: 0,
  scaleX: 1,
  scaleY: 1,
  rotation: 0,
  shadowScale: 1,
  shadowOpacity: 0.22,
  fx: 0,
  sec0: 0,
  sec1: 0,
  sec2: 0,
};

export function restPerformance(): BotPerformanceState {
  return {
    ...REST_PERF,
    secondary: [0, 0, 0],
  };
}

export const BOT_PERSONALITY_MOTION: Record<BotCharacterId, BotPersonalityMotion> = {
  bramble: {
    id: "bramble",
    gait: "march",
    particle: "dust",
    anticipateMs: 220,
    inspectMs: [520, 860],
    turnMs: 160,
    inspectChance: 0.62,
    breathPeriod: 3.4,
    swayPeriod: 5.1,
    landmarks: [
      { id: "west-hedge", x: 24, y: 84, inspect: "inspect", emote: "Trail clear." },
      { id: "path-stone", x: 50, y: 84, inspect: "look", emote: "Compass set." },
      { id: "east-post", x: 76, y: 84, inspect: "emote", emote: "Onward." },
    ],
  },
  snip: {
    id: "snip",
    gait: "hop-dart",
    particle: "glint",
    anticipateMs: 120,
    inspectMs: [280, 480],
    turnMs: 90,
    inspectChance: 0.48,
    breathPeriod: 2.4,
    swayPeriod: 3.2,
    landmarks: [
      { id: "clip-rail", x: 28, y: 84, inspect: "emote", emote: "Snip." },
      { id: "ink-well", x: 54, y: 84, inspect: "inspect", emote: "Trim that." },
      { id: "margin", x: 74, y: 84, inspect: "look", emote: "Sharp." },
    ],
  },
  ember: {
    id: "ember",
    gait: "trot",
    particle: "ember",
    anticipateMs: 180,
    inspectMs: [420, 700],
    turnMs: 130,
    inspectChance: 0.55,
    breathPeriod: 2.8,
    swayPeriod: 3.8,
    landmarks: [
      { id: "mark", x: 26, y: 84, inspect: "look", emote: "Places." },
      { id: "slate", x: 50, y: 84, inspect: "emote", emote: "Action." },
      { id: "lamp", x: 72, y: 84, inspect: "inspect", emote: "Warm take." },
    ],
  },
  ledger: {
    id: "ledger",
    gait: "glide-step",
    particle: "shimmer",
    anticipateMs: 260,
    inspectMs: [700, 1100],
    turnMs: 200,
    inspectChance: 0.7,
    breathPeriod: 3.8,
    swayPeriod: 5.6,
    landmarks: [
      { id: "desk", x: 30, y: 84, inspect: "inspect", emote: "Noted." },
      { id: "stamp", x: 52, y: 84, inspect: "emote", emote: "Filed." },
      { id: "shelf", x: 70, y: 84, inspect: "look", emote: "Balanced." },
    ],
  },
  pippin: {
    id: "pippin",
    gait: "frog-leap",
    particle: "puff",
    anticipateMs: 240,
    inspectMs: [460, 760],
    turnMs: 140,
    inspectChance: 0.58,
    breathPeriod: 2.9,
    swayPeriod: 3.6,
    landmarks: [
      { id: "lily", x: 26, y: 84, inspect: "inspect", emote: "Hmm." },
      { id: "reed", x: 48, y: 84, inspect: "look", emote: "Noted hop." },
      { id: "moss-pad", x: 72, y: 84, inspect: "emote", emote: "Ribbit-check." },
    ],
  },
  moss: {
    id: "moss",
    gait: "aerial",
    particle: "pollen",
    anticipateMs: 160,
    inspectMs: [500, 820],
    turnMs: 150,
    inspectChance: 0.5,
    breathPeriod: 3.1,
    swayPeriod: 4.4,
    landmarks: [
      { id: "moon-high", x: 24, y: 34, inspect: "look", emote: "Night watch." },
      { id: "lantern-beam", x: 46, y: 50, inspect: "inspect", emote: "Seen." },
      { id: "eave", x: 78, y: 36, inspect: "emote", emote: "Soft landing? No." },
    ],
  },
  tallow: {
    id: "tallow",
    gait: "patrol",
    particle: "gear",
    anticipateMs: 300,
    inspectMs: [780, 1200],
    turnMs: 240,
    inspectChance: 0.66,
    breathPeriod: 4.2,
    swayPeriod: 6.2,
    landmarks: [
      { id: "gate", x: 28, y: 84, inspect: "look", emote: "All quiet." },
      { id: "bell-post", x: 52, y: 84, inspect: "emote", emote: "Chime." },
      { id: "wall", x: 74, y: 84, inspect: "inspect", emote: "Holding." },
    ],
  },
  riffle: {
    id: "riffle",
    gait: "hare-bound",
    particle: "card",
    anticipateMs: 140,
    inspectMs: [360, 620],
    turnMs: 110,
    inspectChance: 0.54,
    breathPeriod: 2.6,
    swayPeriod: 3.4,
    landmarks: [
      { id: "felt", x: 26, y: 84, inspect: "inspect", emote: "Cut the deck." },
      { id: "watch-post", x: 50, y: 84, inspect: "look", emote: "On the tick." },
      { id: "shoe", x: 74, y: 84, inspect: "emote", emote: "Shuffle up." },
    ],
  },
};

function tween(
  at: number | string,
  channel: BotCueTween["channel"],
  duration: number,
  ease: string,
  vars: Record<string, number>,
): BotCueTween {
  return { at, channel, duration, ease, vars };
}

function tapCue(
  id: string,
  label: string,
  durationSec: number,
  labels: Record<string, number>,
  particle: BotPerformanceCue["particle"],
  emote: BotPerformanceCue["emote"],
  tweens: BotCueTween[],
): BotPerformanceCue {
  return { id, label, kind: "tap", durationSec, labels, particle, emote, tweens };
}

export const BOT_TAP_CUES: Record<BotCharacterId, readonly [BotPerformanceCue, BotPerformanceCue]> = {
  bramble: [
    tapCue(
      "compass-rally",
      "Compass Rally",
      0.96,
      { brace: 0, stomp: 0.18, rally: 0.42, settle: 0.78 },
      { at: "stomp", kind: "dust" },
      { at: "rally", text: "Trail ready." },
      [
        tween(0, "perf", 0.16, "power2.in", { squashY: 0.9, hop: 0.004, pinScale: 0.62 }),
        tween("stomp", "stage", 0.18, "back.out(1.6)", { dy: 5, scaleY: 0.92, rotation: -2 }),
        tween("stomp", "fx", 0.22, "power3.out", { fx: 1 }),
        tween("rally", "perf", 0.28, "elastic.out(1, 0.45)", { squashY: 1.05, hop: 0.016, headAngle: 0.06, sec0: 1.8, sec1: 1.4 }),
        tween("rally", "stage", 0.26, "back.out(1.4)", { dy: -4, scaleY: 1.04, rotation: 3 }),
        tween("settle", "perf", 0.18, "power3.out", { squashY: 1, hop: 0, headAngle: 0, sec0: 0, sec1: 0, pinScale: 1 }),
        tween("settle", "stage", 0.18, "power3.out", { dy: 0, scaleY: 1, rotation: 0 }),
      ],
    ),
    tapCue(
      "trail-stomp",
      "Trail-Boot Stomp",
      0.88,
      { plant: 0, puff: 0.2, nod: 0.46, settle: 0.72 },
      { at: "puff", kind: "dust" },
      { at: "nod", text: "Solid ground." },
      [
        tween(0, "perf", 0.18, "power3.in", { squashY: 0.88, pinScale: 0.5 }),
        tween("puff", "stage", 0.16, "power3.out", { dy: 4, scaleX: 1.06, scaleY: 0.9 }),
        tween("puff", "fx", 0.24, "power2.out", { fx: 1 }),
        tween("nod", "perf", 0.22, "back.out(1.5)", { squashY: 1.04, headAngle: 0.08, lookY: 0.008, sec1: 1.2 }),
        tween("settle", "stage", 0.16, "power3.out", { dy: 0, scaleX: 1, scaleY: 1 }),
        tween("settle", "perf", 0.16, "sine.inOut", { squashY: 1, headAngle: 0, lookY: 0, sec1: 0, pinScale: 1 }),
      ],
    ),
  ],
  snip: [
    tapCue(
      "scissor-feint",
      "Scissor Feint",
      0.76,
      { load: 0, snipA: 0.16, snipB: 0.36, zip: 0.54 },
      { at: "snipA", kind: "glint" },
      { at: "zip", text: "Cut." },
      [
        tween(0, "perf", 0.12, "power2.in", { squashY: 0.94, pinScale: 0.32 }),
        tween("snipA", "perf", 0.1, "power3.out", { hop: 0.018, sec1: 2.2, wingBoost: 1.5, headAngle: 0.08 }),
        tween("snipA", "stage", 0.1, "power3.out", { dx: 6, rotation: 6, scaleX: 1.04 }),
        tween("snipA", "fx", 0.16, "power3.out", { fx: 1 }),
        tween("snipB", "perf", 0.1, "power3.out", { sec1: 2.4, hop: 0.012 }),
        tween("zip", "stage", 0.16, "back.out(1.8)", { dx: -4, rotation: -8, scaleX: 1 }),
        tween("zip", "perf", 0.18, "power3.out", { squashY: 1, hop: 0, sec1: 0, wingBoost: 0, headAngle: 0, pinScale: 1 }),
        tween(0.62, "stage", 0.14, "power3.out", { dx: 0, rotation: 0 }),
      ],
    ),
    tapCue(
      "zip-turn",
      "Rapid Zip-Turn",
      0.7,
      { crouch: 0, dart: 0.14, turn: 0.38, settle: 0.56 },
      { at: "dart", kind: "glint" },
      { at: "turn", text: "Zip." },
      [
        tween(0, "perf", 0.1, "power2.in", { squashY: 0.9, pinScale: 0.26 }),
        tween("dart", "stage", 0.14, "power3.out", { dx: 10, dy: -8, rotation: 10 }),
        tween("dart", "perf", 0.14, "power3.out", { hop: 0.034, squashY: 1.05, wingBoost: 1.3 }),
        tween("dart", "fx", 0.18, "power2.out", { fx: 1 }),
        tween("turn", "stage", 0.16, "back.out(2)", { dx: -6, rotation: -12, dy: 0 }),
        tween("settle", "stage", 0.14, "power3.out", { dx: 0, rotation: 0 }),
        tween("settle", "perf", 0.14, "sine.inOut", { hop: 0, squashY: 1, wingBoost: 0, pinScale: 1 }),
      ],
    ),
  ],
  ember: [
    tapCue(
      "directors-flare",
      "Director's Flare",
      0.94,
      { crouch: 0, clap: 0.2, flare: 0.4, settle: 0.76 },
      { at: "flare", kind: "ember" },
      { at: "clap", text: "Action!" },
      [
        tween(0, "perf", 0.16, "power2.in", { squashY: 0.88, pinScale: 0.46 }),
        tween("clap", "perf", 0.14, "back.out(1.7)", { hop: 0.014, sec1: 2.3, sec2: 1.5, squashY: 1.03 }),
        tween("clap", "stage", 0.14, "back.out(1.5)", { dy: -3, rotation: -3 }),
        tween("flare", "perf", 0.28, "elastic.out(1, 0.4)", { sec0: 2.1, wingBoost: 0.4 }),
        tween("flare", "fx", 0.26, "power2.out", { fx: 1 }),
        tween("flare", "stage", 0.22, "sine.inOut", { rotation: 4, dy: 0 }),
        tween("settle", "perf", 0.18, "power3.out", { squashY: 1, hop: 0, sec0: 0, sec1: 0, sec2: 0, pinScale: 1 }),
        tween("settle", "stage", 0.18, "power3.out", { rotation: 0 }),
      ],
    ),
    tapCue(
      "tail-whip",
      "Flame Tail-Whip",
      0.84,
      { load: 0, whip: 0.22, spark: 0.46, settle: 0.68 },
      { at: "spark", kind: "ember" },
      { at: "whip", text: "Hup." },
      [
        tween(0, "perf", 0.14, "power2.in", { squashY: 0.9, lookX: 0.01, pinScale: 0.3 }),
        tween("whip", "perf", 0.2, "power3.out", { hop: 0.026, sec0: 2.2, headAngle: 0.07 }),
        tween("whip", "stage", 0.18, "back.out(1.6)", { dx: 7, rotation: 7, scaleY: 1.04 }),
        tween("spark", "fx", 0.22, "power2.out", { fx: 1 }),
        tween("settle", "stage", 0.16, "power3.out", { dx: 0, rotation: 0, scaleY: 1 }),
        tween("settle", "perf", 0.16, "sine.inOut", { hop: 0, squashY: 1, sec0: 0, headAngle: 0, lookX: 0, pinScale: 1 }),
      ],
    ),
  ],
  ledger: [
    tapCue(
      "spectacles-adjust",
      "Spectacles Adjust",
      1.02,
      { tuck: 0, adjust: 0.24, stamp: 0.52, settle: 0.84 },
      { at: "stamp", kind: "shimmer" },
      { at: "adjust", text: "Let me see." },
      [
        tween(0, "perf", 0.2, "sine.inOut", { squashY: 1.03, pinScale: 0.82, wingBoost: 0.5 }),
        tween("adjust", "perf", 0.24, "power3.out", { headAngle: 0.14, lookX: 0.012, sec0: 1.6 }),
        tween("adjust", "stage", 0.22, "sine.inOut", { rotation: 4, dy: -2 }),
        tween("stamp", "perf", 0.18, "back.out(1.3)", { sec1: 1.8, hop: 0.006 }),
        tween("stamp", "fx", 0.24, "power2.out", { fx: 1 }),
        tween("settle", "perf", 0.18, "power3.out", { squashY: 1, headAngle: 0, lookX: 0, sec0: 0, sec1: 0, hop: 0, pinScale: 1, wingBoost: 0 }),
        tween("settle", "stage", 0.18, "sine.inOut", { rotation: 0, dy: 0 }),
      ],
    ),
    tapCue(
      "ledger-stamp",
      "Ledger Stamp Shimmer",
      0.98,
      { puff: 0, lift: 0.22, stamp: 0.48, settle: 0.8 },
      { at: "stamp", kind: "shimmer" },
      { at: "lift", text: "Checked." },
      [
        tween(0, "perf", 0.18, "sine.inOut", { squashY: 1.04, pinScale: 0.86 }),
        tween("lift", "perf", 0.22, "power3.out", { hop: 0.01, lookY: 0.01, sec1: 1.7 }),
        tween("lift", "stage", 0.2, "sine.inOut", { dy: -3, scaleY: 1.03 }),
        tween("stamp", "stage", 0.14, "power3.in", { dy: 2, scaleY: 0.97 }),
        tween("stamp", "fx", 0.22, "power2.out", { fx: 1 }),
        tween("settle", "stage", 0.18, "power3.out", { dy: 0, scaleY: 1 }),
        tween("settle", "perf", 0.18, "sine.inOut", { squashY: 1, hop: 0, lookY: 0, sec1: 0, pinScale: 1 }),
      ],
    ),
  ],
  pippin: [
    tapCue(
      "spring-leap",
      "Spring-Loaded Leap",
      0.92,
      { crouch: 0, launch: 0.2, apex: 0.42, land: 0.68 },
      { at: "land", kind: "puff" },
      { at: "apex", text: "Boing." },
      [
        tween(0, "perf", 0.16, "power2.in", { squashY: 0.84, pinScale: 0.16 }),
        tween("crouch", "stage", 0.16, "power2.in", { dy: 5, scaleY: 0.88, scaleX: 1.08 }),
        tween("launch", "perf", 0.2, "power3.out", { hop: 0.058, squashY: 1.08, sec2: 1.4 }),
        tween("launch", "stage", 0.22, "power3.out", { dy: -16, scaleY: 1.1, scaleX: 0.94 }),
        tween("apex", "shadow", 0.18, "sine.inOut", { shadowScale: 0.62, shadowOpacity: 0.08 }),
        tween("land", "stage", 0.16, "back.out(1.8)", { dy: 3, scaleY: 0.86, scaleX: 1.1 }),
        tween("land", "perf", 0.14, "power3.out", { hop: 0, squashY: 0.88, sec2: 1.8 }),
        tween("land", "fx", 0.2, "power2.out", { fx: 1 }),
        tween(0.8, "stage", 0.12, "elastic.out(1, 0.5)", { dy: 0, scaleY: 1, scaleX: 1 }),
        tween(0.8, "perf", 0.12, "power3.out", { squashY: 1, pinScale: 1, sec2: 0 }),
        tween(0.8, "shadow", 0.12, "power3.out", { shadowScale: 1, shadowOpacity: 0.22 }),
      ],
    ),
    tapCue(
      "loupe-inspect",
      "Loupe Inspection",
      0.9,
      { lean: 0, sweep: 0.22, note: 0.58, settle: 0.76 },
      { at: "sweep", kind: "puff" },
      { at: "note", text: "Curious." },
      [
        tween(0, "perf", 0.18, "sine.inOut", { squashY: 0.96, lookY: 0.01, pinScale: 0.68 }),
        tween("lean", "stage", 0.18, "sine.inOut", { rotation: 6, dy: 2 }),
        tween("sweep", "perf", 0.28, "power3.out", { lookX: 0.016, sec0: 2.1, headAngle: 0.08 }),
        tween("sweep", "fx", 0.22, "power2.out", { fx: 1 }),
        tween("note", "perf", 0.16, "back.out(1.4)", { lookX: -0.01, sec1: 0.8 }),
        tween("settle", "stage", 0.14, "power3.out", { rotation: 0, dy: 0 }),
        tween("settle", "perf", 0.14, "sine.inOut", { squashY: 1, lookX: 0, lookY: 0, headAngle: 0, sec0: 0, sec1: 0, pinScale: 1 }),
      ],
    ),
  ],
  moss: [
    tapCue(
      "figure-eight",
      "Lunar Figure-Eight",
      0.98,
      { lift: 0, loopA: 0.22, loopB: 0.5, settle: 0.8 },
      { at: "loopA", kind: "pollen" },
      { at: "loopB", text: "Night air." },
      [
        tween(0, "perf", 0.16, "sine.inOut", { hop: 0.02, wingBoost: 1.8, pinScale: 1 }),
        tween("lift", "stage", 0.18, "sine.inOut", { dy: -10, rotation: -6 }),
        tween("loopA", "stage", 0.26, "sine.inOut", { dx: 12, dy: -4, rotation: 8 }),
        tween("loopA", "perf", 0.22, "power3.out", { sec0: 2.2, sec1: 2.1, wingBoost: 2.4 }),
        tween("loopA", "fx", 0.24, "power2.out", { fx: 1 }),
        tween("loopA", "shadow", 0.22, "sine.inOut", { shadowScale: 0.7, shadowOpacity: 0.1 }),
        tween("loopB", "stage", 0.26, "sine.inOut", { dx: -10, dy: -12, rotation: -8 }),
        tween("settle", "stage", 0.18, "power3.out", { dx: 0, dy: 0, rotation: 0 }),
        tween("settle", "perf", 0.18, "sine.inOut", { hop: 0, wingBoost: 0, sec0: 0, sec1: 0 }),
        tween("settle", "shadow", 0.18, "power3.out", { shadowScale: 1, shadowOpacity: 0.16 }),
      ],
    ),
    tapCue(
      "spyglass-sweep",
      "Spyglass Sweep",
      0.94,
      { hover: 0, scan: 0.2, mark: 0.58, settle: 0.78 },
      { at: "scan", kind: "pollen" },
      { at: "mark", text: "Tracked." },
      [
        tween(0, "perf", 0.16, "sine.inOut", { hop: 0.016, wingBoost: 1.3 }),
        tween("scan", "perf", 0.32, "sine.inOut", { lookX: 0.018, headAngle: 0.1, sec2: 2.0 }),
        tween("scan", "stage", 0.3, "sine.inOut", { rotation: 7, dx: 6 }),
        tween("scan", "fx", 0.22, "power2.out", { fx: 1 }),
        tween("mark", "perf", 0.16, "power3.out", { lookX: -0.012, headAngle: -0.06 }),
        tween("settle", "stage", 0.16, "power3.out", { rotation: 0, dx: 0 }),
        tween("settle", "perf", 0.16, "sine.inOut", { hop: 0, lookX: 0, headAngle: 0, sec2: 0, wingBoost: 0 }),
      ],
    ),
  ],
  tallow: [
    tapCue(
      "clockwork-chime",
      "Clockwork Chime",
      0.98,
      { hunker: 0, pulse: 0.22, chime: 0.46, settle: 0.8 },
      { at: "chime", kind: "gear" },
      { at: "chime", text: "On time." },
      [
        tween(0, "perf", 0.2, "power2.in", { squashY: 0.86, pinScale: 0.42 }),
        tween("hunker", "stage", 0.2, "power2.in", { dy: 4, scaleY: 0.9, scaleX: 1.06 }),
        tween("pulse", "perf", 0.18, "back.out(1.4)", { squashY: 1.03, sec0: 2.2, sec2: 1.6, hop: 0.01 }),
        tween("chime", "stage", 0.2, "elastic.out(1, 0.55)", { dy: 0, scaleY: 1, scaleX: 1, rotation: 2 }),
        tween("chime", "fx", 0.24, "power2.out", { fx: 1 }),
        tween("settle", "stage", 0.18, "power3.out", { rotation: 0 }),
        tween("settle", "perf", 0.18, "sine.inOut", { squashY: 1, hop: 0, sec0: 0, sec2: 0, pinScale: 1 }),
      ],
    ),
    tapCue(
      "shell-hunker",
      "Shell Hunker",
      1.0,
      { tuck: 0, hold: 0.28, pop: 0.52, nod: 0.74 },
      { at: "pop", kind: "gear" },
      { at: "nod", text: "Safe." },
      [
        tween(0, "perf", 0.18, "power2.in", { squashY: 0.84, pinScale: 0.55 }),
        tween("tuck", "stage", 0.18, "power2.in", { dy: 5, scaleY: 0.88 }),
        tween("hold", "perf", 0.2, "sine.inOut", { sec2: 1.3, headAngle: -0.03 }),
        tween("pop", "stage", 0.18, "back.out(1.6)", { dy: -2, scaleY: 1.04 }),
        tween("pop", "fx", 0.2, "power2.out", { fx: 1 }),
        tween("nod", "perf", 0.16, "power3.out", { squashY: 1, headAngle: 0.06, sec1: 0.8 }),
        tween(0.88, "stage", 0.12, "power3.out", { dy: 0, scaleY: 1 }),
        tween(0.88, "perf", 0.12, "sine.inOut", { headAngle: 0, sec1: 0, sec2: 0, pinScale: 1 }),
      ],
    ),
  ],
  riffle: [
    tapCue(
      "card-shuffle",
      "Card-Shuffle Flourish",
      0.9,
      { crouch: 0, riffle: 0.18, fan: 0.42, settle: 0.72 },
      { at: "riffle", kind: "card" },
      { at: "fan", text: "Shuffle." },
      [
        tween(0, "perf", 0.12, "power2.in", { squashY: 0.92, pinScale: 0.28 }),
        tween("crouch", "stage", 0.12, "power2.in", { dy: 3, scaleY: 0.94 }),
        tween("riffle", "perf", 0.16, "power3.out", { hop: 0.024, sec1: 2.3, squashY: 1.04, headAngle: 0.05 }),
        tween("riffle", "stage", 0.14, "back.out(1.7)", { dy: -6, rotation: -6, scaleX: 1.04 }),
        tween("riffle", "fx", 0.2, "power2.out", { fx: 1 }),
        tween("fan", "perf", 0.18, "elastic.out(1, 0.48)", { sec1: 2.0, sec2: 1.5, lookX: 0.01 }),
        tween("fan", "stage", 0.16, "sine.inOut", { rotation: 5, dy: -2 }),
        tween("settle", "stage", 0.16, "power3.out", { dx: 0, dy: 0, rotation: 0, scaleX: 1, scaleY: 1 }),
        tween("settle", "perf", 0.16, "sine.inOut", { squashY: 1, hop: 0, sec1: 0, sec2: 0, lookX: 0, headAngle: 0, pinScale: 1 }),
      ],
    ),
    tapCue(
      "watch-check",
      "Pocket-Watch Check",
      0.96,
      { lift: 0, glance: 0.24, tick: 0.52, settle: 0.78 },
      { at: "tick", kind: "card" },
      { at: "glance", text: "On time." },
      [
        tween(0, "perf", 0.16, "sine.inOut", { squashY: 0.97, pinScale: 0.6 }),
        tween("lift", "perf", 0.2, "power3.out", { sec0: 2.1, lookY: 0.01, hop: 0.008 }),
        tween("lift", "stage", 0.18, "sine.inOut", { dy: -2, rotation: -3 }),
        tween("glance", "perf", 0.22, "sine.inOut", { headAngle: -0.08, lookX: -0.012, sec0: 1.6 }),
        tween("tick", "fx", 0.2, "power2.out", { fx: 1 }),
        tween("tick", "perf", 0.14, "back.out(1.4)", { headAngle: 0.04, sec2: 1.2 }),
        tween("settle", "stage", 0.16, "power3.out", { dy: 0, rotation: 0 }),
        tween("settle", "perf", 0.16, "sine.inOut", { squashY: 1, hop: 0, lookX: 0, lookY: 0, headAngle: 0, sec0: 0, sec2: 0, pinScale: 1 }),
      ],
    ),
  ],
};

function shortCue(
  id: string,
  label: string,
  kind: BotPerformanceCue["kind"],
  durationSec: number,
  labels: Record<string, number>,
  tweens: BotCueTween[],
  particle?: BotPerformanceCue["particle"],
): BotPerformanceCue {
  return { id, label, kind, durationSec, labels, tweens, particle };
}

export const BOT_DEPART_CUES: Record<BotCharacterId, BotPerformanceCue> = {
  bramble: shortCue("bramble-depart", "March lean-out", "depart", 0.22, { lean: 0, push: 0.12 }, [
    tween(0, "perf", 0.1, "power2.in", { squashY: 0.94, pinScale: 0.7 }),
    tween("lean", "stage", 0.1, "power2.in", { rotation: 4, dy: 2 }),
    tween("push", "stage", 0.1, "power3.out", { rotation: 0, dy: 0 }),
    tween("push", "perf", 0.1, "power3.out", { squashY: 1, pinScale: 0.4 }),
  ]),
  snip: shortCue("snip-depart", "Dart crouch", "depart", 0.14, { crouch: 0, zip: 0.07 }, [
    tween(0, "perf", 0.06, "power2.in", { squashY: 0.9, pinScale: 0.3 }),
    tween("crouch", "stage", 0.06, "power2.in", { dy: 3, scaleY: 0.92 }),
    tween("zip", "stage", 0.07, "power3.out", { dy: -4, scaleY: 1.04 }),
    tween("zip", "perf", 0.07, "power3.out", { squashY: 1.04, hop: 0.02, pinScale: 0.26 }),
  ]),
  ember: shortCue("ember-depart", "Prowl coil", "depart", 0.18, { coil: 0, spring: 0.1 }, [
    tween(0, "perf", 0.08, "power2.in", { squashY: 0.92, sec0: 0.8 }),
    tween("coil", "stage", 0.08, "power2.in", { rotation: -5, dy: 2 }),
    tween("spring", "stage", 0.08, "back.out(1.4)", { rotation: 2, dy: 0 }),
    tween("spring", "perf", 0.08, "power3.out", { squashY: 1, sec0: 1.2 }),
  ]),
  ledger: shortCue("ledger-depart", "Poised glide", "depart", 0.26, { gather: 0, glide: 0.14 }, [
    tween(0, "perf", 0.12, "sine.inOut", { squashY: 1.02, wingBoost: 0.4 }),
    tween("gather", "stage", 0.12, "sine.inOut", { dy: -1, rotation: 2 }),
    tween("glide", "stage", 0.12, "sine.inOut", { dy: 0, rotation: 0 }),
    tween("glide", "perf", 0.12, "sine.inOut", { squashY: 1, wingBoost: 0.2 }),
  ]),
  pippin: shortCue("pippin-depart", "Frog crouch", "depart", 0.24, { crouch: 0, load: 0.14 }, [
    tween(0, "perf", 0.12, "power2.in", { squashY: 0.86, pinScale: 0.2 }),
    tween("crouch", "stage", 0.12, "power2.in", { dy: 5, scaleY: 0.88, scaleX: 1.08 }),
    tween("load", "stage", 0.1, "power2.in", { dy: 6, scaleY: 0.86 }),
    tween("load", "perf", 0.1, "power2.in", { squashY: 0.84 }),
  ]),
  moss: shortCue("moss-depart", "Wing gather", "depart", 0.18, { gather: 0, lift: 0.1 }, [
    tween(0, "perf", 0.08, "sine.inOut", { wingBoost: 1.4, hop: 0.01 }),
    tween("gather", "stage", 0.08, "sine.inOut", { scaleY: 0.96, dy: 2 }),
    tween("lift", "stage", 0.08, "power3.out", { scaleY: 1.04, dy: -6 }),
    tween("lift", "shadow", 0.08, "sine.inOut", { shadowScale: 0.78, shadowOpacity: 0.1 }),
  ]),
  tallow: shortCue("tallow-depart", "Armored settle", "depart", 0.3, { brace: 0, step: 0.16 }, [
    tween(0, "perf", 0.14, "power2.in", { squashY: 0.94, pinScale: 0.7 }),
    tween("brace", "stage", 0.14, "power2.in", { dy: 2, scaleY: 0.96 }),
    tween("step", "stage", 0.14, "power3.out", { dy: 0, scaleY: 1 }),
    tween("step", "perf", 0.14, "power3.out", { squashY: 1, pinScale: 0.45 }),
  ]),
  riffle: shortCue("riffle-depart", "Hare coil", "depart", 0.16, { coil: 0, bound: 0.08 }, [
    tween(0, "perf", 0.07, "power2.in", { squashY: 0.88, pinScale: 0.24 }),
    tween("coil", "stage", 0.07, "power2.in", { dy: 4, scaleY: 0.9, scaleX: 1.06 }),
    tween("bound", "stage", 0.08, "power3.out", { dy: -5, scaleY: 1.06, scaleX: 0.96 }),
    tween("bound", "perf", 0.08, "power3.out", { squashY: 1.05, hop: 0.028, pinScale: 0.22 }),
  ]),
};

export const BOT_ARRIVE_CUES: Record<BotCharacterId, BotPerformanceCue> = {
  bramble: shortCue(
    "bramble-arrive",
    "Boot plant",
    "arrive",
    0.34,
    { plant: 0, puff: 0.12 },
    [
      tween(0, "stage", 0.12, "power3.out", { dy: 3, scaleY: 0.94 }),
      tween("puff", "fx", 0.18, "power2.out", { fx: 1 }),
      tween("puff", "stage", 0.16, "back.out(1.3)", { dy: 0, scaleY: 1 }),
    ],
    { at: "puff", kind: "dust" },
  ),
  snip: shortCue(
    "snip-arrive",
    "Hop stick",
    "arrive",
    0.22,
    { stick: 0, glint: 0.08 },
    [
      tween(0, "stage", 0.08, "power3.out", { dy: 2, rotation: -4 }),
      tween("glint", "fx", 0.12, "power3.out", { fx: 1 }),
      tween("glint", "stage", 0.1, "back.out(1.6)", { dy: 0, rotation: 0 }),
    ],
    { at: "glint", kind: "glint" },
  ),
  ember: shortCue(
    "ember-arrive",
    "Trot settle",
    "arrive",
    0.28,
    { pad: 0, spark: 0.1 },
    [
      tween(0, "stage", 0.1, "power3.out", { dy: 2, rotation: 3 }),
      tween("spark", "fx", 0.16, "power2.out", { fx: 1 }),
      tween("spark", "stage", 0.14, "sine.inOut", { dy: 0, rotation: 0 }),
    ],
    { at: "spark", kind: "ember" },
  ),
  ledger: shortCue(
    "ledger-arrive",
    "Wing tuck",
    "arrive",
    0.36,
    { tuck: 0, shimmer: 0.14 },
    [
      tween(0, "perf", 0.14, "sine.inOut", { wingBoost: 0.5, squashY: 1.02 }),
      tween("shimmer", "fx", 0.18, "power2.out", { fx: 1 }),
      tween("shimmer", "perf", 0.16, "sine.inOut", { wingBoost: 0, squashY: 1 }),
    ],
    { at: "shimmer", kind: "shimmer" },
  ),
  pippin: shortCue(
    "pippin-arrive",
    "Squash landing",
    "arrive",
    0.32,
    { land: 0, puff: 0.1 },
    [
      tween(0, "stage", 0.1, "power3.in", { dy: 4, scaleY: 0.86, scaleX: 1.1 }),
      tween("puff", "fx", 0.16, "power2.out", { fx: 1 }),
      tween("puff", "stage", 0.16, "elastic.out(1, 0.5)", { dy: 0, scaleY: 1, scaleX: 1 }),
    ],
    { at: "puff", kind: "puff" },
  ),
  moss: shortCue(
    "moss-arrive",
    "Hover settle",
    "arrive",
    0.34,
    { brake: 0, pollen: 0.12 },
    [
      tween(0, "stage", 0.14, "sine.inOut", { dy: 3, rotation: -3 }),
      tween("pollen", "fx", 0.18, "power2.out", { fx: 1 }),
      tween("pollen", "stage", 0.16, "sine.inOut", { dy: 0, rotation: 0 }),
      tween("pollen", "shadow", 0.16, "sine.inOut", { shadowScale: 0.86, shadowOpacity: 0.14 }),
    ],
    { at: "pollen", kind: "pollen" },
  ),
  tallow: shortCue(
    "tallow-arrive",
    "Shell halt",
    "arrive",
    0.4,
    { halt: 0, gear: 0.16 },
    [
      tween(0, "stage", 0.16, "power3.out", { dy: 2, scaleY: 0.95 }),
      tween("gear", "fx", 0.18, "power2.out", { fx: 1 }),
      tween("gear", "stage", 0.18, "power3.out", { dy: 0, scaleY: 1 }),
    ],
    { at: "gear", kind: "gear" },
  ),
  riffle: shortCue(
    "riffle-arrive",
    "Bound land",
    "arrive",
    0.26,
    { land: 0, card: 0.1 },
    [
      tween(0, "stage", 0.1, "power3.in", { dy: 4, scaleY: 0.88, scaleX: 1.08 }),
      tween("card", "fx", 0.14, "power2.out", { fx: 1 }),
      tween("card", "stage", 0.14, "elastic.out(1, 0.52)", { dy: 0, scaleY: 1, scaleX: 1 }),
    ],
    { at: "card", kind: "card" },
  ),
};

export const BOT_ROUTINE_CUES: Record<BotCharacterId, BotPerformanceCue> = {
  bramble: shortCue("bramble-routine", "Compass check", "routine", 1.1, { check: 0, rally: 0.5 }, [
    tween(0, "perf", 0.3, "sine.inOut", { headAngle: 0.05, sec0: 1.1, sec2: 0.8 }),
    tween("rally", "perf", 0.3, "power3.out", { headAngle: -0.03, sec1: 1.0 }),
    tween(0.86, "perf", 0.24, "sine.inOut", { headAngle: 0, sec0: 0, sec1: 0, sec2: 0 }),
  ]),
  snip: shortCue("snip-routine", "Margin trim", "routine", 0.8, { trim: 0, flick: 0.36 }, [
    tween(0, "perf", 0.18, "power3.out", { sec1: 1.8, headAngle: 0.06 }),
    tween("flick", "perf", 0.16, "power3.out", { sec1: 2.0, hop: 0.01 }),
    tween(0.6, "perf", 0.2, "sine.inOut", { sec1: 0, headAngle: 0, hop: 0 }),
  ]),
  ember: shortCue("ember-routine", "Scene beat", "routine", 1.0, { beat: 0, flare: 0.44 }, [
    tween(0, "perf", 0.24, "sine.inOut", { sec1: 1.4, sec2: 1.1 }),
    tween("flare", "perf", 0.26, "back.out(1.4)", { sec0: 1.6, hop: 0.01 }),
    tween(0.78, "perf", 0.22, "sine.inOut", { sec0: 0, sec1: 0, sec2: 0, hop: 0 }),
  ]),
  ledger: shortCue("ledger-routine", "Column scan", "routine", 1.2, { scan: 0, stamp: 0.58 }, [
    tween(0, "perf", 0.34, "sine.inOut", { lookX: 0.01, headAngle: 0.08, sec0: 0.9 }),
    tween("stamp", "perf", 0.24, "power3.out", { sec1: 1.3, lookY: 0.008 }),
    tween(0.96, "perf", 0.24, "sine.inOut", { lookX: 0, lookY: 0, headAngle: 0, sec0: 0, sec1: 0 }),
  ]),
  pippin: shortCue("pippin-routine", "Clipboard tick", "routine", 0.96, { tick: 0, puff: 0.42 }, [
    tween(0, "perf", 0.22, "sine.inOut", { sec1: 1.1, lookY: 0.008 }),
    tween("puff", "perf", 0.22, "back.out(1.3)", { sec2: 1.5, squashY: 1.03 }),
    tween(0.74, "perf", 0.22, "sine.inOut", { sec1: 0, sec2: 0, lookY: 0, squashY: 1 }),
  ]),
  moss: shortCue("moss-routine", "Night sweep", "routine", 1.15, { sweep: 0, bank: 0.5 }, [
    tween(0, "perf", 0.3, "sine.inOut", { wingBoost: 1.4, sec2: 1.2, lookX: 0.012 }),
    tween("bank", "stage", 0.28, "sine.inOut", { rotation: 5, dy: -3 }),
    tween(0.88, "perf", 0.27, "sine.inOut", { wingBoost: 0, sec2: 0, lookX: 0 }),
    tween(0.88, "stage", 0.27, "sine.inOut", { rotation: 0, dy: 0 }),
  ]),
  tallow: shortCue("tallow-routine", "Gear wind", "routine", 1.25, { wind: 0, chime: 0.6 }, [
    tween(0, "perf", 0.32, "sine.inOut", { sec2: 1.2, squashY: 0.98 }),
    tween("chime", "perf", 0.28, "power3.out", { sec0: 1.5, hop: 0.006 }),
    tween(1.0, "perf", 0.25, "sine.inOut", { sec0: 0, sec2: 0, squashY: 1, hop: 0 }),
  ]),
  riffle: shortCue("riffle-routine", "Deck riffle", "routine", 0.92, { cut: 0, deal: 0.4 }, [
    tween(0, "perf", 0.22, "sine.inOut", { sec1: 1.4, lookY: 0.008 }),
    tween("deal", "perf", 0.22, "back.out(1.35)", { sec0: 1.3, sec2: 1.1, hop: 0.01 }),
    tween(0.7, "perf", 0.22, "sine.inOut", { sec0: 0, sec1: 0, sec2: 0, lookY: 0, hop: 0 }),
  ]),
};

export const BOT_TURN_CUES: Record<BotCharacterId, BotPerformanceCue> = {
  bramble: shortCue("bramble-turn", "Boot pivot", "turn", 0.16, { pivot: 0 }, [
    tween(0, "stage", 0.08, "power2.in", { scaleX: 0.86, rotation: 3 }),
    tween(0.08, "stage", 0.08, "power3.out", { scaleX: 1, rotation: 0 }),
  ]),
  snip: shortCue("snip-turn", "Zip pivot", "turn", 0.1, { pivot: 0 }, [
    tween(0, "stage", 0.05, "power3.in", { scaleX: 0.7, rotation: 8 }),
    tween(0.05, "stage", 0.05, "back.out(1.8)", { scaleX: 1, rotation: 0 }),
  ]),
  ember: shortCue("ember-turn", "Fox pivot", "turn", 0.14, { pivot: 0 }, [
    tween(0, "stage", 0.07, "power2.in", { scaleX: 0.8, rotation: -5 }),
    tween(0.07, "stage", 0.07, "power3.out", { scaleX: 1, rotation: 0 }),
  ]),
  ledger: shortCue("ledger-turn", "Owl swivel", "turn", 0.2, { pivot: 0 }, [
    tween(0, "perf", 0.1, "sine.inOut", { headAngle: 0.1 }),
    tween(0, "stage", 0.1, "sine.inOut", { scaleX: 0.9 }),
    tween(0.1, "stage", 0.1, "sine.inOut", { scaleX: 1 }),
    tween(0.1, "perf", 0.1, "sine.inOut", { headAngle: 0 }),
  ]),
  pippin: shortCue("pippin-turn", "Hop pivot", "turn", 0.14, { pivot: 0 }, [
    tween(0, "stage", 0.07, "power2.in", { scaleX: 0.82, dy: 2 }),
    tween(0.07, "stage", 0.07, "back.out(1.5)", { scaleX: 1, dy: 0 }),
  ]),
  moss: shortCue("moss-turn", "Bank turn", "turn", 0.16, { pivot: 0 }, [
    tween(0, "stage", 0.08, "sine.inOut", { rotation: 10, scaleX: 0.88 }),
    tween(0.08, "stage", 0.08, "sine.inOut", { rotation: 0, scaleX: 1 }),
  ]),
  tallow: shortCue("tallow-turn", "Slow pivot", "turn", 0.24, { pivot: 0 }, [
    tween(0, "stage", 0.12, "sine.inOut", { scaleX: 0.92, rotation: 2 }),
    tween(0.12, "stage", 0.12, "sine.inOut", { scaleX: 1, rotation: 0 }),
  ]),
  riffle: shortCue("riffle-turn", "Hare pivot", "turn", 0.12, { pivot: 0 }, [
    tween(0, "stage", 0.06, "power2.in", { scaleX: 0.78, dy: 2, rotation: 7 }),
    tween(0.06, "stage", 0.06, "back.out(1.7)", { scaleX: 1, dy: 0, rotation: 0 }),
  ]),
};

export function personalityMotionFor(characterId: string): BotPersonalityMotion {
  if (isBotCharacterId(characterId)) return BOT_PERSONALITY_MOTION[characterId];
  return BOT_PERSONALITY_MOTION.bramble;
}

export function tapCuesFor(characterId: string): readonly [BotPerformanceCue, BotPerformanceCue] {
  if (isBotCharacterId(characterId)) return BOT_TAP_CUES[characterId];
  return BOT_TAP_CUES.bramble;
}

export function pickTapCue(characterId: string, tapIndex: number): BotPerformanceCue {
  const pair = tapCuesFor(characterId);
  return pair[Math.abs(tapIndex) % 2]!;
}

export function departCueFor(characterId: string): BotPerformanceCue {
  if (isBotCharacterId(characterId)) return BOT_DEPART_CUES[characterId];
  return BOT_DEPART_CUES.bramble;
}

export function arriveCueFor(characterId: string): BotPerformanceCue {
  if (isBotCharacterId(characterId)) return BOT_ARRIVE_CUES[characterId];
  return BOT_ARRIVE_CUES.bramble;
}

export function routineCueFor(characterId: string): BotPerformanceCue {
  if (isBotCharacterId(characterId)) return BOT_ROUTINE_CUES[characterId];
  return BOT_ROUTINE_CUES.bramble;
}

export function turnCueFor(characterId: string): BotPerformanceCue {
  if (isBotCharacterId(characterId)) return BOT_TURN_CUES[characterId];
  return BOT_TURN_CUES.bramble;
}

export function landmarksFor(stage: BotRoamStage, characterId: string): readonly BotLandmark[] {
  if (stage !== "room") return [];
  return personalityMotionFor(characterId).landmarks;
}

export function landmarkAt(stage: BotRoamStage, characterId: string, x: number, y: number): BotLandmark | null {
  const landmarks = landmarksFor(stage, characterId);
  let best: BotLandmark | null = null;
  let bestDist = 7;
  for (const landmark of landmarks) {
    const dist = Math.hypot(landmark.x - x, landmark.y - y);
    if (dist < bestDist) {
      best = landmark;
      bestDist = dist;
    }
  }
  return best;
}

export function cueSignature(cue: BotPerformanceCue): string {
  const tweenBits = cue.tweens
    .map((item) => `${item.at}:${item.channel}:${item.duration}:${item.ease}:${Object.keys(item.vars).sort().join(",")}`)
    .join("|");
  return `${cue.id}|${cue.kind}|${cue.durationSec}|${Object.keys(cue.labels).join(",")}|${cue.particle?.kind ?? ""}|${tweenBits}`;
}

export function allTapCues(): BotPerformanceCue[] {
  return BOT_CHARACTER_IDS.flatMap((id) => [...BOT_TAP_CUES[id]]);
}

export function performanceFromTap(sample: BotTapSample): BotPerformanceState {
  return {
    ...restPerformance(),
    ...sample,
    secondary: [...sample.secondary] as [number, number, number],
  };
}

export function mixPerformance(base: BotPerformanceState, extra: Partial<BotPerformanceState>): BotPerformanceState {
  return {
    squashY: extra.squashY ?? base.squashY,
    hop: extra.hop ?? base.hop,
    headAngle: extra.headAngle ?? base.headAngle,
    lookX: extra.lookX ?? base.lookX,
    lookY: extra.lookY ?? base.lookY,
    secondary: extra.secondary ?? base.secondary,
    wingBoost: extra.wingBoost ?? base.wingBoost,
    blink: extra.blink ?? base.blink,
    pinScale: extra.pinScale ?? base.pinScale,
    dx: extra.dx ?? base.dx,
    dy: extra.dy ?? base.dy,
    scaleX: extra.scaleX ?? base.scaleX,
    scaleY: extra.scaleY ?? base.scaleY,
    rotation: extra.rotation ?? base.rotation,
    shadowScale: extra.shadowScale ?? base.shadowScale,
    shadowOpacity: extra.shadowOpacity ?? base.shadowOpacity,
    fx: extra.fx ?? base.fx,
    sec0: extra.sec0 ?? base.sec0,
    sec1: extra.sec1 ?? base.sec1,
    sec2: extra.sec2 ?? base.sec2,
  };
}

export function reducedMotionCue(cue: BotPerformanceCue): BotPerformanceCue {
  return {
    ...cue,
    durationSec: Math.min(0.18, cue.durationSec),
    particle: undefined,
    tweens: cue.tweens.map((item) => ({ ...item, duration: 0, ease: "none" })),
  };
}

export function shouldPlayRoomFx(stage: BotRoamStage, mode: BotRoamMode, reducedMotion: boolean): boolean {
  if (reducedMotion) return false;
  if (stage === "chip") return false;
  return mode === "tap" || mode === "inspect" || mode === "anticipate" || mode === "roam" || mode === "work";
}
