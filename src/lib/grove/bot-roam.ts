import { BOT_CHARACTER_IDS, type BotCharacterId } from "./bot-characters.ts";
import { landmarkAt, personalityMotionFor, type BotInspectKind } from "./bot-choreography.ts";
import { TINY_ICON_PX, isBotCharacterId, type BotPose } from "./bot-rigs.ts";
import { isLayeredPilot } from "./layered-rig.ts";

export type BotRoamStage = "room" | "strip" | "portrait" | "chip";

export type BotGaitKind =
  | "march"
  | "hop-dart"
  | "trot"
  | "glide-step"
  | "frog-leap"
  | "aerial"
  | "patrol"
  | "hare-bound";

export type BotRoamMode = "roam" | "idle" | "work" | "sleep" | "tap" | "rest" | "anticipate" | "inspect" | "turn";

export type ScenePoint = { x: number; y: number };

export type BotGaitProfile = {
  id: BotCharacterId;
  gait: BotGaitKind;
  aerial: boolean;
  hopArc: boolean;
  speed: number;
  gaitHz: number;
  idleMs: [number, number];
  workMs: [number, number];
  pauseChance: number;
  stepBob: number;
  strideLean: number;
};

export type BotRoamBounds = {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
};

export type BotRoamActor = {
  characterId: BotCharacterId;
  stage: BotRoamStage;
  pose: BotPose;
  x: number;
  y: number;
  facing: 1 | -1;
  mode: BotRoamMode;
  targetX: number;
  targetY: number;
  fromX: number;
  fromY: number;
  gaitPhase: number;
  hopLift: number;
  climb: number;
  modeUntil: number;
  tapUntil: number;
  tapIndex: number;
  waypoint: number;
  restX: number;
  restY: number;
  rng: number;
  inspectKind: BotInspectKind | null;
  landmarkId: string | null;
  emote: string | null;
  pendingFacing: 1 | -1;
};

export type BotRoamInput = {
  pose: BotPose;
  reducedMotion: boolean;
  now: number;
  random?: () => number;
};

export const ROOM_FLOOR_Y = 84;
export const ROOM_MOSS_BAND = { minY: 30, maxY: 70 } as const;

const REST_SPOTS: Record<BotCharacterId, ScenePoint> = {
  bramble: { x: 28, y: ROOM_FLOOR_Y },
  snip: { x: 70, y: ROOM_FLOOR_Y },
  ember: { x: 34, y: ROOM_FLOOR_Y },
  ledger: { x: 66, y: ROOM_FLOOR_Y },
  pippin: { x: 30, y: ROOM_FLOOR_Y },
  moss: { x: 52, y: 38 },
  tallow: { x: 62, y: ROOM_FLOOR_Y },
  riffle: { x: 44, y: ROOM_FLOOR_Y },
};

const STRIP_REST: ScenePoint = { x: 50, y: 50 };
const PORTRAIT_REST: ScenePoint = { x: 50, y: 50 };

