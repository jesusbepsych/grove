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
  const dist = Math.min(maxReach, Math.max(minReach, reach));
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
