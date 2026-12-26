import { MARKET_KEEPER_IDS, type MarketKeeperId } from "./market-spritesheets.ts";

export type ScenePoint = { x: number; y: number };

export type MarketRoamViewport = "desktop" | "compact" | "tile";

export type MarketRoamMode = "roam" | "idle" | "turn" | "rest";

export type MarketRoamBounds = {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
};

export type MarketAmountZone = MarketRoamBounds;

export type MarketPitchSpot = {
  index: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  amountZone: MarketAmountZone;
};

export type MarketRowLayout = {
  viewport: MarketRoamViewport;
  pitchCount: number;
  bounds: MarketRoamBounds;
  pitches: MarketPitchSpot[];
};

export type MarketKeeperPersonality = {
  id: MarketKeeperId;
  speed: number;
  tripMin: number;
  tripMax: number;
  idleMs: [number, number];
  turnMs: number;
  homeBias: number;
  swayDeg: number;
  hop: number;
  ease: string;
};

export type MarketKeeperActor = {
  id: MarketKeeperId;
  pitchIndex: number;
  x: number;
  y: number;
  facing: 1 | -1;
  mode: MarketRoamMode;
  targetX: number;
  targetY: number;
  fromX: number;
  fromY: number;
  pendingFacing: 1 | -1;
  modeUntil: number;
  gaitPhase: number;
  hopLift: number;
  rng: number;
  trips: number;
};

export type MarketRoamInput = {
  layout: MarketRowLayout;
  reducedMotion: boolean;
  now: number;
  random?: () => number;
};

export const MARKET_KEEPER_PERSONALITIES: Record<MarketKeeperId, MarketKeeperPersonality> = {
  barnaby: {
    id: "barnaby",
    speed: 7.4,
    tripMin: 6,
    tripMax: 16,
    idleMs: [2800, 4800],
    turnMs: 320,
    homeBias: 0.62,
    swayDeg: 3.4,
    hop: 0.04,
    ease: "power1.inOut",
  },
  flick: {
    id: "flick",
    speed: 17.8,
    tripMin: 14,
    tripMax: 38,
    idleMs: [800, 1600],
    turnMs: 90,
    homeBias: 0.28,
    swayDeg: 0.8,
    hop: 0.16,
    ease: "power2.out",
  },
};

export function keeperForPitchOrder(pitchIndex: number): MarketKeeperId | null {
  return MARKET_KEEPER_IDS[pitchIndex] ?? null;
}

export function homePitchIndexForKeeper(id: MarketKeeperId): number {
  return MARKET_KEEPER_IDS.indexOf(id);
}

export function personalityFor(id: MarketKeeperId): MarketKeeperPersonality {
  return MARKET_KEEPER_PERSONALITIES[id];
}

export function defaultMarketLayout(pitchCount: number, viewport: MarketRoamViewport = "desktop"): MarketRowLayout {
  const count = Math.max(0, Math.floor(pitchCount));
  const bounds: MarketRoamBounds =
    viewport === "tile"
      ? { minX: 6, maxX: 94, minY: 28, maxY: 58 }
      : { minX: 7, maxX: 93, minY: 28, maxY: 72 };
  const pitches: MarketPitchSpot[] = [];
  for (let index = 0; index < count; index += 1) {
    const span = 100 / Math.max(1, count);
    const minX = index * span + 2;
    const maxX = (index + 1) * span - 2;
    const amountZone: MarketAmountZone =
      viewport === "tile"
        ? { minX, maxX, minY: 68, maxY: 96 }
        : { minX, maxX: minX + (maxX - minX) * 0.42, minY: 76, maxY: 96 };
    pitches.push({
      index,
      minX,
      maxX,
      minY: viewport === "tile" ? 8 : 10,
      maxY: viewport === "tile" ? 64 : 90,
      amountZone,
    });
  }
  return { viewport, pitchCount: count, bounds, pitches };
}

export function homeSpotForKeeper(id: MarketKeeperId, layout: MarketRowLayout): ScenePoint {
  const pitchIndex = homePitchIndexForKeeper(id);
  const pitch = layout.pitches[pitchIndex];
  if (!pitch) {
    return clampPoint({ x: 50, y: (layout.bounds.minY + layout.bounds.maxY) / 2 }, layout.bounds);
  }
  const x = pitch.minX + (pitch.maxX - pitch.minX) * (id === "barnaby" ? 0.72 : 0.7);
  const y =
    layout.viewport === "tile"
      ? Math.min(layout.bounds.maxY, pitch.maxY - 2)
      : pitch.minY + (pitch.maxY - pitch.minY) * 0.62;
  return avoidAmount(clampPoint({ x, y }, layout.bounds), layout);
}

