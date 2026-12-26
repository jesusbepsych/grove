import { BOT_CHARACTER_IDS, type BotCharacterId } from "./bot-characters.ts";

export const BOT_RIG_VERSION = 1;
export const TINY_ICON_PX = 30;
export const STANDARD_MESH_MIN_PX = 72;
export const STATE_CROSSFADE_SEC = 0.3;
export const HEAD_FOLLOW_DELAY_SEC = 0.09;

export type BotPose = "idle" | "preparing" | "working" | "sleeping";

export type SecondaryMotionType =
  | "prop-swing"
  | "scarf-wave"
  | "wing-left"
  | "wing-right"
  | "tail-wave"
  | "ear-twitch"
  | "throat-puff";

export type EllipseRegion = {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
};

export type HeadRegion = EllipseRegion & {
  pivotX: number;
  pivotY: number;
};

export type EyeRegion = {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  angleDeg: number;
};

export type GlassesRing = {
  cx: number;
  cy: number;
  r: number;
  w: number;
};

export type SecondaryRegion = EllipseRegion & {
  name: string;
  type: SecondaryMotionType;
  pivotX: number;
  pivotY: number;
  dirX: number;
  dirY: number;
};

export type BotEyes = {
  left: EyeRegion;
  right: EyeRegion;
  lidColor: string;
  lashColor: string;
  preserveGlasses?: boolean;
  glassesRings?: readonly GlassesRing[];
};

export type BotRig = {
  src: `/bots/${BotCharacterId}.webp`;
  width: number;
  height: number;
  bbox: { minX: number; maxX: number; minY: number; maxY: number };
  groundY: number | null;
  feetPinY: number | null;
  hovering: boolean;
  torso: EllipseRegion;
  head: HeadRegion;
  eyes: BotEyes;
  secondary: readonly [SecondaryRegion, SecondaryRegion, SecondaryRegion];
};

export type BotRigMap = {
  version: number;
  coordinateSpace: string;
  characters: Record<BotCharacterId, BotRig>;
};

