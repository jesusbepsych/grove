import { inboxUrgency, type InboxUrgency, type MailPersona } from "./mail.ts";

export type ScenePoint = { x: number; y: number };

export type CourierMode =
  | "roam"
  | "idle"
  | "to-cottage"
  | "enter"
  | "inside"
  | "exit"
  | "attention"
  | "selected"
  | "wave";

export type IdleKind = "breathe" | "look" | "check" | "pause";
export type AttentionKind = "hop" | "wave" | "bounce" | "gesture";
export type GreetKind = "nod" | "wave" | "speak";

export type CourierActor = {
  id: string;
  persona: MailPersona;
  x: number;
  y: number;
  facing: 1 | -1;
  pathIndex: number;
  progress: number;
  dir: 1 | -1;
  mode: CourierMode;
  targetX: number;
  targetY: number;
  modeUntil: number;
  waveUntil: number;
  cooldownUntil: number;
  attentionUntil: number;
  partnerId: string | null;
  greetKind: GreetKind | null;
  greetText: string | null;
  idleKind: IdleKind;
  attentionKind: AttentionKind | null;
  cottage: MailPersona | null;
  indoor: boolean;
  opacity: number;
  waypoint: number;
  visitUntil: number;
};

export type DoorState = {
  open: number;
  occupantId: string | null;
};

export type MailScene = {
  actors: CourierActor[];
  doors: Record<MailPersona, DoorState>;
  rng: number;
};

export type MailSceneInput = {
  unreadById: Record<string, number>;
  selectedId: string | null;
  reducedMotion: boolean;
  random?: () => number;
};

export const SCENE_MIN = 8;
export const SCENE_MAX = 92;
export const PROXIMITY = 16;
export const WAVE_MS = 1400;
export const WAVE_COOLDOWN_MS = 7200;
export const REST_ARRIVE = 1.8;
export const DOOR_RATE = 2.4;

export const NEIGHBORHOOD_PATHS: ScenePoint[][] = [
  [
    { x: 10, y: 66 },
    { x: 24, y: 63 },
    { x: 40, y: 69 },
    { x: 56, y: 64 },
    { x: 72, y: 70 },
    { x: 90, y: 65 },
  ],
  [
    { x: 12, y: 54 },
    { x: 30, y: 51 },
    { x: 50, y: 56 },
    { x: 70, y: 52 },
    { x: 88, y: 57 },
  ],
  [
    { x: 10, y: 80 },
    { x: 28, y: 83 },
    { x: 48, y: 78 },
    { x: 68, y: 84 },
    { x: 88, y: 80 },
  ],
];

export const REST_SPOTS: Record<MailPersona, ScenePoint> = {
  everyday: { x: 18, y: 80 },
  scholar: { x: 50, y: 82 },
  studio: { x: 82, y: 79 },
};

export const COTTAGES: Record<
  MailPersona,
  { door: ScenePoint; approach: ScenePoint; inside: ScenePoint; chip: ScenePoint }
> = {
  everyday: {
    door: { x: 13.7, y: 41.2 },
    approach: { x: 14.2, y: 48.4 },
    inside: { x: 13.7, y: 38.6 },
    chip: { x: 13.7, y: 28.5 },
  },
  scholar: {
    door: { x: 50.4, y: 39.2 },
    approach: { x: 50.4, y: 46.6 },
    inside: { x: 50.4, y: 36.4 },
    chip: { x: 50.4, y: 25.8 },
  },
  studio: {
    door: { x: 85.1, y: 41.2 },
    approach: { x: 84.8, y: 48.4 },
    inside: { x: 85.1, y: 38.6 },
    chip: { x: 85.1, y: 28.8 },
  },
};

export const WAYPOINTS: ScenePoint[] = [
  { x: 14, y: 48 },
  { x: 25, y: 38 },
  { x: 36, y: 36 },
  { x: 50, y: 47 },
  { x: 70, y: 37 },
  { x: 85, y: 48 },
  { x: 12, y: 54 },
  { x: 30, y: 51 },
  { x: 50, y: 56 },
  { x: 70, y: 52 },
  { x: 88, y: 57 },
  { x: 10, y: 66 },
  { x: 24, y: 63 },
  { x: 40, y: 69 },
  { x: 56, y: 64 },
  { x: 72, y: 70 },
  { x: 90, y: 65 },
  { x: 18, y: 80 },
  { x: 28, y: 83 },
  { x: 50, y: 82 },
  { x: 68, y: 84 },
  { x: 82, y: 79 },
  { x: 88, y: 80 },
  { x: 42, y: 74 },
  { x: 62, y: 76 },
];