export const BOT_GAIT_PROFILES: Record<BotCharacterId, BotGaitProfile> = {
  bramble: {
    id: "bramble",
    gait: "march",
    aerial: false,
    hopArc: false,
    speed: 11.5,
    gaitHz: 2.15,
    idleMs: [1600, 2800],
    workMs: [900, 1600],
    pauseChance: 0.34,
    stepBob: 0.018,
    strideLean: 0.034,
  },
  snip: {
    id: "snip",
    gait: "hop-dart",
    aerial: false,
    hopArc: true,
    speed: 18.5,
    gaitHz: 3.4,
    idleMs: [700, 1400],
    workMs: [480, 900],
    pauseChance: 0.46,
    stepBob: 0.03,
    strideLean: 0.05,
  },
  ember: {
    id: "ember",
    gait: "trot",
    aerial: false,
    hopArc: false,
    speed: 15.2,
    gaitHz: 2.7,
    idleMs: [1100, 2100],
    workMs: [700, 1300],
    pauseChance: 0.3,
    stepBob: 0.022,
    strideLean: 0.042,
  },
  ledger: {
    id: "ledger",
    gait: "glide-step",
    aerial: false,
    hopArc: false,
    speed: 8.4,
    gaitHz: 1.45,
    idleMs: [2200, 3800],
    workMs: [1400, 2400],
    pauseChance: 0.4,
    stepBob: 0.01,
    strideLean: 0.018,
  },
  pippin: {
    id: "pippin",
    gait: "frog-leap",
    aerial: false,
    hopArc: true,
    speed: 13.6,
    gaitHz: 1.55,
    idleMs: [1400, 2600],
    workMs: [800, 1500],
    pauseChance: 0.38,
    stepBob: 0.04,
    strideLean: 0.028,
  },
  moss: {
    id: "moss",
    gait: "aerial",
    aerial: true,
    hopArc: false,
    speed: 14.8,
    gaitHz: 3.8,
    idleMs: [900, 1800],
    workMs: [600, 1200],
    pauseChance: 0.28,
    stepBob: 0.016,
    strideLean: 0.03,
  },
  tallow: {
    id: "tallow",
    gait: "patrol",
    aerial: false,
    hopArc: false,
    speed: 6.6,
    gaitHz: 1.15,
    idleMs: [2400, 4200],
    workMs: [1500, 2600],
    pauseChance: 0.36,
    stepBob: 0.012,
    strideLean: 0.016,
  },
  riffle: {
    id: "riffle",
    gait: "hare-bound",
    aerial: false,
    hopArc: true,
    speed: 16.4,
    gaitHz: 2.95,
    idleMs: [900, 1700],
    workMs: [560, 1100],
    pauseChance: 0.42,
    stepBob: 0.034,
    strideLean: 0.046,
  },
};

export function gaitProfileFor(characterId: string): BotGaitProfile {
  if (isBotCharacterId(characterId)) return BOT_GAIT_PROFILES[characterId];
  return BOT_GAIT_PROFILES.bramble;
}

export function roamStageForSize(sizePx: number, room = false): BotRoamStage {
  if (room) return "room";
  if (sizePx < TINY_ICON_PX) return "chip";
  if (sizePx < 44) return "chip";
  if (sizePx < 56) return "strip";
  return "portrait";
}

export function roamBoundsFor(stage: BotRoamStage, characterId: string): BotRoamBounds {
  const aerial = gaitProfileFor(characterId).aerial;
  if (stage === "chip") return { minX: 50, maxX: 50, minY: 50, maxY: 50 };
  if (stage === "strip") {
    return aerial ? { minX: 36, maxX: 64, minY: 38, maxY: 58 } : { minX: 38, maxX: 62, minY: 50, maxY: 50 };
  }
  if (stage === "portrait") {
    return aerial ? { minX: 34, maxX: 66, minY: 36, maxY: 60 } : { minX: 36, maxX: 64, minY: 50, maxY: 50 };
  }
  if (aerial) return { minX: 18, maxX: 82, minY: ROOM_MOSS_BAND.minY, maxY: ROOM_MOSS_BAND.maxY };
  return { minX: 20, maxX: 80, minY: ROOM_FLOOR_Y - 2, maxY: ROOM_FLOOR_Y + 2 };
}

export function restSpotFor(stage: BotRoamStage, characterId: string): ScenePoint {
  if (stage === "chip" || stage === "strip") return { ...STRIP_REST };
  if (stage === "portrait") return { ...PORTRAIT_REST };
  const id = isBotCharacterId(characterId) ? characterId : "bramble";
  return { ...REST_SPOTS[id] };
}

