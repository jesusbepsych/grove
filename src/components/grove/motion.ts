import { useEffect, useRef } from "react";

type Springs = {
  cur: number[];
  vel: number[];
  blob: number[];
  bvel: number[];
  k: number;
  d: number;
  pose: string;
  poseStatus: string;
  fromStatus: string;
  blend: number;
  blendDur: number;
  prevHopV: number;
  land: number;
  place: number;
  placeV: number;
  face: number;
};
type Parts = {
  torso: SVGGraphicsElement | null;
  head: SVGGraphicsElement | null;
  armL: SVGGraphicsElement | null;
  armR: SVGGraphicsElement | null;
  legL: SVGGraphicsElement | null;
  legR: SVGGraphicsElement | null;
  actor: SVGGElement | null;
  blobs: SVGGElement[];
};

const nodes = new Set<Element>();
const springs = new Map<SVGElement, Springs>();
const parts = new Map<SVGElement, Parts>();
const robotSprings = new Map<HTMLElement, RobotSprings>();
let frame = 0;
let last = 0;

type RobotSprings = {
  hop: number;
  hopV: number;
  squash: number;
  squashV: number;
  lean: number;
  leanV: number;
  hover: number;
  hoverV: number;
  k: number;
  d: number;
  pose: string;
};

type RobotCadence = {
  breath: number;
  bob: number;
  lean: number;
  hop: number;
  float: number;
};

const ROBOT_CADENCE: Record<string, RobotCadence> = {
  bramble: { breath: 1.05, bob: 0.62, lean: 1.8, hop: 0.42, float: 0 },
  snip: { breath: 2.35, bob: 2.15, lean: 2.6, hop: 1.15, float: 0.15 },
  ember: { breath: 1.85, bob: 1.72, lean: 3.1, hop: 1.45, float: 0 },
  ledger: { breath: 0.84, bob: 0.38, lean: 0.9, hop: 0.22, float: 0 },
  pippin: { breath: 1.55, bob: 1.48, lean: 2.0, hop: 1.55, float: 0.2 },
  moss: { breath: 0.92, bob: 0.74, lean: 1.3, hop: 0.38, float: 1.7 },
  tallow: { breath: 0.52, bob: 0.28, lean: 0.7, hop: 0.16, float: 0 },
  riffle: { breath: 1.72, bob: 1.64, lean: 2.2, hop: 1.28, float: 0.08 },
};

type Level = "calm" | "light" | "busy" | "emergency";

