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
  pathInsideBounds,
  personalityFor,
  planKeeperPath,
  pointInAmountZone,
  settleMarketKeeper,
  stepMarketKeeper,
  type MarketKeeperActor,
  type MarketRoamInput,
} from "./market-roam.ts";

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
      }
    }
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
    assert.match(bots, /resolveBotCharacter/);
    assert.match(bots, /ledger/);
  });
});
