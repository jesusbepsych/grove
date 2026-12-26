import { MARKET_KEEPER_IDS, marketFigureSize, type MarketKeeperId } from "./market-spritesheets.ts";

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

export type MarketBox = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

export type MarketRowLayout = {
  viewport: MarketRoamViewport;
  pitchCount: number;
  bounds: MarketRoamBounds;
  pitches: MarketPitchSpot[];
  header: MarketBox;
  groundWidthPx: number;
  groundHeightPx: number;
};

export const KEEPER_SEPARATION_PX = 40;
export const HEADER_CLEARANCE_PX = 6;

/** Previous idle windows, kept so the slower dwell stays a documented 35–40% increase. */
export const BARNABY_IDLE_MS_BEFORE: readonly [number, number] = [2800, 4800];
export const FLICK_IDLE_MS_BEFORE: readonly [number, number] = [800, 1600];
export const KEEPER_DWELL_SCALE = 1.375;

function scaledDwellMs(ms: number): number {
  return Math.round(ms * KEEPER_DWELL_SCALE);
}

function scaledIdleMs(span: readonly [number, number]): [number, number] {
  return [scaledDwellMs(span[0]), scaledDwellMs(span[1])];
}

export const BARNABY_IDLE_MS = scaledIdleMs(BARNABY_IDLE_MS_BEFORE);
export const FLICK_IDLE_MS = scaledIdleMs(FLICK_IDLE_MS_BEFORE);
export const KEEPER_PAUSE_RETRY_MS = scaledDwellMs(420);
export const KEEPER_CROSS_PAUSE_MS = scaledDwellMs(380);
export const KEEPER_START_DELAY_MS = scaledDwellMs(400);
export const BARNABY_START_JITTER_MS = scaledDwellMs(900);
export const FLICK_START_JITTER_MS = scaledDwellMs(280);

export function idleDurationMs(id: MarketKeeperId, random: () => number = Math.random): number {
  const [min, max] = id === "barnaby" ? BARNABY_IDLE_MS : FLICK_IDLE_MS;
  return min + random() * (max - min);
}

export function startDelayMs(id: MarketKeeperId, random: () => number = Math.random): number {
  const jitter = id === "barnaby" ? BARNABY_START_JITTER_MS : FLICK_START_JITTER_MS;
  return KEEPER_START_DELAY_MS + random() * jitter;
}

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
    idleMs: BARNABY_IDLE_MS,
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
    idleMs: FLICK_IDLE_MS,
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
  const groundWidthPx = viewport === "tile" ? 334 : viewport === "compact" ? 760 : 976;
  const groundHeightPx = viewport === "tile" ? 168 : viewport === "compact" ? 200 : 224;
  const bounds: MarketRoamBounds =
    viewport === "tile"
      ? { minX: 6, maxX: 94, minY: 62, maxY: 92 }
      : { minX: 7, maxX: 93, minY: 58, maxY: 90 };
  const pitches: MarketPitchSpot[] = [];
  for (let index = 0; index < count; index += 1) {
    const span = 100 / Math.max(1, count);
    const minX = index * span + 2;
    const maxX = (index + 1) * span - 2;
    const amountZone: MarketAmountZone =
      viewport === "tile"
        ? { minX, maxX, minY: 42, maxY: 58 }
        : { minX, maxX: minX + (maxX - minX) * 0.42, minY: 76, maxY: 96 };
    pitches.push({
      index,
      minX,
      maxX,
      minY: viewport === "tile" ? 4 : 2,
      maxY: viewport === "tile" ? 40 : 96,
      amountZone,
    });
  }
  const layout: MarketRowLayout = {
    viewport,
    pitchCount: count,
    bounds,
    pitches,
    header: { left: 0, top: viewport === "tile" ? -78 : -48, right: 100, bottom: viewport === "tile" ? -8 : -6 },
    groundWidthPx,
    groundHeightPx,
  };
  const barnabyLane = groundLaneFor(layout, "barnaby");
  const flickLane = groundLaneFor(layout, "flick");
  layout.bounds = {
    minX: bounds.minX,
    maxX: bounds.maxX,
    minY: Math.min(barnabyLane.minY, flickLane.minY),
    maxY: Math.max(barnabyLane.maxY, flickLane.maxY),
  };
  return layout;
}

export function figureHeightPct(id: MarketKeeperId, layout: MarketRowLayout): number {
  const size = marketFigureSize(id, layout.viewport);
  return (size.height / Math.max(1, layout.groundHeightPx)) * 100;
}

export function figureWidthPct(id: MarketKeeperId, layout: MarketRowLayout): number {
  const size = marketFigureSize(id, layout.viewport);
  return (size.width / Math.max(1, layout.groundWidthPx)) * 100;
}