export function roomWaypoints(stage: BotRoamStage, characterId: string, pose: BotPose): ScenePoint[] {
  const bounds = roamBoundsFor(stage, characterId);
  const aerial = gaitProfileFor(characterId).aerial;
  if (stage === "chip") return [restSpotFor(stage, characterId)];
  if (stage !== "room") {
    const midY = (bounds.minY + bounds.maxY) / 2;
    return [
      { x: bounds.minX, y: midY },
      { x: (bounds.minX + bounds.maxX) / 2, y: aerial ? bounds.minY + 4 : midY },
      { x: bounds.maxX, y: midY },
      { x: (bounds.minX + bounds.maxX) / 2, y: aerial ? bounds.maxY - 3 : midY },
    ];
  }
  if (aerial) {
    const work = pose === "working";
    return [
      { x: 24, y: work ? 36 : 34 },
      { x: 40, y: work ? 48 : 58 },
      { x: 52, y: work ? 32 : 42 },
      { x: 68, y: work ? 54 : 64 },
      { x: 78, y: work ? 38 : 36 },
      { x: 46, y: work ? 62 : 50 },
      { x: 60, y: 44 },
    ];
  }
  if (pose === "working") {
    return [
      { x: 26, y: ROOM_FLOOR_Y },
      { x: 42, y: ROOM_FLOOR_Y },
      { x: 58, y: ROOM_FLOOR_Y },
      { x: 74, y: ROOM_FLOOR_Y },
      { x: 50, y: ROOM_FLOOR_Y },
    ];
  }
  return [
    { x: 24, y: ROOM_FLOOR_Y },
    { x: 38, y: ROOM_FLOOR_Y },
    { x: 50, y: ROOM_FLOOR_Y },
    { x: 63, y: ROOM_FLOOR_Y },
    { x: 76, y: ROOM_FLOOR_Y },
    { x: 32, y: ROOM_FLOOR_Y },
    { x: 68, y: ROOM_FLOOR_Y },
  ];
}

export function createBotRoam(
  characterId: string,
  stage: BotRoamStage,
  pose: BotPose = "idle",
  seed = 1,
): BotRoamActor {
  const id = isBotCharacterId(characterId) ? characterId : "bramble";
  const rest = restSpotFor(stage, id);
  const start = pose === "sleeping" ? rest : roomWaypoints(stage, id, pose)[0] ?? rest;
  return {
    characterId: id,
    stage,
    pose,
    x: start.x,
    y: start.y,
    facing: 1,
    mode: pose === "sleeping" ? "sleep" : "idle",
    targetX: start.x,
    targetY: start.y,
    fromX: start.x,
    fromY: start.y,
    gaitPhase: 0,
    hopLift: 0,
    climb: 0,
    modeUntil: 0,
    tapUntil: 0,
    tapIndex: 0,
    waypoint: 0,
    restX: rest.x,
    restY: rest.y,
    rng: hashSeed(`${id}:${stage}:${seed}`),
    inspectKind: null,
    landmarkId: null,
    emote: null,
    pendingFacing: 1,
  };
}

export function settleBotRoam(actor: BotRoamActor, input: BotRoamInput): BotRoamActor {
  const next = { ...actor, pose: input.pose };
  const rest = restSpotFor(next.stage, next.characterId);
  next.restX = rest.x;
  next.restY = rest.y;
  next.x = rest.x;
  next.y = rest.y;
  next.targetX = rest.x;
  next.targetY = rest.y;
  next.fromX = rest.x;
  next.fromY = rest.y;
  next.facing = 1;
  next.hopLift = 0;
  next.climb = 0;
  next.mode = input.pose === "sleeping" ? "sleep" : "rest";
  next.modeUntil = input.now;
  next.tapUntil = 0;
  next.inspectKind = null;
  next.landmarkId = null;
  next.emote = null;
  next.pendingFacing = 1;
  return clampActor(next);
}

export function beginBotTap(actor: BotRoamActor, now: number, durationMs: number): BotRoamActor {
  const next = { ...actor };
  next.mode = "tap";
  next.tapIndex = next.tapIndex + 1;
  next.tapUntil = now + durationMs;
  next.modeUntil = next.tapUntil;
  next.hopLift = 0;
  next.inspectKind = null;
  next.emote = null;
  return next;
}