export const BOT_RIG_MAP: BotRigMap = {
  version: 1,
  coordinateSpace: "normalized UV, x/width and y/height of each sprite, origin top-left",
  characters: {
    bramble: {
      src: "/bots/bramble.webp",
      width: 490,
      height: 512,
      bbox: { minX: 0.024, maxX: 0.976, minY: 0.018, maxY: 0.977 },
      groundY: 0.975,
      feetPinY: 0.885,
      hovering: false,
      torso: { cx: 0.45, cy: 0.52, rx: 0.18, ry: 0.15 },
      head: { pivotX: 0.43, pivotY: 0.37, cx: 0.42, cy: 0.2, rx: 0.21, ry: 0.19 },
      eyes: {
        left: { cx: 0.374, cy: 0.22, rx: 0.029, ry: 0.024, angleDeg: 6 },
        right: { cx: 0.479, cy: 0.216, rx: 0.03, ry: 0.025, angleDeg: -4 },
        lidColor: "#23211e",
        lashColor: "#0b0708",
      },
      secondary: [
        { name: "lantern", type: "prop-swing", pivotX: 0.22, pivotY: 0.27, cx: 0.12, cy: 0.38, rx: 0.11, ry: 0.18, dirX: 0, dirY: 1 },
        { name: "scarf", type: "scarf-wave", pivotX: 0.45, pivotY: 0.33, cx: 0.62, cy: 0.32, rx: 0.2, ry: 0.08, dirX: 1, dirY: 0 },
        { name: "scroll", type: "prop-swing", pivotX: 0.66, pivotY: 0.44, cx: 0.76, cy: 0.52, rx: 0.13, ry: 0.15, dirX: 0.5, dirY: 0.8 },
      ],
    },
    snip: {
      src: "/bots/snip.webp",
      width: 512,
      height: 511,
      bbox: { minX: 0.023, maxX: 0.977, minY: 0.016, maxY: 0.977 },
      groundY: 0.975,
      feetPinY: 0.88,
      hovering: false,
      torso: { cx: 0.55, cy: 0.52, rx: 0.16, ry: 0.15 },
      head: { pivotX: 0.56, pivotY: 0.4, cx: 0.56, cy: 0.21, rx: 0.2, ry: 0.19 },
      eyes: {
        left: { cx: 0.526, cy: 0.244, rx: 0.024, ry: 0.023, angleDeg: 0 },
        right: { cx: 0.627, cy: 0.252, rx: 0.016, ry: 0.021, angleDeg: -12 },
        lidColor: "#101621",
        lashColor: "#05080d",
      },
      secondary: [
        { name: "leftWing", type: "wing-left", pivotX: 0.4, pivotY: 0.42, cx: 0.2, cy: 0.52, rx: 0.19, ry: 0.32, dirX: -1, dirY: 0.3 },
        { name: "shears", type: "prop-swing", pivotX: 0.78, pivotY: 0.42, cx: 0.88, cy: 0.28, rx: 0.11, ry: 0.17, dirX: 0.6, dirY: -0.8 },
        { name: "scarf", type: "scarf-wave", pivotX: 0.52, pivotY: 0.36, cx: 0.36, cy: 0.3, rx: 0.18, ry: 0.1, dirX: -1, dirY: -0.2 },
      ],
    },
    ember: {
      src: "/bots/ember.webp",
      width: 477,
      height: 512,
      bbox: { minX: 0.025, maxX: 0.975, minY: 0.018, maxY: 0.977 },
      groundY: 0.975,
      feetPinY: 0.885,
      hovering: false,
      torso: { cx: 0.47, cy: 0.5, rx: 0.16, ry: 0.15 },
      head: { pivotX: 0.47, pivotY: 0.36, cx: 0.48, cy: 0.2, rx: 0.2, ry: 0.18 },
      eyes: {
        left: { cx: 0.409, cy: 0.225, rx: 0.025, ry: 0.023, angleDeg: -8 },
        right: { cx: 0.527, cy: 0.224, rx: 0.026, ry: 0.023, angleDeg: 8 },
        lidColor: "#a04b18",
        lashColor: "#3a1606",
      },
      secondary: [
        { name: "flameTail", type: "tail-wave", pivotX: 0.3, pivotY: 0.66, cx: 0.15, cy: 0.58, rx: 0.14, ry: 0.17, dirX: -1, dirY: -0.3 },
        { name: "clapperboard", type: "prop-swing", pivotX: 0.7, pivotY: 0.42, cx: 0.83, cy: 0.4, rx: 0.15, ry: 0.14, dirX: 1, dirY: 0 },
        { name: "ears", type: "ear-twitch", pivotX: 0.47, pivotY: 0.12, cx: 0.47, cy: 0.07, rx: 0.18, ry: 0.07, dirX: 0, dirY: -1 },
      ],
    },
    ledger: {
      src: "/bots/ledger.webp",
      width: 509,
      height: 512,
      bbox: { minX: 0.018, maxX: 0.976, minY: 0.023, maxY: 0.977 },
      groundY: 0.973,
      feetPinY: 0.87,
      hovering: false,
      torso: { cx: 0.58, cy: 0.52, rx: 0.17, ry: 0.16 },
      head: { pivotX: 0.58, pivotY: 0.37, cx: 0.58, cy: 0.19, rx: 0.19, ry: 0.18 },
      eyes: {
        left: { cx: 0.435, cy: 0.198, rx: 0.022, ry: 0.024, angleDeg: 0 },
        right: { cx: 0.566, cy: 0.186, rx: 0.023, ry: 0.026, angleDeg: 0 },
        lidColor: "#fbefdd",
        lashColor: "#3b2a1c",
        preserveGlasses: true,
        glassesRings: [
          { cx: 0.436, cy: 0.2375, r: 0.0295, w: 0.003 },
          { cx: 0.5425, cy: 0.2305, r: 0.0295, w: 0.003 },
        ],
      },
      secondary: [
        { name: "pointer", type: "prop-swing", pivotX: 0.33, pivotY: 0.31, cx: 0.17, cy: 0.21, rx: 0.17, ry: 0.11, dirX: -1, dirY: -0.6 },
        { name: "book", type: "prop-swing", pivotX: 0.84, pivotY: 0.46, cx: 0.89, cy: 0.46, rx: 0.09, ry: 0.14, dirX: 1, dirY: 0 },
        { name: "wing", type: "wing-left", pivotX: 0.4, pivotY: 0.45, cx: 0.32, cy: 0.55, rx: 0.12, ry: 0.16, dirX: -0.6, dirY: 0.8 },
      ],
    },
    pippin: {
      src: "/bots/pippin.webp",
      width: 494,
      height: 512,
      bbox: { minX: 0.024, maxX: 0.976, minY: 0.023, maxY: 0.977 },
      groundY: 0.975,
      feetPinY: 0.86,
      hovering: false,
      torso: { cx: 0.45, cy: 0.5, rx: 0.17, ry: 0.14 },
      head: { pivotX: 0.43, pivotY: 0.38, cx: 0.42, cy: 0.21, rx: 0.2, ry: 0.18 },
      eyes: {
        left: { cx: 0.369, cy: 0.216, rx: 0.031, ry: 0.037, angleDeg: 0 },
        right: { cx: 0.517, cy: 0.225, rx: 0.034, ry: 0.034, angleDeg: 0 },
        lidColor: "#7a8c2e",
        lashColor: "#2c330a",
      },
      secondary: [
        { name: "loupe", type: "prop-swing", pivotX: 0.24, pivotY: 0.4, cx: 0.2, cy: 0.31, rx: 0.1, ry: 0.11, dirX: -0.3, dirY: -1 },
        { name: "clipboard", type: "prop-swing", pivotX: 0.76, pivotY: 0.45, cx: 0.83, cy: 0.45, rx: 0.11, ry: 0.14, dirX: 1, dirY: 0.2 },
        { name: "throat", type: "throat-puff", pivotX: 0.43, pivotY: 0.4, cx: 0.43, cy: 0.43, rx: 0.09, ry: 0.07, dirX: 0, dirY: 1 },
      ],
    },
    moss: {
      src: "/bots/moss.webp",
      width: 490,
      height: 512,
      bbox: { minX: 0.024, maxX: 0.976, minY: 0.01, maxY: 0.977 },
      groundY: null,
      feetPinY: null,
      hovering: true,
      torso: { cx: 0.5, cy: 0.46, rx: 0.15, ry: 0.14 },
      head: { pivotX: 0.5, pivotY: 0.35, cx: 0.5, cy: 0.19, rx: 0.17, ry: 0.18 },
      eyes: {
        left: { cx: 0.381, cy: 0.23, rx: 0.016, ry: 0.019, angleDeg: 0 },
        right: { cx: 0.481, cy: 0.227, rx: 0.02, ry: 0.019, angleDeg: 0 },
        lidColor: "#5e8476",
        lashColor: "#1a2827",
      },
      secondary: [
        { name: "leftWing", type: "wing-left", pivotX: 0.36, pivotY: 0.42, cx: 0.19, cy: 0.66, rx: 0.18, ry: 0.3, dirX: -0.7, dirY: 0.7 },
        { name: "rightWing", type: "wing-right", pivotX: 0.64, pivotY: 0.42, cx: 0.82, cy: 0.58, rx: 0.17, ry: 0.24, dirX: 0.8, dirY: 0.6 },
        { name: "spyglass", type: "prop-swing", pivotX: 0.3, pivotY: 0.27, cx: 0.17, cy: 0.24, rx: 0.15, ry: 0.07, dirX: -1, dirY: -0.1 },
      ],
    },
    tallow: {
      src: "/bots/tallow.webp",
      width: 512,
      height: 502,
      bbox: { minX: 0.014, maxX: 0.994, minY: 0.024, maxY: 0.976 },
      groundY: 0.974,
      feetPinY: 0.87,
      hovering: false,
      torso: { cx: 0.55, cy: 0.52, rx: 0.18, ry: 0.16 },
      head: { pivotX: 0.55, pivotY: 0.4, cx: 0.55, cy: 0.24, rx: 0.18, ry: 0.17 },
      eyes: {
        left: { cx: 0.41, cy: 0.24, rx: 0.007, ry: 0.015, angleDeg: 0 },
        right: { cx: 0.514, cy: 0.231, rx: 0.017, ry: 0.021, angleDeg: 0 },
        lidColor: "#8a8448",
        lashColor: "#343a26",
      },
      secondary: [
        { name: "bell", type: "prop-swing", pivotX: 0.18, pivotY: 0.2, cx: 0.13, cy: 0.38, rx: 0.13, ry: 0.19, dirX: 0, dirY: 1 },
        { name: "scarf", type: "scarf-wave", pivotX: 0.68, pivotY: 0.34, cx: 0.84, cy: 0.32, rx: 0.16, ry: 0.08, dirX: 1, dirY: -0.1 },
        { name: "shellGears", type: "prop-swing", pivotX: 0.52, pivotY: 0.22, cx: 0.52, cy: 0.13, rx: 0.2, ry: 0.11, dirX: 0, dirY: -1 },
      ],
    },
    riffle: {
      src: "/bots/riffle.webp",
      width: 433,
      height: 512,
      bbox: { minX: 0.007, maxX: 0.991, minY: 0.006, maxY: 0.992 },
      groundY: 0.99,
      feetPinY: 0.88,
      hovering: false,
      torso: { cx: 0.46, cy: 0.5, rx: 0.17, ry: 0.15 },
      head: { pivotX: 0.46, pivotY: 0.34, cx: 0.46, cy: 0.2, rx: 0.22, ry: 0.2 },
      eyes: {
        left: { cx: 0.403, cy: 0.23, rx: 0.028, ry: 0.022, angleDeg: -8 },
        right: { cx: 0.516, cy: 0.252, rx: 0.026, ry: 0.022, angleDeg: 6 },
        lidColor: "#c4a07a",
        lashColor: "#1a100c",
      },
      secondary: [
        { name: "watch", type: "prop-swing", pivotX: 0.22, pivotY: 0.28, cx: 0.15, cy: 0.37, rx: 0.13, ry: 0.16, dirX: -0.2, dirY: 1 },
        { name: "cards", type: "prop-swing", pivotX: 0.7, pivotY: 0.4, cx: 0.79, cy: 0.38, rx: 0.14, ry: 0.16, dirX: 1, dirY: 0.15 },
        { name: "ears", type: "ear-twitch", pivotX: 0.48, pivotY: 0.16, cx: 0.5, cy: 0.08, rx: 0.2, ry: 0.1, dirX: 0, dirY: -1 },
      ],
    },
  },
};

