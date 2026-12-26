import { grovePublicUrl, type BotCharacterId } from "./bot-characters.ts";
import { containFrame, getBotRig, TINY_ICON_PX, type ContainFrame } from "./bot-rigs.ts";
import type { BotRoamMode, BotRoamStage } from "./bot-roam.ts";

export type BotSpriteFacing = "left" | "right";

export type BotSpriteClipConfig = {
  src: string;
  frames: number;
  frameWidth: number;
  frameHeight: number;
  fps: number;
  baselineYRatio: number;
  naturalFacing: BotSpriteFacing;
  contentTopRatio?: number;
  contentBottomRatio?: number;
  contentLeftRatio?: number;
  contentRightRatio?: number;
};

export type BotSpriteSheetConfig = {
  walk?: BotSpriteClipConfig;
  idle?: BotSpriteClipConfig;
  tap?: BotSpriteClipConfig;
};

export type SpriteSourceRect = {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
};

export type SpriteDrawRect = {
  dx: number;
  dy: number;
  dw: number;
  dh: number;
};

export type WalkSheetDecisionInput = {
  characterId: string;
  mode: BotRoamMode;
  sheetLoaded: boolean;
  reducedMotion: boolean;
  roamStage: BotRoamStage;
  sizePx: number;
  fluid: boolean;
};

export const WALK_SHEET_CROSSFADE_SEC = 0.32;
export const HOVER_FLIGHT_EASE_SEC = 0.32;
export const WALK_FPS_MIN_RATIO = 0.78;
export const WALK_FPS_MAX_RATIO = 1.28;
export const HOVER_WALK_OVERFLOW_RATIO = 0.22;
export const MOSS_IDLE_FPS = 8;
export const MOSS_SLEEP_FPS = 5;

const WALK_FRAME_SIZE = 320;
const BRAMBLE_WALK_BASELINE_Y = 306;
const BRAMBLE_WALK_CONTENT_TOP_Y = 51;
const EMBER_WALK_BASELINE_Y = 306;
const EMBER_WALK_CONTENT_TOP_Y = 16;
const PIPPIN_WALK_BASELINE_Y = 306;
const PIPPIN_WALK_CONTENT_TOP_Y = 28;
const SNIP_WALK_BASELINE_Y = 306;
const SNIP_WALK_CONTENT_TOP_Y = 43;
const LEDGER_WALK_BASELINE_Y = 305;
const LEDGER_WALK_CONTENT_TOP_Y = 25;
const TALLOW_WALK_BASELINE_Y = 305;
const TALLOW_WALK_CONTENT_TOP_Y = 24;
const MOSS_FLIGHT_CONTENT_TOP_Y = 75;
const MOSS_FLIGHT_CONTENT_BOTTOM_Y = 298;
const MOSS_FLIGHT_CONTENT_LEFT_X = 21;
const MOSS_FLIGHT_CONTENT_RIGHT_X = 297;
const RIFFLE_WALK_BASELINE_Y = 306;
const RIFFLE_WALK_CONTENT_TOP_Y = 21;