export function separationPct(layout: MarketRowLayout): number {
  const halfWidths = (figureWidthPct("barnaby", layout) + figureWidthPct("flick", layout)) / 2;
  return halfWidths + (KEEPER_SEPARATION_PX / Math.max(1, layout.groundWidthPx)) * 100;
}

export function groundLaneFor(layout: MarketRowLayout, id: MarketKeeperId = "flick"): MarketRoamBounds {
  const pitchTop = layout.pitches[0]?.minY ?? 2;
  const pitchBottom = layout.viewport === "tile" ? 96 : (layout.pitches[0]?.maxY ?? 96);
  const chalkInset = (10 / Math.max(1, layout.groundHeightPx)) * 100;
  const headerFloor = layout.header.bottom + figureHeightPct(id, layout) + (HEADER_CLEARANCE_PX / Math.max(1, layout.groundHeightPx)) * 100;
  const chalkFloor = pitchTop + chalkInset + figureHeightPct(id, layout);
  const minY = Math.max(pitchTop + 1, headerFloor, chalkFloor, layout.viewport === "tile" ? 62 : 58);
  const maxY = layout.viewport === "tile" ? Math.min(94, pitchBottom - 2) : Math.min(88, pitchBottom - 10);
  const halfW = figureWidthPct(id, layout) / 2 + 0.6;
  const minX = Math.max(layout.bounds.minX, halfW + 1);
  const maxX = Math.min(layout.bounds.maxX, 100 - halfW - 1);
  return {
    minX,
    maxX: Math.max(minX + 4, maxX),
    minY,
    maxY: Math.max(minY + 2, maxY),
  };
}

export function rowBoundsFor(layout: MarketRowLayout): MarketRoamBounds {
  return layout.bounds;
}

export function figureBoxFor(
  id: MarketKeeperId,
  foot: ScenePoint,
  layout: MarketRowLayout,
): MarketBox {
  const width = figureWidthPct(id, layout);
  const height = figureHeightPct(id, layout);
  return {
    left: foot.x - width / 2,
    right: foot.x + width / 2,
    top: foot.y - height,
    bottom: foot.y,
  };
}

export function boxesIntersect(a: MarketBox, b: MarketBox): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

export function figureIntersectsHeader(id: MarketKeeperId, foot: ScenePoint, layout: MarketRowLayout): boolean {
  return boxesIntersect(figureBoxFor(id, foot, layout), layout.header);
}

export function keepersTooClose(a: ScenePoint, b: ScenePoint, layout: MarketRowLayout): boolean {
  return Math.abs(a.x - b.x) < separationPct(layout);
}

export function resolveKeeperTarget(
  actor: MarketKeeperActor,
  target: ScenePoint,
  other: ScenePoint | null,
  layout: MarketRowLayout,
): { target: ScenePoint; pause: boolean } {
  const lane = groundLaneFor(layout, actor.id);
  let next = avoidAmount(clampPoint(target, lane), layout, lane);
  if (!other) return { target: next, pause: false };
  if (!keepersTooClose(next, other, layout) && !keepersTooClose({ x: actor.x, y: actor.y }, other, layout)) {
    return { target: next, pause: false };
  }
  const sep = separationPct(layout);
  const side: 1 | -1 = actor.x <= other.x ? -1 : 1;
  const cleared = clampPoint({ x: other.x + side * (sep + 1.2), y: next.y }, lane);
  if (!keepersTooClose(cleared, other, layout) && Math.abs(cleared.x - actor.x) > 1.2) {
    return { target: avoidAmount(cleared, layout, lane), pause: false };
  }
  return { target: { x: actor.x, y: actor.y }, pause: true };
}

export function homeSpotForKeeper(id: MarketKeeperId, layout: MarketRowLayout): ScenePoint {
  const spot = rawHomeSpotForKeeper(id, layout);
  const otherId: MarketKeeperId = id === "barnaby" ? "flick" : "barnaby";
  if (!layout.pitches[homePitchIndexForKeeper(otherId)]) return spot;
  const other = rawHomeSpotForKeeper(otherId, layout);
  if (!keepersTooClose(spot, other, layout)) return spot;
  const lane = groundLaneFor(layout, id);
  const gap = separationPct(layout) + 1.5;
  const nextX = id === "barnaby" ? Math.min(spot.x, other.x - gap) : Math.max(spot.x, other.x + gap);
  return avoidAmount(clampPoint({ x: nextX, y: spot.y }, lane), layout, lane);
}