export const BOT_RIGS: Record<BotCharacterId, BotRig> = BOT_RIG_MAP.characters;

export type MeshGrid = {
  cols: number;
  rows: number;
  vertexCount: number;
  uvs: Float32Array;
  indices: Uint16Array;
};

export type RigWeights = {
  torso: Float32Array;
  head: Float32Array;
  secondary: [Float32Array, Float32Array, Float32Array];
  pin: Float32Array;
};

export type PointWeight = {
  torso: number;
  head: number;
  secondary: [number, number, number];
  pin: number;
};

export type SpringState = {
  value: number;
  velocity: number;
};

export type PoseParams = {
  breathPeriod: number;
  breathAmp: number;
  swayAmp: number;
  swayPeriod: number;
  secondaryAmp: number;
  hopAmp: number;
  squash: number;
};

export type DeformParams = {
  time: number;
  breath: number;
  sway: number;
  headAngle: number;
  lookX: number;
  lookY: number;
  squashY: number;
  hop: number;
  secondary: [number, number, number];
  wingPhase: number;
  pinScale?: number;
};

export type BotTapSample = {
  squashY: number;
  hop: number;
  headAngle: number;
  lookX: number;
  lookY: number;
  secondary: [number, number, number];
  wingBoost: number;
  blink: number;
  pinScale: number;
};

export type BotTapReaction = {
  id: string;
  label: string;
  durationSec: number;
  sample: (t: number) => BotTapSample;
};

export type ContainFrame = {
  drawX: number;
  drawY: number;
  drawW: number;
  drawH: number;
};

const POSE_PARAMS: Record<BotPose, PoseParams> = {
  idle: { breathPeriod: 3.2, breathAmp: 1, swayAmp: 0.042, swayPeriod: 4.6, secondaryAmp: 1, hopAmp: 0, squash: 1 },
  preparing: { breathPeriod: 2.6, breathAmp: 1.12, swayAmp: 0.05, swayPeriod: 3.4, secondaryAmp: 1.18, hopAmp: 0.004, squash: 1 },
  working: { breathPeriod: 2.2, breathAmp: 1.28, swayAmp: 0.058, swayPeriod: 2.8, secondaryAmp: 1.45, hopAmp: 0.006, squash: 1 },
  sleeping: { breathPeriod: 4.5, breathAmp: 0.72, swayAmp: 0.018, swayPeriod: 6.4, secondaryAmp: 0.42, hopAmp: 0, squash: 1 },
};

export function isBotCharacterId(value: string): value is BotCharacterId {
  return (BOT_CHARACTER_IDS as readonly string[]).includes(value);
}

export function getBotRig(id: string): BotRig {
  if (isBotCharacterId(id)) return BOT_RIGS[id];
  return BOT_RIGS.bramble;
}