export const BOT_SPRITE_SHEETS: Partial<Record<BotCharacterId, BotSpriteSheetConfig>> = {
  bramble: {
    walk: {
      src: "/bots/bramble-walk-sheet.webp",
      frames: 12,
      frameWidth: WALK_FRAME_SIZE,
      frameHeight: WALK_FRAME_SIZE,
      fps: 9,
      baselineYRatio: BRAMBLE_WALK_BASELINE_Y / WALK_FRAME_SIZE,
      naturalFacing: "right",
      contentTopRatio: BRAMBLE_WALK_CONTENT_TOP_Y / WALK_FRAME_SIZE,
    },
  },
  ember: {
    walk: {
      src: "/bots/ember-walk-sheet.webp",
      frames: 12,
      frameWidth: WALK_FRAME_SIZE,
      frameHeight: WALK_FRAME_SIZE,
      fps: 12,
      baselineYRatio: EMBER_WALK_BASELINE_Y / WALK_FRAME_SIZE,
      naturalFacing: "right",
      contentTopRatio: EMBER_WALK_CONTENT_TOP_Y / WALK_FRAME_SIZE,
    },
  },
  pippin: {
    walk: {
      src: "/bots/pippin-walk-sheet.webp",
      frames: 12,
      frameWidth: WALK_FRAME_SIZE,
      frameHeight: WALK_FRAME_SIZE,
      fps: 12,
      baselineYRatio: PIPPIN_WALK_BASELINE_Y / WALK_FRAME_SIZE,
      naturalFacing: "left",
      contentTopRatio: PIPPIN_WALK_CONTENT_TOP_Y / WALK_FRAME_SIZE,
    },
  },
  snip: {
    walk: {
      src: "/bots/snip-walk-sheet.webp",
      frames: 12,
      frameWidth: WALK_FRAME_SIZE,
      frameHeight: WALK_FRAME_SIZE,
      fps: 12,
      baselineYRatio: SNIP_WALK_BASELINE_Y / WALK_FRAME_SIZE,
      naturalFacing: "right",
      contentTopRatio: SNIP_WALK_CONTENT_TOP_Y / WALK_FRAME_SIZE,
    },
  },
  ledger: {
    walk: {
      src: "/bots/ledger-walk-sheet.webp",
      frames: 12,
      frameWidth: WALK_FRAME_SIZE,
      frameHeight: WALK_FRAME_SIZE,
      fps: 12,
      baselineYRatio: LEDGER_WALK_BASELINE_Y / WALK_FRAME_SIZE,
      naturalFacing: "left",
      contentTopRatio: LEDGER_WALK_CONTENT_TOP_Y / WALK_FRAME_SIZE,
    },
  },
  tallow: {
    walk: {
      src: "/bots/tallow-walk-sheet.webp",
      frames: 12,
      frameWidth: WALK_FRAME_SIZE,
      frameHeight: WALK_FRAME_SIZE,
      fps: 10,
      baselineYRatio: TALLOW_WALK_BASELINE_Y / WALK_FRAME_SIZE,
      naturalFacing: "left",
      contentTopRatio: TALLOW_WALK_CONTENT_TOP_Y / WALK_FRAME_SIZE,
    },
  },
  moss: {
    walk: {
      src: "/bots/moss-walk-sheet.webp",
      frames: 12,
      frameWidth: WALK_FRAME_SIZE,
      frameHeight: WALK_FRAME_SIZE,
      fps: 12,
      baselineYRatio: MOSS_FLIGHT_CONTENT_BOTTOM_Y / WALK_FRAME_SIZE,
      naturalFacing: "left",
      contentTopRatio: MOSS_FLIGHT_CONTENT_TOP_Y / WALK_FRAME_SIZE,
      contentBottomRatio: MOSS_FLIGHT_CONTENT_BOTTOM_Y / WALK_FRAME_SIZE,
      contentLeftRatio: MOSS_FLIGHT_CONTENT_LEFT_X / WALK_FRAME_SIZE,
      contentRightRatio: MOSS_FLIGHT_CONTENT_RIGHT_X / WALK_FRAME_SIZE,
    },
    idle: {
      src: "/bots/moss-walk-sheet.webp",
      frames: 12,
      frameWidth: WALK_FRAME_SIZE,
      frameHeight: WALK_FRAME_SIZE,
      fps: MOSS_IDLE_FPS,
      baselineYRatio: MOSS_FLIGHT_CONTENT_BOTTOM_Y / WALK_FRAME_SIZE,
      naturalFacing: "left",
      contentTopRatio: MOSS_FLIGHT_CONTENT_TOP_Y / WALK_FRAME_SIZE,
      contentBottomRatio: MOSS_FLIGHT_CONTENT_BOTTOM_Y / WALK_FRAME_SIZE,
      contentLeftRatio: MOSS_FLIGHT_CONTENT_LEFT_X / WALK_FRAME_SIZE,
      contentRightRatio: MOSS_FLIGHT_CONTENT_RIGHT_X / WALK_FRAME_SIZE,
    },
  },
  riffle: {
    walk: {
      src: "/bots/riffle-walk-sheet.webp",
      frames: 12,
      frameWidth: WALK_FRAME_SIZE,
      frameHeight: WALK_FRAME_SIZE,
      fps: 12,
      baselineYRatio: RIFFLE_WALK_BASELINE_Y / WALK_FRAME_SIZE,
      naturalFacing: "left",
      contentTopRatio: RIFFLE_WALK_CONTENT_TOP_Y / WALK_FRAME_SIZE,
    },
  },
};