export function pointInBounds(point: ScenePoint, bounds: MarketRoamBounds, pad = 0.05): boolean {
  return (
    point.x >= bounds.minX - pad &&
    point.x <= bounds.maxX + pad &&
    point.y >= bounds.minY - pad &&
    point.y <= bounds.maxY + pad
  );
}

export function pathInsideBounds(points: ScenePoint[], bounds: MarketRoamBounds): boolean {
  return points.every((point) => pointInBounds(point, bounds));
}

export function pointInAmountZone(point: ScenePoint, layout: MarketRowLayout): boolean {
  return layout.pitches.some((pitch) => pointInBounds(point, pitch.amountZone, 0));
}

export function clampPoint(point: ScenePoint, bounds: MarketRoamBounds): ScenePoint {
  return {
    x: clamp(point.x, bounds.minX, bounds.maxX),
    y: clamp(point.y, bounds.minY, bounds.maxY),
  };
}

export function avoidAmount(point: ScenePoint, layout: MarketRowLayout): ScenePoint {
  let next = clampPoint(point, layout.bounds);
  for (const pitch of layout.pitches) {
    if (!pointInBounds(next, pitch.amountZone, 0)) continue;
    next = {
      x: clamp(Math.max(next.x, pitch.amountZone.maxX + 3), layout.bounds.minX, layout.bounds.maxX),
      y: clamp(Math.min(next.y, pitch.amountZone.minY - 4), layout.bounds.minY, layout.bounds.maxY),
    };
  }
  return clampPoint(next, layout.bounds);
}

export function createMarketKeeper(id: MarketKeeperId, layout: MarketRowLayout, seed = 1): MarketKeeperActor {
  const home = homeSpotForKeeper(id, layout);
  return {
    id,
    pitchIndex: homePitchIndexForKeeper(id),
    x: home.x,
    y: home.y,
    facing: 1,
    mode: "idle",
    targetX: home.x,
    targetY: home.y,
    fromX: home.x,
    fromY: home.y,
    pendingFacing: 1,
    modeUntil: 0,
    gaitPhase: 0,
    hopLift: 0,
    rng: hashSeed(`${id}:${seed}`),
    trips: 0,
  };
}

export function settleMarketKeeper(actor: MarketKeeperActor, layout: MarketRowLayout): MarketKeeperActor {
  const home = homeSpotForKeeper(actor.id, layout);
  return {
    ...actor,
    x: home.x,
    y: home.y,
    targetX: home.x,
    targetY: home.y,
    fromX: home.x,
    fromY: home.y,
    facing: 1,
    pendingFacing: 1,
    mode: "rest",
    hopLift: 0,
    modeUntil: 0,
  };
}

export function planKeeperPath(
  actor: MarketKeeperActor,
  layout: MarketRowLayout,
  random: () => number = () => 0.5,
): ScenePoint[] {
  const personality = personalityFor(actor.id);
  const home = homeSpotForKeeper(actor.id, layout);
  const preferHome = random() < personality.homeBias || actor.trips % 3 === 2;
  const target = preferHome ? jitterHome(home, personality, layout, random) : roamTarget(actor, personality, layout, random);
  const mid = avoidAmount(
    clampPoint(
      {
        x: (actor.x + target.x) / 2 + (random() - 0.5) * (personality.id === "flick" ? 10 : 4),
        y: (actor.y + target.y) / 2 + (random() - 0.5) * (layout.viewport === "tile" ? 4 : 8),
      },
      layout.bounds,
    ),
    layout,
  );
  const path = [clampPoint({ x: actor.x, y: actor.y }, layout.bounds), mid, target].map((point) => avoidAmount(point, layout));
  return path;
}

export function stepMarketKeeper(actor: MarketKeeperActor, dtMs: number, input: MarketRoamInput): MarketKeeperActor {
  if (input.reducedMotion) return settleMarketKeeper(actor, input.layout);

  const dt = Math.max(0, Math.min(48, dtMs)) / 1000;
  const next = { ...actor };
  const rand = input.random ?? (() => roll(next));
  const personality = personalityFor(next.id);
  const now = input.now;

  if (next.mode === "rest") {
    const home = homeSpotForKeeper(next.id, input.layout);
    next.x = home.x;
    next.y = home.y;
    next.mode = "idle";
    next.modeUntil = now;
  }

  if (next.mode === "turn") {
    next.gaitPhase += dt * 0.6;
    if (now < next.modeUntil) return clampActor(next, input.layout);
    next.facing = next.pendingFacing;
    next.mode = "roam";
    return clampActor(next, input.layout);
  }

  if (next.mode === "idle") {
    next.gaitPhase += dt * (next.id === "barnaby" ? 0.7 : 1.1);
    next.hopLift = 0;
    if (now < next.modeUntil) return clampActor(next, input.layout);
    return beginTrip(next, now, rand, input.layout);
  }

  return stepTravel(next, dt, now, rand, personality, input.layout);
}

