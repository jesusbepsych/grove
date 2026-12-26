import { grovePublicUrl } from "./bot-characters.ts";
import {
  spriteFrameIndex,
  spriteFrameSourceRect,
  walkSheetFlipX,
  wrapFrameIndex,
  type BotSpriteClipConfig,
  type SpriteDrawRect,
  type SpriteSourceRect,
} from "./bot-spritesheets.ts";

export const MARKET_KEEPER_IDS = ["barnaby", "flick"] as const;
export type MarketKeeperId = (typeof MARKET_KEEPER_IDS)[number];

export type MarketSpriteClipConfig = BotSpriteClipConfig;
export type MarketSpriteFacing = MarketSpriteClipConfig["naturalFacing"];

export type MarketKeeperAssets = {
  id: MarketKeeperId;
  name: string;
  accent: string;
  stillSrc: string;
  shadowSrc: string;
  stillWidth: number;
  stillHeight: number;
  shadowWidth: number;
  shadowHeight: number;
  walk: MarketSpriteClipConfig;
  idle: MarketSpriteClipConfig;
};

export type MarketWalkSheetDecisionInput = {
  keeperId: string;
  walking: boolean;
  sheetLoaded: boolean;
  reducedMotion: boolean;
};

const WALK_FRAME_SIZE = 320;
const MARKET_BASELINE_Y = 306;
const BARNABY_WALK_CONTENT_TOP_Y = 28;
const BARNABY_IDLE_CONTENT_TOP_Y = 30;
const FLICK_WALK_CONTENT_TOP_Y = 12;
const FLICK_IDLE_CONTENT_TOP_Y = 14;

function clip(args: {
  src: string;
  fps: number;
  contentTopY: number;
}): MarketSpriteClipConfig {
  return {
    src: args.src,
    frames: 12,
    frameWidth: WALK_FRAME_SIZE,
    frameHeight: WALK_FRAME_SIZE,
    fps: args.fps,
    baselineYRatio: MARKET_BASELINE_Y / WALK_FRAME_SIZE,
    naturalFacing: "right",
    contentTopRatio: args.contentTopY / WALK_FRAME_SIZE,
  };
}

export const MARKET_KEEPERS: Record<MarketKeeperId, MarketKeeperAssets> = {
  barnaby: {
    id: "barnaby",
    name: "Barnaby",
    accent: "#1A6E4E",
    stillSrc: "/market/barnaby.webp",
    shadowSrc: "/market/barnaby-shadow.webp",
    stillWidth: 398,
    stillHeight: 560,
    shadowWidth: 210,
    shadowHeight: 52,
    walk: clip({ src: "/market/barnaby-walk-sheet.webp", fps: 12, contentTopY: BARNABY_WALK_CONTENT_TOP_Y }),
    idle: clip({ src: "/market/barnaby-idle-sheet.webp", fps: 10, contentTopY: BARNABY_IDLE_CONTENT_TOP_Y }),
  },
  flick: {
    id: "flick",
    name: "Flick",
    accent: "#6B1D24",
    stillSrc: "/market/flick.webp",
    shadowSrc: "/market/flick-shadow.webp",
    stillWidth: 343,
    stillHeight: 640,
    shadowWidth: 148,
    shadowHeight: 34,
    walk: clip({ src: "/market/flick-walk-sheet.webp", fps: 10, contentTopY: FLICK_WALK_CONTENT_TOP_Y }),
    idle: clip({ src: "/market/flick-idle-sheet.webp", fps: 7, contentTopY: FLICK_IDLE_CONTENT_TOP_Y }),
  },
};

export function isMarketKeeperId(value: string): value is MarketKeeperId {
  return (MARKET_KEEPER_IDS as readonly string[]).includes(value);
}

export function marketKeeperFor(id: string): MarketKeeperAssets | undefined {
  return isMarketKeeperId(id) ? MARKET_KEEPERS[id] : undefined;
}

export function marketWalkClipFor(id: string): MarketSpriteClipConfig | undefined {
  return marketKeeperFor(id)?.walk;
}

export function marketIdleClipFor(id: string): MarketSpriteClipConfig | undefined {
  return marketKeeperFor(id)?.idle;
}

export function marketPublicSrc(
  path: string,
  options?: {
    baseUrl?: string;
    hostname?: string;
    pathname?: string;
  },
): string {
  return grovePublicUrl(path, options);
}

export function marketWalkSheetSrc(
  id: string,
  options?: {
    baseUrl?: string;
    hostname?: string;
    pathname?: string;
  },
): string | null {
  const clipConfig = marketWalkClipFor(id);
  return clipConfig ? grovePublicUrl(clipConfig.src, options) : null;
}

export function marketIdleSheetSrc(
  id: string,
  options?: {
    baseUrl?: string;
    hostname?: string;
    pathname?: string;
  },
): string | null {
  const clipConfig = marketIdleClipFor(id);
  return clipConfig ? grovePublicUrl(clipConfig.src, options) : null;
}

export function marketStillSrc(
  id: string,
  options?: {
    baseUrl?: string;
    hostname?: string;
    pathname?: string;
  },
): string | null {
  const keeper = marketKeeperFor(id);
  return keeper ? grovePublicUrl(keeper.stillSrc, options) : null;
}

export function marketShadowSrc(
  id: string,
  options?: {
    baseUrl?: string;
    hostname?: string;
    pathname?: string;
  },
): string | null {
  const keeper = marketKeeperFor(id);
  return keeper ? grovePublicUrl(keeper.shadowSrc, options) : null;
}

export function marketSpriteFrameIndex(elapsedSec: number, fps: number, frames: number): number {
  return spriteFrameIndex(elapsedSec, fps, frames);
}

export function marketSpriteFrameSourceRect(clipConfig: MarketSpriteClipConfig, frameIndex: number): SpriteSourceRect {
  return spriteFrameSourceRect(clipConfig, frameIndex);
}

export function marketFrameWrap(index: number, frames: number): number {
  return wrapFrameIndex(index, frames);
}

export function marketWalkSheetFlip(facing: 1 | -1, naturalFacing: MarketSpriteFacing = "right"): 1 | -1 {
  return walkSheetFlipX(naturalFacing, facing);
}

export function shouldPlayMarketSheet(input: MarketWalkSheetDecisionInput): boolean {
  if (input.reducedMotion || !input.sheetLoaded) return false;
  return Boolean(marketKeeperFor(input.keeperId));
}

export function marketSheetFallbackReason(input: MarketWalkSheetDecisionInput): string | null {
  if (!marketKeeperFor(input.keeperId)) return "unconfigured";
  if (input.reducedMotion) return "reduced-motion";
  if (!input.sheetLoaded) return "loading";
  return null;
}

export function alignedMarketDrawRect(args: {
  cssW: number;
  cssH: number;
  clip: MarketSpriteClipConfig;
}): SpriteDrawRect {
  const dw = args.cssW;
  const dh = args.cssH;
  return {
    dx: 0,
    dy: 0,
    dw,
    dh,
  };
}

export function marketFigureSize(id: MarketKeeperId, viewport: "desktop" | "compact" | "tile"): { width: number; height: number } {
  if (viewport === "tile") {
    return id === "flick" ? { width: 40, height: 60 } : { width: 46, height: 48 };
  }
  if (viewport === "compact") {
    return id === "flick" ? { width: 92, height: 138 } : { width: 86, height: 96 };
  }
  return id === "flick" ? { width: 108, height: 162 } : { width: 102, height: 112 };
}
