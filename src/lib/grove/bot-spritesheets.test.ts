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
  botIdleClipFor,
  botSpriteSheetFor,
  botWalkClipFor,
  botWalkSheetSrc,
  crossfadeToward,
  hoverFlightLiftTarget,
  roamSpeedRatio,
  shouldHoldWalkUntilLoopBoundary,
  shouldPlayWalkSheet,
  spriteFrameIndex,
  spriteFrameSourceRect,
  spriteSheetClipForMode,
  spriteSheetPlaybackFps,
  usesPersistentFlightSheet,
  walkLoopAtBoundary,
  walkPlaybackFps,
  walkSheetFallbackReason,
  walkSheetFlipX,
  walkSheetLocalFlip,
  wrapFrameIndex,
  WALK_SHEET_CROSSFADE_SEC,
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

function assertWalkSheetAsset(file: string, hash: string) {
  const bytes = readFileSync(join(root, "public/bots", file));
  const digest = createHash("sha256").update(bytes).digest("hex");
  assert.equal(digest, hash);
  assert.equal(bytes.subarray(0, 4).toString("ascii"), "RIFF");
  assert.equal(bytes.subarray(8, 12).toString("ascii"), "WEBP");
  const width = 1 + bytes[24]! + (bytes[25]! << 8) + (bytes[26]! << 16);
  const height = 1 + bytes[27]! + (bytes[28]! << 8) + (bytes[29]! << 16);
  assert.equal(width, 3840);
  assert.equal(height, 320);
}