const STARTS: Record<MailPersona, { pathIndex: number; progress: number; dir: 1 | -1 }> = {
  everyday: { pathIndex: 2, progress: 8, dir: 1 },
  scholar: { pathIndex: 0, progress: 28, dir: 1 },
  studio: { pathIndex: 1, progress: 46, dir: -1 },
};

const PERSONA: Record<
  MailPersona,
  {
    speed: number;
    idleMs: [number, number];
    roamBias: number;
    cottageVisit: number;
    attention: number;
    greet: number;
    bubbles: string[];
  }
> = {
  everyday: {
    speed: 5.5,
    idleMs: [2200, 4200],
    roamBias: 0.52,
    cottageVisit: 0.16,
    attention: 0.28,
    greet: 0.36,
    bubbles: ["hey!", "hi there", "morning"],
  },
  scholar: {
    speed: 4.6,
    idleMs: [3400, 6400],
    roamBias: 0.38,
    cottageVisit: 0.22,
    attention: 0.16,
    greet: 0.22,
    bubbles: ["hello", "oh, hi", "mm"],
  },
  studio: {
    speed: 7.0,
    idleMs: [1400, 2800],
    roamBias: 0.64,
    cottageVisit: 0.1,
    attention: 0.42,
    greet: 0.4,
    bubbles: ["yo!", "hey!", "look!"],
  },
};

const ATTENTION_KINDS: AttentionKind[] = ["hop", "wave", "bounce", "gesture"];
const IDLE_KINDS: IdleKind[] = ["breathe", "look", "check", "pause"];

export function roamSpeed(unreadCount: number, persona: MailPersona = "everyday"): number {
  const urgency = inboxUrgency(unreadCount, persona);
  const base = PERSONA[persona].speed;
  if (urgency === "empty") return base * 0.92;
  if (urgency === "calm") return base * 0.88;
  if (urgency === "active") return base * 1.12;
  return base * 1.22;
}

