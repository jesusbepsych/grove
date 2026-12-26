import { grovePublicUrl } from "./bot-characters.ts";
import barnabyRig from "./rigs/barnaby.rig.ts";
import brambleRig from "./rigs/bramble.rig.ts";
import flickRig from "./rigs/flick.rig.ts";
import mossRig from "./rigs/moss.rig.ts";

export const LAYERED_PILOT_IDS = ["bramble", "moss", "barnaby", "flick"] as const;
export type LayeredPilotId = (typeof LAYERED_PILOT_IDS)[number];

export type RigVec = { x: number; y: number };

export type LayeredPart = {
  id: string;
  file: string;
  parent: string;
  zOrder: number;
  width: number;
  height: number;
  pivot: RigVec;
  restOffset: RigVec;
  rotationRange: [number, number];
  role: string;
  side: "r" | "l" | "center";
  drawScale?: number;
};

export type LayeredRig = {
  character: LayeredPilotId;
  naturalFacing: "right";
  assembledSize: { width: number; height: number; recommendedInAppScale: number };
  secondaryChains: string[][];
  parts: LayeredPart[];
  flying: boolean;
};

type RawRig = {
  character: string;
  naturalFacing: "right";
  assembledSize: { width: number; height: number; recommendedInAppScale: number };
  secondaryChains: string[][];
  parts: LayeredPart[];
};

const RAW: Record<LayeredPilotId, RawRig> = {
  bramble: brambleRig as unknown as RawRig,
  moss: mossRig as unknown as RawRig,
  barnaby: barnabyRig as unknown as RawRig,
  flick: flickRig as unknown as RawRig,
};

export function isLayeredPilot(id: string): id is LayeredPilotId {
  return (LAYERED_PILOT_IDS as readonly string[]).includes(id);
}

function clonePart(part: LayeredPart): LayeredPart {
  return {
    ...part,
    pivot: { ...part.pivot },
    restOffset: { ...part.restOffset },
    rotationRange: [part.rotationRange[0], part.rotationRange[1]],
  };
}

/** Art caveats live in rig data so the drawings can stay as delivered. */
export function applyRigCaveats(id: LayeredPilotId, parts: LayeredPart[]): LayeredPart[] {
  const next = parts.map(clonePart);
  const byId = Object.fromEntries(next.map((part) => [part.id, part]));
  if (id === "barnaby") {
    const arm = byId.upper_arm_r;
    if (arm) {
      arm.rotationRange = [-18, 10];
      arm.restOffset.x += 7;
    }
  }
  if (id === "flick") {
    const arm = byId.upper_arm_r;
    if (arm) arm.rotationRange = [-12, 48];
    const forearm = byId.forearm_r;
    if (forearm) forearm.restOffset.y -= 4;
    for (const legId of ["upper_leg_l", "upper_leg_r"]) {
      const leg = byId[legId];
      if (leg) leg.restOffset.y -= 4;
    }
  }
  if (id === "moss") {
    const arm = byId.upper_arm_l;
    if (arm) arm.restOffset.x += 22;
    const head = byId.head;
    if (head) head.drawScale = 0.91;
  }
  return next;
}

export function layeredRigFor(id: LayeredPilotId): LayeredRig {
  const raw = RAW[id];
  return {
    character: id,
    naturalFacing: "right",
    assembledSize: raw.assembledSize,
    secondaryChains: raw.secondaryChains.map((chain) => [...chain]),
    parts: applyRigCaveats(id, raw.parts),
    flying: id === "moss",
  };
}

export function layeredPartSrc(id: LayeredPilotId, partId: string): string {
  return grovePublicUrl(`/rigs/${id}/${partId}.webp`);
}

export function clampPartAngle(part: LayeredPart, deg: number): number {
  return Math.min(part.rotationRange[1], Math.max(part.rotationRange[0], deg));
}