describe("bot sprite-sheet registry", () => {
  it("configures all 8 Grove bots' approved 12-frame walk sheets", () => {
    const bramble = botWalkClipFor("bramble");
    assert.ok(bramble);
    assert.equal(bramble.src, "/bots/bramble-walk-sheet.webp");
    assert.equal(bramble.frames, 12);
    assert.equal(bramble.frameWidth, 320);
    assert.equal(bramble.frameHeight, 320);
    assert.equal(bramble.fps, 9);
    assert.equal(bramble.naturalFacing, "right");
    assert.ok(bramble.baselineYRatio > 0.95 && bramble.baselineYRatio < 0.96);
    assert.equal(botWalkSheetSrc("bramble", { baseUrl: "/" }), "/bots/bramble-walk-sheet.webp");
    assert.equal(botWalkSheetSrc("bramble", { baseUrl: "/grove/" }), "/grove/bots/bramble-walk-sheet.webp");

    const ember = botWalkClipFor("ember");
    assert.ok(ember);
    assert.equal(ember.src, "/bots/ember-walk-sheet.webp");
    assert.equal(ember.frames, 12);
    assert.equal(ember.frameWidth, 320);
    assert.equal(ember.frameHeight, 320);
    assert.equal(ember.fps, 12);
    assert.equal(ember.naturalFacing, "right");
    assert.ok(ember.baselineYRatio > 0.95 && ember.baselineYRatio < 0.96);
    assert.equal(botWalkSheetSrc("ember", { baseUrl: "/" }), "/bots/ember-walk-sheet.webp");
    assert.equal(botWalkSheetSrc("ember", { baseUrl: "/grove/" }), "/grove/bots/ember-walk-sheet.webp");

    const pippin = botWalkClipFor("pippin");
    assert.ok(pippin);
    assert.equal(pippin.src, "/bots/pippin-walk-sheet.webp");
    assert.equal(pippin.frames, 12);
    assert.equal(pippin.frameWidth, 320);
    assert.equal(pippin.frameHeight, 320);
    assert.equal(pippin.fps, 12);
    assert.equal(pippin.naturalFacing, "left");
    assert.ok(pippin.baselineYRatio > 0.95 && pippin.baselineYRatio < 0.96);
    assert.equal(botWalkSheetSrc("pippin", { baseUrl: "/" }), "/bots/pippin-walk-sheet.webp");
    assert.equal(botWalkSheetSrc("pippin", { baseUrl: "/grove/" }), "/grove/bots/pippin-walk-sheet.webp");

    const snip = botWalkClipFor("snip");
    assert.ok(snip);
    assert.equal(snip.src, "/bots/snip-walk-sheet.webp");
    assert.equal(snip.frames, 12);
    assert.equal(snip.frameWidth, 320);
    assert.equal(snip.frameHeight, 320);
    assert.equal(snip.fps, 12);
    assert.equal(snip.naturalFacing, "right");
    assert.ok(snip.baselineYRatio > 0.95 && snip.baselineYRatio < 0.96);
    assert.equal(botWalkSheetSrc("snip", { baseUrl: "/" }), "/bots/snip-walk-sheet.webp");
    assert.equal(botWalkSheetSrc("snip", { baseUrl: "/grove/" }), "/grove/bots/snip-walk-sheet.webp");

    const ledger = botWalkClipFor("ledger");
    assert.ok(ledger);
    assert.equal(ledger.src, "/bots/ledger-walk-sheet.webp");
    assert.equal(ledger.frames, 12);
    assert.equal(ledger.frameWidth, 320);
    assert.equal(ledger.frameHeight, 320);
    assert.equal(ledger.fps, 12);
    assert.equal(ledger.naturalFacing, "left");
    assert.equal(ledger.baselineYRatio, 305 / 320);
    assert.ok(ledger.baselineYRatio > 0.95 && ledger.baselineYRatio < 0.96);
    assert.equal(botWalkSheetSrc("ledger", { baseUrl: "/" }), "/bots/ledger-walk-sheet.webp");
    assert.equal(botWalkSheetSrc("ledger", { baseUrl: "/grove/" }), "/grove/bots/ledger-walk-sheet.webp");

    const tallow = botWalkClipFor("tallow");
    assert.ok(tallow);
    assert.equal(tallow.src, "/bots/tallow-walk-sheet.webp");
    assert.equal(tallow.frames, 12);
    assert.equal(tallow.frameWidth, 320);
    assert.equal(tallow.frameHeight, 320);
    assert.equal(tallow.fps, 10);
    assert.equal(tallow.naturalFacing, "left");
    assert.equal(tallow.baselineYRatio, 305 / 320);
    assert.ok(tallow.baselineYRatio > 0.95 && tallow.baselineYRatio < 0.96);
    assert.equal(botWalkSheetSrc("tallow", { baseUrl: "/" }), "/bots/tallow-walk-sheet.webp");
    assert.equal(botWalkSheetSrc("tallow", { baseUrl: "/grove/" }), "/grove/bots/tallow-walk-sheet.webp");

    const moss = botWalkClipFor("moss");
    assert.ok(moss);
    assert.equal(moss.src, "/bots/moss-walk-sheet.webp");
    assert.equal(moss.frames, 12);
    assert.equal(moss.frameWidth, 320);
    assert.equal(moss.frameHeight, 320);
    assert.equal(moss.fps, 12);
    assert.equal(moss.naturalFacing, "left");
    assert.equal(moss.baselineYRatio, 298 / 320);
    assert.equal(moss.contentTopRatio, 75 / 320);
    assert.equal(moss.contentBottomRatio, 298 / 320);
    assert.equal(moss.contentLeftRatio, 21 / 320);
    assert.equal(moss.contentRightRatio, 297 / 320);
    assert.ok(moss.baselineYRatio < 0.95, "Moss stays aerial instead of ground-pinned at y=305");
    assert.equal(botWalkSheetSrc("moss", { baseUrl: "/" }), "/bots/moss-walk-sheet.webp");
    assert.equal(botWalkSheetSrc("moss", { baseUrl: "/grove/" }), "/grove/bots/moss-walk-sheet.webp");
    const mossIdle = botIdleClipFor("moss");
    assert.ok(mossIdle);
    assert.equal(mossIdle.src, moss.src);
    assert.equal(mossIdle.frames, moss.frames);
    assert.equal(mossIdle.frameWidth, moss.frameWidth);
    assert.equal(mossIdle.frameHeight, moss.frameHeight);
    assert.equal(mossIdle.fps, 8);
    assert.equal(mossIdle.baselineYRatio, moss.baselineYRatio);
    assert.equal(mossIdle.contentTopRatio, moss.contentTopRatio);
    assert.equal(mossIdle.contentBottomRatio, moss.contentBottomRatio);
    assert.equal(usesPersistentFlightSheet("moss"), true);
    assert.equal(usesPersistentFlightSheet("bramble"), false);
    assert.equal(spriteSheetClipForMode("moss", "idle")?.fps, 8);
    assert.equal(spriteSheetClipForMode("moss", "roam")?.fps, 12);

    const riffle = botWalkClipFor("riffle");
    assert.ok(riffle);
    assert.equal(riffle.src, "/bots/riffle-walk-sheet.webp");
    assert.equal(riffle.frames, 12);
    assert.equal(riffle.frameWidth, 320);
    assert.equal(riffle.frameHeight, 320);
    assert.equal(riffle.fps, 12);
    assert.equal(riffle.naturalFacing, "left");
    assert.equal(riffle.baselineYRatio, 306 / 320);
    assert.ok(riffle.baselineYRatio > 0.95 && riffle.baselineYRatio < 0.96);
    assert.equal(botWalkSheetSrc("riffle", { baseUrl: "/" }), "/bots/riffle-walk-sheet.webp");
    assert.equal(botWalkSheetSrc("riffle", { baseUrl: "/grove/" }), "/grove/bots/riffle-walk-sheet.webp");

    for (const id of BOT_CHARACTER_IDS) {
      assert.ok(botSpriteSheetFor(id), id);
      assert.ok(botWalkClipFor(id), id);
      assert.ok(botWalkSheetSrc(id), id);
    }
    assert.deepEqual(Object.keys(BOT_SPRITE_SHEETS), ["bramble", "ember", "pippin", "snip", "ledger", "tallow", "moss", "riffle"]);
    assert.equal(BOT_CHARACTER_IDS.length, 8);
  });

  it("keeps the approved transparent walk sheets on disk at 3840×320", () => {
    assertWalkSheetAsset("bramble-walk-sheet.webp", "2133fdfac5658b8dfe6752d8943075e6f1c9fe70eb44f65373e3da75ad599ad3");
    assertWalkSheetAsset("ember-walk-sheet.webp", "4966fa683c93a27abcb10ac631668f9e248317456e0dce4cf204ed2544601145");
    assertWalkSheetAsset("pippin-walk-sheet.webp", "7e3ef965a9cc9899c93e56d1915c66df43a25b95ed17e22b51f520b58466076e");
    assertWalkSheetAsset("snip-walk-sheet.webp", "d5c690dbf61b218283c6c1ad564add51bb49223fa34784b3f24137dbbc080815");
    assertWalkSheetAsset("ledger-walk-sheet.webp", "79c07938aa02b63862933e64cb11fe9bc18bfbae9156930d1d56bf80ec0e1f47");
    assertWalkSheetAsset("tallow-walk-sheet.webp", "de6d7ba82d67e918c308532557fea2f817ba920b49b31ff79e586cc46cbcce7b");
    assertWalkSheetAsset("moss-walk-sheet.webp", "0073c03d2e2602844caa667b69db5887da229704e521283692b48176f83d87ec");
    assertWalkSheetAsset("riffle-walk-sheet.webp", "6c71f9520405166c1de0cfa05d662482aa7f677b6c1e985feb29e2efc8be132a");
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
    assert.equal(spriteFrameIndex(0, 12, 12), 0);
    assert.equal(spriteFrameIndex(1 / 12, 12, 12), 1);
    assert.equal(spriteFrameIndex(12 / 12, 12, 12), 0);
    assert.equal(spriteFrameIndex(13 / 12, 12, 12), 1);
    assert.equal(spriteFrameIndex(0, 10, 12), 0);
    assert.equal(spriteFrameIndex(1 / 10, 10, 12), 1);
    assert.equal(spriteFrameIndex(12 / 10, 10, 12), 0);
    assert.equal(spriteFrameIndex(13 / 10, 10, 12), 1);
  });

  it("advances playback phase and crops each horizontal frame", () => {
    const clip = botWalkClipFor("bramble")!;
    let phase = 0;
    phase = advanceWalkPhase(phase, 1 / 9, 9);
    assert.equal(spriteFrameIndex(phase, 1, clip.frames), 1);
    const rect = spriteFrameSourceRect(clip, 5);
    assert.deepEqual(rect, { sx: 1600, sy: 0, sw: 320, sh: 320 });
    assert.deepEqual(spriteFrameSourceRect(clip, 12), { sx: 0, sy: 0, sw: 320, sh: 320 });

    for (const characterId of ["pippin", "snip", "ledger", "moss", "riffle"] as const) {
      const walk = botWalkClipFor(characterId)!;
      let walkPhase = 0;
      walkPhase = advanceWalkPhase(walkPhase, 1 / 12, 12);
      assert.equal(spriteFrameIndex(walkPhase, 1, walk.frames), 1, characterId);
      assert.deepEqual(spriteFrameSourceRect(walk, 5), { sx: 1600, sy: 0, sw: 320, sh: 320 });
      assert.deepEqual(spriteFrameSourceRect(walk, 12), { sx: 0, sy: 0, sw: 320, sh: 320 });
      assert.deepEqual(spriteFrameSourceRect(walk, -1), { sx: 3520, sy: 0, sw: 320, sh: 320 });
    }

    const tallow = botWalkClipFor("tallow")!;
    let tallowPhase = 0;
    tallowPhase = advanceWalkPhase(tallowPhase, 1 / 10, 10);
    assert.equal(spriteFrameIndex(tallowPhase, 1, tallow.frames), 1);
    assert.deepEqual(spriteFrameSourceRect(tallow, 5), { sx: 1600, sy: 0, sw: 320, sh: 320 });
    assert.deepEqual(spriteFrameSourceRect(tallow, 12), { sx: 0, sy: 0, sw: 320, sh: 320 });
    assert.deepEqual(spriteFrameSourceRect(tallow, -1), { sx: 3520, sy: 0, sw: 320, sh: 320 });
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

    const pippin = botWalkClipFor("pippin")!;
    const snip = botWalkClipFor("snip")!;
    const ledger = botWalkClipFor("ledger")!;
    const tallow = botWalkClipFor("tallow")!;
    const moss = botWalkClipFor("moss")!;
    const riffle = botWalkClipFor("riffle")!;
    assert.equal(pippin.naturalFacing, "left");
    assert.equal(snip.naturalFacing, "right");
    assert.equal(ledger.naturalFacing, "left");
    assert.equal(tallow.naturalFacing, "left");
    assert.equal(moss.naturalFacing, "left");
    assert.equal(riffle.naturalFacing, "left");
    assert.equal(walkSheetFlipX(pippin.naturalFacing, 1), -1);
    assert.equal(walkSheetFlipX(pippin.naturalFacing, -1), 1);
    assert.equal(walkSheetLocalFlip(pippin.naturalFacing), -1);
    assert.equal(walkSheetFlipX(snip.naturalFacing, 1), 1);
    assert.equal(walkSheetFlipX(snip.naturalFacing, -1), -1);
    assert.equal(walkSheetLocalFlip(snip.naturalFacing), 1);
    assert.equal(walkSheetFlipX(ledger.naturalFacing, 1), -1);
    assert.equal(walkSheetFlipX(ledger.naturalFacing, -1), 1);
    assert.equal(walkSheetLocalFlip(ledger.naturalFacing), -1);
    assert.equal(walkSheetFlipX(tallow.naturalFacing, 1), -1);
    assert.equal(walkSheetFlipX(tallow.naturalFacing, -1), 1);
    assert.equal(walkSheetLocalFlip(tallow.naturalFacing), -1);
    assert.equal(walkSheetFlipX(moss.naturalFacing, 1), -1);
    assert.equal(walkSheetFlipX(moss.naturalFacing, -1), 1);
    assert.equal(walkSheetLocalFlip(moss.naturalFacing), -1);
    assert.equal(walkSheetFlipX(riffle.naturalFacing, 1), -1);
    assert.equal(walkSheetFlipX(riffle.naturalFacing, -1), 1);
    assert.equal(walkSheetLocalFlip(riffle.naturalFacing), -1);
  });

  it("aligns configured walk feet and visual height to each idle contain frame", () => {
    for (const characterId of ["bramble", "ember", "pippin", "snip", "ledger", "tallow", "riffle"] as const) {
      const clip = botWalkClipFor(characterId)!;
      const rig = getBotRig(characterId);
      const canvas = 200;
      const idle = containFrame(canvas, canvas, rig.width, rig.height);
      const walk = alignedWalkDrawRect({ canvasW: canvas, canvasH: canvas, characterId, clip });
      const idleFootY = idle.drawY + (rig.groundY ?? rig.bbox.maxY) * idle.drawH;
      const walkFootY = walk.dy + clip.baselineYRatio * walk.dh;
      const idleCharH = (rig.bbox.maxY - rig.bbox.minY) * idle.drawH;
      const walkCharH = (clip.baselineYRatio - (clip.contentTopRatio ?? 0)) * walk.dh;
      assert.ok(Math.abs(walkFootY - idleFootY) < 0.01, characterId);
      assert.ok(Math.abs(walkCharH - idleCharH) < 0.01, characterId);
      assert.ok(Math.abs(walk.dx + walk.dw / 2 - canvas / 2) < 0.01, characterId);
    }
  });

  it("aligns Moss's aerial flight sheet to the idle hover frame without ground-snap or clipping", () => {
    const clip = botWalkClipFor("moss")!;
    const rig = getBotRig("moss");
    assert.equal(rig.hovering, true);
    assert.equal(rig.groundY, null);
    const canvas = 200;
    const idle = containFrame(canvas, canvas, rig.width, rig.height);
    const flight = alignedWalkDrawRect({ canvasW: canvas, canvasH: canvas, characterId: "moss", clip });
    const idleTop = idle.drawY + rig.bbox.minY * idle.drawH;
    const idleBot = idle.drawY + rig.bbox.maxY * idle.drawH;
    const idleLeft = idle.drawX + rig.bbox.minX * idle.drawW;
    const idleRight = idle.drawX + rig.bbox.maxX * idle.drawW;
    const idleCenterY = (idleTop + idleBot) / 2;
    const contentTop = flight.dy + (clip.contentTopRatio ?? 0) * flight.dh;
    const contentBot = flight.dy + (clip.contentBottomRatio ?? clip.baselineYRatio) * flight.dh;
    const contentLeft = flight.dx + (clip.contentLeftRatio ?? 0) * flight.dw;
    const contentRight = flight.dx + (clip.contentRightRatio ?? 1) * flight.dw;
    const contentCenterY = (contentTop + contentBot) / 2;
    const groundedWouldPinY = flight.dy + (305 / 320) * flight.dh;

    assert.ok(Math.abs(flight.dx + flight.dw / 2 - canvas / 2) < 0.01);
    assert.ok(Math.abs(contentCenterY - idleCenterY) < 0.05);
    assert.ok(contentTop >= 0, "flight content stays inside the canvas top");
    assert.ok(contentBot <= canvas, "flight content stays inside the canvas bottom");
    assert.ok(Math.abs(contentBot - contentTop - (idleBot - idleTop)) < 0.05, "flight height matches idle hover height");
    assert.ok(contentBot < idleBot + 0.05);
    assert.ok(Math.abs(groundedWouldPinY - idleBot) > 1, "hover alignment does not reuse a y=305 ground pin");
    assert.ok(contentRight - contentLeft > idleRight - idleLeft, "wide wingbeats extend past the idle silhouette");

    for (const size of [72, 96, 128, 176]) {
      const sized = alignedWalkDrawRect({ canvasW: size, canvasH: size, characterId: "moss", clip });
      const pad = Math.max(8, Math.ceil(size * 0.22));
      const top = sized.dy + (clip.contentTopRatio ?? 0) * sized.dh;
      const bot = sized.dy + (clip.contentBottomRatio ?? clip.baselineYRatio) * sized.dh;
      const left = sized.dx + (clip.contentLeftRatio ?? 0) * sized.dw;
      const right = sized.dx + (clip.contentRightRatio ?? 1) * sized.dw;
      assert.ok(top >= 0 && bot <= size, `moss flight clips vertically at ${size}px`);
      assert.ok(left >= -pad && right <= size + pad, `moss wings clip past hover overflow at ${size}px`);
    }
  });
});

