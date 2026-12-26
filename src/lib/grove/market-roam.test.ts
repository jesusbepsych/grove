import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  actorInRowBounds,
  createMarketKeeper,
  defaultMarketLayout,
  homePitchIndexForKeeper,
  homeSpotForKeeper,
  keeperForPitchOrder,
  figureBoxFor,
  figureIntersectsHeader,
  figureWidthPct,
  BARNABY_IDLE_MS,
  BARNABY_IDLE_MS_BEFORE,
  FLICK_IDLE_MS,
  FLICK_IDLE_MS_BEFORE,
  idleDurationMs,
  KEEPER_CROSS_PAUSE_MS,
  KEEPER_DWELL_SCALE,
  KEEPER_PAUSE_RETRY_MS,
  KEEPER_START_DELAY_MS,
  keepersTooClose,
  pathInsideBounds,
  personalityFor,
  planKeeperPath,
  pointInAmountZone,
  resolveKeeperTarget,
  separationPct,
  settleMarketKeeper,
  stepMarketKeeper,
  type MarketKeeperActor,
  type MarketRoamInput,
} from "./market-roam.ts";

function figureWidthFor(id: "barnaby" | "flick", layout: ReturnType<typeof defaultMarketLayout>): number {
  return (figureWidthPct(id, layout) / 100) * layout.groundWidthPx;
}

function input(partial: Partial<MarketRoamInput> = {}): MarketRoamInput {
  return {
    layout: defaultMarketLayout(2, "desktop"),
    reducedMotion: false,
    now: 0,
    random: () => 0.37,
    ...partial,
  };
}

function simulate(actor: MarketKeeperActor, steps: number, partial: Partial<MarketRoamInput> = {}, dt = 32): MarketKeeperActor {
  let next = actor;
  let now = partial.now ?? 0;
  for (let i = 0; i < steps; i += 1) {
    now += dt;
    next = stepMarketKeeper(next, dt, input({ ...partial, now }));
  }
  return next;
}

describe("market keeper home pitches", () => {
  it("maps Barnaby to the first pitch and Flick to the second, by pitch order", () => {
    assert.equal(keeperForPitchOrder(0), "barnaby");
    assert.equal(keeperForPitchOrder(1), "flick");
    assert.equal(keeperForPitchOrder(2), null);
    assert.equal(homePitchIndexForKeeper("barnaby"), 0);
    assert.equal(homePitchIndexForKeeper("flick"), 1);
    const layout = defaultMarketLayout(2, "desktop");
    const barnabyHome = homeSpotForKeeper("barnaby", layout);
    const flickHome = homeSpotForKeeper("flick", layout);
    assert.ok(barnabyHome.x < 50);
    assert.ok(flickHome.x > 50);
    assert.equal(pointInAmountZone(barnabyHome, layout), false);
    assert.equal(pointInAmountZone(flickHome, layout), false);
  });
});