export function actorInRowBounds(actor: MarketKeeperActor, layout: MarketRowLayout): boolean {
  return pointInBounds({ x: actor.x, y: actor.y }, layout.bounds);
}

function beginTrip(
  actor: MarketKeeperActor,
  now: number,
  rand: () => number,
  layout: MarketRowLayout,
): MarketKeeperActor {
  const path = planKeeperPath(actor, layout, rand);
  const target = path[path.length - 1] ?? homeSpotForKeeper(actor.id, layout);
  actor.fromX = actor.x;
  actor.fromY = actor.y;
  actor.targetX = target.x;
  actor.targetY = target.y;
  actor.trips += 1;
  const nextFacing: 1 | -1 = target.x >= actor.x ? 1 : -1;
  if (Math.abs(target.x - actor.x) > 0.6 && nextFacing !== actor.facing) {
    actor.pendingFacing = nextFacing;
    actor.mode = "turn";
    actor.modeUntil = now + personalityFor(actor.id).turnMs;
    return clampActor(actor, layout);
  }
  actor.facing = nextFacing;
  actor.mode = "roam";
  return clampActor(actor, layout);
}

function stepTravel(
  actor: MarketKeeperActor,
  dt: number,
  now: number,
  rand: () => number,
  personality: MarketKeeperPersonality,
  layout: MarketRowLayout,
): MarketKeeperActor {
  const dx = actor.targetX - actor.x;
  const dy = actor.targetY - actor.y;
  const dist = Math.hypot(dx, dy);
  actor.gaitPhase += dt * (actor.id === "flick" ? 3.1 : 1.7);
  actor.hopLift = Math.max(0, Math.sin(actor.gaitPhase * Math.PI * 2)) * personality.hop;
  if (dist <= 0.7) {
    actor.x = actor.targetX;
    actor.y = actor.targetY;
    actor.hopLift = 0;
    const span = personality.idleMs;
    actor.mode = "idle";
    actor.modeUntil = now + span[0] + rand() * (span[1] - span[0]);
    return clampActor(avoidActorAmount(actor, layout), layout);
  }
  if (Math.abs(dx) > 0.3) actor.facing = dx >= 0 ? 1 : -1;
  const step = Math.min(dist, personality.speed * dt);
  actor.x += (dx / dist) * step;
  actor.y += (dy / dist) * step;
  return clampActor(actor, layout);
}

function roamTarget(
  actor: MarketKeeperActor,
  personality: MarketKeeperPersonality,
  layout: MarketRowLayout,
  random: () => number,
): ScenePoint {
  for (let i = 0; i < 10; i += 1) {
    const angle = random() * Math.PI * 2;
    const dist = personality.tripMin + random() * (personality.tripMax - personality.tripMin);
    const candidate = avoidAmount(
      clampPoint(
        {
          x: actor.x + Math.cos(angle) * dist,
          y: actor.y + Math.sin(angle) * dist * (layout.viewport === "tile" ? 0.35 : 0.55),
        },
        layout.bounds,
      ),
      layout,
    );
    if (!pointInAmountZone(candidate, layout) && Math.hypot(candidate.x - actor.x, candidate.y - actor.y) >= personality.tripMin * 0.45) {
      return candidate;
    }
  }
  return homeSpotForKeeper(actor.id, layout);
}

function jitterHome(
  home: ScenePoint,
  personality: MarketKeeperPersonality,
  layout: MarketRowLayout,
  random: () => number,
): ScenePoint {
  const spread = personality.id === "barnaby" ? 5 : 8;
  return avoidAmount(
    clampPoint(
      {
        x: home.x + (random() - 0.5) * spread,
        y: home.y + (random() - 0.5) * spread * 0.45,
      },
      layout.bounds,
    ),
    layout,
  );
}

function clampActor(actor: MarketKeeperActor, layout: MarketRowLayout): MarketKeeperActor {
  const point = avoidAmount({ x: actor.x, y: actor.y }, layout);
  actor.x = point.x;
  actor.y = point.y;
  const target = avoidAmount({ x: actor.targetX, y: actor.targetY }, layout);
  actor.targetX = target.x;
  actor.targetY = target.y;
  return actor;
}

function avoidActorAmount(actor: MarketKeeperActor, layout: MarketRowLayout): MarketKeeperActor {
  const point = avoidAmount({ x: actor.x, y: actor.y }, layout);
  actor.x = point.x;
  actor.y = point.y;
  return actor;
}

function roll(actor: MarketKeeperActor): number {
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

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
