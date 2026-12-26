import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { BOT_CHARACTER_IDS } from "./bot-characters.ts";
import {
  BOT_GAIT_PROFILES,
  actorInBounds,
  allGaitProfiles,
  beginBotTap,
  createBotRoam,
  gaitSignature,
  restSpotFor,
  roamBoundsFor,
  roamStageForSize,
  settleBotRoam,
  stepBotRoam,
  type BotRoamActor,
  type BotRoamInput,
} from "./bot-roam.ts";

function input(partial: Partial<BotRoamInput> = {}): BotRoamInput {
  return {
    pose: "idle",
    reducedMotion: false,
    now: 0,
    random: () => 0.91,
    ...partial,
  };
}

function simulate(actor: BotRoamActor, steps: number, partial: Partial<BotRoamInput> = {}, dt = 32): BotRoamActor {
  let next = actor;
  let now = partial.now ?? 0;
  for (let i = 0; i < steps; i += 1) {
    now += dt;
    next = stepBotRoam(next, dt, input({ ...partial, now }));
  }
  return next;
}

describe("bot gait profiles", () => {
  it("gives all eight bots distinct locomotion gaits", () => {
    const signatures = allGaitProfiles().map(gaitSignature);
    assert.equal(new Set(signatures).size, BOT_CHARACTER_IDS.length);
    assert.equal(BOT_GAIT_PROFILES.bramble.gait, "march");
    assert.equal(BOT_GAIT_PROFILES.snip.gait, "hop-dart");
    assert.equal(BOT_GAIT_PROFILES.ember.gait, "trot");
    assert.equal(BOT_GAIT_PROFILES.ledger.gait, "glide-step");
    assert.equal(BOT_GAIT_PROFILES.pippin.gait, "frog-leap");
    assert.equal(BOT_GAIT_PROFILES.moss.gait, "aerial");
    assert.equal(BOT_GAIT_PROFILES.tallow.gait, "patrol");
    assert.equal(BOT_GAIT_PROFILES.riffle.gait, "hare-bound");
    assert.equal(BOT_GAIT_PROFILES.moss.aerial, true);
    assert.equal(BOT_GAIT_PROFILES.pippin.hopArc, true);
    assert.equal(BOT_GAIT_PROFILES.riffle.hopArc, true);
    assert.ok(BOT_GAIT_PROFILES.snip.speed > BOT_GAIT_PROFILES.tallow.speed);
    assert.ok(BOT_GAIT_PROFILES.riffle.speed > BOT_GAIT_PROFILES.ember.speed);
    assert.ok(BOT_GAIT_PROFILES.ledger.speed < BOT_GAIT_PROFILES.ember.speed);
  });
});