export function stepBotRoam(actor: BotRoamActor, dtMs: number, input: BotRoamInput): BotRoamActor {
  if (input.reducedMotion || actor.stage === "chip") {
    return settleBotRoam({ ...actor, pose: input.pose }, input);
  }

  const dt = Math.max(0, Math.min(48, dtMs)) / 1000;
  const next = { ...actor, pose: input.pose };
  const rand = input.random ?? (() => roll(next));
  const profile = gaitProfileFor(next.characterId);
  const now = input.now;

  if (next.pose === "sleeping") {
    return stepSleep(next, dt, now, profile);
  }

  if (next.mode === "sleep") {
    next.mode = "idle";
    next.modeUntil = now;
  }

  if (next.mode === "tap") {
    if (now < next.tapUntil) {
      next.gaitPhase += dt * profile.gaitHz * 0.35;
      next.hopLift = 0;
      return clampActor(next);
    }
    next.mode = "idle";
    next.modeUntil = now + 180;
    next.emote = null;
    return clampActor(next);
  }

  if (next.mode === "anticipate") {
    next.gaitPhase += dt * 0.4;
    next.hopLift = approach(next.hopLift, profile.hopArc ? 0.12 : 0.04, dt * 3);
    if (now < next.modeUntil) return clampActor(next);
    return beginTravel(next, now, rand, next.pose === "working");
  }

  if (next.mode === "turn") {
    next.gaitPhase += dt * 0.5;
    if (now < next.modeUntil) return clampActor(next);
    next.facing = next.pendingFacing;
    next.mode = "roam";
    return clampActor(next);
  }

  if (next.mode === "inspect") {
    next.gaitPhase += dt * 0.55;
    next.hopLift = approach(next.hopLift, 0, dt * 4);
    if (now < next.modeUntil) return clampActor(next);
    next.inspectKind = null;
    next.emote = null;
    next.landmarkId = null;
    return chooseNext(next, now, rand, profile);
  }

  if (next.mode === "idle" || next.mode === "work" || next.mode === "rest") {
    if (now < next.modeUntil) {
      next.gaitPhase += dt * 0.6;
      next.hopLift = approach(next.hopLift, 0, dt * 4);
      return clampActor(next);
    }
    return chooseNext(next, now, rand, profile);
  }

  return stepTravel(next, dt, now, rand, profile);
}

export function actorInBounds(actor: BotRoamActor): boolean {
  const bounds = roamBoundsFor(actor.stage, actor.characterId);
  return (
    actor.x >= bounds.minX - 0.05 &&
    actor.x <= bounds.maxX + 0.05 &&
    actor.y >= bounds.minY - 0.05 &&
    actor.y <= bounds.maxY + 0.05
  );
}

export function gaitSignature(profile: BotGaitProfile): string {
  return [profile.gait, profile.speed, profile.gaitHz, profile.stepBob, profile.strideLean, profile.aerial, profile.hopArc].join(
    ":",
  );
}

function stepSleep(actor: BotRoamActor, dt: number, now: number, profile: BotGaitProfile): BotRoamActor {
  actor.mode = actor.mode === "tap" && now < actor.tapUntil ? "tap" : "sleep";
  if (actor.mode === "tap") {
    actor.gaitPhase += dt * 0.4;
    return clampActor(actor);
  }
  const arrived = moveToward(actor, actor.restX, actor.restY, Math.max(profile.speed, 12) * 0.85 * dt, profile, dt);
  actor.hopLift = arrived ? approach(actor.hopLift, 0, dt * 5) : actor.hopLift;
  if (arrived) {
    actor.x = actor.restX;
    actor.y = actor.restY;
    actor.facing = actor.facing;
    actor.climb = 0;
  }
  return clampActor(actor);
}

