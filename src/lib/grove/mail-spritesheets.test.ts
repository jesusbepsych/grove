import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { MAIL_PERSONAS } from "./mail.ts";
import {
  MAIL_IDLE_CONTENT_TOP,
  MAIL_IDLE_GROUND_Y,
  MAIL_SPRITE_SHEETS,
  alignedMailWalkDrawRect,
  mailSpriteFrameIndex,
  mailSpriteFrameSourceRect,
  mailSpriteSheetFor,
  mailSvgMeetFrame,
  mailWalkClipFor,
  mailWalkFrameWrap,
  mailWalkSheetFallbackReason,
  mailWalkSheetFlip,
  mailWalkSheetSrc,
  shouldPlayMailWalkSheet,
  type MailWalkSheetDecisionInput,
} from "./mail-spritesheets.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");

function decision(partial: Partial<MailWalkSheetDecisionInput> = {}): MailWalkSheetDecisionInput {
  return {
    persona: "everyday",
    walking: true,
    sheetLoaded: true,
    reducedMotion: false,
    indoor: false,
    pose: "idle",
    ...partial,
  };
}

function assertWalkSheetAsset(file: string, hash: string) {
  const bytes = readFileSync(join(root, "public/mailroom", file));
  const digest = createHash("sha256").update(bytes).digest("hex");
  assert.equal(digest, hash);
  assert.equal(bytes.subarray(0, 4).toString("ascii"), "RIFF");
  assert.equal(bytes.subarray(8, 12).toString("ascii"), "WEBP");
  const width = 1 + bytes[24]! + (bytes[25]! << 8) + (bytes[26]! << 16);
  const height = 1 + bytes[27]! + (bytes[28]! << 8) + (bytes[29]! << 16);
  assert.equal(width, 3840);
  assert.equal(height, 320);
}

describe("mail sprite-sheet registry", () => {
  it("configures the 3 Mailroom humans' approved 12-frame walk sheets", () => {
    for (const persona of MAIL_PERSONAS) {
      const clip = mailWalkClipFor(persona);
      assert.ok(clip, persona);
      assert.equal(clip.src, `/mailroom/mailroom-${persona}-walk-sheet.webp`);
      assert.equal(clip.frames, 12);
      assert.equal(clip.frameWidth, 320);
      assert.equal(clip.frameHeight, 320);
      assert.equal(clip.fps, 12);
      assert.equal(clip.naturalFacing, "right");
      assert.equal(clip.baselineYRatio, 306 / 320);
      assert.equal(clip.contentTopRatio, 55 / 320);
      assert.equal(mailWalkSheetSrc(persona, { baseUrl: "/" }), `/mailroom/mailroom-${persona}-walk-sheet.webp`);
      assert.equal(mailWalkSheetSrc(persona, { baseUrl: "/grove/" }), `/grove/mailroom/mailroom-${persona}-walk-sheet.webp`);
      assert.ok(mailSpriteSheetFor(persona), persona);
    }
    assert.deepEqual(Object.keys(MAIL_SPRITE_SHEETS), ["everyday", "scholar", "studio"]);
    assert.equal(MAIL_PERSONAS.length, 3);
    assert.equal(mailWalkClipFor("bramble"), undefined);
    assert.equal(mailWalkSheetSrc("bramble"), null);
  });

  it("keeps the approved transparent walk sheets on disk at 3840×320", () => {
    assertWalkSheetAsset("mailroom-everyday-walk-sheet.webp", "78646bc82bf11518e9305c6cdacd59c391d845bf4325c6405ca2e716038cead3");
    assertWalkSheetAsset("mailroom-scholar-walk-sheet.webp", "fc6ebaf6ec35bc0d8060c4f6e77f901026eb050384088a6e3989ce1bf0c6bc09");
    assertWalkSheetAsset("mailroom-studio-walk-sheet.webp", "4aae5272ad127a520c82b6138de908a4827f21a97fd8cd72e9042524930bdeff");
  });

  it("leaves the 7 bot walk sheets registered separately", () => {
    const bots = readFileSync(join(root, "src/lib/grove/bot-spritesheets.ts"), "utf8");
    assert.match(bots, /bramble-walk-sheet\.webp/);
    assert.match(bots, /moss-walk-sheet\.webp/);
    assert.doesNotMatch(bots, /mailroom-/);
    assert.doesNotMatch(bots, /everyday/);
  });
});