export function clamp01(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function mixPoseParams(from: PoseParams, to: PoseParams, t: number): PoseParams {
  const u = clamp01(t);
  return {
    breathPeriod: lerp(from.breathPeriod, to.breathPeriod, u),
    breathAmp: lerp(from.breathAmp, to.breathAmp, u),
    swayAmp: lerp(from.swayAmp, to.swayAmp, u),
    swayPeriod: lerp(from.swayPeriod, to.swayPeriod, u),
    secondaryAmp: lerp(from.secondaryAmp, to.secondaryAmp, u),
    hopAmp: lerp(from.hopAmp, to.hopAmp, u),
    squash: lerp(from.squash, to.squash, u),
  };
}

export function poseParamsFor(pose: BotPose): PoseParams {
  return POSE_PARAMS[pose];
}

export function gridSizeForRenderedPx(size: number): 14 | 20 {
  return size >= STANDARD_MESH_MIN_PX ? 20 : 14;
}

export function ellipseWeight(u: number, v: number, region: EllipseRegion): number {
  const dx = (u - region.cx) / Math.max(region.rx, 1e-6);
  const dy = (v - region.cy) / Math.max(region.ry, 1e-6);
  const d = dx * dx + dy * dy;
  if (d >= 1) return 0;
  const t = 1 - d;
  return t * t * (3 - 2 * t);
}

export function feetPinWeight(rig: BotRig, v: number): number {
  if (rig.hovering || rig.feetPinY == null) return 0;
  return smoothstep(rig.feetPinY - 0.055, rig.feetPinY, v);
}

export function samplePointWeights(rig: BotRig, u: number, v: number): PointWeight {
  const pin = feetPinWeight(rig, v);
  const head = ellipseWeight(u, v, rig.head) * (1 - pin);
  const torso = ellipseWeight(u, v, rig.torso) * (1 - pin);
  const secondary: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < 3; i += 1) {
    const region = rig.secondary[i]!;
    const raw = ellipseWeight(u, v, region);
    secondary[i] = clamp01(raw * (1 - head) * (1 - pin));
  }
  return {
    torso: clamp01(torso),
    head: clamp01(head),
    secondary,
    pin: clamp01(pin),
  };
}

export function buildMesh(grid: number): MeshGrid {
  const cols = grid;
  const rows = grid;
  const vertsX = cols + 1;
  const vertsY = rows + 1;
  const vertexCount = vertsX * vertsY;
  const uvs = new Float32Array(vertexCount * 2);
  let cursor = 0;
  for (let y = 0; y < vertsY; y += 1) {
    const v = y / rows;
    for (let x = 0; x < vertsX; x += 1) {
      uvs[cursor] = x / cols;
      uvs[cursor + 1] = v;
      cursor += 2;
    }
  }
  const indices = new Uint16Array(cols * rows * 6);
  let i = 0;
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const a = y * vertsX + x;
      const b = a + 1;
      const c = a + vertsX;
      const d = c + 1;
      indices[i] = a;
      indices[i + 1] = c;
      indices[i + 2] = b;
      indices[i + 3] = b;
      indices[i + 4] = c;
      indices[i + 5] = d;
      i += 6;
    }
  }
  return { cols, rows, vertexCount, uvs, indices };
}

export function precomputeWeights(rig: BotRig, uvs: Float32Array): RigWeights {
  const count = uvs.length / 2;
  const torso = new Float32Array(count);
  const head = new Float32Array(count);
  const secondary: [Float32Array, Float32Array, Float32Array] = [
    new Float32Array(count),
    new Float32Array(count),
    new Float32Array(count),
  ];
  const pin = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    const sampled = samplePointWeights(rig, uvs[i * 2]!, uvs[i * 2 + 1]!);
    torso[i] = sampled.torso;
    head[i] = sampled.head;
    secondary[0][i] = sampled.secondary[0];
    secondary[1][i] = sampled.secondary[1];
    secondary[2][i] = sampled.secondary[2];
    pin[i] = sampled.pin;
  }
  return { torso, head, secondary, pin };
}

export function rotateAroundPivot(
  u: number,
  v: number,
  pivotX: number,
  pivotY: number,
  angle: number,
  width: number,
  height: number,
): { u: number; v: number } {
  const px = (u - pivotX) * width;
  const py = (v - pivotY) * height;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    u: pivotX + (px * cos - py * sin) / width,
    v: pivotY + (px * sin + py * cos) / height,
  };
}

export function criticallyDampedSpring(
  state: SpringState,
  target: number,
  dt: number,
  omega = 18,
): SpringState {
  const exp = Math.exp(-omega * dt);
  const delta = state.value - target;
  const temp = (state.velocity + omega * delta) * dt;
  state.velocity = (state.velocity - omega * temp) * exp;
  state.value = target + (delta + temp) * exp;
  return state;
}

export function stepSpring(
  state: SpringState,
  target: number,
  dt: number,
  stiffness: number,
  damping: number,
): SpringState {
  const accel = (target - state.value) * stiffness - state.velocity * damping;
  state.velocity += accel * dt;
  state.value += state.velocity * dt;
  return state;
}

export function followDelay(current: number, target: number, dt: number, delaySec = HEAD_FOLLOW_DELAY_SEC): number {
  const tau = Math.max(0.016, delaySec);
  return current + (target - current) * (1 - Math.exp(-dt / tau));
}

function swayPivotY(rig: BotRig): number {
  return rig.feetPinY ?? rig.groundY ?? 0.92;
}

function applySway(
  u: number,
  v: number,
  rig: BotRig,
  angle: number,
): { u: number; v: number } {
  return rotateAroundPivot(u, v, rig.torso.cx, swayPivotY(rig), angle, rig.width, rig.height);
}

function secondaryOffset(
  rig: BotRig,
  region: SecondaryRegion,
  u: number,
  v: number,
  amount: number,
  wingPhase: number,
): { du: number; dv: number } {
  const dirLen = Math.hypot(region.dirX, region.dirY) || 1;
  const dirX = region.dirX / dirLen;
  const dirY = region.dirY / dirLen;
  const along = (u - region.pivotX) * dirX + (v - region.pivotY) * dirY;
  if (region.type === "scarf-wave" || region.type === "tail-wave") {
    const wave = Math.sin(along * 14 - amount * 2.4);
    const travel = amount * 0.028 * (0.45 + 0.55 * wave);
    return { du: dirX * travel + -dirY * wave * amount * 0.018, dv: dirY * travel + dirX * wave * amount * 0.016 };
  }
  if (region.type === "wing-left" || region.type === "wing-right") {
    const asymmetric = region.type === "wing-right" ? 0.82 : 1.08;
    const flap = Math.sin(wingPhase) * amount * 0.16 * asymmetric;
    const rotated = rotateAroundPivot(u, v, region.pivotX, region.pivotY, flap, rig.width, rig.height);
    const downstroke = Math.max(0, -Math.cos(wingPhase));
    const lift = rig.hovering ? downstroke * amount * 0.012 : 0;
    return { du: rotated.u - u, dv: rotated.v - v - lift };
  }
  if (region.type === "ear-twitch") {
    const twitch = Math.sin(amount * 3.1) * 0.08 * amount;
    const rotated = rotateAroundPivot(u, v, region.pivotX, region.pivotY, twitch, rig.width, rig.height);
    return { du: rotated.u - u, dv: rotated.v - v };
  }
  if (region.type === "throat-puff") {
    const puff = (0.5 + 0.5 * Math.sin(amount * 2.2)) * amount;
    return {
      du: (u - region.cx) * puff * 0.08,
      dv: (v - region.cy) * puff * 0.05 + puff * 0.006,
    };
  }
  const swing = Math.sin(amount * 1.7) * amount * 0.13;
  const rotated = rotateAroundPivot(u, v, region.pivotX, region.pivotY, swing, rig.width, rig.height);
  return { du: rotated.u - u + dirX * amount * 0.004, dv: rotated.v - v + dirY * amount * 0.004 };
}