describe("sprite-sheet fallback", () => {
  it("plays configured walk sheets only while roaming with a loaded sheet", () => {
    assert.equal(shouldPlayWalkSheet(decision()), true);
    assert.equal(walkSheetFallbackReason(decision()), null);
    assert.equal(shouldPlayWalkSheet(decision({ characterId: "ember" })), true);
    assert.equal(walkSheetFallbackReason(decision({ characterId: "ember" })), null);
    assert.equal(shouldPlayWalkSheet(decision({ characterId: "pippin" })), true);
    assert.equal(walkSheetFallbackReason(decision({ characterId: "pippin" })), null);
    assert.equal(shouldPlayWalkSheet(decision({ characterId: "snip" })), true);
    assert.equal(walkSheetFallbackReason(decision({ characterId: "snip" })), null);
    assert.equal(shouldPlayWalkSheet(decision({ characterId: "ledger" })), true);
    assert.equal(walkSheetFallbackReason(decision({ characterId: "ledger" })), null);
    assert.equal(shouldPlayWalkSheet(decision({ characterId: "tallow" })), true);
    assert.equal(walkSheetFallbackReason(decision({ characterId: "tallow" })), null);
    assert.equal(shouldPlayWalkSheet(decision({ characterId: "moss" })), true);
    assert.equal(walkSheetFallbackReason(decision({ characterId: "moss" })), null);
    assert.equal(shouldPlayWalkSheet(decision({ characterId: "riffle" })), true);
    assert.equal(walkSheetFallbackReason(decision({ characterId: "riffle" })), null);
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
    assert.equal(shouldPlayWalkSheet(decision({ characterId: "ember", sheetLoaded: false })), false);
    assert.equal(walkSheetFallbackReason(decision({ characterId: "ember", sheetLoaded: false })), "loading");
    assert.equal(shouldPlayWalkSheet(decision({ characterId: "pippin", sheetLoaded: false })), false);
    assert.equal(walkSheetFallbackReason(decision({ characterId: "pippin", sheetLoaded: false })), "loading");
    assert.equal(shouldPlayWalkSheet(decision({ characterId: "snip", mode: "idle" })), false);
    assert.equal(walkSheetFallbackReason(decision({ characterId: "snip", mode: "idle" })), "idle-rig");
    assert.equal(shouldPlayWalkSheet(decision({ characterId: "pippin", roamStage: "chip", sizePx: 24 })), false);
    assert.equal(walkSheetFallbackReason(decision({ characterId: "pippin", roamStage: "chip", sizePx: 24 })), "tiny");
    assert.equal(shouldPlayWalkSheet(decision({ characterId: "ledger", sheetLoaded: false })), false);
    assert.equal(walkSheetFallbackReason(decision({ characterId: "ledger", sheetLoaded: false })), "loading");
    assert.equal(shouldPlayWalkSheet(decision({ characterId: "tallow", sheetLoaded: false })), false);
    assert.equal(walkSheetFallbackReason(decision({ characterId: "tallow", sheetLoaded: false })), "loading");
    assert.equal(shouldPlayWalkSheet(decision({ characterId: "ledger", mode: "idle" })), false);
    assert.equal(walkSheetFallbackReason(decision({ characterId: "ledger", mode: "idle" })), "idle-rig");
    assert.equal(shouldPlayWalkSheet(decision({ characterId: "tallow", mode: "idle" })), false);
    assert.equal(walkSheetFallbackReason(decision({ characterId: "tallow", mode: "idle" })), "idle-rig");
    assert.equal(shouldPlayWalkSheet(decision({ characterId: "ledger", reducedMotion: true })), false);
    assert.equal(walkSheetFallbackReason(decision({ characterId: "ledger", reducedMotion: true })), "reduced-motion");
    assert.equal(shouldPlayWalkSheet(decision({ characterId: "tallow", reducedMotion: true })), false);
    assert.equal(walkSheetFallbackReason(decision({ characterId: "tallow", reducedMotion: true })), "reduced-motion");
    assert.equal(shouldPlayWalkSheet(decision({ characterId: "ledger", roamStage: "chip", sizePx: 24 })), false);
    assert.equal(walkSheetFallbackReason(decision({ characterId: "ledger", roamStage: "chip", sizePx: 24 })), "tiny");
    assert.equal(shouldPlayWalkSheet(decision({ characterId: "tallow", roamStage: "chip", sizePx: 24 })), false);
    assert.equal(walkSheetFallbackReason(decision({ characterId: "tallow", roamStage: "chip", sizePx: 24 })), "tiny");
    assert.equal(shouldPlayWalkSheet(decision({ characterId: "moss", sheetLoaded: false })), false);
    assert.equal(walkSheetFallbackReason(decision({ characterId: "moss", sheetLoaded: false })), "loading");
    assert.equal(shouldPlayWalkSheet(decision({ characterId: "moss", mode: "idle" })), true);
    assert.equal(walkSheetFallbackReason(decision({ characterId: "moss", mode: "idle" })), null);
    assert.equal(shouldPlayWalkSheet(decision({ characterId: "moss", mode: "sleep" })), true);
    assert.equal(shouldPlayWalkSheet(decision({ characterId: "moss", mode: "inspect" })), true);
    assert.equal(shouldPlayWalkSheet(decision({ characterId: "moss", reducedMotion: true })), false);
    assert.equal(walkSheetFallbackReason(decision({ characterId: "moss", reducedMotion: true })), "reduced-motion");
    assert.equal(shouldPlayWalkSheet(decision({ characterId: "moss", roamStage: "chip", sizePx: 24 })), false);
    assert.equal(walkSheetFallbackReason(decision({ characterId: "moss", roamStage: "chip", sizePx: 24 })), "tiny");
    assert.equal(shouldPlayWalkSheet(decision({ characterId: "riffle", sheetLoaded: false })), false);
    assert.equal(walkSheetFallbackReason(decision({ characterId: "riffle", sheetLoaded: false })), "loading");
    assert.equal(shouldPlayWalkSheet(decision({ characterId: "riffle", mode: "idle" })), false);
    assert.equal(walkSheetFallbackReason(decision({ characterId: "riffle", mode: "idle" })), "idle-rig");
    assert.equal(shouldPlayWalkSheet(decision({ characterId: "riffle", reducedMotion: true })), false);
    assert.equal(walkSheetFallbackReason(decision({ characterId: "riffle", reducedMotion: true })), "reduced-motion");
    assert.equal(shouldPlayWalkSheet(decision({ characterId: "riffle", roamStage: "chip", sizePx: 24 })), false);
    assert.equal(walkSheetFallbackReason(decision({ characterId: "riffle", roamStage: "chip", sizePx: 24 })), "tiny");
  });

  it("crossfades walk-sheet opacity without overshooting", () => {
    assert.equal(WALK_SHEET_CROSSFADE_SEC, 0.32);
    assert.equal(crossfadeToward(0, 1, 0.32, 0.32), 1);
    assert.equal(crossfadeToward(1, 0, 0.32, 0.32), 0);
    assert.ok(crossfadeToward(0, 1, 0.16, 0.32) > 0.4);
    assert.ok(crossfadeToward(0, 1, 0.16, 0.32) < 0.6);
  });

  it("keeps Moss on the flight sheet for idle and eases flap speed by mode", () => {
    const walk = botWalkClipFor("moss")!;
    assert.equal(spriteSheetPlaybackFps("moss", walk, "sleep", 1), 5);
    assert.equal(spriteSheetPlaybackFps("moss", walk, "idle", 1), 8);
    assert.equal(spriteSheetPlaybackFps("moss", walk, "inspect", 1), 8);
    assert.equal(spriteSheetPlaybackFps("moss", walk, "roam", 1), 12);
    assert.equal(hoverFlightLiftTarget("roam"), 1);
    assert.equal(hoverFlightLiftTarget("anticipate"), 1);
    assert.equal(hoverFlightLiftTarget("idle"), 0);
    assert.equal(hoverFlightLiftTarget("sleep"), 0);
  });

  it("holds a grounded walk cycle until the loop boundary before swapping back to idle", () => {
    assert.equal(walkLoopAtBoundary(0, 12), true);
    assert.equal(walkLoopAtBoundary(11.2, 12), false);
    assert.equal(walkLoopAtBoundary(12, 12), true);
    assert.equal(
      shouldHoldWalkUntilLoopBoundary({
        characterId: "bramble",
        wantWalk: false,
        walkBlend: 1,
        walkPhase: 4.2,
        frames: 12,
      }),
      true,
    );
    assert.equal(
      shouldHoldWalkUntilLoopBoundary({
        characterId: "bramble",
        wantWalk: false,
        walkBlend: 1,
        walkPhase: 12,
        frames: 12,
      }),
      false,
    );
    assert.equal(
      shouldHoldWalkUntilLoopBoundary({
        characterId: "moss",
        wantWalk: false,
        walkBlend: 1,
        walkPhase: 4.2,
        frames: 12,
      }),
      false,
    );
  });
});