function chooseNext(
  actor: BotRoamActor,
  now: number,
  rand: () => number,
  profile: BotGaitProfile,
): BotRoamActor {
  const working = actor.pose === "working";
  const preparing = actor.pose === "preparing";
  const pause = working ? profile.pauseChance * 0.55 : preparing ? profile.pauseChance * 0.8 : profile.pauseChance;
  if (rand() < pause) {
    const span = working ? profile.workMs : profile.idleMs;
    actor.mode = working ? "work" : "idle";
    actor.modeUntil = now + span[0] + rand() * (span[1] - span[0]);
    actor.hopLift = 0;
    return clampActor(actor);
  }
  return beginAnticipate(actor, now, rand, working);
}

function beginAnticipate(actor: BotRoamActor, now: number, rand: () => number, working: boolean): BotRoamActor {
  if (actor.stage === "chip") return beginTravel(actor, now, rand, working);
  const motion = personalityMotionFor(actor.characterId);
  actor.mode = "anticipate";
  actor.modeUntil = now + motion.anticipateMs;
  actor.hopLift = 0;
  actor.inspectKind = null;
  actor.emote = null;
  return clampActor(actor);
}

function beginTravel(actor: BotRoamActor, now: number, rand: () => number, working: boolean): BotRoamActor {
  const points = roomWaypoints(actor.stage, actor.characterId, actor.pose);
  let nextIndex = actor.waypoint;
  for (let i = 0; i < 8; i += 1) {
    const candidate = Math.floor(rand() * points.length);
    const point = points[candidate]!;
    const dist = Math.hypot(point.x - actor.x, point.y - actor.y);
    if (candidate !== actor.waypoint && dist > (actor.stage === "room" ? 8 : 4)) {
      nextIndex = candidate;
      break;
    }
  }
  const raw = points[nextIndex] ?? points[0]!;
  const landmark = landmarkAt(actor.stage, actor.characterId, raw.x, raw.y);
  const target = landmark && actor.stage === "room" && Math.hypot(landmark.x - raw.x, landmark.y - raw.y) < 10 ? { x: landmark.x, y: landmark.y } : raw;
  actor.waypoint = nextIndex;
  actor.fromX = actor.x;
  actor.fromY = actor.y;
  actor.targetX = target.x;
  actor.targetY = target.y;
  actor.gaitPhase = working || gaitProfileFor(actor.characterId).aerial ? actor.gaitPhase : 0;
  actor.landmarkId = landmark?.id ?? null;
  const nextFacing: 1 | -1 = target.x >= actor.x ? 1 : -1;
  if (Math.abs(target.x - actor.x) > 0.4 && nextFacing !== actor.facing && actor.stage !== "chip") {
    actor.pendingFacing = nextFacing;
    actor.mode = "turn";
    actor.modeUntil = now + personalityMotionFor(actor.characterId).turnMs;
    return clampActor(actor);
  }
  actor.facing = nextFacing;
  actor.mode = "roam";
  return clampActor(actor);
}

function stepTravel(
  actor: BotRoamActor,
  dt: number,
  now: number,
  rand: () => number,
  profile: BotGaitProfile,
): BotRoamActor {
  const speed = actor.pose === "working" ? profile.speed * 1.12 : actor.pose === "preparing" ? profile.speed * 0.92 : profile.speed;
  const arrived = moveToward(actor, actor.targetX, actor.targetY, speed * dt, profile, dt);
  if (!arrived) return clampActor(actor);
  if (!isLayeredPilot(actor.characterId)) {
    actor.x = actor.targetX;
    actor.y = actor.targetY;
  }
  actor.hopLift = 0;
  return beginInspectOrNext(actor, now, rand, profile);
}

function beginInspectOrNext(
  actor: BotRoamActor,
  now: number,
  rand: () => number,
  profile: BotGaitProfile,
): BotRoamActor {
  const motion = personalityMotionFor(actor.characterId);
  const landmark = landmarkAt(actor.stage, actor.characterId, actor.x, actor.y);
  if (actor.stage === "room" && landmark && rand() < motion.inspectChance) {
    const span = motion.inspectMs;
    actor.mode = "inspect";
    actor.inspectKind = landmark.inspect;
    actor.landmarkId = landmark.id;
    actor.emote = landmark.inspect === "emote" || rand() > 0.45 ? landmark.emote : null;
    actor.modeUntil = now + span[0] + rand() * (span[1] - span[0]);
    return clampActor(actor);
  }
  actor.inspectKind = null;
  actor.emote = null;
  return chooseNext(actor, now, rand, profile);
}