describe("market keeper roam paths", () => {
  it("keeps planned paths and simulated travel inside the Market Row bounds", () => {
    for (const viewport of ["desktop", "compact", "tile"] as const) {
      const layout = defaultMarketLayout(2, viewport);
      for (const id of ["barnaby", "flick"] as const) {
        let actor = createMarketKeeper(id, layout, 7);
        for (let trip = 0; trip < 18; trip += 1) {
          const path = planKeeperPath(actor, layout, () => (trip * 0.17 + (id === "flick" ? 0.4 : 0.1)) % 1);
          assert.equal(pathInsideBounds(path, layout.bounds), true, `${id} ${viewport} path`);
          for (const point of path) {
            assert.equal(pointInAmountZone(point, layout), false, `${id} parked on amount`);
          }
          actor = { ...actor, x: path[path.length - 1]!.x, y: path[path.length - 1]!.y };
        }
        const moved = simulate(createMarketKeeper(id, layout, 19), 240, { layout, random: () => 0.81 });
        assert.equal(actorInRowBounds(moved, layout), true);
        assert.equal(pointInAmountZone({ x: moved.x, y: moved.y }, layout), false);
        assert.equal(figureIntersectsHeader(id, { x: moved.x, y: moved.y }, layout), false);
      }
    }
  });

  it("keeps each figure's bounding box out of the Market Row header", () => {
    for (const viewport of ["desktop", "compact", "tile"] as const) {
      const layout = defaultMarketLayout(2, viewport);
      for (const id of ["barnaby", "flick"] as const) {
        let actor = createMarketKeeper(id, layout, 5);
        for (let step = 0; step < 180; step += 1) {
          actor = stepMarketKeeper(actor, 32, input({ layout, now: step * 32, random: () => 0.63 }));
          const box = figureBoxFor(id, { x: actor.x, y: actor.y }, layout);
          assert.equal(figureIntersectsHeader(id, { x: actor.x, y: actor.y }, layout), false, `${id} ${viewport} header`);
          assert.ok(box.top >= layout.header.bottom - 0.05, `${id} ${viewport} head`);
          assert.ok(box.left >= -0.2, `${id} ${viewport} left clip`);
          assert.ok(box.right <= 100.2, `${id} ${viewport} right clip`);
        }
      }
    }
  });

  it("keeps about 40px of horizontal separation and pauses a crossing path", () => {
    const layout = defaultMarketLayout(2, "desktop");
    const barnaby = createMarketKeeper("barnaby", layout);
    const flick = { ...createMarketKeeper("flick", layout), x: barnaby.x + 1.2, y: barnaby.y };
    assert.equal(keepersTooClose(barnaby, flick, layout), true);
    const resolved = resolveKeeperTarget(flick, { x: barnaby.x, y: flick.y }, barnaby, layout);
    if (resolved.pause) {
      assert.equal(resolved.target.x, flick.x);
    } else {
      assert.equal(keepersTooClose(resolved.target, barnaby, layout), false);
      const gapPx = (Math.abs(resolved.target.x - barnaby.x) / 100) * layout.groundWidthPx
        - (figureWidthFor("barnaby", layout) + figureWidthFor("flick", layout)) / 2;
      assert.ok(gapPx >= 39, `gap ${gapPx}`);
    }
    const path = planKeeperPath(flick, layout, () => 0.2, barnaby);
    const end = path[path.length - 1]!;
    assert.equal(keepersTooClose(end, barnaby, layout) && end.x !== flick.x, false);
  });

  it("keeps stacked and narrow home pitches far enough apart to start a stroll", () => {
    const stacked = defaultMarketLayout(2, "compact");
    stacked.groundWidthPx = 496;
    stacked.pitches = [
      { index: 0, minX: 0, maxX: 100, minY: 2, maxY: 46, amountZone: { minX: 0, maxX: 42, minY: 76, maxY: 96 } },
      { index: 1, minX: 0, maxX: 100, minY: 50, maxY: 96, amountZone: { minX: 0, maxX: 42, minY: 76, maxY: 96 } },
    ];
    stacked.bounds = { minX: 4, maxX: 96, minY: 8, maxY: 90 };
    const stackedBarnaby = homeSpotForKeeper("barnaby", stacked);
    const stackedFlick = homeSpotForKeeper("flick", stacked);
    assert.equal(keepersTooClose(stackedBarnaby, stackedFlick, stacked), false);
    assert.ok(stackedBarnaby.x < stackedFlick.x);

    const tile = defaultMarketLayout(2, "tile");
    tile.groundWidthPx = 334;
    tile.groundHeightPx = 164;
    tile.pitches = [
      { index: 0, minX: 0, maxX: 21.56, minY: 0, maxY: 39, amountZone: { minX: -2, maxX: 23.16, minY: 33.67, maxY: 53.37 } },
      { index: 1, minX: 24.67, maxX: 46.22, minY: 0, maxY: 39, amountZone: { minX: 22.67, maxX: 47.83, minY: 33.67, maxY: 53.37 } },
    ];
    tile.bounds = { minX: 4, maxX: 96, minY: 57.4, maxY: 94 };
    const tileBarnaby = homeSpotForKeeper("barnaby", tile);
    const tileFlick = homeSpotForKeeper("flick", tile);
    assert.equal(keepersTooClose(tileBarnaby, tileFlick, tile), false);
    assert.ok(tileFlick.x - tileBarnaby.x >= separationPct(tile));
  });

  it("gives Barnaby slower heavier motion than Flick", () => {
    const barnaby = personalityFor("barnaby");
    const flick = personalityFor("flick");
    assert.ok(barnaby.speed < flick.speed);
    assert.ok(barnaby.tripMax < flick.tripMax);
    assert.ok(barnaby.idleMs[0] > flick.idleMs[1]);
    assert.ok(barnaby.swayDeg > flick.swayDeg);
    assert.ok(flick.hop > barnaby.hop);
    assert.ok(flick.turnMs < barnaby.turnMs);
  });

  it("lengthens idle and dwell between walks by 35–40% without changing gait", () => {
    assert.ok(KEEPER_DWELL_SCALE >= 1.35 && KEEPER_DWELL_SCALE <= 1.4);
    for (const [before, after] of [
      [BARNABY_IDLE_MS_BEFORE, BARNABY_IDLE_MS],
      [FLICK_IDLE_MS_BEFORE, FLICK_IDLE_MS],
    ] as const) {
      for (let i = 0; i < 2; i += 1) {
        const ratio = after[i]! / before[i]!;
        assert.ok(ratio >= 1.35 && ratio <= 1.4, `idle ratio ${ratio}`);
      }
    }
    assert.deepEqual(personalityFor("barnaby").idleMs, BARNABY_IDLE_MS);
    assert.deepEqual(personalityFor("flick").idleMs, FLICK_IDLE_MS);
    assert.equal(personalityFor("barnaby").speed, 7.4);
    assert.equal(personalityFor("flick").speed, 17.8);
    assert.equal(personalityFor("barnaby").turnMs, 320);
    assert.equal(personalityFor("flick").turnMs, 90);
    assert.ok(BARNABY_IDLE_MS[0] > FLICK_IDLE_MS[1]);
    assert.ok(idleDurationMs("barnaby", () => 0) > idleDurationMs("flick", () => 1));
    assert.notEqual(idleDurationMs("flick", () => 0.2), idleDurationMs("flick", () => 0.8));
    assert.equal(KEEPER_PAUSE_RETRY_MS, Math.round(420 * KEEPER_DWELL_SCALE));
    assert.equal(KEEPER_CROSS_PAUSE_MS, Math.round(380 * KEEPER_DWELL_SCALE));
    assert.equal(KEEPER_START_DELAY_MS, Math.round(400 * KEEPER_DWELL_SCALE));
  });
});