export function deformPoint(
  rig: BotRig,
  u: number,
  v: number,
  weights: PointWeight,
  params: DeformParams,
): { u: number; v: number } {
  const pin = weights.pin * clamp01(params.pinScale ?? 1);
  if (pin >= 0.999) return { u, v };

  let x = u;
  let y = v;
  const torsoW = weights.torso;
  const headW = weights.head;
  const bodyW = Math.max(torsoW, 1 - pin);

  x += (x - rig.torso.cx) * params.breath * 0.05 * torsoW;
  y -= params.breath * 0.022 * torsoW;

  const swayed = applySway(x, y, rig, params.sway * (0.35 + 0.65 * bodyW));
  x = swayed.u;
  y = swayed.v;

  const pinY = swayPivotY(rig);
  const squash = params.squashY;
  y = pinY + (y - pinY) * squash;
  x = rig.torso.cx + (x - rig.torso.cx) / Math.max(0.86, squash);

  if (!rig.hovering) {
    y -= params.hop * (1 - pin);
  } else {
    y -= params.hop;
  }

  if (headW > 0.001) {
    const rotated = rotateAroundPivot(x, y, rig.head.pivotX, rig.head.pivotY, params.headAngle * headW, rig.width, rig.height);
    x = lerp(x, rotated.u, headW);
    y = lerp(y, rotated.v, headW);
    x += params.lookX * headW;
    y += params.lookY * headW;
  } else {
    x += params.lookX * torsoW * 0.4;
    y += params.lookY * torsoW * 0.25;
  }

  for (let i = 0; i < 3; i += 1) {
    const w = weights.secondary[i]!;
    if (w <= 0.001) continue;
    const offset = secondaryOffset(rig, rig.secondary[i]!, u, v, params.secondary[i]!, params.wingPhase);
    x += offset.du * w;
    y += offset.dv * w;
  }

  if (pin > 0) {
    x = lerp(x, u, pin);
    y = lerp(y, v, pin);
  }
  return { u: x, v: y };
}

export function deformVertices(
  rig: BotRig,
  rest: Float32Array,
  weights: RigWeights,
  params: DeformParams,
  out: Float32Array,
): void {
  const count = rest.length / 2;
  for (let i = 0; i < count; i += 1) {
    const u = rest[i * 2]!;
    const v = rest[i * 2 + 1]!;
    const deformed = deformPoint(
      rig,
      u,
      v,
      {
        torso: weights.torso[i]!,
        head: weights.head[i]!,
        secondary: [weights.secondary[0][i]!, weights.secondary[1][i]!, weights.secondary[2][i]!],
        pin: weights.pin[i]!,
      },
      params,
    );
    out[i * 2] = deformed.u;
    out[i * 2 + 1] = deformed.v;
  }
}

export function poseDeformParams(pose: BotPose, time: number, hovering = false): DeformParams {
  const poseParams = poseParamsFor(pose);
  const breath = Math.sin((time / poseParams.breathPeriod) * Math.PI * 2) * poseParams.breathAmp;
  const sway = Math.sin((time / poseParams.swayPeriod) * Math.PI * 2) * poseParams.swayAmp;
  const wingPhase = time * (hovering ? 7.4 : pose === "working" ? 5.2 : 3.4);
  const hop = hovering
    ? 0.018 + Math.sin(time * 2.1) * 0.01 + Math.max(0, -Math.cos(wingPhase)) * 0.012
    : poseParams.hopAmp * Math.max(0, Math.sin(time * 3.2));
  return {
    time,
    breath,
    sway,
    headAngle: sway * 0.55 + Math.sin(time * 0.7) * 0.012,
    lookX: 0,
    lookY: 0,
    squashY: poseParams.squash,
    hop,
    secondary: [
      poseParams.secondaryAmp * (0.7 + 0.3 * Math.sin(time * 1.3)),
      poseParams.secondaryAmp * (0.65 + 0.35 * Math.sin(time * 1.7 + 0.8)),
      poseParams.secondaryAmp * (0.6 + 0.4 * Math.sin(time * 2.1 + 1.4)),
    ],
    wingPhase,
    pinScale: 1,
  };
}

export function containFrame(
  canvasW: number,
  canvasH: number,
  imageW: number,
  imageH: number,
  pad = 0.022,
): ContainFrame {
  const innerW = canvasW * (1 - pad * 2);
  const innerH = canvasH * (1 - pad * 2);
  const scale = Math.min(innerW / imageW, innerH / imageH);
  const drawW = imageW * scale;
  const drawH = imageH * scale;
  return {
    drawX: (canvasW - drawW) / 2,
    drawY: canvasH - drawH - canvasH * pad,
    drawW,
    drawH,
  };
}

export function uvToCanvas(u: number, v: number, frame: ContainFrame): { x: number; y: number } {
  return {
    x: frame.drawX + u * frame.drawW,
    y: frame.drawY + v * frame.drawH,
  };
}

export function mapDeformedToPixels(
  deformed: Float32Array,
  frame: ContainFrame,
  out: Float32Array,
): void {
  const count = deformed.length / 2;
  for (let i = 0; i < count; i += 1) {
    out[i * 2] = frame.drawX + deformed[i * 2]! * frame.drawW;
    out[i * 2 + 1] = frame.drawY + deformed[i * 2 + 1]! * frame.drawH;
  }
}

