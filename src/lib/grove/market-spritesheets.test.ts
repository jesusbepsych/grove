import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  MARKET_KEEPER_IDS,
  MARKET_KEEPERS,
  marketIdleClipFor,
  marketIdleSheetSrc,
  marketKeeperFor,
  marketShadowSrc,
  marketSpriteFrameIndex,
  marketSpriteFrameSourceRect,
  marketStillSrc,
  marketWalkClipFor,
  marketWalkSheetFlip,
  marketWalkSheetSrc,
  shouldPlayMarketSheet,
} from "./market-spritesheets.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");

function webpSize(file: string): { width: number; height: number } {
  const bytes = readFileSync(join(root, "public/market", file));
  assert.equal(bytes.subarray(0, 4).toString("ascii"), "RIFF");
  assert.equal(bytes.subarray(8, 12).toString("ascii"), "WEBP");
  const fourcc = bytes.subarray(12, 16).toString("ascii");
  if (fourcc === "VP8X") {
    return {
      width: 1 + bytes[24]! + (bytes[25]! << 8) + (bytes[26]! << 16),
      height: 1 + bytes[27]! + (bytes[28]! << 8) + (bytes[29]! << 16),
    };
  }
  throw new Error(`${file} is not a VP8X WebP`);
}

function hashFile(file: string): string {
  return createHash("sha256").update(readFileSync(join(root, "public/market", file))).digest("hex");
}

describe("market keeper sprite registry", () => {
  it("registers Barnaby and Flick stills, shadows, walk sheets, and idle sheets", () => {
    assert.deepEqual([...MARKET_KEEPER_IDS], ["barnaby", "flick"]);
    assert.equal(MARKET_KEEPERS.barnaby.accent, "#1A6E4E");
    assert.equal(MARKET_KEEPERS.flick.accent, "#6B1D24");

    const barnabyWalk = marketWalkClipFor("barnaby");
    const barnabyIdle = marketIdleClipFor("barnaby");
    assert.ok(barnabyWalk);
    assert.ok(barnabyIdle);
    assert.equal(barnabyWalk.src, "/market/barnaby-walk-sheet.webp");
    assert.equal(barnabyIdle.src, "/market/barnaby-idle-sheet.webp");
    assert.equal(barnabyWalk.frames, 12);
    assert.equal(barnabyWalk.frameWidth, 320);
    assert.equal(barnabyWalk.frameHeight, 320);
    assert.equal(barnabyWalk.fps, 12);
    assert.equal(barnabyIdle.fps, 10);
    assert.equal(barnabyWalk.naturalFacing, "right");
    assert.equal(barnabyWalk.baselineYRatio, 306 / 320);

    const flickWalk = marketWalkClipFor("flick");
    const flickIdle = marketIdleClipFor("flick");
    assert.ok(flickWalk);
    assert.ok(flickIdle);
    assert.equal(flickWalk.src, "/market/flick-walk-sheet.webp");
    assert.equal(flickIdle.src, "/market/flick-idle-sheet.webp");
    assert.equal(flickWalk.fps, 10);
    assert.equal(flickIdle.fps, 7);
    assert.equal(flickWalk.naturalFacing, "right");
    assert.equal(marketWalkSheetSrc("barnaby", { baseUrl: "/" }), "/market/barnaby-walk-sheet.webp");
    assert.equal(marketIdleSheetSrc("flick", { baseUrl: "/grove/" }), "/grove/market/flick-idle-sheet.webp");
    assert.equal(marketStillSrc("barnaby", { baseUrl: "/" }), "/market/barnaby.webp");
    assert.equal(marketShadowSrc("flick", { baseUrl: "/" }), "/market/flick-shadow.webp");
    assert.equal(marketWalkClipFor("ledger"), undefined);
    assert.equal(marketKeeperFor("ledger"), undefined);
  });

  it("keeps the approved market WebPs on disk at the specified sizes", () => {
    assert.equal(existsSync(join(root, "public/market/lineup.png")), false);
    assert.equal(existsSync(join(root, "public/market/market-row-scene-mock.png")), false);
    assert.deepEqual(webpSize("barnaby.webp"), { width: 398, height: 560 });
    assert.deepEqual(webpSize("flick.webp"), { width: 343, height: 640 });
    assert.deepEqual(webpSize("barnaby-shadow.webp"), { width: 210, height: 52 });
    assert.deepEqual(webpSize("flick-shadow.webp"), { width: 148, height: 34 });
    for (const file of [
      "barnaby-walk-sheet.webp",
      "barnaby-idle-sheet.webp",
      "flick-walk-sheet.webp",
      "flick-idle-sheet.webp",
    ]) {
      assert.deepEqual(webpSize(file), { width: 3840, height: 320 });
    }
    assert.equal(hashFile("barnaby.webp"), "4dfd4dbf661ccac2c789b057c4fbaee9c97e68907eb0cf48086696ef6f21d80e");
    assert.equal(hashFile("barnaby-walk-sheet.webp"), "c80856f52f714191568ac4602cd906fd04bd0c0e48e0a20d09a556d6afcc1794");
    assert.equal(hashFile("barnaby-idle-sheet.webp"), "1c5a6d219ce9b4f5e6839bac717b86110b1c3f1d74ae0cdad14f26a081b2a51b");
    assert.equal(hashFile("barnaby-shadow.webp"), "85e82f50c9caf6797e81b256327d17cb4e06dcba65b7e6fea236122f4c36d9ea");
    assert.equal(hashFile("flick.webp"), "d8d928e4580145953096cebd1954403cee0a35334d7eca5b96919fc23cc936a1");
    assert.equal(hashFile("flick-walk-sheet.webp"), "4490e6850eeb7a46b58c41c01b7502fccb4db9fe68e6ce9f241ad8ba7c152d6f");
    assert.equal(hashFile("flick-idle-sheet.webp"), "1c35bf90dce2c636298ae1b8aa7c6037dc4af16d18527484598604b0711f4e2c");
    assert.equal(hashFile("flick-shadow.webp"), "263db65bc4affacb7db27bc088fe35df0ad108d3c3902ed9f04a605cd0ff6d30");
  });

  it("reuses the shared sprite-sheet engine for frames and facing", () => {
    const clip = marketWalkClipFor("barnaby");
    assert.ok(clip);
    assert.equal(marketSpriteFrameIndex(0, clip.fps, clip.frames), 0);
    assert.equal(marketSpriteFrameIndex(1, 12, 12), 0);
    const source = marketSpriteFrameSourceRect(clip, 3);
    assert.deepEqual(source, { sx: 960, sy: 0, sw: 320, sh: 320 });
    assert.equal(marketWalkSheetFlip(1, "right"), 1);
    assert.equal(marketWalkSheetFlip(-1, "right"), -1);
    assert.equal(
      shouldPlayMarketSheet({ keeperId: "flick", walking: true, sheetLoaded: true, reducedMotion: false }),
      true,
    );
    assert.equal(
      shouldPlayMarketSheet({ keeperId: "flick", walking: false, sheetLoaded: true, reducedMotion: true }),
      false,
    );
  });
});
