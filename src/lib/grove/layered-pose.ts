import { criticallyDampedSpring, type SpringState } from "./bot-rigs.ts";
import { footWorldFromJoints, legChain, solveLayeredRig, solveLegToFoot } from "./layered-fk.ts";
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
  drawScale?: number;
  turnMs?: number;
  reducedMotion: boolean;
  now: number;
  tap: boolean;
};

export type PlantedFoot = {
  x: number;
  y: number;
  planted: boolean;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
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
  feet: { l: PlantedFoot; r: PlantedFoot };
  strideRig: number;
  drawScale: number;
  turnFrom: 1 | -1;
  turnTo: 1 | -1;
  turnElapsed: number;
  turnMs: number;
  turning: boolean;
  turnSettled: boolean;
  poseFrom: Record<string, number>;
  rootFromX: number;
  rootFromY: number;
  poseEase: number;
  world: Record<string, { x: number; y: number; deg: number }> | null;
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
    feet: restFeet(rig),
    strideRig: 48,
    drawScale: 1,
    turnFrom: 1,
    turnTo: 1,
    turnElapsed: 0,
    turnMs: 180,
    turning: false,
    turnSettled: false,
    poseFrom: {},
    rootFromX: 0,
    rootFromY: 0,
    poseEase: 1,
    world: null,
  };
}

function restFeet(rig: LayeredRig): { l: PlantedFoot; r: PlantedFoot } {
  const world = solveLayeredRig(rig, {});
  const make = (side: "l" | "r"): PlantedFoot => {
    const foot = footWorldFromJoints(rig, world, side) ?? { x: side === "l" ? 16 : -16, y: 0 };
    return { x: foot.x, y: foot.y, planted: true, fromX: foot.x, fromY: foot.y, toX: foot.x, toY: foot.y };
  };
  return { l: make("l"), r: make("r") };
}

function strideFromSpeed(speedRig: number, running: boolean, fallback: number): number {
  if (speedRig < 1) return Math.max(22, fallback);
  const seconds = running ? 0.34 : 0.46;
    return Math.min(52, Math.max(22, speedRig * seconds));
}