export function nextBlinkDelay(random = Math.random): number {
  return 2.5 + random() * 3.5;
}

export function workingSquint(time: number): number {
  return 0.35 + 0.13 * (0.5 + 0.5 * Math.sin(time * 1.7));
}

function tapPulse(t: number, start: number, peak: number, end: number): number {
  if (t <= start || t >= end) return 0;
  if (t < peak) return smoothstep(start, peak, t);
  return 1 - smoothstep(peak, end, t);
}

function restTapSample(): BotTapSample {
  return {
    squashY: 1,
    hop: 0,
    headAngle: 0,
    lookX: 0,
    lookY: 0,
    secondary: [0, 0, 0],
    wingBoost: 0,
    blink: 0,
    pinScale: 1,
  };
}

function mixTap(base: BotTapSample, extra: Partial<BotTapSample>): BotTapSample {
  return {
    squashY: extra.squashY ?? base.squashY,
    hop: extra.hop ?? base.hop,
    headAngle: extra.headAngle ?? base.headAngle,
    lookX: extra.lookX ?? base.lookX,
    lookY: extra.lookY ?? base.lookY,
    secondary: extra.secondary ?? base.secondary,
    wingBoost: extra.wingBoost ?? base.wingBoost,
    blink: extra.blink ?? base.blink,
    pinScale: extra.pinScale ?? base.pinScale,
  };
}

function reaction(
  id: string,
  label: string,
  durationSec: number,
  sample: (t: number) => BotTapSample,
): BotTapReaction {
  return { id, label, durationSec, sample };
}