describe("mail sprite-sheet frame math", () => {
  it("wraps 12-frame playback at 12 fps", () => {
    assert.equal(mailWalkFrameWrap(0, 12), 0);
    assert.equal(mailWalkFrameWrap(11, 12), 11);
    assert.equal(mailWalkFrameWrap(12, 12), 0);
    assert.equal(mailWalkFrameWrap(25, 12), 1);
    assert.equal(mailWalkFrameWrap(-1, 12), 11);
    assert.equal(mailSpriteFrameIndex(0, 12, 12), 0);
    assert.equal(mailSpriteFrameIndex(1 / 12, 12, 12), 1);
    assert.equal(mailSpriteFrameIndex(11 / 12, 12, 12), 11);
    assert.equal(mailSpriteFrameIndex(12 / 12, 12, 12), 0);
    assert.equal(mailSpriteFrameIndex(13 / 12, 12, 12), 1);
  });

  it("crops each horizontal 320px frame and wraps the source rect", () => {
    for (const persona of MAIL_PERSONAS) {
      const clip = mailWalkClipFor(persona)!;
      assert.deepEqual(mailSpriteFrameSourceRect(clip, 0), { sx: 0, sy: 0, sw: 320, sh: 320 });
      assert.deepEqual(mailSpriteFrameSourceRect(clip, 5), { sx: 1600, sy: 0, sw: 320, sh: 320 });
      assert.deepEqual(mailSpriteFrameSourceRect(clip, 12), { sx: 0, sy: 0, sw: 320, sh: 320 });
      assert.deepEqual(mailSpriteFrameSourceRect(clip, -1), { sx: 3520, sy: 0, sw: 320, sh: 320 });
    }
  });

  it("keeps the existing right-facing art and flips only when the courier faces left", () => {
    assert.equal(mailWalkSheetFlip(1), 1);
    assert.equal(mailWalkSheetFlip(-1), -1);
    for (const persona of MAIL_PERSONAS) {
      assert.equal(mailWalkClipFor(persona)!.naturalFacing, "right");
    }
  });

  it("aligns walk feet and standing height to the idle SVG figure", () => {
    for (const persona of MAIL_PERSONAS) {
      const clip = mailWalkClipFor(persona)!;
      for (const [cssW, cssH] of [
        [86.4, 100.8],
        [102.4, 120],
      ] as const) {
        const meet = mailSvgMeetFrame(cssW, cssH);
        const walk = alignedMailWalkDrawRect({ cssW, cssH, persona, clip });
        const idleFootY = meet.oy + MAIL_IDLE_GROUND_Y * meet.scale;
        const idleCharH = (MAIL_IDLE_GROUND_Y - MAIL_IDLE_CONTENT_TOP[persona]) * meet.scale;
        const walkFootY = walk.dy + clip.baselineYRatio * walk.dh;
        const walkCharH = (clip.baselineYRatio - (clip.contentTopRatio ?? 0)) * walk.dh;
        assert.ok(Math.abs(walkFootY - idleFootY) < 0.01, persona);
        assert.ok(Math.abs(walkCharH - idleCharH) < 0.01, persona);
        assert.ok(Math.abs(walk.dx + walk.dw / 2 - cssW / 2) < 0.01, persona);
      }
    }
  });
});

describe("mail sprite-sheet fallback", () => {
  it("plays configured walk sheets only while a courier is walking", () => {
    for (const persona of MAIL_PERSONAS) {
      assert.equal(shouldPlayMailWalkSheet(decision({ persona })), true);
      assert.equal(mailWalkSheetFallbackReason(decision({ persona })), null);
    }
  });

  it("keeps the SVG for idle, inside-house, loading, reduced motion, and unknown personas", () => {
    assert.equal(shouldPlayMailWalkSheet(decision({ walking: false })), false);
    assert.equal(mailWalkSheetFallbackReason(decision({ walking: false })), "idle-svg");
    assert.equal(shouldPlayMailWalkSheet(decision({ indoor: true, walking: false, pose: "sleep" })), false);
    assert.equal(mailWalkSheetFallbackReason(decision({ indoor: true, walking: false, pose: "sleep" })), "inside-house");
    assert.equal(shouldPlayMailWalkSheet(decision({ pose: "sleep" })), false);
    assert.equal(mailWalkSheetFallbackReason(decision({ pose: "sleep" })), "inside-house");
    assert.equal(shouldPlayMailWalkSheet(decision({ sheetLoaded: false })), false);
    assert.equal(mailWalkSheetFallbackReason(decision({ sheetLoaded: false })), "loading");
    assert.equal(shouldPlayMailWalkSheet(decision({ reducedMotion: true })), false);
    assert.equal(mailWalkSheetFallbackReason(decision({ reducedMotion: true })), "reduced-motion");
    assert.equal(shouldPlayMailWalkSheet(decision({ persona: "scholar", walking: false })), false);
    assert.equal(shouldPlayMailWalkSheet(decision({ persona: "studio", reducedMotion: true })), false);
    assert.equal(shouldPlayMailWalkSheet(decision({ persona: "bramble" })), false);
    assert.equal(mailWalkSheetFallbackReason(decision({ persona: "bramble" })), "unconfigured");
  });

  it("wires the Mailroom courier to the walk sheet without dropping idle SVG states", () => {
    const courier = readFileSync(new URL("../../components/grove/mail-couriers.tsx", import.meta.url), "utf8");
    const stage = readFileSync(new URL("../../components/grove/mail-stage.tsx", import.meta.url), "utf8");
    const styles = readFileSync(new URL("../../styles.css", import.meta.url), "utf8");
    assert.match(courier, /shouldPlayMailWalkSheet/);
    assert.match(courier, /mailWalkSheetSrc/);
    assert.match(courier, /alignedMailWalkDrawRect/);
    assert.match(courier, /mail-courier-walk/);
    assert.match(courier, /mail-shadow/);
    assert.match(courier, /data-walk-sheet/);
    assert.match(stage, /walking=\{walking\}/);
    assert.match(stage, /reducedMotion/);
    assert.match(styles, /\.mail-courier-walk/);
    assert.match(styles, /data-walk-sheet="playing"/);
  });
});