function rawHomeSpotForKeeper(id: MarketKeeperId, layout: MarketRowLayout): ScenePoint {
  const pitchIndex = homePitchIndexForKeeper(id);
  const pitch = layout.pitches[pitchIndex];
  const lane = groundLaneFor(layout, id);
  const y = layout.viewport === "tile" ? lane.maxY - 1 : lane.minY + (lane.maxY - lane.minY) * 0.55;
  if (!pitch) {
    return clampPoint({ x: 50, y: (layout.bounds.minY + layout.bounds.maxY) / 2 }, layout.bounds);
  }
  const stacked = pitchesShareColumn(layout);
  const x = stacked
    ? lane.minX + (lane.maxX - lane.minX) * (id === "barnaby" ? 0.28 : 0.72)
    : pitch.minX + (pitch.maxX - pitch.minX) * (id === "barnaby" ? 0.72 : 0.7);
  return avoidAmount(clampPoint({ x, y }, lane), layout, lane);
}

function pitchesShareColumn(layout: MarketRowLayout): boolean {
  if (layout.pitches.length < 2) return false;
  const first = layout.pitches[0]!;
  const second = layout.pitches[1]!;
  const overlap = Math.min(first.maxX, second.maxX) - Math.max(first.minX, second.minX);
  const narrower = Math.min(first.maxX - first.minX, second.maxX - second.minX);
  return overlap > narrower * 0.55;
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

export function clampFootToLane(id: MarketKeeperId, point: ScenePoint, layout: MarketRowLayout): ScenePoint {
  const lane = groundLaneFor(layout, id);
  return avoidAmount(clampPoint(point, lane), layout, lane);
}

export function avoidAmount(
  point: ScenePoint,
  layout: MarketRowLayout,
  bounds: MarketRoamBounds = layout.bounds,
): ScenePoint {
  let next = clampPoint(point, bounds);
  for (const pitch of layout.pitches) {
    if (!pointInBounds(next, pitch.amountZone, 0)) continue;
    next = {
      x: clamp(Math.max(next.x, pitch.amountZone.maxX + 3), bounds.minX, bounds.maxX),
      y: clamp(Math.min(next.y, pitch.amountZone.minY - 4), bounds.minY, bounds.maxY),
    };
  }
  return clampPoint(next, bounds);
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
  other: ScenePoint | null = null,
): ScenePoint[] {
  const personality = personalityFor(actor.id);
  const home = homeSpotForKeeper(actor.id, layout);
  const preferHome = random() < personality.homeBias || actor.trips % 3 === 2;
  const raw = preferHome ? jitterHome(home, personality, layout, random) : roamTarget(actor, personality, layout, random);
  const resolved = resolveKeeperTarget(actor, raw, other, layout);
  const target = resolved.pause ? { x: actor.x, y: actor.y } : resolved.target;
  const lane = groundLaneFor(layout, actor.id);
  const mid = avoidAmount(
    clampPoint(
      {
        x: (actor.x + target.x) / 2 + (random() - 0.5) * (personality.id === "flick" ? 10 : 4),
        y: (actor.y + target.y) / 2 + (random() - 0.5) * (layout.viewport === "tile" ? 3 : 5),
      },
      lane,
    ),
    layout,
    lane,
  );
  const path = [clampFootToLane(actor.id, { x: actor.x, y: actor.y }, layout), mid, target].map((point) =>
    clampFootToLane(actor.id, point, layout),
  );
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
  return pointInBounds({ x: actor.x, y: actor.y }, groundLaneFor(layout, actor.id));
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
    actor.mode = "idle";
    actor.modeUntil = now + idleDurationMs(actor.id, rand);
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
    const lane = groundLaneFor(layout, actor.id);
    const candidate = avoidAmount(
      clampPoint(
        {
          x: actor.x + Math.cos(angle) * dist,
          y: actor.y + Math.sin(angle) * dist * (layout.viewport === "tile" ? 0.35 : 0.55),
        },
        lane,
      ),
      layout,
      lane,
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
  const lane = groundLaneFor(layout, personality.id);
  return avoidAmount(
    clampPoint(
      {
        x: home.x + (random() - 0.5) * spread,
        y: home.y + (random() - 0.5) * spread * 0.45,
      },
      lane,
    ),
    layout,
    lane,
  );
}

function clampActor(actor: MarketKeeperActor, layout: MarketRowLayout): MarketKeeperActor {
  const point = clampFootToLane(actor.id, { x: actor.x, y: actor.y }, layout);
  actor.x = point.x;
  actor.y = point.y;
  const target = clampFootToLane(actor.id, { x: actor.targetX, y: actor.targetY }, layout);
  actor.targetX = target.x;
  actor.targetY = target.y;
  return actor;
}

function avoidActorAmount(actor: MarketKeeperActor, layout: MarketRowLayout): MarketKeeperActor {
  const point = clampFootToLane(actor.id, { x: actor.x, y: actor.y }, layout);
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