export const BOT_TAP_REACTIONS: Record<BotCharacterId, readonly [BotTapReaction, BotTapReaction]> = {
  bramble: [
    reaction("lantern-salute", "Lantern Salute", 0.92, (t) => {
      const brace = tapPulse(t, 0, 0.12, 0.28);
      const swing = tapPulse(t, 0.16, 0.42, 0.86);
      const whip = tapPulse(t, 0.22, 0.5, 0.9);
      return mixTap(restTapSample(), {
        squashY: 1 - brace * 0.08 + swing * 0.03,
        hop: swing * 0.01,
        headAngle: -0.04 * brace + 0.05 * swing,
        secondary: [1.8 * swing, 1.55 * whip, 0.4 * swing],
        blink: tapPulse(t, 0.08, 0.16, 0.26),
        pinScale: 0.72,
      });
    }),
    reaction("trail-stomp", "Trail-Stomp Ready", 0.84, (t) => {
      const plant = tapPulse(t, 0, 0.18, 0.36);
      const puff = tapPulse(t, 0.2, 0.42, 0.78);
      const nod = tapPulse(t, 0.38, 0.56, 0.82);
      return mixTap(restTapSample(), {
        squashY: 1 - plant * 0.1 + puff * 0.05,
        hop: plant * 0.006,
        headAngle: 0.07 * nod,
        lookY: 0.006 * nod,
        secondary: [0.7 * puff, 1.1 * puff, 0.35 * plant],
        blink: tapPulse(t, 0.5, 0.58, 0.7),
        pinScale: 0.55,
      });
    }),
  ],
  snip: [
    reaction("twin-shear", "Twin-Shear Snip Flourish", 0.78, (t) => {
      const step = tapPulse(t, 0, 0.14, 0.3);
      const snipA = tapPulse(t, 0.18, 0.28, 0.4);
      const snipB = tapPulse(t, 0.4, 0.5, 0.64);
      const flare = tapPulse(t, 0.16, 0.36, 0.74);
      return mixTap(restTapSample(), {
        squashY: 1 - step * 0.06,
        hop: flare * 0.016,
        headAngle: 0.08 * step - 0.05 * snipB,
        lookX: 0.008 * step,
        secondary: [1.4 * flare, 2.1 * (snipA + snipB), 1.2 * flare],
        wingBoost: 1.6 * flare,
        blink: tapPulse(t, 0.46, 0.54, 0.64),
        pinScale: 0.4,
      });
    }),
    reaction("magpie-dart", "Magpie Dart-Hop", 0.7, (t) => {
      const hop = tapPulse(t, 0.08, 0.32, 0.62);
      const cock = tapPulse(t, 0.34, 0.5, 0.7);
      return mixTap(restTapSample(), {
        squashY: 1 - tapPulse(t, 0, 0.1, 0.22) * 0.09 + hop * 0.04,
        hop: hop * 0.034,
        headAngle: 0.12 * cock,
        lookX: 0.01 * cock,
        secondary: [1.1 * hop, 0.6 * hop, 0.9 * cock],
        wingBoost: 1.2 * hop,
        blink: tapPulse(t, 0.12, 0.2, 0.3),
        pinScale: 0.28,
      });
    }),
  ],
  ember: [
    reaction("action-clap", "Director Action Clap", 0.9, (t) => {
      const crouch = tapPulse(t, 0, 0.16, 0.32);
      const clap = tapPulse(t, 0.22, 0.36, 0.52);
      const flare = tapPulse(t, 0.28, 0.5, 0.88);
      const perk = tapPulse(t, 0.3, 0.46, 0.7);
      return mixTap(restTapSample(), {
        squashY: 1 - crouch * 0.11 + clap * 0.04,
        hop: clap * 0.012,
        headAngle: -0.05 * crouch + 0.04 * perk,
        secondary: [1.9 * flare, 2.2 * clap, 1.5 * perk],
        blink: tapPulse(t, 0.18, 0.26, 0.36),
        pinScale: 0.5,
      });
    }),
    reaction("pounce-feint", "Fox Pounce-Feint", 0.8, (t) => {
      const load = tapPulse(t, 0, 0.14, 0.28);
      const lunge = tapPulse(t, 0.2, 0.4, 0.7);
      const whip = tapPulse(t, 0.3, 0.52, 0.8);
      return mixTap(restTapSample(), {
        squashY: 1 - load * 0.1 + lunge * 0.03,
        hop: lunge * 0.026,
        headAngle: 0.06 * lunge,
        lookX: 0.012 * lunge,
        lookY: -0.006 * lunge,
        secondary: [2.0 * whip, 0.8 * lunge, 1.1 * lunge],
        blink: tapPulse(t, 0.08, 0.16, 0.26),
        pinScale: 0.32,
      });
    }),
  ],
  ledger: [
    reaction("owl-swivel", "Owl Swivel & Pointer Tap", 0.96, (t) => {
      const swivel = tapPulse(t, 0.06, 0.34, 0.7);
      const tap = tapPulse(t, 0.28, 0.46, 0.68);
      return mixTap(restTapSample(), {
        squashY: 1 + tapPulse(t, 0.1, 0.24, 0.4) * 0.03,
        hop: 0.004 * tap,
        headAngle: 0.16 * swivel,
        lookX: 0.012 * swivel,
        secondary: [1.8 * tap, 0.4 * swivel, 0.7 * swivel],
        wingBoost: 0.6 * swivel,
        blink: tapPulse(t, 0.62, 0.72, 0.86),
        pinScale: 0.8,
      });
    }),
    reaction("ledger-check", "Ledger Check", 1.02, (t) => {
      const puff = tapPulse(t, 0.04, 0.22, 0.48);
      const lift = tapPulse(t, 0.18, 0.4, 0.74);
      const slowBlink = tapPulse(t, 0.5, 0.68, 0.96);
      return mixTap(restTapSample(), {
        squashY: 1 + puff * 0.045,
        hop: lift * 0.008,
        headAngle: -0.03 * puff,
        lookY: 0.008 * lift,
        secondary: [0.5 * puff, 1.7 * lift, 0.45 * puff],
        blink: slowBlink,
        pinScale: 0.86,
      });
    }),
  ],
  pippin: [
    reaction("spring-leap", "Big Frog Spring-Leap", 0.88, (t) => {
      const crouch = tapPulse(t, 0, 0.16, 0.3);
      const leap = tapPulse(t, 0.22, 0.46, 0.72);
      const land = tapPulse(t, 0.62, 0.74, 0.88);
      const puff = tapPulse(t, 0.66, 0.78, 0.88);
      return mixTap(restTapSample(), {
        squashY: 1 - crouch * 0.14 + leap * 0.06 - land * 0.1,
        hop: leap * 0.055,
        headAngle: -0.04 * crouch + 0.03 * leap,
        secondary: [0.8 * leap, 0.5 * leap, 1.8 * puff],
        blink: tapPulse(t, 0.7, 0.78, 0.88),
        pinScale: 0.18,
      });
    }),
    reaction("loupe-inspect", "Loupe Inspection", 0.9, (t) => {
      const lean = tapPulse(t, 0.04, 0.24, 0.5);
      const sweep = tapPulse(t, 0.2, 0.48, 0.86);
      return mixTap(restTapSample(), {
        squashY: 1 - lean * 0.04,
        hop: 0.006 * lean,
        headAngle: 0.08 * lean,
        lookX: 0.014 * Math.sin(sweep * Math.PI),
        lookY: 0.01 * lean,
        secondary: [2.0 * sweep, 0.7 * lean, 0.9 * lean],
        blink: tapPulse(t, 0.1, 0.18, 0.28),
        pinScale: 0.7,
      });
    }),
  ],
  moss: [
    reaction("wing-burst", "Luna Wing-Burst Swoop", 0.86, (t) => {
      const burst = tapPulse(t, 0.04, 0.28, 0.62);
      const loop = tapPulse(t, 0.18, 0.42, 0.8);
      return mixTap(restTapSample(), {
        squashY: 1 + burst * 0.03,
        hop: loop * 0.04,
        headAngle: -0.06 * burst,
        secondary: [2.1 * burst, 2.0 * burst, 0.8 * loop],
        wingBoost: 2.4 * burst,
        blink: tapPulse(t, 0.12, 0.2, 0.3),
        pinScale: 1,
      });
    }),
    reaction("spyglass-sweep", "Spyglass Sweep", 0.94, (t) => {
      const hover = tapPulse(t, 0.02, 0.2, 0.9);
      const scan = tapPulse(t, 0.16, 0.5, 0.88);
      return mixTap(restTapSample(), {
        squashY: 1,
        hop: hover * 0.018,
        headAngle: 0.1 * Math.sin(scan * Math.PI),
        lookX: 0.016 * Math.sin(scan * Math.PI * 1.2),
        secondary: [1.1 * hover, 1.05 * hover, 2.0 * scan],
        wingBoost: 1.3 * hover,
        blink: tapPulse(t, 0.08, 0.16, 0.26),
        pinScale: 1,
      });
    }),
  ],
  tallow: [
    reaction("bell-stomp", "Guardian Bell-Ring Stomp", 0.92, (t) => {
      const stomp = tapPulse(t, 0, 0.2, 0.4);
      const ring = tapPulse(t, 0.18, 0.42, 0.86);
      const gears = tapPulse(t, 0.22, 0.4, 0.7);
      return mixTap(restTapSample(), {
        squashY: 1 - stomp * 0.12 + ring * 0.02,
        hop: stomp * 0.01,
        headAngle: 0.03 * stomp,
        secondary: [2.2 * ring, 0.8 * ring, 1.6 * gears],
        blink: tapPulse(t, 0.16, 0.24, 0.34),
        pinScale: 0.45,
      });
    }),
    reaction("shell-brace", "Shell Brace & Warm Nod", 0.98, (t) => {
      const tuck = tapPulse(t, 0, 0.18, 0.4);
      const pop = tapPulse(t, 0.32, 0.5, 0.74);
      const nod = tapPulse(t, 0.52, 0.68, 0.92);
      return mixTap(restTapSample(), {
        squashY: 1 - tuck * 0.13 + pop * 0.05,
        hop: pop * 0.01,
        headAngle: 0.06 * nod,
        secondary: [0.9 * pop, 0.7 * nod, 1.2 * tuck],
        blink: tapPulse(t, 0.7, 0.8, 0.94),
        pinScale: 0.6,
      });
    }),
  ],
  riffle: [
    reaction("card-shuffle", "Card-Shuffle Flourish", 0.86, (t) => {
      const crouch = tapPulse(t, 0, 0.12, 0.26);
      const riffle = tapPulse(t, 0.16, 0.34, 0.58);
      const fan = tapPulse(t, 0.4, 0.58, 0.82);
      return mixTap(restTapSample(), {
        squashY: 1 - crouch * 0.08 + riffle * 0.04,
        hop: riffle * 0.022,
        headAngle: 0.05 * riffle - 0.04 * fan,
        lookX: 0.01 * fan,
        secondary: [0.5 * crouch, 2.2 * (riffle + fan * 0.6), 1.4 * fan],
        blink: tapPulse(t, 0.5, 0.58, 0.68),
        pinScale: 0.3,
      });
    }),
    reaction("watch-check", "Pocket-Watch Check", 0.94, (t) => {
      const lift = tapPulse(t, 0.04, 0.22, 0.46);
      const glance = tapPulse(t, 0.28, 0.48, 0.74);
      const nod = tapPulse(t, 0.62, 0.76, 0.92);
      return mixTap(restTapSample(), {
        squashY: 1 - lift * 0.03,
        hop: lift * 0.008,
        headAngle: -0.08 * glance + 0.05 * nod,
        lookX: -0.012 * glance,
        lookY: 0.01 * glance,
        secondary: [2.0 * lift, 0.45 * glance, 1.1 * nod],
        blink: tapPulse(t, 0.7, 0.78, 0.9),
        pinScale: 0.62,
      });
    }),
  ],
};