export function botSpriteSheetFor(characterId: string): BotSpriteSheetConfig | undefined {
  return BOT_SPRITE_SHEETS[characterId as BotCharacterId];
}

export function botWalkClipFor(characterId: string): BotSpriteClipConfig | undefined {
  return botSpriteSheetFor(characterId)?.walk;
}

export function botIdleClipFor(characterId: string): BotSpriteClipConfig | undefined {
  return botSpriteSheetFor(characterId)?.idle;
}

export function usesPersistentFlightSheet(characterId: string): boolean {
  return getBotRig(characterId).hovering && Boolean(botWalkClipFor(characterId));
}

export function spriteSheetClipForMode(characterId: string, mode: BotRoamMode): BotSpriteClipConfig | undefined {
  if (usesPersistentFlightSheet(characterId) && mode !== "roam") {
    return botIdleClipFor(characterId) ?? botWalkClipFor(characterId);
  }
  return botWalkClipFor(characterId);
}

export function botWalkSheetSrc(
  characterId: string,
  options?: {
    baseUrl?: string;
    hostname?: string;
    pathname?: string;
  },
): string | null {
  const clip = botWalkClipFor(characterId);
  return clip ? grovePublicUrl(clip.src, options) : null;
}

export function wrapFrameIndex(index: number, frames: number): number {
  if (!Number.isFinite(index) || frames <= 0) return 0;
  const wrapped = Math.floor(index) % frames;
  return wrapped < 0 ? wrapped + frames : wrapped;
}

export function spriteFrameIndex(elapsedSec: number, fps: number, frames: number): number {
  if (frames <= 0 || fps <= 0 || !Number.isFinite(elapsedSec)) return 0;
  return wrapFrameIndex(elapsedSec * fps, frames);
}

export function advanceWalkPhase(phase: number, dtSec: number, fps: number): number {
  const next = (Number.isFinite(phase) ? phase : 0) + Math.max(0, dtSec) * Math.max(0, fps);
  return next;
}

export function spriteFrameSourceRect(clip: BotSpriteClipConfig, frameIndex: number): SpriteSourceRect {
  const index = wrapFrameIndex(frameIndex, clip.frames);
  return {
    sx: index * clip.frameWidth,
    sy: 0,
    sw: clip.frameWidth,
    sh: clip.frameHeight,
  };
}

export function walkPlaybackFps(baseFps: number, speedRatio: number): number {
  const ratio = Number.isFinite(speedRatio) ? speedRatio : 1;
  const clamped = Math.min(WALK_FPS_MAX_RATIO, Math.max(WALK_FPS_MIN_RATIO, ratio));
  return baseFps * (0.86 + 0.14 * clamped);
}

export function roamSpeedRatio(distance: number, dtSec: number, referenceSpeed: number): number {
  if (dtSec <= 0 || referenceSpeed <= 0) return 1;
  return distance / dtSec / referenceSpeed;
}

export function walkSheetFlipX(naturalFacing: BotSpriteFacing, facing: 1 | -1): 1 | -1 {
  const natural: 1 | -1 = naturalFacing === "right" ? 1 : -1;
  return facing === natural ? 1 : -1;
}

export function walkSheetLocalFlip(naturalFacing: BotSpriteFacing): 1 | -1 {
  return naturalFacing === "left" ? -1 : 1;
}

export function shouldPlayWalkSheet(input: WalkSheetDecisionInput): boolean {
  if (!input.fluid || input.reducedMotion) return false;
  if (input.roamStage === "chip" || input.sizePx < TINY_ICON_PX) return false;
  if (!input.sheetLoaded) return false;
  if (!botWalkClipFor(input.characterId)) return false;
  if (usesPersistentFlightSheet(input.characterId)) return true;
  return input.mode === "roam";
}

export function walkSheetFallbackReason(input: WalkSheetDecisionInput): string | null {
  if (!botWalkClipFor(input.characterId)) return "unconfigured";
  if (!input.fluid) return "static";
  if (input.reducedMotion) return "reduced-motion";
  if (input.roamStage === "chip" || input.sizePx < TINY_ICON_PX) return "tiny";
  if (!input.sheetLoaded) return "loading";
  if (usesPersistentFlightSheet(input.characterId)) return null;
  if (input.mode !== "roam") return "idle-rig";
  return null;
}