function moveToward(
  actor: BotRoamActor,
  tx: number,
  ty: number,
  distance: number,
  profile: BotGaitProfile,
  dt: number,
): boolean {
  const dx = tx - actor.x;
  const dy = ty - actor.y;
  const dist = Math.hypot(dx, dy);
  const pilot = isLayeredPilot(actor.characterId);
  if (dist <= (pilot ? Math.max(0.2, distance) : 0.85)) {
    actor.x = tx;
    actor.y = ty;
    actor.hopLift = 0;
    actor.climb = 0;
    return true;
  }
  if (!pilot && Math.abs(dx) > 0.35) actor.facing = dx >= 0 ? 1 : -1;
  actor.climb = dy < -0.2 ? 1 : dy > 0.2 ? -1 : 0;
  actor.gaitPhase += dt * profile.gaitHz * (actor.climb > 0 ? 1.28 : actor.climb < 0 ? 0.78 : 1);

  if (profile.hopArc) {
    const cycle = actor.gaitPhase % 1;
    const crouch = cycle < 0.18;
    const airborne = cycle >= 0.18 && cycle < 0.78;
    actor.hopLift = airborne ? Math.sin(((cycle - 0.18) / 0.6) * Math.PI) : 0;
    const stride = crouch ? distance * 0.18 : airborne ? distance * 1.35 : distance * 0.55;
    const step = Math.min(dist, Math.max(0, stride));
    actor.x += (dx / dist) * step;
    actor.y += (dy / dist) * step;
    return Math.hypot(tx - actor.x, ty - actor.y) <= 0.85;
  }

  const ease = pilot ? 0.28 + 0.72 * Math.min(1, dist / 10) : 0.55 + 0.45 * Math.min(1, dist / 12);
  const step = Math.min(dist, Math.max(0, distance) * ease);
  actor.x += (dx / dist) * step;
  if (profile.aerial) {
    const curve = Math.sin(actor.gaitPhase * Math.PI * 2) * (actor.stage === "room" ? 3.4 : 1.1);
    actor.y += (dy / dist) * step + curve * dt * 1.8;
  } else {
    actor.y += (dy / dist) * step;
  }
  actor.hopLift = Math.max(0, Math.sin(actor.gaitPhase * Math.PI * 2)) * (profile.gait === "trot" ? 0.55 : 0.28);
  return Math.hypot(tx - actor.x, ty - actor.y) <= 0.85;
}

function clampActor(actor: BotRoamActor): BotRoamActor {
  const bounds = roamBoundsFor(actor.stage, actor.characterId);
  actor.x = clamp(actor.x, bounds.minX, bounds.maxX);
  actor.y = clamp(actor.y, bounds.minY, bounds.maxY);
  actor.targetX = clamp(actor.targetX, bounds.minX, bounds.maxX);
  actor.targetY = clamp(actor.targetY, bounds.minY, bounds.maxY);
  actor.restX = clamp(actor.restX, bounds.minX, bounds.maxX);
  actor.restY = clamp(actor.restY, bounds.minY, bounds.maxY);
  return actor;
}

function roll(actor: BotRoamActor): number {
  actor.rng = (Math.imul(actor.rng, 1664525) + 1013904223) >>> 0;
  return actor.rng / 4294967296;
}

function hashSeed(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function approach(current: number, target: number, delta: number): number {
  if (current < target) return Math.min(target, current + delta);
  if (current > target) return Math.max(target, current - delta);
  return current;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function allGaitProfiles(): BotGaitProfile[] {
  return BOT_CHARACTER_IDS.map((id) => BOT_GAIT_PROFILES[id]);
}