export function tapReactionsFor(characterId: string): readonly [BotTapReaction, BotTapReaction] {
  if (isBotCharacterId(characterId)) return BOT_TAP_REACTIONS[characterId];
  return BOT_TAP_REACTIONS.bramble;
}

export function pickTapReaction(characterId: string, tapIndex: number): BotTapReaction {
  const pair = tapReactionsFor(characterId);
  return pair[Math.abs(tapIndex) % 2]!;
}

export function sampleTapReaction(reaction: BotTapReaction, elapsedSec: number): BotTapSample {
  const t = clamp01(elapsedSec / Math.max(0.001, reaction.durationSec));
  return reaction.sample(t);
}

export function tapReactionSignature(reaction: BotTapReaction): string {
  const marks = [0.18, 0.4, 0.66].map((t) => {
    const sample = reaction.sample(t);
    return [
      sample.squashY.toFixed(3),
      sample.hop.toFixed(3),
      sample.headAngle.toFixed(3),
      sample.secondary.map((value) => value.toFixed(2)).join(","),
      sample.wingBoost.toFixed(2),
    ].join("/");
  });
  return `${reaction.id}|${reaction.durationSec}|${marks.join(";")}`;
}

export function sampleGaitMotion(
  gait: string,
  phase: number,
  hopLift: number,
  climb: number,
  moving: boolean,
): Pick<BotTapSample, "squashY" | "hop" | "headAngle" | "secondary" | "wingBoost" | "pinScale"> {
  const wave = Math.sin(phase * Math.PI * 2);
  const step = Math.max(0, wave);
  if (!moving) {
    return { squashY: 1, hop: hopLift * 0.01, headAngle: 0, secondary: [0.2, 0.2, 0.2], wingBoost: 0, pinScale: 1 };
  }
  if (gait === "frog-leap") {
    const crouch = hopLift < 0.08 ? 0.1 : 0;
    return {
      squashY: 1 - crouch + hopLift * 0.05,
      hop: hopLift * 0.048,
      headAngle: hopLift * 0.03,
      secondary: [0.6 + hopLift, 0.4, 0.8 + hopLift * 1.2],
      wingBoost: 0,
      pinScale: 0.2,
    };
  }
  if (gait === "aerial") {
    return {
      squashY: 1,
      hop: 0.012 + hopLift * 0.01 + (climb > 0 ? 0.01 : 0),
      headAngle: wave * 0.03,
      secondary: [1.2 + (climb > 0 ? 0.6 : 0.2), 1.15 + (climb > 0 ? 0.55 : 0.2), 0.7],
      wingBoost: climb > 0 ? 1.8 : climb < 0 ? 0.7 : 1.2,
      pinScale: 1,
    };
  }
  if (gait === "hop-dart") {
    return {
      squashY: 1 - (1 - hopLift) * 0.04,
      hop: hopLift * 0.03,
      headAngle: wave * 0.05,
      secondary: [1.1, 0.7 + step, 1.0],
      wingBoost: 1.1,
      pinScale: 0.28,
    };
  }
  if (gait === "march") {
    return {
      squashY: 1 - step * 0.025,
      hop: step * 0.016,
      headAngle: wave * 0.02,
      secondary: [1.3 + step * 0.6, 1.15, 0.5],
      wingBoost: 0,
      pinScale: 0.34,
    };
  }
  if (gait === "trot") {
    return {
      squashY: 1 - step * 0.03,
      hop: step * 0.02,
      headAngle: wave * 0.025,
      secondary: [1.5 + step * 0.5, 0.6, 0.9 + step * 0.4],
      wingBoost: 0,
      pinScale: 0.3,
    };
  }
  if (gait === "glide-step") {
    return {
      squashY: 1,
      hop: step * 0.008,
      headAngle: wave * 0.012,
      secondary: [0.55, 0.4, 0.7 + step * 0.3],
      wingBoost: 0.35,
      pinScale: 0.5,
    };
  }
  if (gait === "hare-bound") {
    return {
      squashY: 1 - (1 - hopLift) * 0.05,
      hop: hopLift * 0.036,
      headAngle: wave * 0.04,
      secondary: [0.8 + hopLift, 1.1 + step * 0.5, 1.2 + hopLift],
      wingBoost: 0,
      pinScale: 0.24,
    };
  }
  return {
    squashY: 1 - step * 0.035,
    hop: step * 0.01,
    headAngle: wave * 0.01,
    secondary: [1.2 + step * 0.5, 0.7, 0.9 + Math.abs(wave) * 0.4],
    wingBoost: 0,
    pinScale: 0.42,
  };
}
