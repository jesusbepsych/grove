import type { MailPersona } from "./mail.ts";

export type ScenePoint = { x: number; y: number };

export type CourierMode = "roam" | "to-rest" | "sleep" | "selected" | "wave";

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
  waveUntil: number;
  cooldownUntil: number;
  partnerId: string | null;
};

export type MailSceneInput = {
  unreadById: Record<string, number>;
  selectedId: string | null;
  reducedMotion: boolean;
};

export const SCENE_MIN = 8;
export const SCENE_MAX = 92;
export const PROXIMITY = 16;
export const WAVE_MS = 1500;
export const WAVE_COOLDOWN_MS = 4800;
export const REST_ARRIVE = 2.2;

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

const STARTS: Record<MailPersona, { pathIndex: number; progress: number; dir: 1 | -1 }> = {
  everyday: { pathIndex: 2, progress: 8, dir: 1 },
  scholar: { pathIndex: 0, progress: 28, dir: 1 },
  studio: { pathIndex: 1, progress: 46, dir: -1 },
};

export function roamSpeed(unreadCount: number): number {
  if (unreadCount <= 0) return 8;
  if (unreadCount <= 3) return 6.2;
  return 11.4;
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

export function createMailScene(
  couriers: Array<{ id: string; persona: MailPersona }>,
): CourierActor[] {
  return couriers.map((courier) => {
    const start = STARTS[courier.persona];
    const path = NEIGHBORHOOD_PATHS[start.pathIndex] ?? NEIGHBORHOOD_PATHS[0]!;
    const point = pointOnPath(path, start.progress);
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
      waveUntil: 0,
      cooldownUntil: 0,
      partnerId: null,
    };
  });
}

export function settleMailScene(actors: CourierActor[], input: MailSceneInput, now = 0): CourierActor[] {
  return actors.map((actor) => settleActor({ ...actor }, input, now));
}

export function stepMailScene(
  actors: CourierActor[],
  dtMs: number,
  now: number,
  input: MailSceneInput,
): CourierActor[] {
  if (input.reducedMotion) return settleMailScene(actors, input, now);

  const dt = Math.max(0, Math.min(48, dtMs)) / 1000;
  const next = actors.map((actor) => stepActor({ ...actor }, dt, now, input));
  return applyGreetings(next, now, input);
}

export function canGreet(actor: CourierActor, now: number, input: MailSceneInput): boolean {
  if (input.selectedId === actor.id) return false;
  if ((input.unreadById[actor.id] ?? 0) <= 0) return false;
  if (actor.mode === "sleep" || actor.mode === "to-rest" || actor.mode === "selected") return false;
  if (actor.mode === "wave" && now < actor.waveUntil) return false;
  return now >= actor.cooldownUntil;
}

function stepActor(actor: CourierActor, dt: number, now: number, input: MailSceneInput): CourierActor {
  const unread = input.unreadById[actor.id] ?? 0;
  if (input.selectedId === actor.id) {
    actor.mode = "selected";
    actor.facing = 1;
    actor.partnerId = null;
    return actor;
  }

  if (unread <= 0) {
    return walkToRest(actor, dt);
  }

  if (actor.mode === "sleep" || actor.mode === "to-rest") {
    actor.mode = "roam";
    actor.partnerId = null;
  }

  if (actor.mode === "wave") {
    if (now < actor.waveUntil) return actor;
    actor.mode = "roam";
    actor.partnerId = null;
  }

  return walkPath(actor, roamSpeed(unread) * dt);
}

function settleActor(actor: CourierActor, input: MailSceneInput, now: number): CourierActor {
  const unread = input.unreadById[actor.id] ?? 0;
  if (input.selectedId === actor.id) {
    actor.mode = "selected";
    actor.facing = 1;
    actor.partnerId = null;
    return actor;
  }
  if (unread <= 0) {
    const rest = REST_SPOTS[actor.persona];
    actor.x = rest.x;
    actor.y = rest.y;
    actor.mode = "sleep";
    actor.facing = 1;
    actor.partnerId = null;
    return actor;
  }
  if (actor.mode === "wave" && now < actor.waveUntil) return actor;
  const path = NEIGHBORHOOD_PATHS[actor.pathIndex] ?? NEIGHBORHOOD_PATHS[0]!;
  const point = pointOnPath(path, actor.progress);
  actor.x = point.x;
  actor.y = point.y;
  actor.mode = "roam";
  actor.partnerId = null;
  actor.facing = actor.dir;
  return actor;
}

function walkToRest(actor: CourierActor, dt: number): CourierActor {
  const rest = REST_SPOTS[actor.persona];
  const distance = sceneDistance(actor, rest);
  if (distance <= REST_ARRIVE) {
    actor.x = rest.x;
    actor.y = rest.y;
    actor.mode = "sleep";
    actor.facing = 1;
    actor.partnerId = null;
    return actor;
  }
  const step = Math.min(distance, roamSpeed(0) * dt);
  const nx = actor.x + ((rest.x - actor.x) / distance) * step;
  const ny = actor.y + ((rest.y - actor.y) / distance) * step;
  actor.facing = rest.x >= actor.x ? 1 : -1;
  actor.x = nx;
  actor.y = ny;
  actor.mode = "to-rest";
  actor.partnerId = null;
  return actor;
}

function walkPath(actor: CourierActor, distance: number): CourierActor {
  const path = NEIGHBORHOOD_PATHS[actor.pathIndex] ?? NEIGHBORHOOD_PATHS[0]!;
  const total = pathLength(path);
  let progress = actor.progress + actor.dir * distance;
  let dir = actor.dir;
  if (progress > total) {
    progress = total - (progress - total);
    dir = -1;
  } else if (progress < 0) {
    progress = -progress;
    dir = 1;
  }
  progress = clamp(progress, 0, total);
  const point = pointOnPath(path, progress);
  actor.facing = dir;
  actor.progress = progress;
  actor.dir = dir;
  actor.x = point.x;
  actor.y = point.y;
  actor.mode = "roam";
  return actor;
}

function applyGreetings(actors: CourierActor[], now: number, input: MailSceneInput): CourierActor[] {
  const next = actors.map((actor) => ({ ...actor }));
  for (let i = 0; i < next.length; i += 1) {
    for (let j = i + 1; j < next.length; j += 1) {
      const a = next[i]!;
      const b = next[j]!;
      if (!canGreet(a, now, input) || !canGreet(b, now, input)) continue;
      if (sceneDistance(a, b) > PROXIMITY) continue;
      greet(a, b, now);
      greet(b, a, now);
    }
  }
  return next;
}

function greet(actor: CourierActor, partner: CourierActor, now: number): void {
  actor.mode = "wave";
  actor.waveUntil = now + WAVE_MS;
  actor.cooldownUntil = now + WAVE_MS + WAVE_COOLDOWN_MS;
  actor.partnerId = partner.id;
  actor.facing = partner.x >= actor.x ? 1 : -1;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
