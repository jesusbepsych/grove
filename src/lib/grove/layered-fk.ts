import { clampPartAngle, type LayeredPart, type LayeredRig, type RigVec } from "./layered-rig.ts";

export type WorldJoint = { x: number; y: number; deg: number };

export function solveLayeredRig(
  rig: LayeredRig,
  localAnglesDeg: Record<string, number>,
  root: WorldJoint = { x: 0, y: 0, deg: 0 },
): Record<string, WorldJoint> {
  const byId = Object.fromEntries(rig.parts.map((part) => [part.id, part]));
  const world: Record<string, WorldJoint> = { root: { ...root } };
  const resolve = (id: string): WorldJoint => {
    const existing = world[id];
    if (existing) return existing;
    const part = byId[id];
    if (!part) return root;
    const parent = resolve(part.parent);
    const rad = (parent.deg * Math.PI) / 180;
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    const local = clampPartAngle(part, localAnglesDeg[id] ?? 0);
    world[id] = {
      x: parent.x + part.restOffset.x * c - part.restOffset.y * s,
      y: parent.y + part.restOffset.x * s + part.restOffset.y * c,
      deg: parent.deg + local,
    };
    return world[id];
  };
  for (const part of rig.parts) resolve(part.id);
  return world;
}

export function partById(rig: LayeredRig, id: string): LayeredPart | undefined {
  return rig.parts.find((part) => part.id === id);
}

export function legLengths(rig: LayeredRig, side: "l" | "r"): { upper: number; lower: number; hip: RigVec } | null {
  const upper = partById(rig, `upper_leg_${side}`);
  const lower = partById(rig, `lower_leg_${side}`);
  if (!upper || !lower) return null;
  const upperLen = Math.hypot(lower.restOffset.x, lower.restOffset.y);
  const footDrop = Math.max(8, lower.height - lower.pivot.y);
  return { upper: upperLen, lower: footDrop, hip: upper.restOffset };
}

/** Two-bone IK. Returns local hip and knee angles in degrees, canvas y-down. */
export function solveLegIk(
  hip: RigVec,
  foot: RigVec,
  upperLen: number,
  lowerLen: number,
  bendSign: 1 | -1,
): { hipDeg: number; kneeDeg: number } {
  const dx = foot.x - hip.x;
  const dy = foot.y - hip.y;
  const reach = Math.hypot(dx, dy);
  const maxReach = upperLen + lowerLen - 0.5;
  const minReach = Math.abs(upperLen - lowerLen) + 0.5;
  const dist = Math.min(maxReach, Math.max(minReach, reach || minReach));
  const base = Math.atan2(dy, dx);
  const cosHip = (upperLen * upperLen + dist * dist - lowerLen * lowerLen) / (2 * upperLen * dist);
  const hipOff = Math.acos(Math.min(1, Math.max(-1, cosHip)));
  const hipRad = base + bendSign * hipOff;
  const kneeX = hip.x + Math.cos(hipRad) * upperLen;
  const kneeY = hip.y + Math.sin(hipRad) * upperLen;
  const footRad = Math.atan2(foot.y - kneeY, foot.x - kneeX);
  const hipDeg = (hipRad * 180) / Math.PI - 90;
  const kneeDeg = (footRad * 180) / Math.PI - (hipRad * 180) / Math.PI;
  return { hipDeg, kneeDeg };
}

function boneDirDeg(dx: number, dy: number): number {
  return (Math.atan2(dx, dy) * 180) / Math.PI;
}

