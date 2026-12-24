import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BOT_CHARACTER_IDS } from "./bot-characters.ts";
import { containFrame, getBotRig } from "./bot-rigs.ts";
import {
  BOT_SPRITE_SHEETS,
  advanceWalkPhase,
  alignedWalkDrawRect,
  botSpriteSheetFor,
  botWalkClipFor,
  botWalkSheetSrc,
  crossfadeToward,
  roamSpeedRatio,
  shouldPlayWalkSheet,
  spriteFrameIndex,
  spriteFrameSourceRect,
  walkPlaybackFps,
  walkSheetFallbackReason,
  walkSheetFlipX,
  walkSheetLocalFlip,
  wrapFrameIndex,
  type WalkSheetDecisionInput,
} from "./bot-spritesheets.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");

function decision(partial: Partial<WalkSheetDecisionInput> = {}): WalkSheetDecisionInput {
  return {
    characterId: "bramble",
    mode: "roam",
    sheetLoaded: true,
    reducedMotion: false,
    roamStage: "room",
    sizePx: 96,
    fluid: true,
    ...partial,
  };
}

describe("bot sprite-sheet registry", () => {
  it("configures only Bramble's approved 12-frame walk sheet", () => {
    const walk = botWalkClipFor("bramble");
    assert.ok(walk);
    assert.equal(walk.src, "/bots/bramble-walk-sheet.webp");
    assert.equal(walk.frames, 12);
    assert.equal(walk.frameWidth, 320);
    assert.equal(walk.frameHeight, 320);
    assert.equal(walk.fps, 9);
    assert.equal(walk.naturalFacing, "right");
    assert.ok(walk.baselineYRatio > 0.95 && walk.baselineYRatio < 0.96);
    assert.equal(botWalkSheetSrc("bramble", { baseUrl: "/" }), "/bots/bramble-walk-sheet.webp");
    assert.equal(botWalkSheetSrc("bramble", { baseUrl: "/grove/" }), "/grove/bots/bramble-walk-sheet.webp");

    for (const id of BOT_CHARACTER_IDS) {
      if (id === "bramble") continue;
      assert.equal(botSpriteSheetFor(id), undefined);
      assert.equal(botWalkClipFor(id), undefined);
      assert.equal(botWalkSheetSrc(id), null);
    }
    assert.deepEqual(Object.keys(BOT_SPRITE_SHEETS), ["bramble"]);
  });

  it("keeps the approved transparent walk sheet on disk at 3840×320", () => {
    const bytes = readFileSync(join(root, "public/bots/bramble-walk-sheet.webp"));
    const digest = createHash("sha256").update(bytes).digest("hex");
    assert.equal(digest, "4c36ee17f553ba37e61982ca16c6120eac808e7d9b8a12e4043ee7d9e4386204");
    assert.equal(bytes.subarray(0, 4).toString("ascii"), "RIFF");
    assert.equal(bytes.subarray(8, 12).toString("ascii"), "WEBP");
    const width = 1 + bytes[24]! + (bytes[25]! << 8) + (bytes[26]! << 16);
    const height = 1 + bytes[27]! + (bytes[28]! << 8) + (bytes[29]! << 16);
    assert.equal(width, 3840);
    assert.equal(height, 320);
  });
});