export function sceneDistance(a: ScenePoint, b: ScenePoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function pathLength(path: ScenePoint[]): number {
  let length = 0;
  for (let i = 1; i < path.length; i += 1) {
    length += sceneDistance(path[i - 1]!, path[i]!);
  }
  return length;
}

export function pointOnPath(path: ScenePoint[], progress: number): ScenePoint {
  if (path.length === 0) return { x: 50, y: 60 };
  if (path.length === 1) return { ...path[0]! };
  const total = pathLength(path);
  let remaining = clamp(progress, 0, total);
  for (let i = 1; i < path.length; i += 1) {
    const from = path[i - 1]!;
    const to = path[i]!;
    const segment = sceneDistance(from, to);
    if (remaining <= segment || i === path.length - 1) {
      const t = segment === 0 ? 0 : remaining / segment;
      return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
    }
    remaining -= segment;
  }
  return { ...path[path.length - 1]! };
}

export function createMailScene(couriers: Array<{ id: string; persona: MailPersona }>): MailScene {
  const actors = couriers.map((courier, index) => {
    const start = STARTS[courier.persona];
    const path = NEIGHBORHOOD_PATHS[start.pathIndex] ?? NEIGHBORHOOD_PATHS[0]!;
    const point = pointOnPath(path, start.progress);
    const waypoint = (index * 7 + 4) % WAYPOINTS.length;
    const target = WAYPOINTS[waypoint]!;
    return makeActor(courier, point, start, target, waypoint);
  });
  return {
    actors,
    doors: emptyDoors(),
    rng: hashSeed(couriers.map((courier) => courier.id).join("|")),
  };
}

export function settleMailScene(scene: MailScene, input: MailSceneInput, now = 0): MailScene {
  const next = cloneScene(scene);
  next.actors = next.actors.map((actor) => settleActor({ ...actor }, input, now));
  syncDoors(next, input, 1, true);
  return next;
}

export function stepMailScene(scene: MailScene, dtMs: number, now: number, input: MailSceneInput): MailScene {
  if (input.reducedMotion) return settleMailScene(scene, input, now);

  const dt = Math.max(0, Math.min(48, dtMs)) / 1000;
  const next = cloneScene(scene);
  const rand = input.random ?? (() => roll(next));
  next.actors = next.actors.map((actor) => stepActor({ ...actor }, dt, now, input, rand, next.doors));
  next.actors = applyGreetings(next.actors, now, input, rand);
  syncDoors(next, input, dt, false);
  next.actors = next.actors.map((actor) => finishDoorway({ ...actor }, now, input));
  return next;
}

export function canGreet(actor: CourierActor, now: number, input: MailSceneInput): boolean {
  if (input.selectedId === actor.id) return false;
  if ((input.unreadById[actor.id] ?? 0) <= 0) return false;
  if (actor.indoor) return false;
  if (
    actor.mode === "inside" ||
    actor.mode === "enter" ||
    actor.mode === "exit" ||
    actor.mode === "to-cottage" ||
    actor.mode === "selected" ||
    actor.mode === "attention"
  ) {
    return false;
  }
  if (actor.mode === "wave" && now < actor.waveUntil) return false;
  return now >= actor.cooldownUntil;
}

function makeActor(
  courier: { id: string; persona: MailPersona },
  point: ScenePoint,
  start: { pathIndex: number; progress: number; dir: 1 | -1 },
  target: ScenePoint,
  waypoint: number,
): CourierActor {
  return {
    id: courier.id,
    persona: courier.persona,
    x: point.x,
    y: point.y,
    facing: start.dir,
    pathIndex: start.pathIndex,
    progress: start.progress,
    dir: start.dir,
    mode: "roam",
    targetX: target.x,
    targetY: target.y,
    modeUntil: 0,
    waveUntil: 0,
    cooldownUntil: 0,
    attentionUntil: 0,
    partnerId: null,
    greetKind: null,
    greetText: null,
    idleKind: "breathe",
    attentionKind: null,
    cottage: null,
    indoor: false,
    opacity: 1,
    waypoint,
    visitUntil: 0,
  };
}

function stepActor(
  actor: CourierActor,
  dt: number,
  now: number,
  input: MailSceneInput,
  rand: () => number,
  doors: Record<MailPersona, DoorState>,
): CourierActor {
  const unread = input.unreadById[actor.id] ?? 0;
  const urgency = inboxUrgency(unread, actor.persona);

  if (input.selectedId === actor.id) {
    return stepSelected(actor, dt, doors);
  }

  if (actor.mode === "selected") {
    actor.mode = actor.indoor ? "inside" : "idle";
    actor.modeUntil = now;
  }

  if (urgency === "empty") {
    return stepEmpty(actor, dt, now, rand, doors);
  }

  if (actor.mode === "to-cottage") {
    return stepVisitApproach(actor, dt, now, rand, doors, unread);
  }

  if (actor.mode === "enter") {
    return stepEnter(actor, dt, now, rand, doors, false);
  }

  if (actor.indoor || actor.mode === "inside") {
    if (actor.visitUntil > 0 && now < actor.visitUntil) return actor;
    return beginExit(actor);
  }

  if (actor.mode === "exit") {
    return stepExit(actor, dt, doors);
  }

  if (actor.mode === "wave") {
    if (now < actor.waveUntil) return actor;
    actor.mode = "idle";
    actor.partnerId = null;
    actor.greetKind = null;
    actor.greetText = null;
    actor.modeUntil = now + 400;
    return actor;
  }

  if (actor.mode === "attention") {
    if (now < actor.modeUntil) return actor;
    actor.attentionKind = null;
    return beginIdle(actor, now, urgency, rand);
  }

  if (actor.mode === "idle") {
    if (now < actor.modeUntil) return actor;
    return chooseOutdoor(actor, now, urgency, rand);
  }

  if (actor.mode === "roam") {
    const arrived = walkToward(actor, actor.targetX, actor.targetY, roamSpeed(unread, actor.persona) * dt);
    if (!arrived) return actor;
    return chooseOutdoor(actor, now, urgency, rand);
  }

  return chooseOutdoor(actor, now, urgency, rand);
}

function stepSelected(actor: CourierActor, dt: number, doors: Record<MailPersona, DoorState>): CourierActor {
  actor.partnerId = null;
  actor.greetKind = null;
  actor.greetText = null;
  actor.attentionKind = null;
  if (actor.indoor || actor.mode === "inside" || actor.mode === "enter" || actor.mode === "to-cottage") {
    actor.mode = "exit";
    actor.cottage = actor.cottage ?? actor.persona;
  }
  if (actor.mode === "exit") {
    const exited = stepExit(actor, dt, doors);
    if (exited.mode === "exit") return exited;
    exited.mode = "selected";
    exited.facing = 1;
    return exited;
  }
  actor.mode = "selected";
  actor.facing = 1;
  actor.opacity = 1;
  actor.indoor = false;
  return actor;
}

function stepEmpty(
  actor: CourierActor,
  dt: number,
  now: number,
  rand: () => number,
  doors: Record<MailPersona, DoorState>,
): CourierActor {
  actor.cottage = actor.persona;
  if (actor.mode === "inside" || actor.indoor) {
    actor.mode = "inside";
    actor.indoor = true;
    actor.opacity = 0;
    const home = COTTAGES[actor.persona].inside;
    actor.x = home.x;
    actor.y = home.y;
    return actor;
  }
  if (actor.mode === "exit") {
    return stepExit(actor, dt, doors);
  }
  if (actor.mode === "enter") {
    return stepEnter(actor, dt, now, rand, doors, true);
  }
  const approach = COTTAGES[actor.persona].approach;
  actor.mode = "to-cottage";
  const arrived = walkToward(actor, approach.x, approach.y, roamSpeed(0, actor.persona) * dt);
  if (!arrived) return actor;
  actor.mode = "enter";
  return stepEnter(actor, dt, now, rand, doors, true);
}

function stepVisitApproach(
  actor: CourierActor,
  dt: number,
  now: number,
  rand: () => number,
  doors: Record<MailPersona, DoorState>,
  unread: number,
): CourierActor {
  const cottage = COTTAGES[actor.cottage ?? actor.persona];
  actor.mode = "to-cottage";
  const arrived = walkToward(actor, cottage.approach.x, cottage.approach.y, roamSpeed(unread, actor.persona) * dt);
  if (!arrived) return actor;
  actor.mode = "enter";
  return stepEnter(actor, dt, now, rand, doors, false);
}

function stepEnter(
  actor: CourierActor,
  dt: number,
  now: number,
  rand: () => number,
  doors: Record<MailPersona, DoorState>,
  stayInside: boolean,
): CourierActor {
  const cottage = COTTAGES[actor.cottage ?? actor.persona];
  actor.mode = "enter";
  const door = doors[actor.cottage ?? actor.persona];
  if ((door?.open ?? 0) < 0.82) {
    walkToward(actor, cottage.door.x, cottage.door.y, roamSpeed(0, actor.persona) * 0.55 * dt);
    actor.opacity = 1;
    return actor;
  }
  const arrived = walkToward(actor, cottage.inside.x, cottage.inside.y, roamSpeed(0, actor.persona) * 0.7 * dt);
  actor.opacity = clamp(1 - (1 - sceneDistance(actor, cottage.approach) / 6), 0.08, 1);
  if (!arrived) return actor;
  actor.x = cottage.inside.x;
  actor.y = cottage.inside.y;
  actor.indoor = true;
  actor.opacity = 0;
  actor.mode = "inside";
  actor.visitUntil = stayInside ? 0 : now + 2400 + rand() * 2800;
  return actor;
}

function stepExit(actor: CourierActor, dt: number, doors: Record<MailPersona, DoorState>): CourierActor {
  const persona = actor.cottage ?? actor.persona;
  const cottage = COTTAGES[persona];
  actor.mode = "exit";
  actor.cottage = persona;
  const door = doors[persona];
  if ((door?.open ?? 0) < 0.82) {
    actor.x = cottage.inside.x;
    actor.y = cottage.inside.y;
    actor.opacity = 0;
    actor.indoor = true;
    return actor;
  }
  actor.indoor = false;
  const arrived = walkToward(actor, cottage.approach.x, cottage.approach.y, roamSpeed(1, actor.persona) * 0.8 * dt);
  actor.opacity = clamp(sceneDistance(actor, cottage.inside) / 5, 0.12, 1);
  if (!arrived) return actor;
  actor.x = cottage.approach.x;
  actor.y = cottage.approach.y;
  actor.opacity = 1;
  actor.indoor = false;
  actor.mode = "idle";
  actor.cottage = null;
  actor.visitUntil = 0;
  return actor;
}

function beginExit(actor: CourierActor): CourierActor {
  actor.mode = "exit";
  actor.cottage = actor.cottage ?? actor.persona;
  actor.partnerId = null;
  return actor;
}

function finishDoorway(actor: CourierActor, now: number, input: MailSceneInput): CourierActor {
  if (input.selectedId === actor.id) return actor;
  const unread = input.unreadById[actor.id] ?? 0;
  if (actor.mode === "inside" && unread > 0 && actor.visitUntil > 0 && now >= actor.visitUntil) {
    return beginExit(actor);
  }
  return actor;
}

function chooseOutdoor(
  actor: CourierActor,
  now: number,
  urgency: InboxUrgency,
  rand: () => number,
): CourierActor {
  const profile = PERSONA[actor.persona];
  if (urgency === "urgent" && now >= actor.attentionUntil && rand() < profile.attention) {
    return beginAttention(actor, now, rand);
  }
  if (urgency === "calm" && rand() < profile.cottageVisit) {
    actor.mode = "to-cottage";
    actor.cottage = actor.persona;
    const approach = COTTAGES[actor.persona].approach;
    actor.targetX = approach.x;
    actor.targetY = approach.y;
    return actor;
  }
  if (urgency === "active" && rand() < profile.cottageVisit * 0.35) {
    actor.mode = "to-cottage";
    actor.cottage = actor.persona;
    const approach = COTTAGES[actor.persona].approach;
    actor.targetX = approach.x;
    actor.targetY = approach.y;
    return actor;
  }
  const idleChance = urgency === "urgent" ? 0.28 : urgency === "active" ? 0.34 : 1 - profile.roamBias;
  if (rand() < idleChance) return beginIdle(actor, now, urgency, rand);
  return beginRoam(actor, rand);
}

function beginIdle(actor: CourierActor, now: number, urgency: InboxUrgency, rand: () => number): CourierActor {
  const profile = PERSONA[actor.persona];
  const span = profile.idleMs[1] - profile.idleMs[0];
  const scale = urgency === "urgent" ? 0.45 : urgency === "active" ? 0.7 : 1;
  actor.mode = "idle";
  actor.idleKind = pick(IDLE_KINDS, rand);
  if (actor.persona === "scholar" && rand() < 0.55) actor.idleKind = rand() < 0.5 ? "check" : "pause";
  actor.modeUntil = now + (profile.idleMs[0] + rand() * span) * scale;
  actor.attentionKind = null;
  actor.partnerId = null;
  return actor;
}

function beginRoam(actor: CourierActor, rand: () => number): CourierActor {
  let next = actor.waypoint;
  for (let i = 0; i < 8; i += 1) {
    const candidate = Math.floor(rand() * WAYPOINTS.length);
    const point = WAYPOINTS[candidate]!;
    if (candidate !== actor.waypoint && sceneDistance(actor, point) > 10) {
      next = candidate;
      break;
    }
  }
  const target = WAYPOINTS[next]!;
  actor.waypoint = next;
  actor.mode = "roam";
  actor.targetX = target.x;
  actor.targetY = target.y;
  actor.attentionKind = null;
  actor.partnerId = null;
  return actor;
}

function beginAttention(actor: CourierActor, now: number, rand: () => number): CourierActor {
  const kind = pick(ATTENTION_KINDS, rand);
  actor.mode = "attention";
  actor.attentionKind = kind;
  actor.facing = 1;
  actor.modeUntil = now + (kind === "bounce" ? 1500 : kind === "wave" ? 1300 : 1100);
  actor.attentionUntil = actor.modeUntil + 2600 + rand() * 2400;
  actor.partnerId = null;
  return actor;
}

function settleActor(actor: CourierActor, input: MailSceneInput, now: number): CourierActor {
  const unread = input.unreadById[actor.id] ?? 0;
  actor.partnerId = null;
  actor.greetKind = null;
  actor.greetText = null;
  actor.attentionKind = null;
  if (input.selectedId === actor.id) {
    if (actor.indoor || actor.mode === "inside" || actor.mode === "enter" || actor.mode === "to-cottage") {
      const approach = COTTAGES[actor.cottage ?? actor.persona].approach;
      actor.x = approach.x;
      actor.y = approach.y;
    }
    actor.mode = "selected";
    actor.facing = 1;
    actor.indoor = false;
    actor.opacity = 1;
    actor.cottage = null;
    return actor;
  }
  if (unread <= 0) {
    const home = COTTAGES[actor.persona].inside;
    actor.x = home.x;
    actor.y = home.y;
    actor.mode = "inside";
    actor.indoor = true;
    actor.opacity = 0;
    actor.cottage = actor.persona;
    actor.facing = 1;
    return actor;
  }
  if (actor.indoor || actor.mode === "inside" || actor.mode === "enter" || actor.mode === "to-cottage") {
    const approach = COTTAGES[actor.cottage ?? actor.persona].approach;
    actor.x = approach.x;
    actor.y = approach.y;
  }
  actor.mode = "idle";
  actor.indoor = false;
  actor.opacity = 1;
  actor.cottage = null;
  actor.idleKind = "breathe";
  void now;
  return actor;
}

function walkToward(actor: CourierActor, tx: number, ty: number, distance: number): boolean {
  const dx = tx - actor.x;
  const dy = ty - actor.y;
  const dist = Math.hypot(dx, dy);
  if (dist <= REST_ARRIVE) {
    actor.x = tx;
    actor.y = ty;
    return true;
  }
  const ease = 0.5 + 0.5 * Math.min(1, dist / 10);
  const step = Math.min(dist, Math.max(0, distance) * ease);
  actor.facing = dx >= 0 ? 1 : -1;
  actor.x += (dx / dist) * step;
  actor.y += (dy / dist) * step;
  actor.x = clamp(actor.x, SCENE_MIN, SCENE_MAX);
  actor.y = clamp(actor.y, 24, 88);
  return sceneDistance(actor, { x: tx, y: ty }) <= REST_ARRIVE;
}

function applyGreetings(
  actors: CourierActor[],
  now: number,
  input: MailSceneInput,
  rand: () => number,
): CourierActor[] {
  const next = actors.map((actor) => ({ ...actor }));
  for (let i = 0; i < next.length; i += 1) {
    for (let j = i + 1; j < next.length; j += 1) {
      const a = next[i]!;
      const b = next[j]!;
      if (!canGreet(a, now, input) || !canGreet(b, now, input)) continue;
      if (sceneDistance(a, b) > PROXIMITY) continue;
      const chance = (PERSONA[a.persona].greet + PERSONA[b.persona].greet) / 2;
      if (rand() > chance) {
        a.cooldownUntil = now + 1800;
        b.cooldownUntil = now + 1800;
        continue;
      }
      const kindRoll = rand();
      const kind: GreetKind = kindRoll < 0.38 ? "nod" : kindRoll < 0.72 ? "wave" : "speak";
      greet(a, b, now, kind, rand);
      greet(b, a, now, kind, rand);
    }
  }
  return next;
}

function greet(actor: CourierActor, partner: CourierActor, now: number, kind: GreetKind, rand: () => number): void {
  actor.mode = "wave";
  actor.waveUntil = now + WAVE_MS;
  actor.cooldownUntil = now + WAVE_MS + WAVE_COOLDOWN_MS;
  actor.partnerId = partner.id;
  actor.facing = partner.x >= actor.x ? 1 : -1;
  actor.greetKind = kind;
  actor.greetText = kind === "speak" ? pick(PERSONA[actor.persona].bubbles, rand) : null;
}

function syncDoors(scene: MailScene, input: MailSceneInput, dt: number, snap: boolean): void {
  for (const persona of ["everyday", "scholar", "studio"] as MailPersona[]) {
    const door = scene.doors[persona];
    const using = scene.actors.some(
      (actor) => (actor.mode === "enter" || actor.mode === "exit") && (actor.cottage ?? actor.persona) === persona,
    );
    const occupant = scene.actors.find((actor) => actor.indoor && (actor.cottage ?? actor.persona) === persona);
    door.occupantId = occupant?.id ?? null;
    const target = using ? 1 : 0;
    if (snap) door.open = target;
    else door.open = approach(door.open, target, DOOR_RATE * dt);
  }
}

function cloneScene(scene: MailScene): MailScene {
  return {
    rng: scene.rng,
    actors: scene.actors.map((actor) => ({ ...actor })),
    doors: {
      everyday: { ...scene.doors.everyday },
      scholar: { ...scene.doors.scholar },
      studio: { ...scene.doors.studio },
    },
  };
}

function emptyDoors(): Record<MailPersona, DoorState> {
  return {
    everyday: { open: 0, occupantId: null },
    scholar: { open: 0, occupantId: null },
    studio: { open: 0, occupantId: null },
  };
}

function roll(scene: MailScene): number {
  scene.rng = (Math.imul(scene.rng, 1664525) + 1013904223) >>> 0;
  return scene.rng / 4294967296;
}

function hashSeed(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function pick<T>(items: T[], rand: () => number): T {
  return items[Math.min(items.length - 1, Math.floor(rand() * items.length))]!;
}

function approach(current: number, target: number, delta: number): number {
  if (current < target) return Math.min(target, current + delta);
  if (current > target) return Math.max(target, current - delta);
  return current;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