function hash(n: number) {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

function noise(t: number) {
  const i = Math.floor(t);
  const f = t - i;
  const u = f * f * (3 - 2 * f);
  const a = hash(i) * 2 - 1;
  const b = hash(i + 1) * 2 - 1;
  return a + (b - a) * u;
}

function pace(personality: string | undefined) {
  if (personality === "energetic") return 1.45;
  if (personality === "calm") return 0.62;
  if (personality === "precise") return 0.92;
  return 1.05;
}

function ageScale(stage: string | undefined) {
  if (stage === "senior" || stage === "legend") return 0.68;
  if (stage === "baby" || stage === "toddler") return 1.16;
  return 1;
}

function personalityPose(kind: string, status: string, t: number, scale: number): number[] {
  const s = scale;
  if (kind === "precise") {
    if (status === "sleeping") return [Math.sin(t * 0.5) * 0.22 * s, 0.04, 1.5, 6, 6, 2, 1, 0];
    if (status === "working") {
      return [
        Math.sin(t * 2.2) * 0.28 * s,
        Math.sin(t * 2.2) * 0.35 * s,
        Math.sin(t * 1.1) * 1.1 * s,
        Math.sin(t * 7.2) * 14 * s,
        5,
        0.6 * s,
        1,
        0,
      ];
    }
    if (status === "preparing") {
      return [Math.sin(t * 1.1) * 0.4 * s, 0.2, -4 * s, -58 + Math.sin(t * 1.2) * 4, 8, 1, 1.02, 0];
    }
    return [
      Math.sin(t * 1.15) * 0.45 * s,
      Math.sin(t * 0.45) * 0.35 * s,
      Math.sin(t * 0.35) * 2.2 * s,
      Math.sin(t * 0.5) * 4,
      -3,
      0,
      1,
      0,
    ];
  }
  if (kind === "energetic") {
    if (status === "sleeping") {
      const twitch = Math.max(0, Math.sin(t * 0.7)) ** 12;
      return [Math.sin(t * 0.9) * 0.45 * s, twitch * 1.4, 8 + twitch * 6, 18, 16, 3, 1, twitch];
    }
    if (status === "working") {
      return [
        Math.sin(t * 4.4) * 1.3 * s,
        Math.sin(t * 3.3) * 2.6 * s,
        Math.sin(t * 3.3) * -4 * s,
        Math.sin(t * 6.6) * 52 * s,
        Math.sin(t * 6.6 + Math.PI) * 46 * s,
        Math.sin(t * 3.3) * 8 * s,
        1 + Math.sin(t * 6.6) * 0.045 * s,
        Math.abs(Math.sin(t * 3.3)) * 2.4 * s,
      ];
    }
    if (status === "preparing") {
      return [
        Math.sin(t * 2.1) * 1.1 * s,
        Math.sin(t * 2.1) * 1.6 * s,
        -6 * s,
        -86 + Math.sin(t * 2.4) * 14 * s,
        -78 + Math.sin(t * 2.4 + 0.4) * 12 * s,
        2,
        1.04,
        Math.abs(Math.sin(t * 2.1)) * 2.8 * s,
      ];
    }
    return [
      Math.sin(t * 2.4) * 1.5 * s,
      Math.sin(t * 1.7) * 2.1 * s,
      Math.sin(t * 1.3) * 7 * s,
      Math.sin(t * 1.7) * 18 * s,
      Math.sin(t * 1.7 + Math.PI) * 16 * s,
      Math.sin(t * 1.7) * 4 * s,
      1 + Math.sin(t * 3.4) * 0.04 * s,
      Math.abs(Math.sin(t * 1.7)) * 1.8 * s,
    ];
  }
  if (kind === "calm") {
    if (status === "sleeping") return [Math.sin(t * 0.42) * 0.55 * s, 0.08, 6, 20, 18, 5, 1.01, 0];
    if (status === "working") {
      return [
        Math.sin(t * 1.3) * 0.7 * s,
        Math.sin(t * 0.9) * 1.3 * s,
        Math.sin(t * 0.7) * 3 * s,
        Math.sin(t * 1.6) * 22 * s,
        Math.sin(t * 1.6 + 0.8) * 16 * s,
        Math.sin(t * 0.6) * 3 * s,
        1,
        Math.sin(t * 0.9) * 0.3 * s,
      ];
    }
    if (status === "preparing") {
      return [Math.sin(t * 0.8) * 0.6 * s, 0.5 * s, -5 * s, -48 + Math.sin(t * 0.7) * 6, 10, 1, 1.02, 0.2];
    }
    return [
      Math.sin(t * 0.7) * 0.7 * s,
      Math.sin(t * 0.45) * 1.1 * s,
      Math.sin(t * 0.33) * 4 * s,
      8 + Math.sin(t * 0.4) * 5,
      -6,
      Math.sin(t * 0.4) * 2 * s,
      1,
      0,
    ];
  }
  if (status === "sleeping") return [Math.sin(t * 0.6) * 0.4 * s, 0.15, 14 * s, 16, 10, 4, 1, 0];
  if (status === "working") {
    return [
      Math.sin(t * 2.5) * 0.8 * s,
      Math.sin(t * 1.6) * 1.4 * s,
      Math.sin(t * 1.15) * 12 * s,
      Math.sin(t * 3.4) * 36 * s,
      -8 + Math.sin(t * 0.8) * 6,
      -6 * s + Math.sin(t * 1.1) * 2,
      1.02,
      Math.sin(t * 2.5) * 0.5 * s,
    ];
  }
  if (status === "preparing") {
    return [
      Math.sin(t * 1.2) * 0.7 * s,
      Math.sin(t * 0.9) * 0.8 * s,
      -12 + Math.sin(t * 1.3) * 5 * s,
      -70 + Math.sin(t * 1.1) * 8,
      12,
      -2,
      1.03,
      0.4,
    ];
  }
  return [
    Math.sin(t * 1.4) * 0.9 * s,
    Math.sin(t * 0.85) * 1.2 * s,
    Math.sin(t * 0.55) * 9 * s + noise(t * 0.3) * 2,
    Math.sin(t * 0.7) * 10 * s,
    Math.sin(t * 0.55 + 1.4) * -14 * s,
    Math.sin(t * 0.4) * 3 * s,
    1,
    Math.max(0, Math.sin(t * 0.85)) * 0.6 * s,
  ];
}

function blobCount(level: Level) {
  if (level === "emergency") return 6;
  if (level === "busy") return 5;
  if (level === "light") return 2;
  return 1;
}

function blobHome(level: Level, index: number, time: number) {
  const tight = level === "emergency" ? 0.32 : level === "busy" ? 0.55 : level === "light" ? 0.95 : 1.25;
  const rate = level === "emergency" ? 2.5 : level === "busy" ? 1.35 : level === "light" ? 0.55 : 0.22;
  const angle = time * rate + index * (level === "emergency" ? 0.7 : 1.15);
  const radius = (level === "calm" ? 34 : 18 + (index % 3) * 10) * tight;
  return [80 + Math.cos(angle) * radius, 48 + Math.sin(angle * 0.85) * radius * (level === "emergency" ? 0.7 : 0.38)];
}

function goal(el: SVGElement, time: number, statusOverride?: string) {
  if (el.dataset.motion === "density") {
    const level = (el.dataset.level ?? "calm") as Level;
    if (level === "emergency") {
      return [
        Math.sin(time * 6.2) * 1.2,
        Math.sin(time * 8) * 7,
        Math.sin(time * 7.2) * 9,
        Math.sin(time * 9) * 46,
        Math.sin(time * 9 + 1.2) * -40,
        14,
      ];
    }
    if (level === "busy") {
      return [
        Math.sin(time * 3.2) * 0.75,
        Math.sin(time * 2.6) * 3,
        Math.sin(time * 2.2) * -5,
        Math.sin(time * 4.2) * 28,
        Math.sin(time * 4.2 + Math.PI) * 24,
        8,
      ];
    }
    const energy = level === "light" ? 0.4 : 0.08;
    const [x] = blobHome(level, 0, time);
    const reach = level === "calm" ? 4 : Math.max(-20, Math.min(22, (x - 80) * 0.45));
    return [
      Math.sin(time * (0.6 + energy)) * (level === "calm" ? 0.22 : 0.45),
      Math.sin(time * 0.7) * energy,
      (x - 80) * (level === "calm" ? 0.02 : 0.06),
      reach,
      level === "calm" ? 3 : 8,
      energy,
    ];
  }
  const status = statusOverride ?? el.dataset.status ?? "idle";
  const personality = el.dataset.personality ?? "curious";
  const t = time * pace(personality) + (el.dataset.name?.length ?? 1) * 0.7;
  return personalityPose(personality, status, t, ageScale(el.dataset.stage));
}

function blendDuration(personality: string | undefined) {
  if (personality === "calm") return 0.28;
  if (personality === "precise") return 0.15;
  if (personality === "energetic") return 0.14;
  return 0.2;
}

function armTrail(personality: string | undefined) {
  if (personality === "precise") return 0.18;
  if (personality === "calm") return 0.62;
  if (personality === "energetic") return 0.48;
  return 0.36;
}

function mixPose(from: number[], to: number[], blend: number) {
  const u = blend * blend * (3 - 2 * blend);
  return to.map((value, index) => (from[index] ?? value) * (1 - u) + value * u);
}

function addIdleNoise(el: SVGElement, time: number, target: number[], status: string) {
  const seed = (el.dataset.name?.length ?? 3) * 1.7;
  const personality = el.dataset.personality;
  const scale = personality === "precise" ? 0.35 : personality === "calm" ? 0.55 : personality === "energetic" ? 0.8 : 1;
  const amount = status === "idle" ? 1 : status === "sleeping" ? 0.28 : 0.12;
  target[0] += noise(time * 0.37 + seed) * 0.16 * amount * scale;
  target[1] += noise(time * 0.21 + seed + 2) * 0.32 * amount * scale;
  if (status !== "idle") return;
  target[2] += noise(time * 0.17 + seed + 4) * 1.3 * scale;
  target[3] += noise(time * 0.29 + seed + 1) * 1.5 * scale;
  target[4] += noise(time * 0.23 + seed + 6) * 1.3 * scale;
}

function squashFromHop(state: Springs, dt: number) {
  const hopV = state.vel[7] ?? 0;
  let squash = 1 + Math.max(-0.07, Math.min(0.05, hopV * 0.035));
  if (state.prevHopV > 0.2 && hopV <= 0) state.land = -0.055;
  state.land *= Math.exp(-dt * 10);
  state.prevHopV = hopV;
  return squash + state.land;
}

function springTune(el: SVGElement): [number, number] {
  const personality = el.dataset.personality;
  const status = el.dataset.status;
  const level = el.dataset.level;
  if (level === "emergency") return [22, 3.6];
  if (status === "sleeping" || level === "calm") {
    if (personality === "energetic") return [6.5, 4.4];
    return personality === "calm" ? [3.4, 6.5] : [4.6, 6.2];
  }
  if (personality === "precise") return status === "working" ? [12, 7.2] : [9, 7.4];
  if (personality === "calm") return [7, 6.4];
  if (personality === "energetic") return [18, 3.4];
  if (level === "busy" || status === "working") return [14, 4.8];
  if (personality === "curious") return [11, 4.4];
  if (status === "preparing" || level === "light") return [9, 4.6];
  return [8, 5.4];
}

function densityLane(level: string, time: number): number {
  if (level === "calm") return 80 + Math.sin(time * 0.18) * 7;
  if (level === "light") {
    const cycle = 7.2;
    const u = (time % cycle) / cycle;
    if (u < 0.28) return mix(68, 104, u / 0.28);
    if (u < 0.5) return 104;
    if (u < 0.78) return mix(104, 60, (u - 0.5) / 0.28);
    return 60;
  }
  if (level === "busy") {
    const pace = ((time * 0.36) % 2 + 2) % 2;
    const across = pace < 1 ? pace : 2 - pace;
    return 58 + across * 46;
  }
  const pace = ((time * 0.9) % 2 + 2) % 2;
  const across = pace < 1 ? pace : 2 - pace;
  return 58 + across * 46 + Math.sin(time * 11) * 2.5;
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function roomGoal(el: SVGElement, time: number): number {
  const kind = el.dataset.personality ?? "curious";
  const role = el.dataset.role ?? "";
  const status = el.dataset.status ?? "idle";
  const phase = ((el.dataset.name?.length ?? 3) * 0.73) % 4;
  const t = time + phase;
  if (status === "sleeping") {
    if (kind === "precise" || role === "writing") return 168;
    if (kind === "energetic") return 58;
    return 76;
  }
  if (status === "working") {
    if (role === "writing" || kind === "precise") return 168;
    if (role === "research") return 58;
    if (role === "wellness" || kind === "calm") return 64;
    if (role === "creative") return 156;
    return 58;
  }
  if (status === "preparing") return 110 + Math.sin(t * 0.9) * 24;
  return 104 + Math.sin(t * 0.28) * 18;
}

function taskHands(el: SVGElement, time: number, target: number[], speed: number) {
  const status = el.dataset.status ?? "idle";
  const role = el.dataset.role ?? "";
  if (status !== "working") return;
  const moving = Math.abs(speed) > 14;
  if (moving) {
    target[3] = Math.sin(time * 6) * 14;
    target[4] = Math.sin(time * 6 + Math.PI) * 14;
    return;
  }
  const stroke = (time % 2.4) / 2.4;
  const down = Math.sin(stroke * Math.PI);
  if (role === "creative") {
    target[2] = 8;
    target[3] = 6;
    target[4] = -16 - down * 52;
    target[5] = 5;
    return;
  }
  if (role === "writing" || el.dataset.personality === "precise") {
    target[2] = 11;
    target[3] = -8;
    target[4] = -22 - down * 36;
    target[5] = 6;
    return;
  }
  if (role === "research") {
    target[2] = -8 + Math.sin(stroke * Math.PI * 2) * 3;
    target[3] = -18 - down * 22;
    target[4] = 6;
    target[5] = -5;
    return;
  }
  if (role === "wellness") {
    target[2] = -2;
    target[3] = -12 - down * 24;
    target[4] = 10;
    return;
  }
  target[2] = 4;
  target[3] = -10 - down * 34;
  target[4] = 14;
  target[5] = 3;
}

function readParts(el: SVGElement): Parts {
  const cached = parts.get(el);
  if (cached) return cached;
  const next: Parts = {
    torso: el.querySelector(".torso, .d-body"),
    head: el.querySelector(".head, .d-head"),
    armL: el.querySelector(".arm-l, .d-arm-l"),
    armR: el.querySelector(".arm-r, .d-arm-r"),
    legL: el.querySelector(".leg-l, .d-leg-l"),
    legR: el.querySelector(".leg-r, .d-leg-r"),
    actor: el.querySelector(".actor, .d-person"),
    blobs: [...el.querySelectorAll<SVGGElement>("[data-blob]")],
  };
  parts.set(el, next);
  return next;
}

function robotPhase(el: HTMLElement) {
  const name = el.dataset.name ?? el.dataset.character ?? "grove";
  let hash = 2166136261;
  for (let i = 0; i < name.length; i += 1) {
    hash ^= name.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 1000) / 1000 * Math.PI * 2;
}

function robotCadence(el: HTMLElement): RobotCadence {
  return ROBOT_CADENCE[el.dataset.character ?? ""] ?? ROBOT_CADENCE.bramble!;
}

function robotGoal(el: HTMLElement, time: number) {
  const status = el.dataset.status ?? "idle";
  const cadence = robotCadence(el);
  const personality = el.dataset.personality;
  const stage = el.dataset.stage;
  const phase = robotPhase(el);
  const paceMul = personality === "energetic" ? 1.28 : personality === "calm" ? 0.72 : personality === "precise" ? 0.9 : 1;
  const lively = stage === "baby" || stage === "toddler" ? 1.22 : 1;
  const t = time * paceMul + phase;
  const hover = el.dataset.hover === "1" ? 1 : 0;

  if (status === "sleeping") {
    const breath = Math.sin(t * cadence.breath * 0.42);
    return {
      hop: 1.6 + breath * 0.55,
      squash: 0.985 + breath * 0.018,
      lean: 5.5 + Math.sin(t * 0.22) * 0.8,
      hover,
    };
  }
  if (status === "preparing") {
    const cycle = (Math.sin(t * 1.7) + 1) / 2;
    const crouch = cycle < 0.45 ? 1 : 0;
    return {
      hop: crouch ? 2.4 : -2.8 - Math.abs(Math.sin(t * 2.4)) * 1.1 * lively,
      squash: crouch ? 0.94 : 1.05,
      lean: Math.sin(t * 2.1) * 2.4,
      hover,
    };
  }
  if (status === "working") {
    const beat = t * (2.4 + cadence.bob * 0.35);
    const bounce = Math.abs(Math.sin(beat));
    const anticipate = Math.sin(beat - 0.55);
    return {
      hop: -bounce * (2.6 + cadence.hop) * lively - cadence.float * 0.35,
      squash: 1 + anticipate * 0.045 * lively,
      lean: Math.sin(beat * 0.5) * (3.4 + cadence.lean * 0.35),
      hover,
    };
  }
  const breath = Math.sin(t * cadence.breath);
  const bob = Math.sin(t * cadence.bob);
  return {
    hop: -Math.max(0, bob) * cadence.hop * lively - cadence.float - breath * 0.35,
    squash: 1 + breath * 0.028 * lively,
    lean: Math.sin(t * cadence.lean * 0.35) * (1.1 + cadence.lean * 0.25),
    hover,
  };
}

function robotTune(el: HTMLElement): [number, number] {
  const status = el.dataset.status;
  const personality = el.dataset.personality;
  if (status === "sleeping") return [4.2, 6.4];
  if (status === "working") return personality === "energetic" ? [18, 3.8] : [14, 4.6];
  if (status === "preparing") return [12, 4.2];
  if (personality === "energetic") return [13, 4.1];
  if (personality === "calm") return [6.2, 6.1];
  return [9, 5.2];
}

function tickRobot(el: HTMLElement, time: number, dt: number) {
  let state = robotSprings.get(el);
  if (!state) {
    state = {
      hop: 0,
      hopV: 0,
      squash: 1,
      squashV: 0,
      lean: 0,
      leanV: 0,
      hover: 0,
      hoverV: 0,
      k: 9,
      d: 5.2,
      pose: "",
    };
    robotSprings.set(el, state);
  }
  const pose = `${el.dataset.status}:${el.dataset.hover ?? "0"}:${el.dataset.character}`;
  const [wantK, wantD] = robotTune(el);
  const ease = 1 - Math.exp(-dt * 3.4);
  state.k += (wantK - state.k) * ease;
  state.d += (wantD - state.d) * ease;
  if (state.pose !== pose) {
    if (state.pose) {
      const kick = el.dataset.personality === "energetic" ? 0.55 : 0.28;
      const goal = robotGoal(el, time);
      state.hopV += (goal.hop - state.hop) * kick;
      state.squashV += (goal.squash - state.squash) * kick;
      state.leanV += (goal.lean - state.lean) * kick;
      state.hoverV += (goal.hover - state.hover) * 0.8;
    }
    state.pose = pose;
  }
  const goal = robotGoal(el, time);
  const hoverTarget = goal.hover ? 1 : 0;
  const channels: Array<["hop" | "squash" | "lean" | "hover", number]> = [
    ["hop", goal.hop],
    ["squash", goal.squash],
    ["lean", goal.lean],
    ["hover", hoverTarget],
  ];
  for (const [key, target] of channels) {
    const velKey = `${key}V` as "hopV" | "squashV" | "leanV" | "hoverV";
    const acc = (target - state[key]) * state.k - state[velKey] * state.d;
    state[velKey] += acc * dt;
    state[key] += state[velKey] * dt;
  }
  if (el.querySelector("[data-fluid-bot]")) return;
  const hop = state.hop - state.hover * 2.4;
  const squash = Math.max(0.9, Math.min(1.1, state.squash + state.hover * 0.03));
  const lean = state.lean + state.hover * 1.6;
  const actor = el.querySelector<HTMLElement>(".robot-actor");
  const shadow = el.querySelector<HTMLElement>(".robot-shadow");
  if (actor) {
    actor.style.transform = `translate3d(0, ${hop.toFixed(2)}px, 0) rotate(${lean.toFixed(2)}deg) scale(${(2 - squash).toFixed(3)}, ${squash.toFixed(3)})`;
  }
  if (shadow) {
    const lift = Math.max(0, -hop);
    const scale = Math.max(0.62, 1 - lift * 0.045);
    const opacity = Math.max(0.08, 0.22 - lift * 0.018);
    shadow.style.transform = `translateX(-50%) scale(${scale.toFixed(3)}, ${(0.72 + scale * 0.28).toFixed(3)})`;
    shadow.style.opacity = opacity.toFixed(3);
  }
}

function tick(now: number) {
  const time = now / 1000;
  const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
  last = now;
  nodes.forEach((node) => {
    if (node instanceof HTMLElement && node.dataset.motion === "robot") {
      tickRobot(node, time, dt);
      return;
    }
    if (!(node instanceof SVGElement)) return;
    const el = node;
    let state = springs.get(el);
    if (!state) {
      state = {
        cur: [0, 0, 0, 4, -4, 0, 1, 0],
        vel: [0, 0, 0, 0, 0, 0, 0, 0],
        blob: Array(12).fill(0),
        bvel: Array(12).fill(0),
        k: 8,
        d: 5.4,
        pose: "",
        poseStatus: "",
        fromStatus: "",
        blend: 1,
        blendDur: 0.2,
        prevHopV: 0,
        land: 0,
        place: el.dataset.motion === "density" ? 80 : 110,
        placeV: 0,
        face: 1,
      };
      springs.set(el, state);
    }
    const target = goal(el, time);
    while (target.length < 8) target.push(target.length === 6 ? 1 : 0);
    const pose = `${el.dataset.motion}:${el.dataset.status}:${el.dataset.level}`;
    const density = el.dataset.motion === "density";
    const [wantK, wantD] = springTune(el);
    const ease = 1 - Math.exp(-dt * 3.2);
    state.k += (wantK - state.k) * ease;
    state.d += (wantD - state.d) * ease;
    if (state.pose !== pose) {
      if (!density && state.pose) {
        state.fromStatus = state.poseStatus || "idle";
        state.blend = 0;
        state.blendDur = blendDuration(el.dataset.personality);
        const kick = el.dataset.personality === "energetic" ? 0.4 : el.dataset.personality === "calm" ? 0.1 : 0.16;
        for (let i = 0; i < 8; i += 1) state.vel[i] += (target[i] - state.cur[i]) * kick;
      }
      state.poseStatus = el.dataset.status ?? "idle";
      state.pose = pose;
    }
    let blended = target;
    if (!density && state.fromStatus && state.blend < 1) {
      state.blend = Math.min(1, state.blend + dt / state.blendDur);
      blended = mixPose(goal(el, time, state.fromStatus), target, state.blend);
    }
    if (!density) {
      addIdleNoise(el, time, blended, el.dataset.status ?? "idle");
      const trail = armTrail(el.dataset.personality);
      const follow = state.cur[5] * trail + state.cur[1] * trail * 0.65;
      blended[3] += follow;
      blended[4] -= follow * 0.55;
      blended[6] = squashFromHop(state, dt);
    }
    let walkHop = 0;
    if (!density && el.dataset.room === "1") {
      const goalX = roomGoal(el, time);
      const kind = el.dataset.personality;
      const pk = kind === "energetic" ? 6.5 : kind === "calm" ? 2.4 : kind === "precise" ? 4.8 : 4;
      const pd = kind === "energetic" ? 3.4 : kind === "calm" ? 4.8 : 4;
      state.placeV += ((goalX - state.place) * pk - state.placeV * pd) * dt;
      state.place += state.placeV * dt;
      if (state.placeV < -11) state.face = -1;
      else if (state.placeV > 11) state.face = 1;
      taskHands(el, time, blended, state.placeV);
      if (Math.abs(state.placeV) > 8) {
        blended[5] += Math.max(-8, Math.min(8, state.placeV * 0.045));
      }
      walkHop = Math.abs(Math.sin(state.place * 0.38)) * Math.min(2.4, Math.abs(state.placeV) * 0.045);
    }
    if (density && el.dataset.lane === "1") {
      const level = el.dataset.level ?? "calm";
      const goalX = densityLane(level, time);
      const pk = level === "emergency" ? 12 : level === "busy" ? 5.4 : level === "light" ? 3.6 : 1.5;
      const pd = level === "emergency" ? 2.2 : level === "calm" ? 5.2 : 3.6;
      state.placeV += ((goalX - state.place) * pk - state.placeV * pd) * dt;
      state.place += state.placeV * dt;
      if (state.placeV < -2) state.face = -1;
      else if (state.placeV > 2) state.face = 1;
      const moving = Math.abs(state.placeV) > (level === "calm" ? 1.2 : 3.5);
      if (level === "calm") {
        blended[3] = Math.sin(time * 0.55) * 4;
        blended[4] = Math.sin(time * 0.4 + 1) * 3;
        blended[5] = Math.sin(time * 0.25) * 2;
        walkHop = 0.12;
      } else if (level === "light" && !moving) {
        blended[2] = -6;
        blended[3] = -26 + Math.sin(time * 1.5) * 6;
        blended[4] = 8;
        blended[5] = -3;
        walkHop = 0.08;
      } else if (level === "emergency") {
        const pump = Math.sin(time * 11) * 30;
        blended[3] = pump;
        blended[4] = -pump;
        blended[5] = Math.max(-12, Math.min(12, state.placeV * 0.14));
        walkHop = Math.abs(Math.sin(time * 11)) * 1.7;
      } else {
        const swing = Math.sin(state.place * 0.5) * (level === "busy" ? 16 : 10);
        blended[3] = swing;
        blended[4] = -swing * 0.85;
        walkHop = Math.abs(Math.sin(state.place * 0.5)) * Math.min(1.5, Math.abs(state.placeV) * 0.08 + 0.25);
      }
    }
    const armScale = density ? 1 : el.dataset.personality === "precise" ? 0.75 : 0.45;
    const armDamp = density ? 1 : el.dataset.personality === "calm" ? 0.75 : 0.9;
    for (let i = 0; i < 8; i += 1) {
      const arm = i === 3 || i === 4;
      const k = arm ? state.k * armScale : state.k;
      const damp = arm ? state.d * armDamp : state.d;
      const acc = (blended[i] - state.cur[i]) * k - state.vel[i] * damp;
      state.vel[i] += acc * dt;
      state.cur[i] += state.vel[i] * dt;
    }
    const [breath, sway, head, armL, armR, lean, squash, hop] = state.cur;
    const rig = readParts(el);
    const lift = (-breath * (density ? 1.2 : 1.5) - (hop || 0) - walkHop).toFixed(2);
    const tilt = (lean * (density ? 0.35 : 0.45) + sway * (density ? 0.45 : 0.9)).toFixed(2);
    const squashY = Math.max(0.9, Math.min(1.12, squash || 1)).toFixed(3);
    rig.torso?.setAttribute(
      "transform",
      density
        ? `translate(0 ${lift}) rotate(${tilt} 80 72)`
        : `translate(0 ${lift}) translate(40 90) scale(1 ${squashY}) translate(-40 -90) rotate(${tilt} 40 90)`,
    );
    rig.head?.setAttribute(
      "transform",
      density
        ? `rotate(${(head * 0.45).toFixed(2)} 80 40)`
        : `translate(0 ${(-breath * 0.5).toFixed(2)}) rotate(${head.toFixed(2)} 40 54)`,
    );
    rig.armL?.setAttribute("transform", `rotate(${armL.toFixed(2)} ${density ? "70 50" : "27 64"})`);
    rig.armR?.setAttribute("transform", `rotate(${armR.toFixed(2)} ${density ? "90 50" : "53 64"})`);
    rig.legL?.setAttribute("transform", `rotate(${(-sway * 0.7).toFixed(2)} ${density ? "76 70" : "34 84"})`);
    rig.legR?.setAttribute("transform", `rotate(${(sway * 0.7).toFixed(2)} ${density ? "84 70" : "46 84"})`);
    if (!density && el.dataset.room === "1" && rig.actor) {
      rig.actor.setAttribute(
        "transform",
        `translate(${state.place.toFixed(2)} 0) scale(${state.face} 1) translate(-40 0)`,
      );
      const speed = Math.abs(state.placeV);
      if (speed > 8) {
        const stride = Math.sin(state.place * 0.38) * Math.min(26, speed * 0.72);
        rig.legL?.setAttribute("transform", `rotate(${(-stride).toFixed(2)} 34 84)`);
        rig.legR?.setAttribute("transform", `rotate(${stride.toFixed(2)} 46 84)`);
      }
      const mark = el.querySelector<SVGGeometryElement>(".work-mark");
      if (mark) {
        const working = el.dataset.status === "working" && speed < 14;
        const progress = working ? (time % 2.4) / 2.4 : 0;
        mark.setAttribute("stroke-dashoffset", (1 - progress).toFixed(3));
        mark.setAttribute("opacity", working ? "1" : "0.15");
      }
    }
    if (density && el.dataset.lane === "1" && rig.actor) {
      rig.actor.setAttribute(
        "transform",
        `translate(${state.place.toFixed(2)} 0) scale(${state.face} 1) translate(-80 0)`,
      );
      const level = el.dataset.level ?? "calm";
      const speed = Math.abs(state.placeV);
      const amp = level === "emergency" ? 22 : level === "busy" ? 14 : level === "light" ? 8 : 3.5;
      const stride = Math.sin(level === "emergency" ? time * 11 : state.place * 0.5) * (speed > 2 ? amp : amp * 0.3);
      rig.legL?.setAttribute("transform", `rotate(${(-stride).toFixed(2)} 76 70)`);
      rig.legR?.setAttribute("transform", `rotate(${stride.toFixed(2)} 84 70)`);
    }
    if (!density) {
      if (el.dataset.status === "sleeping") {
        if (el.dataset.blink) delete el.dataset.blink;
      } else {
        const every =
          el.dataset.personality === "energetic" ? 2.3 : el.dataset.personality === "precise" ? 5.6 : el.dataset.personality === "calm" ? 4.4 : 3.1;
        const phase = (el.dataset.name?.length ?? 2) * 0.41;
        const blink = (time + phase) % every < 0.11 ? "1" : "0";
        if (el.dataset.blink !== blink) el.dataset.blink = blink;
      }
    }
    if (density) {
      const level = (el.dataset.level ?? "calm") as Level;
      const count = blobCount(level);
      const bk = level === "emergency" ? 14 : 8;
      const bd = level === "calm" ? 6 : 4.4;
      rig.blobs.forEach((blob, index) => {
        const [x, y] = blobHome(level, index, time);
        const px = index * 2;
        const py = px + 1;
        state.bvel[px] += ((x - state.blob[px]) * bk - state.bvel[px] * bd) * dt;
        state.bvel[py] += ((y - state.blob[py]) * bk - state.bvel[py] * bd) * dt;
        state.blob[px] += state.bvel[px] * dt;
        state.blob[py] += state.bvel[py] * dt;
        blob.setAttribute("transform", `translate(${state.blob[px].toFixed(1)} ${state.blob[py].toFixed(1)})`);
        blob.setAttribute("opacity", index < count ? "0.88" : "0");
      });
    }
  });
  frame = requestAnimationFrame(tick);
}

function ensure() {
  if (frame || typeof requestAnimationFrame === "undefined") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  frame = requestAnimationFrame(tick);
}

export function useMotion<T extends Element>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    nodes.add(el);
    const hoverHost =
      el instanceof HTMLElement
        ? (el.closest("button, a, [data-bot-avatar], .roster-strip-card") ?? el)
        : null;
    const onEnter = () => {
      if (el instanceof HTMLElement) el.dataset.hover = "1";
    };
    const onLeave = () => {
      if (el instanceof HTMLElement) delete el.dataset.hover;
    };
    hoverHost?.addEventListener("pointerenter", onEnter);
    hoverHost?.addEventListener("pointerleave", onLeave);
    ensure();
    return () => {
      hoverHost?.removeEventListener("pointerenter", onEnter);
      hoverHost?.removeEventListener("pointerleave", onLeave);
      nodes.delete(el);
      if (el instanceof SVGElement) {
        springs.delete(el);
        parts.delete(el);
      }
      if (el instanceof HTMLElement) robotSprings.delete(el);
      if (!nodes.size && frame) {
        cancelAnimationFrame(frame);
        frame = 0;
        last = 0;
      }
    };
  }, []);
  return ref;
}
