import { criticallyDampedSpring, type SpringState } from "./bot-rigs.ts";
import { solveLayeredRig } from "./layered-fk.ts";
import { layeredRigFor, type LayeredPilotId, type LayeredRig } from "./layered-rig.ts";
import {
  createMotionMachine,
  requestMotion,
  smoothBlend,
  tickMotionMachine,
  type MotionMachine,
  type MotionState,
} from "./motion-machine.ts";

export const WALK_VARIANTS = [
  { hip: 22, knee: 28, arm: 16, bob: 3.2, lean: 4 },
  { hip: 18, knee: 34, arm: 12, bob: 2.4, lean: 6 },
  { hip: 26, knee: 24, arm: 20, bob: 3.8, lean: 3 },
] as const;

export type LayeredPoseInput = {
  desired: MotionState;
  facing: 1 | -1;
  speed: number;
  travelPx: number;
  stridePx: number;
  reducedMotion: boolean;
  now: number;
  tap: boolean;
};

export type LayeredMotion = {
  id: LayeredPilotId;
  rig: LayeredRig;
  machine: MotionMachine;
  phase: number;
  variant: number;
  facing: 1 | -1;
  facingBlend: number;
  headLag: number;
  squash: SpringState;
  springs: Record<string, SpringState>;
  delay: { vx: number; age: number }[];
  idleClock: number;
  breakIn: number;
  breakKind: number;
  haltAge: number;
  lastSpeed: number;
  footfall: boolean;
  rootX: number;
  rootY: number;
  scaleY: number;
  angles: Record<string, number>;
};

function spring(): SpringState {
  return { value: 0, velocity: 0 };
}

export function createLayeredMotion(id: LayeredPilotId, reducedMotion = false): LayeredMotion {
  const rig = layeredRigFor(id);
  const springs: Record<string, SpringState> = {};
  for (const chain of rig.secondaryChains) {
    for (const partId of chain) springs[partId] = spring();
  }
  return {
    id,
    rig,
    machine: createMotionMachine(id === "barnaby" || id === "flick" ? "carry" : "idle", reducedMotion),
    phase: 0,
    variant: 0,
    facing: 1,
    facingBlend: 1,
    headLag: 0,
    squash: { value: 1, velocity: 0 },
    springs,
    delay: [],
    idleClock: 0,
    breakIn: 5.5,
    breakKind: 0,
    haltAge: 1,
    lastSpeed: 0,
    footfall: false,
    rootX: 0,
    rootY: 0,
    scaleY: 1,
    angles: {},
  };
}

function pickVariant(motion: LayeredMotion, now: number): number {
  const next = Math.abs(Math.floor(now * 10 + motion.phase * 7)) % WALK_VARIANTS.length;
  return next === motion.variant ? (next + 1) % WALK_VARIANTS.length : next;
}

function easeOutCubic(t: number): number {
  const u = 1 - Math.min(1, Math.max(0, t));
  return 1 - u * u * u;
}