function smoothstep(t: number): number {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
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
  const previousState = motion.machine.state;
  const next: LayeredMotion = {
    ...motion,
    machine: { ...motion.machine, reducedMotion: input.reducedMotion },
    springs: { ...motion.springs },
    delay: motion.delay.slice(-12),
    poseFrom: motion.poseFrom,
  };

  if (input.tap && next.machine.state !== "react_urgent") {
    next.machine = requestMotion(next.machine, "react_urgent", true);
  } else if (next.machine.state === "react_urgent" && next.machine.elapsedMs > 420 && !input.tap) {
    next.machine = requestMotion(next.machine, input.desired === "react_urgent" ? "idle" : input.desired, true);
  } else if (input.desired !== next.machine.state && next.machine.state !== "react_urgent") {
    next.machine = requestMotion(next.machine, input.desired, next.footfall);
  }

  const scale = Math.max(0.05, input.drawScale ?? next.drawScale ?? 1);
  next.drawScale = scale;
  const travelRig = input.travelPx / scale;
  const speedRig = input.speed / scale;
  const running = next.machine.state === "run";
  next.strideRig = strideFromSpeed(speedRig, running, input.stridePx / scale);
  const stride = Math.max(8, next.strideRig);
  const prevPhase = next.phase;
  if ((next.machine.state === "walk" || next.machine.state === "run") && travelRig > 0.01) {
    next.phase = (next.phase + travelRig / stride) % 1;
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
  if (!next.rig.flying) {
    stepFeet(next, walking, travelRig, stride, prevPhase, dt, next.machine.state === "turn" || next.turning);
  }
  if (walking && !next.rig.flying) {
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

  stepTurn(next, input, dt, angles);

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

  if (next.rig.flying) {
    next.rootX = 0;
    next.rootY = input.reducedMotion ? 0 : Math.sin(input.now * (walking ? 2.6 : 2.2)) * (walking ? 3.2 : 2.4);
  } else if (!input.reducedMotion && (next.machine.state === "idle" || next.machine.state === "carry")) {
    next.rootX = Math.sin(next.idleClock * Math.PI * 2 * 0.3) * 1;
    next.rootY = Math.cos(next.idleClock * Math.PI * 2 * 0.3) * 0.6;
  } else {
    next.rootX = 0;
    next.rootY = walking ? -Math.abs(Math.sin(cycle)) * variant.bob : 0;
  }

  if (next.machine.state === "arrive" && !input.reducedMotion) {
    const u = Math.min(1, next.machine.elapsedMs / 280);
    next.rootX += Math.sin(u * Math.PI * 2.4) * (1 - u) * 4 * easeOutCubic(u);
  }

  next.lastSpeed = speed;

  if (next.machine.state !== previousState) {
    next.poseFrom = { ...motion.angles };
    next.rootFromX = motion.rootX;
    next.rootFromY = motion.rootY;
    next.poseEase = input.reducedMotion ? 1 : 0;
  }
  if (!input.reducedMotion && next.poseEase < 1) {
    const easeMs = next.machine.state === "react_urgent" ? 120 : Math.max(120, next.machine.blendMs || 160);
    next.poseEase = Math.min(1, next.poseEase + (dt * 1000) / easeMs);
    const u = smoothBlend(next.poseEase);
    const keys = new Set([...Object.keys(next.poseFrom), ...Object.keys(angles)]);
    for (const key of keys) {
      if (key.startsWith("upper_leg_") || key.startsWith("lower_leg_")) continue;
      const from = next.poseFrom[key] ?? 0;
      const to = angles[key] ?? 0;
      angles[key] = from + (to - from) * u;
    }
    next.rootX = next.rootFromX + (next.rootX - next.rootFromX) * u;
    next.rootY = next.rootFromY + (next.rootY - next.rootFromY) * u;
  }

  if (!next.rig.flying) applyLegIk(next, angles);
  next.angles = angles;
  next.world = solveLayeredRig(next.rig, angles, { x: next.rootX, y: next.rootY, deg: 0 });
  return next;
}

function stepFeet(
  motion: LayeredMotion,
  walking: boolean,
  travelRig: number,
  stride: number,
  prevPhase: number,
  dt: number,
  holdFeet: boolean,
) {
  const rest = restFeet(motion.rig);
  if (!walking) {
    if (holdFeet) {
      for (const side of ["l", "r"] as const) motion.feet[side].planted = true;
      return;
    }
    const rate = Math.min(1, dt / 0.18);
    for (const side of ["l", "r"] as const) {
      const foot = motion.feet[side];
      foot.x += (rest[side].x - foot.x) * rate;
      foot.y += (rest[side].y - foot.y) * rate;
      foot.planted = true;
    }
    return;
  }
  const half = Math.floor(motion.phase * 2);
  const prevHalf = Math.floor(prevPhase * 2);
  const crossed = half !== prevHalf || (prevPhase > motion.phase && travelRig > 0);
  const stance: "l" | "r" = motion.phase < 0.5 ? "r" : "l";
  const swing: "l" | "r" = stance === "r" ? "l" : "r";
  if (crossed || !motion.feet[stance].planted || motion.feet[swing].planted) {
    const landing = motion.feet[stance];
    if (crossed) {
      landing.x = landing.toX;
      landing.y = landing.toY;
    }
    landing.planted = true;
    const lifting = motion.feet[swing];
    lifting.planted = false;
    lifting.fromX = lifting.x;
    lifting.fromY = lifting.y;
    lifting.toX = rest[swing].x + stride * 0.42;
    lifting.toY = rest[swing].y;
  }
  if (travelRig > 0) {
    for (const side of ["l", "r"] as const) {
      if (motion.feet[side].planted) motion.feet[side].x -= travelRig;
    }
  }
  const swingFoot = motion.feet[swing];
  if (!swingFoot.planted) {
    const local = motion.phase < 0.5 ? motion.phase / 0.5 : (motion.phase - 0.5) / 0.5;
    const u = smoothstep(local);
    swingFoot.x = swingFoot.fromX + (swingFoot.toX - swingFoot.fromX) * u;
    const lift = Math.sin(Math.min(1, Math.max(0, local)) * Math.PI) * Math.min(18, stride * 0.22);
    swingFoot.y = swingFoot.fromY + (swingFoot.toY - swingFoot.fromY) * u - lift;
  }
}

function applyLegIk(motion: LayeredMotion, angles: Record<string, number>) {
  const probe = solveLayeredRig(motion.rig, angles, { x: motion.rootX, y: motion.rootY, deg: 0 });
  let drop = 0;
  for (const side of ["l", "r"] as const) {
    const hip = probe[`upper_leg_${side}`];
    const chain = legChain(motion.rig, side);
    const foot = motion.feet[side];
    if (!hip || !chain) continue;
    const reach = Math.hypot(foot.x - hip.x, foot.y - hip.y);
    const maxReach = chain.upperLen + chain.lowerLen - 0.8;
    if (reach > maxReach) drop = Math.max(drop, reach - maxReach);
  }
  if (drop >= 0.05) motion.rootY += drop;
  const world = drop >= 0.05
    ? solveLayeredRig(motion.rig, angles, { x: motion.rootX, y: motion.rootY, deg: 0 })
    : probe;
  for (const side of ["l", "r"] as const) {
    const hip = world[`upper_leg_${side}`];
    const foot = motion.feet[side];
    if (!hip || !legChain(motion.rig, side)) continue;
    const solved = solveLegToFoot(motion.rig, side, hip, { x: foot.x, y: foot.y });
    if (!solved) continue;
    angles[`upper_leg_${side}`] = solved.hipDeg;
    angles[`lower_leg_${side}`] = solved.kneeDeg;
  }
}

function turnWidth(u: number): number {
  const narrow = 0.08;
  if (u < 0.5) return 1 - (u / 0.5) * (1 - narrow);
  return narrow + ((u - 0.5) / 0.5) * (1 - narrow);
}

function stepTurn(
  motion: LayeredMotion,
  input: LayeredPoseInput,
  dt: number,
  angles: Record<string, number>,
) {
  const turnMs = input.reducedMotion ? 0 : (input.turnMs ?? motion.turnMs ?? 180);
  if (input.reducedMotion) {
    motion.turning = false;
    motion.turnSettled = false;
    motion.facing = input.facing;
    motion.facingBlend = input.facing;
    return;
  }
  if (motion.turnSettled && input.facing === motion.facing && input.desired !== "turn") {
    motion.turnSettled = false;
  }
  const pendingTurn =
    input.desired === "turn" && input.facing === motion.facing ? (motion.facing === 1 ? -1 : 1) : input.facing;
  if (!motion.turning && !motion.turnSettled && pendingTurn !== motion.facing) {
    motion.turning = true;
    motion.turnFrom = motion.facing;
    motion.turnTo = pendingTurn;
    motion.turnElapsed = 0;
    motion.turnMs = Math.max(90, turnMs || 180);
  }
  if (!motion.turning) {
    motion.facingBlend = motion.facing;
    return;
  }
  motion.turnElapsed += dt * 1000;
  const u = Math.min(1, motion.turnElapsed / motion.turnMs);
  const sign = u < 0.5 ? motion.turnFrom : motion.turnTo;
  motion.facingBlend = sign * turnWidth(u);
  const lean = u < 0.5 ? -8 * Math.sin((u / 0.5) * Math.PI) : 6 * Math.sin(((u - 0.5) / 0.5) * Math.PI);
  angles.torso = (angles.torso ?? 0) + lean * motion.turnFrom;
  if (u >= 1) {
    motion.turning = false;
    motion.facingBlend = motion.turnTo;
    motion.facing = motion.turnTo;
    motion.turnSettled = true;
  }
}

export function layeredWorld(motion: LayeredMotion) {
  if (motion.world) return motion.world;
  return solveLayeredRig(motion.rig, motion.angles, {
    x: motion.rootX,
    y: motion.rootY,
    deg: 0,
  });
}

export function secondaryStillMoving(motion: LayeredMotion): boolean {
  return Object.values(motion.springs).some((item) => Math.abs(item.value) > 0.15 || Math.abs(item.velocity) > 0.4);
}