export function spriteSheetPlaybackFps(
  characterId: string,
  clip: BotSpriteClipConfig,
  mode: BotRoamMode,
  speedRatio: number,
): number {
  if (usesPersistentFlightSheet(characterId)) {
    if (mode === "sleep") return MOSS_SLEEP_FPS;
    if (mode === "roam") return walkPlaybackFps(clip.fps, speedRatio);
    return botIdleClipFor(characterId)?.fps ?? MOSS_IDLE_FPS;
  }
  return walkPlaybackFps(clip.fps, speedRatio);
}

export function walkLoopAtBoundary(phase: number, frames: number): boolean {
  return wrapFrameIndex(phase, frames) === 0;
}

export function shouldHoldWalkUntilLoopBoundary(args: {
  characterId: string;
  wantWalk: boolean;
  walkBlend: number;
  walkPhase: number;
  frames: number;
}): boolean {
  if (usesPersistentFlightSheet(args.characterId)) return false;
  if (args.wantWalk) return false;
  if (args.walkBlend < 0.999) return false;
  return !walkLoopAtBoundary(args.walkPhase, args.frames);
}

export function hoverFlightLiftTarget(mode: BotRoamMode): number {
  return mode === "roam" || mode === "anticipate" || mode === "turn" ? 1 : 0;
}

export function alignedWalkDrawRect(args: {
  canvasW: number;
  canvasH: number;
  characterId: string;
  clip: BotSpriteClipConfig;
  pad?: number;
}): SpriteDrawRect {
  const rig = getBotRig(args.characterId);
  const idle = containFrame(args.canvasW, args.canvasH, rig.width, rig.height, args.pad);
  if (rig.hovering) {
    return alignHoverClipToIdle(idle, rig.bbox, args.clip, args.canvasW);
  }
  return alignClipToIdle(idle, rig.groundY ?? rig.bbox.maxY, rig.bbox.maxY - rig.bbox.minY, args.clip, args.canvasW);
}

export function alignClipToIdle(
  idle: ContainFrame,
  idleGroundY: number,
  idleContentHeightRatio: number,
  clip: BotSpriteClipConfig,
  canvasW: number,
): SpriteDrawRect {
  const contentTop = clip.contentTopRatio ?? 0;
  const clipContentRatio = Math.max(0.05, clip.baselineYRatio - contentTop);
  const idleCharH = Math.max(1, idleContentHeightRatio * idle.drawH);
  const dh = idleCharH / clipContentRatio;
  const dw = dh * (clip.frameWidth / clip.frameHeight);
  const idleFootY = idle.drawY + idleGroundY * idle.drawH;
  return {
    dx: (canvasW - dw) / 2,
    dy: idleFootY - clip.baselineYRatio * dh,
    dw,
    dh,
  };
}

export function alignHoverClipToIdle(
  idle: ContainFrame,
  idleBBox: { minX: number; maxX: number; minY: number; maxY: number },
  clip: BotSpriteClipConfig,
  canvasW: number,
): SpriteDrawRect {
  const contentTop = clip.contentTopRatio ?? 0;
  const contentBottom = clip.contentBottomRatio ?? clip.baselineYRatio;
  const clipContentH = Math.max(0.05, contentBottom - contentTop);
  const idleCharH = Math.max(1, (idleBBox.maxY - idleBBox.minY) * idle.drawH);
  const dh = idleCharH / clipContentH;
  const dw = dh * (clip.frameWidth / clip.frameHeight);
  const idleCenterY = idle.drawY + ((idleBBox.minY + idleBBox.maxY) / 2) * idle.drawH;
  const contentCenterY = (contentTop + contentBottom) / 2;
  return {
    dx: (canvasW - dw) / 2,
    dy: idleCenterY - contentCenterY * dh,
    dw,
    dh,
  };
}

export function hoverWalkOverflowPad(cssW: number, cssH: number): number {
  return Math.max(8, Math.ceil(Math.min(cssW, cssH) * HOVER_WALK_OVERFLOW_RATIO));
}

export function crossfadeToward(current: number, target: number, dtSec: number, durationSec = WALK_SHEET_CROSSFADE_SEC): number {
  if (durationSec <= 0) return target;
  const step = Math.max(0, dtSec) / durationSec;
  if (current < target) return Math.min(target, current + step);
  if (current > target) return Math.max(target, current - step);
  return current;
}