export function stepLayeredMotion(motion: LayeredMotion, input: LayeredPoseInput, dtSec: number): LayeredMotion {
  const dt = Math.max(0, Math.min(0.05, dtSec));
  const next: LayeredMotion = {
    ...motion,
    machine: { ...motion.machine, reducedMotion: input.reducedMotion },
    springs: { ...motion.springs },
    delay: motion.delay.slice(-12),
    facing: input.facing,
  };

  if (input.tap && next.machine.state !== "react_urgent") {
    next.machine = requestMotion(next.machine, "react_urgent", true);
  } else if (next.machine.state === "react_urgent" && next.machine.elapsedMs > 420 && !input.tap) {
    next.machine = requestMotion(next.machine, input.desired === "react_urgent" ? "idle" : input.desired, true);
  } else if (input.desired !== next.machine.state && next.machine.state !== "react_urgent") {
    next.machine = requestMotion(next.machine, input.desired, next.footfall);
  }

  const moving = next.machine.state === "walk" || next.machine.state === "run" || next.machine.state === "turn";
  const stride = Math.max(8, input.stridePx);
  const prevPhase = next.phase;
  if ((next.machine.state === "walk" || next.machine.state === "run") && input.travelPx > 0.01) {
    next.phase = (next.phase + input.travelPx / stride) % 1;
  }
  const crossed =
    (next.machine.state === "walk" || next.machine.state === "run") &&
    (Math.floor(prevPhase * 2) !== Math.floor(next.phase * 2) || (prevPhase > next.phase && input.travelPx > 0));
  next.footfall = crossed;
  const planted = crossed || input.reducedMotion || (next.machine.queued !== null && input.speed < 1.2);
  next.machine = tickMotionMachine(next.machine, dt, planted);

  if (next.machine.state === "walk" || next.machine.state === "run") {
    if (motion.machine.state !== "walk" && motion.machine.state !== "run") {
      next.variant = pickVariant(next, input.now);
    }
  }

  next.idleClock += dt;
  if (!input.reducedMotion && (next.machine.state === "idle" || next.machine.state === "carry" || next.machine.state === "work")) {
    next.breakIn -= dt;
    if (next.breakIn <= 0) {
      next.machine = requestMotion(next.machine, "idle_break", true);
      next.breakKind = (next.breakKind + 1) % 4;
      next.breakIn = 4 + ((Math.sin(input.now * 1.7) + 1) * 2.5);
    }
  }
  if (next.machine.state === "idle_break" && next.machine.elapsedMs > 900) {
    next.machine = requestMotion(next.machine, next.id === "barnaby" || next.id === "flick" ? "carry" : "idle", true);
  }

  const blend = smoothBlend(next.machine.blend);
  const variant = WALK_VARIANTS[next.variant] ?? WALK_VARIANTS[0];
  const cycle = next.phase * Math.PI * 2;
  const angles: Record<string, number> = {};

  const walking = next.machine.state === "walk" || next.machine.state === "run";
  const runBoost = next.machine.state === "run" ? 1.18 : 1;
  if (walking && !next.rig.flying) {
    for (const side of ["l", "r"] as const) {
      const offset = side === "l" ? Math.PI : 0;
      const swing = Math.sin(cycle + offset);
      const lift = Math.max(0, -swing);
      const hipAmp = (next.id === "barnaby" ? 10 : next.id === "flick" ? 16 : variant.hip) * runBoost;
      const kneeAmp = next.id === "barnaby" ? 14 : variant.knee;
      angles[`upper_leg_${side}`] = swing * hipAmp;
      angles[`lower_leg_${side}`] = lift * kneeAmp;
    }
    const armAmp = next.id === "bramble" ? 8 : 5;
    angles.upper_arm_l = Math.sin(cycle) * armAmp;
    angles.upper_arm_r = -Math.sin(cycle) * armAmp * 0.7;
    angles.forearm_l = Math.sin(cycle + 0.4) * 4;
    angles.forearm_r = Math.sin(cycle) * 3;
    angles.torso = Math.sin(cycle) * variant.lean * 0.45;
  }

  if (next.rig.flying) {
    const beat = Math.sin(input.now * (walking ? 14 : 8));
    angles.wing_r_inner = beat * (walking ? 28 : 16);
    angles.wing_l_inner = -beat * (walking ? 26 : 15);
    angles.wing_r_outer = beat * 18;
    angles.wing_l_outer = -beat * 16;
    angles.torso = walking ? 6 : 2;
    angles.upper_arm_l = -8;
    angles.forearm_l = 4;
  }

  if (next.machine.state === "turn") {
    const u = Math.min(1, next.machine.elapsedMs / 180);
    angles.torso = (angles.torso ?? 0) + (u < 0.45 ? -8 : 6) * next.facing;
    next.facingBlend = u < 0.5 ? 1 - u * 1.6 : -1 + (u - 0.5) * 2;
    if (next.facing < 0) next.facingBlend *= -1;
  } else {
    const target = next.facing;
    const rate = input.reducedMotion ? 1 : Math.min(1, dt / 0.16);
    next.facingBlend += (target - next.facingBlend) * rate;
  }

  if (next.machine.state === "arrive") {
    const u = Math.min(1, next.machine.elapsedMs / 180);
    angles.torso = (angles.torso ?? 0) + Math.sin(u * Math.PI) * 5;
  }

  if (next.machine.state === "react_urgent") {
    angles.head = -10;
    angles.torso = -6;
    angles.upper_arm_r = (angles.upper_arm_r ?? 0) - 16;
  }

  if (next.machine.state === "idle_break") {
    const u = Math.min(1, next.machine.elapsedMs / 900);
    const wave = Math.sin(u * Math.PI);
    if (next.breakKind === 0) angles.head = wave * 12;
    if (next.breakKind === 1) angles.torso = wave * 5;
    if (next.breakKind === 2) angles.upper_arm_r = wave * 14;
    if (next.breakKind === 3) angles.head = -wave * 8;
  }

  if (next.machine.state === "work") {
    angles.upper_arm_r = (angles.upper_arm_r ?? 0) + Math.sin(input.now * 6) * 8;
    angles.head = 4;
  }

  const anticipate = next.machine.from !== "walk" && next.machine.state === "walk" && next.machine.blend < 1;
  if (anticipate) angles.torso = (angles.torso ?? 0) - 7 * (1 - blend);

  const headTarget = (angles.head ?? 0) + (angles.torso ?? 0) * -0.35;
  const headRate = input.reducedMotion ? 1 : Math.min(1, dt / 0.07);
  next.headLag += (headTarget - next.headLag) * headRate;
  angles.head = next.headLag;

  const contact = next.footfall && !input.reducedMotion;
  const push = walking && next.phase < 0.08 && !input.reducedMotion;
  const squashTarget = contact ? 0.9 : push ? 1.08 : 1;
  if (input.reducedMotion) {
    next.squash = { value: 1, velocity: 0 };
  } else {
    criticallyDampedSpring(next.squash, squashTarget, dt, contact || push ? 28 : 18);
  }
  next.scaleY = next.squash.value;

  const speed = input.speed;
  next.delay.push({ vx: speed, age: 0 });
  next.delay = next.delay.map((sample) => ({ ...sample, age: sample.age + dt })).filter((sample) => sample.age < 0.12);
  const lagged = next.delay.find((sample) => sample.age >= 0.04 && sample.age <= 0.09) ?? next.delay[0];
  const drive = input.reducedMotion ? 0 : (lagged?.vx ?? 0);
  if (speed < 0.4) next.haltAge += dt;
  else next.haltAge = 0;

  for (const chain of next.rig.secondaryChains) {
    chain.forEach((partId, index) => {
      const current = next.springs[partId] ?? spring();
      const target = input.reducedMotion ? 0 : drive * (0.35 + index * 0.12) * (index % 2 === 0 ? 1 : -1);
      criticallyDampedSpring(current, target, dt, 9 - index);
      next.springs[partId] = current;
      angles[partId] = (angles[partId] ?? 0) + current.value;
    });
  }

  if (!input.reducedMotion && (next.machine.state === "idle" || next.machine.state === "carry")) {
    next.rootX = Math.sin(next.idleClock * Math.PI * 2 * 0.3) * 1;
    next.rootY = Math.cos(next.idleClock * Math.PI * 2 * 0.3) * 0.6;
  } else if (next.rig.flying) {
    next.rootX = 0;
    next.rootY = input.reducedMotion ? 0 : Math.sin(input.now * 2.2) * 3.2;
  } else {
    next.rootX = 0;
    next.rootY = walking ? -Math.abs(Math.sin(cycle)) * variant.bob : 0;
  }

  if (next.machine.state === "arrive" && !input.reducedMotion) {
    const u = Math.min(1, next.machine.elapsedMs / 280);
    next.rootX += Math.sin(u * Math.PI * 2.4) * (1 - u) * 4 * easeOutCubic(u);
  }

  next.lastSpeed = speed;
  next.angles = angles;
  return next;
}

export function layeredWorld(motion: LayeredMotion) {
  return solveLayeredRig(motion.rig, motion.angles, {
    x: motion.rootX,
    y: motion.rootY,
    deg: 0,
  });
}

export function secondaryStillMoving(motion: LayeredMotion): boolean {
  return Object.values(motion.springs).some((item) => Math.abs(item.value) > 0.15 || Math.abs(item.velocity) > 0.4);
}