describe("market keeper reduced motion", () => {
  it("settles both keepers on the idle stills at their home pitches", () => {
    const layout = defaultMarketLayout(2, "desktop");
    const barnaby = settleMarketKeeper(createMarketKeeper("barnaby", layout), layout);
    const flick = settleMarketKeeper(createMarketKeeper("flick", layout), layout);
    assert.deepEqual({ x: barnaby.x, y: barnaby.y }, homeSpotForKeeper("barnaby", layout));
    assert.deepEqual({ x: flick.x, y: flick.y }, homeSpotForKeeper("flick", layout));
    assert.equal(barnaby.mode, "rest");
    assert.equal(flick.mode, "rest");
    const held = stepMarketKeeper(barnaby, 32, input({ reducedMotion: true, now: 32 }));
    assert.equal(held.mode, "rest");
    assert.deepEqual({ x: held.x, y: held.y }, homeSpotForKeeper("barnaby", layout));
  });
});

describe("market row keeper contract", () => {
  it("removes Ledger from the Market Row and keeps the pitch as one tab stop", () => {
    const market = readFileSync(new URL("../../components/grove/market-row.tsx", import.meta.url), "utf8");
    const keepers = readFileSync(new URL("../../components/grove/market-keepers.tsx", import.meta.url), "utf8");
    const bots = readFileSync(new URL("../../routes/bots.tsx", import.meta.url), "utf8");
    assert.doesNotMatch(market, /LEDGER_BOT/);
    assert.doesNotMatch(market, /market-pitch-owl/);
    assert.doesNotMatch(market, /<Robot/);
    assert.match(market, /<MarketKeepers/);
    assert.match(keepers, /pointer-events: none|aria-hidden="true"/);
    assert.match(keepers, /data-market-keeper=\{id\}/);
    assert.match(market, /data-market-header/);
    assert.match(keepers, /zIndex/);
    assert.match(bots, /resolveBotCharacter/);
    assert.match(bots, /ledger/);
  });
});