function rotateOffset(offset: RigVec, deg: number): RigVec {
  const rad = (deg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return { x: offset.x * c - offset.y * s, y: offset.x * s + offset.y * c };
}

export type LegChain = {
  upperLen: number;
  lowerLen: number;
  thighRestDeg: number;
  shinRestDeg: number;
  footLocal: RigVec;
  bendSign: 1 | -1;
};

const legChainCache = new WeakMap<LayeredRig, Partial<Record<"l" | "r", LegChain>>>();

/** Rest shin contact and bone lengths, in the rig's y-down space. */
export function legChain(rig: LayeredRig, side: "l" | "r"): LegChain | null {
  const cached = legChainCache.get(rig)?.[side];
  if (cached) return cached;
  const upper = partById(rig, `upper_leg_${side}`);
  const lower = partById(rig, `lower_leg_${side}`);
  if (!upper || !lower) return null;
  const rest = solveLayeredRig(rig, {});
  const knee = rest[`lower_leg_${side}`];
  const hip = rest[`upper_leg_${side}`];
  if (!knee || !hip) return null;
  const footDrop = Math.max(8, lower.height - lower.pivot.y);
  const foot = { x: knee.x, y: knee.y + footDrop };
  const footLocal = { x: 0, y: footDrop };
  const chain: LegChain = {
    upperLen: Math.hypot(knee.x - hip.x, knee.y - hip.y),
    lowerLen: footDrop,
    thighRestDeg: boneDirDeg(knee.x - hip.x, knee.y - hip.y),
    shinRestDeg: boneDirDeg(foot.x - knee.x, foot.y - knee.y),
    footLocal,
    bendSign: side === "l" ? -1 : 1,
  };
  const bucket = legChainCache.get(rig) ?? {};
  bucket[side] = chain;
  legChainCache.set(rig, bucket);
  return chain;
}

export function footWorldFromJoints(
  rig: LayeredRig,
  world: Record<string, WorldJoint>,
  side: "l" | "r",
): RigVec | null {
  const chain = legChain(rig, side);
  const knee = world[`lower_leg_${side}`];
  if (!chain || !knee) return null;
  const offset = rotateOffset(chain.footLocal, knee.deg);
  return { x: knee.x + offset.x, y: knee.y + offset.y };
}

/**
 * Solve thigh and shin so the foot contact reaches `foot`.
 * Angles are local FK degrees, relative to each bone's painted rest direction.
 */
export function solveLegToFoot(
  rig: LayeredRig,
  side: "l" | "r",
  hip: WorldJoint,
  foot: RigVec,
): { hipDeg: number; kneeDeg: number; reached: RigVec } | null {
  const chain = legChain(rig, side);
  if (!chain) return null;
  const dx = foot.x - hip.x;
  const dy = foot.y - hip.y;
  const reach = Math.hypot(dx, dy) || 0.001;
  const maxReach = chain.upperLen + chain.lowerLen - 0.4;
  const minReach = Math.abs(chain.upperLen - chain.lowerLen) + 0.4;
  const dist = Math.min(maxReach, Math.max(minReach, reach));
  const scale = dist / reach;
  const target = { x: hip.x + dx * scale, y: hip.y + dy * scale };
  const base = Math.atan2(target.y - hip.y, target.x - hip.x);
  const cosHip =
    (chain.upperLen * chain.upperLen + dist * dist - chain.lowerLen * chain.lowerLen) / (2 * chain.upperLen * dist);
  const hipOff = Math.acos(Math.min(1, Math.max(-1, cosHip)));
  const hipRad = base + chain.bendSign * hipOff;
  const knee = {
    x: hip.x + Math.cos(hipRad) * chain.upperLen,
    y: hip.y + Math.sin(hipRad) * chain.upperLen,
  };
  const thighWorld = boneDirDeg(knee.x - hip.x, knee.y - hip.y);
  const shinWorld = boneDirDeg(target.x - knee.x, target.y - knee.y);
  // FK positive rotation turns a downward bone toward -x, opposite boneDirDeg.
  const hipDeg = chain.thighRestDeg - hip.deg - thighWorld;
  const thighJointDeg = hip.deg + hipDeg;
  const kneeDeg = chain.shinRestDeg - thighJointDeg - shinWorld;
  const reachedOffset = rotateOffset(chain.footLocal, thighJointDeg + kneeDeg);
  return {
    hipDeg,
    kneeDeg,
    reached: { x: knee.x + reachedOffset.x, y: knee.y + reachedOffset.y },
  };
}