describe("bot roaming bounds and stages", () => {
  it("keeps every bot inside room and stage bounds while roaming", () => {
    for (const id of BOT_CHARACTER_IDS) {
      for (const stage of ["room", "strip", "portrait"] as const) {
        let actor = createBotRoam(id, stage, "idle", 3);
        actor = simulate(actor, 180, { pose: "idle", random: () => 0.97 });
        assert.equal(actorInBounds(actor), true, `${id} ${stage} left bounds at ${actor.x},${actor.y}`);
        const bounds = roamBoundsFor(stage, id);
        assert.ok(actor.x >= bounds.minX && actor.x <= bounds.maxX);
        assert.ok(actor.y >= bounds.minY && actor.y <= bounds.maxY);
      }
    }
  });

  it("lets Moss fly a 2D aerial band while grounded bots stay on the floor", () => {
    let moss = createBotRoam("moss", "room", "idle", 4);
    let bramble = createBotRoam("bramble", "room", "idle", 4);
    const mossYs = new Set<number>();
    const floorYs = new Set<number>();
    for (let i = 0; i < 220; i += 1) {
      moss = stepBotRoam(moss, 32, input({ now: i * 32, pose: "idle", random: () => 0.83 }));
      bramble = stepBotRoam(bramble, 32, input({ now: i * 32, pose: "idle", random: () => 0.83 }));
      mossYs.add(Math.round(moss.y));
      floorYs.add(Math.round(bramble.y));
      const mossBounds = roamBoundsFor("room", "moss");
      const floorBounds = roamBoundsFor("room", "bramble");
      assert.ok(moss.y >= mossBounds.minY && moss.y <= mossBounds.maxY);
      assert.ok(bramble.y >= floorBounds.minY && bramble.y <= floorBounds.maxY);
    }
    assert.ok(mossYs.size > 3, "Moss should travel vertically");
    assert.ok([...floorYs].every((y) => y >= 82 && y <= 86), "grounded bots stay on the floor band");
    assert.ok(Math.max(...mossYs) - Math.min(...mossYs) > 6);
  });

  it("moves roaming bots across their rooms over time", () => {
    for (const id of BOT_CHARACTER_IDS) {
      const start = createBotRoam(id, "room", "idle", 8);
      const next = simulate(start, 90, { pose: "working", random: () => 0.99 });
      const moved = Math.hypot(next.x - start.x, next.y - start.y);
      assert.ok(moved > 2, `${id} barely moved: ${moved}`);
    }
  });

  it("settles sleeping bots into a cozy rest spot", () => {
    for (const id of BOT_CHARACTER_IDS) {
      let actor = createBotRoam(id, "room", "idle", 2);
      actor = simulate(actor, 40, { pose: "idle", random: () => 0.99 });
      actor = simulate(actor, 180, { pose: "sleeping", random: () => 0.2 });
      const rest = restSpotFor("room", id);
      assert.equal(actor.mode, "sleep");
      assert.ok(Math.hypot(actor.x - rest.x, actor.y - rest.y) < 1.2, `${id} did not settle`);
    }
  });

  it("disables spatial roaming when prefers-reduced-motion is on", () => {
    for (const id of BOT_CHARACTER_IDS) {
      const start = createBotRoam(id, "room", "working", 5);
      const settled = settleBotRoam(start, input({ pose: "working", reducedMotion: true, now: 10 }));
      const next = stepBotRoam(start, 400, input({ pose: "working", reducedMotion: true, now: 400 }));
      const rest = restSpotFor("room", id);
      assert.equal(next.x, rest.x);
      assert.equal(next.y, rest.y);
      assert.equal(settled.mode, "rest");
      assert.equal(next.facing, 1);
    }
  });

  it("keeps tiny chips static and maps larger stages to bounded roam", () => {
    assert.equal(roamStageForSize(20), "chip");
    assert.equal(roamStageForSize(32), "chip");
    assert.equal(roamStageForSize(48), "strip");
    assert.equal(roamStageForSize(56), "portrait");
    assert.equal(roamStageForSize(64), "portrait");
    assert.equal(roamStageForSize(120, true), "room");
    const chip = simulate(createBotRoam("snip", "chip", "idle"), 40, { pose: "idle" });
    assert.equal(chip.x, 50);
    assert.equal(chip.y, 50);
  });

  it("leans into an anticipation beat before departing a room waypoint", () => {
    let actor = createBotRoam("bramble", "room", "idle", 1);
    actor = { ...actor, mode: "idle", modeUntil: 0 };
    actor = stepBotRoam(actor, 16, input({ now: 16, pose: "idle", random: () => 0.99 }));
    assert.equal(actor.mode, "anticipate");
    actor = stepBotRoam(actor, 16, input({ now: 40, pose: "idle", random: () => 0.99 }));
    assert.equal(actor.mode, "anticipate");
    actor = stepBotRoam(actor, 16, input({ now: 400, pose: "idle", random: () => 0.2 }));
    assert.ok(actor.mode === "roam" || actor.mode === "turn");
  });

  it("pauses at a room landmark to inspect instead of immediately walking on", () => {
    let actor = createBotRoam("ledger", "room", "idle", 2);
    actor = {
      ...actor,
      mode: "roam",
      x: 30,
      y: 84,
      targetX: 30,
      targetY: 84,
    };
    actor = stepBotRoam(actor, 32, input({ now: 32, pose: "idle", random: () => 0.1 }));
    assert.equal(actor.mode, "inspect");
    assert.ok(actor.landmarkId);
  });

  it("lets a tap interrupt a roam pause and then resume", () => {
    let actor = createBotRoam("ember", "room", "idle", 1);
    actor = { ...actor, mode: "idle", modeUntil: 5000 };
    actor = beginBotTap(actor, 100, 800);
    assert.equal(actor.mode, "tap");
    actor = stepBotRoam(actor, 32, input({ now: 200, pose: "idle" }));
    assert.equal(actor.mode, "tap");
    actor = stepBotRoam(actor, 32, input({ now: 1000, pose: "idle", random: () => 0.99 }));
    assert.notEqual(actor.mode, "tap");
  });
});
