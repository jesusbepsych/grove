import { grovePublicUrl } from "./bot-characters.ts";
import {
  spriteFrameIndex,
  spriteFrameSourceRect,
  walkSheetLocalFlip,
  wrapFrameIndex,
  type BotSpriteClipConfig,
  type SpriteDrawRect,
  type SpriteSourceRect,
} from "./bot-spritesheets.ts";
import { MAIL_PERSONAS, type MailPersona } from "./mail.ts";

export type MailSpriteClipConfig = BotSpriteClipConfig;
export type MailSpriteFacing = MailSpriteClipConfig["naturalFacing"];

export type MailWalkSheetDecisionInput = {
  persona: string;
  walking: boolean;
  sheetLoaded: boolean;
  reducedMotion: boolean;
  indoor?: boolean;
  pose?: string;
};

export const MAIL_FIGURE_VIEWBOX = { width: 160, height: 188 } as const;
export const MAIL_IDLE_GROUND_Y = 173;
export const MAIL_IDLE_CONTENT_TOP: Record<MailPersona, number> = {
  everyday: 24,
  scholar: 24,
  studio: 24,
};

const WALK_FRAME_SIZE = 320;
const MAIL_WALK_BASELINE_Y = 306;
const MAIL_WALK_CONTENT_TOP_Y = 55;

function walkClip(persona: MailPersona): MailSpriteClipConfig {
  return {
    src: `/mailroom/mailroom-${persona}-walk-sheet.webp`,
    frames: 12,
    frameWidth: WALK_FRAME_SIZE,
    frameHeight: WALK_FRAME_SIZE,
    fps: 12,
    baselineYRatio: MAIL_WALK_BASELINE_Y / WALK_FRAME_SIZE,
    naturalFacing: "right",
    contentTopRatio: MAIL_WALK_CONTENT_TOP_Y / WALK_FRAME_SIZE,
  };
}

export const MAIL_SPRITE_SHEETS: Record<MailPersona, { walk: MailSpriteClipConfig }> = {
  everyday: { walk: walkClip("everyday") },
  scholar: { walk: walkClip("scholar") },
  studio: { walk: walkClip("studio") },
};

export function isMailPersona(value: string): value is MailPersona {
  return (MAIL_PERSONAS as readonly string[]).includes(value);
}

export function mailSpriteSheetFor(persona: string): { walk: MailSpriteClipConfig } | undefined {
  return isMailPersona(persona) ? MAIL_SPRITE_SHEETS[persona] : undefined;
}

export function mailWalkClipFor(persona: string): MailSpriteClipConfig | undefined {
  return mailSpriteSheetFor(persona)?.walk;
}

export function mailWalkSheetSrc(
  persona: string,
  options?: {
    baseUrl?: string;
    hostname?: string;
    pathname?: string;
  },
): string | null {
  const clip = mailWalkClipFor(persona);
  return clip ? grovePublicUrl(clip.src, options) : null;
}

export function mailSpriteFrameIndex(elapsedSec: number, fps: number, frames: number): number {
  return spriteFrameIndex(elapsedSec, fps, frames);
}

export function mailSpriteFrameSourceRect(clip: MailSpriteClipConfig, frameIndex: number): SpriteSourceRect {
  return spriteFrameSourceRect(clip, frameIndex);
}

export function mailWalkFrameWrap(index: number, frames: number): number {
  return wrapFrameIndex(index, frames);
}

export function mailWalkSheetFlip(facing: 1 | -1, naturalFacing: MailSpriteFacing = "right"): 1 | -1 {
  const local = walkSheetLocalFlip(naturalFacing);
  return facing === -1 ? ((-local) as 1 | -1) : local;
}

export function shouldPlayMailWalkSheet(input: MailWalkSheetDecisionInput): boolean {
  if (input.reducedMotion || !input.walking || !input.sheetLoaded) return false;
  if (input.indoor || input.pose === "sleep") return false;
  return Boolean(mailWalkClipFor(input.persona));
}

export function mailWalkSheetFallbackReason(input: MailWalkSheetDecisionInput): string | null {
  if (!mailWalkClipFor(input.persona)) return "unconfigured";
  if (input.reducedMotion) return "reduced-motion";
  if (input.indoor || input.pose === "sleep") return "inside-house";
  if (!input.walking) return "idle-svg";
  if (!input.sheetLoaded) return "loading";
  return null;
}

export function mailSvgMeetFrame(cssW: number, cssH: number): {
  scale: number;
  ox: number;
  oy: number;
  drawW: number;
  drawH: number;
} {
  const scale = Math.min(cssW / MAIL_FIGURE_VIEWBOX.width, cssH / MAIL_FIGURE_VIEWBOX.height);
  const drawW = MAIL_FIGURE_VIEWBOX.width * scale;
  const drawH = MAIL_FIGURE_VIEWBOX.height * scale;
  return {
    scale,
    ox: (cssW - drawW) / 2,
    oy: (cssH - drawH) / 2,
    drawW,
    drawH,
  };
}

export function alignedMailWalkDrawRect(args: {
  cssW: number;
  cssH: number;
  persona: string;
  clip: MailSpriteClipConfig;
}): SpriteDrawRect {
  const persona = isMailPersona(args.persona) ? args.persona : "everyday";
  const meet = mailSvgMeetFrame(args.cssW, args.cssH);
  const idleTop = MAIL_IDLE_CONTENT_TOP[persona];
  const idleCharH = Math.max(1, (MAIL_IDLE_GROUND_Y - idleTop) * meet.scale);
  const contentTop = args.clip.contentTopRatio ?? 0;
  const clipContentRatio = Math.max(0.05, args.clip.baselineYRatio - contentTop);
  const dh = idleCharH / clipContentRatio;
  const dw = dh * (args.clip.frameWidth / args.clip.frameHeight);
  const idleFootY = meet.oy + MAIL_IDLE_GROUND_Y * meet.scale;
  return {
    dx: meet.ox + (meet.drawW - dw) / 2,
    dy: idleFootY - args.clip.baselineYRatio * dh,
    dw,
    dh,
  };
}