describe("sprite-sheet frame math", () => {
  it("wraps frame indices across the 12-frame loop", () => {
    assert.equal(wrapFrameIndex(0, 12), 0);
    assert.equal(wrapFrameIndex(11, 12), 11);
    assert.equal(wrapFrameIndex(12, 12), 0);
    assert.equal(wrapFrameIndex(25, 12), 1);
    assert.equal(wrapFrameIndex(-1, 12), 11);
    assert.equal(spriteFrameIndex(0, 9, 12), 0);
    assert.equal(spriteFrameIndex(1 / 9, 9, 12), 1);
    assert.equal(spriteFrameIndex(12 / 9, 9, 12), 0);
    assert.equal(spriteFrameIndex(13 / 9, 9, 12), 1);
  });

  it("advances playback phase and crops each horizontal frame", () => {
    const clip = botWalkClipFor("bramble")!;
    let phase = 0;
    phase = advanceWalkPhase(phase, 1 / 9, 9);
    assert.equal(spriteFrameIndex(phase, 1, clip.frames), 1);
    const rect = spriteFrameSourceRect(clip, 5);
    assert.deepEqual(rect, { sx: 1600, sy: 0, sw: 320, sh: 320 });
    assert.deepEqual(spriteFrameSourceRect(clip, 12), { sx: 0, sy: 0, sw: 320, sh: 320 });
  });

  it("scales walk fps subtly with movement velocity", () => {
    assert.equal(walkPlaybackFps(9, 1), 9);
    assert.ok(walkPlaybackFps(9, 1.12) > 9);
    assert.ok(walkPlaybackFps(9, 0.8) < 9);
    assert.ok(walkPlaybackFps(9, 4) <= 9 * (0.86 + 0.14 * 1.28) + 1e-9);
    assert.ok(walkPlaybackFps(9, 0.1) >= 9 * (0.86 + 0.14 * 0.78) - 1e-9);
    assert.ok(Math.abs(roamSpeedRatio(11.5, 1, 11.5) - 1) < 1e-9);
  });

  it("flips only when movement opposes the sheet's natural facing", () => {
    assert.equal(walkSheetFlipX("right", 1), 1);
    assert.equal(walkSheetFlipX("right", -1), -1);
    assert.equal(walkSheetFlipX("left", 1), -1);
    assert.equal(walkSheetFlipX("left", -1), 1);
    assert.equal(walkSheetLocalFlip("right"), 1);
    assert.equal(walkSheetLocalFlip("left"), -1);
  });

  it("aligns Bramble's walk feet and visual height to the idle contain frame", () => {
    const clip = botWalkClipFor("bramble")!;
    const rig = getBotRig("bramble");
    const canvas = 200;
    const idle = containFrame(canvas, canvas, rig.width, rig.height);
    const walk = alignedWalkDrawRect({ canvasW: canvas, canvasH: canvas, characterId: "bramble", clip });
    const idleFootY = idle.drawY + (rig.groundY ?? rig.bbox.maxY) * idle.drawH;
    const walkFootY = walk.dy + clip.baselineYRatio * walk.dh;
    const idleCharH = (rig.bbox.maxY - rig.bbox.minY) * idle.drawH;
    const walkCharH = (clip.baselineYRatio - (clip.contentTopRatio ?? 0)) * walk.dh;
    assert.ok(Math.abs(walkFootY - idleFootY) < 0.01);
    assert.ok(Math.abs(walkCharH - idleCharH) < 0.01);
    assert.ok(Math.abs(walk.dx + walk.dw / 2 - canvas / 2) < 0.01);
  });
});

describe("sprite-sheet fallback", () => {
  it("plays Bramble's walk sheet only while roaming with a loaded sheet", () => {
    assert.equal(shouldPlayWalkSheet(decision()), true);
    assert.equal(walkSheetFallbackReason(decision()), null);
  });

  it("falls back to FluidBotCanvas while loading, idle, tiny, reduced-motion, or unconfigured", () => {
    assert.equal(shouldPlayWalkSheet(decision({ sheetLoaded: false })), false);
    assert.equal(walkSheetFallbackReason(decision({ sheetLoaded: false })), "loading");
    assert.equal(shouldPlayWalkSheet(decision({ mode: "idle" })), false);
    assert.equal(walkSheetFallbackReason(decision({ mode: "idle" })), "idle-rig");
    assert.equal(shouldPlayWalkSheet(decision({ mode: "inspect" })), false);
    assert.equal(shouldPlayWalkSheet(decision({ mode: "tap" })), false);
    assert.equal(shouldPlayWalkSheet(decision({ mode: "work" })), false);
    assert.equal(shouldPlayWalkSheet(decision({ reducedMotion: true })), false);
    assert.equal(walkSheetFallbackReason(decision({ reducedMotion: true })), "reduced-motion");
    assert.equal(shouldPlayWalkSheet(decision({ roamStage: "chip", sizePx: 24 })), false);
    assert.equal(shouldPlayWalkSheet(decision({ fluid: false })), false);
    assert.equal(shouldPlayWalkSheet(decision({ characterId: "snip" })), false);
    assert.equal(walkSheetFallbackReason(decision({ characterId: "ember" })), "unconfigured");
  });

  it("crossfades walk-sheet opacity without overshooting", () => {
    assert.equal(crossfadeToward(0, 1, 0.18, 0.18), 1);
    assert.equal(crossfadeToward(1, 0, 0.18, 0.18), 0);
    assert.ok(crossfadeToward(0, 1, 0.09, 0.18) > 0.4);
    assert.ok(crossfadeToward(0, 1, 0.09, 0.18) < 0.6);
  });
});
