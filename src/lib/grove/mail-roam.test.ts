import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  COTTAGES,
  NEIGHBORHOOD_PATHS,
  PROXIMITY,
  WAVE_COOLDOWN_MS,
  WAVE_MS,
  canGreet,
  createMailScene,
  pointOnPath,
  roamSpeed,
  sceneDistance,
  settleMailScene,
  stepMailScene,
  type CourierActor,
  type MailSceneInput,
} from "./mail-roam.ts";

const CAST = [
  { id: "jesusschool711@gmail.com", persona: "everyday" as const },
  { id: "jesus913@ucsb.edu", persona: "scholar" as const },
  { id: "doulakit@vigilplace.com", persona: "studio" as const },
];

function input(partial: Partial<MailSceneInput> = {}): MailSceneInput {
  return {
    unreadById: {
      "jesusschool711@gmail.com": 2,
      "jesus913@ucsb.edu": 2,
      "doulakit@vigilplace.com": 5,
    },
    selectedId: null,
    reducedMotion: false,
    random: () => 0.99,
    ...partial,
  };
}

function placeOnMain(actor: CourierActor, progress: number, dir: 1 | -1 = 1): CourierActor {
  const point = pointOnPath(NEIGHBORHOOD_PATHS[0]!, progress);
  return {
    ...actor,
    pathIndex: 0,
    progress,
    dir,
    facing: dir,
    x: point.x,
    y: point.y,
    mode: "idle",
    indoor: false,
    opacity: 1,
    modeUntil: 60_000,
  };
}

describe("mail neighborhood roaming", () => {
  it("walks faster when a courier has a heavier unread stack", () => {
    assert.equal(roamSpeed(0) > 0, true);
    assert.equal(roamSpeed(2, "everyday"), roamSpeed(5, "everyday"));
    assert.equal(roamSpeed(1, "everyday"), roamSpeed(9, "everyday"));
    assert.equal(roamSpeed(9, "everyday") < roamSpeed(12, "everyday"), true);
    assert.equal(roamSpeed(15, "scholar") < roamSpeed(16, "scholar"), true);
    assert.equal(roamSpeed(2, "studio") < roamSpeed(5, "studio"), true);
    assert.equal(roamSpeed(1, "studio"), roamSpeed(3, "studio"));
    assert.equal(roamSpeed(5, "studio") < roamSpeed(12, "studio"), true);
    assert.equal(roamSpeed(2, "scholar") < roamSpeed(2, "studio"), true);
  });

  it("moves roaming couriers across the shared neighborhood", () => {
    const start = createMailScene(CAST);
    const next = stepMailScene(start, 400, 400, input({ random: () => 0.99 }));
    assert.equal(
      next.actors.some((actor, index) => actor.x !== start.actors[index]?.x || actor.y !== start.actors[index]?.y),
      true,
    );
    assert.equal(
      next.actors.every((actor) => actor.mode === "roam" || actor.mode === "idle"),
      true,
    );
  });

  it("lets couriers pause instead of pacing without rest", () => {
    let scene = createMailScene(CAST);
    const calm = input({ random: () => 0.2 });
    let paused = false;
    for (let i = 0; i < 220; i += 1) {
      scene = stepMailScene(scene, 48, i * 48, calm);
      if (scene.actors.some((actor) => actor.mode === "idle")) paused = true;
    }
    assert.equal(paused, true);
  });

  it("sends a caught-up courier into their cottage, opening then shutting the door", () => {
    let scene = createMailScene(CAST);
    const sleepy = input({
      unreadById: {
        "jesusschool711@gmail.com": 0,
        "jesus913@ucsb.edu": 2,
        "doulakit@vigilplace.com": 2,
      },
      random: () => 0.99,
    });
    let sawOpen = false;
    for (let i = 0; i < 260; i += 1) {
      scene = stepMailScene(scene, 48, i * 48, sleepy);
      if (scene.doors.everyday.open > 0.5) sawOpen = true;
    }
    const everyday = scene.actors.find((actor) => actor.persona === "everyday");
    assert.equal(sawOpen, true);
    assert.equal(everyday?.mode, "inside");
    assert.equal(everyday?.indoor, true);
    assert.equal(sceneDistance(everyday!, COTTAGES.everyday.inside) < 0.05, true);
    assert.equal(scene.doors.everyday.open < 0.08, true);
    assert.equal(scene.doors.everyday.occupantId, everyday?.id);
    assert.equal(scene.actors.find((actor) => actor.persona === "scholar")?.indoor, false);
  });

  it("asks a packed inbox courier to hop or wave for attention", () => {
    let scene = createMailScene(CAST);
    const packed = input({
      unreadById: {
        "jesusschool711@gmail.com": 2,
        "jesus913@ucsb.edu": 2,
        "doulakit@vigilplace.com": 12,
      },
      random: () => 0,
    });
    let attention = false;
    for (let i = 0; i < 240; i += 1) {
      scene = stepMailScene(scene, 48, i * 48, packed);
      const studio = scene.actors.find((actor) => actor.persona === "studio");
      if (studio?.mode === "attention") attention = true;
    }
    assert.equal(attention, true);
  });

  it("freezes the selected courier while the others keep roaming", () => {
    const start = createMailScene(CAST);
    const selectedId = "jesus913@ucsb.edu";
    const frozen = stepMailScene(start, 16, 16, input({ selectedId }));
    const later = stepMailScene(frozen, 400, 416, input({ selectedId }));
    const scholarStart = frozen.actors.find((actor) => actor.id === selectedId)!;
    const scholarLater = later.actors.find((actor) => actor.id === selectedId)!;
    const everydayStart = frozen.actors.find((actor) => actor.persona === "everyday")!;
    const everydayLater = later.actors.find((actor) => actor.persona === "everyday")!;
    assert.equal(scholarLater.mode, "selected");
    assert.equal(scholarLater.facing, 1);
    assert.equal(scholarLater.x, scholarStart.x);
    assert.equal(scholarLater.y, scholarStart.y);
    assert.equal(everydayLater.x !== everydayStart.x || everydayLater.y !== everydayStart.y, true);
  });

  it("sometimes greets nearby couriers, and otherwise lets them pass", () => {
    const start = createMailScene(CAST);
    start.actors = start.actors.map((actor, index) => {
      if (index === 0) return placeOnMain(actor, 22, 1);
      if (index === 1) return placeOnMain(actor, 28, -1);
      return actor;
    });
    assert.equal(sceneDistance(start.actors[0]!, start.actors[1]!) < PROXIMITY, true);

    const passed = stepMailScene(start, 16, 1000, input({ random: () => 0.99 }));
    assert.equal(passed.actors[0]?.mode === "wave", false);
    assert.equal(passed.actors[1]?.mode === "wave", false);

    const waved = stepMailScene(start, 16, 1000, input({ random: () => 0 }));
    assert.equal(waved.actors[0]?.mode, "wave");
    assert.equal(waved.actors[1]?.mode, "wave");
    assert.equal(waved.actors[0]?.partnerId, waved.actors[1]?.id);
    assert.equal(waved.actors[0]?.facing, 1);
    assert.equal(waved.actors[1]?.facing, -1);

    const afterWave = stepMailScene(waved, 16, 1000 + WAVE_MS + 20, input({ random: () => 0 }));
    assert.equal(afterWave.actors[0]?.mode === "wave", false);
    assert.equal(canGreet(afterWave.actors[0]!, 1000 + WAVE_MS + 20, input()), false);

    const closeAgain = {
      ...afterWave,
      actors: afterWave.actors.map((actor, index) => {
        if (index === 0) return placeOnMain(actor, 22, 1);
        if (index === 1) return placeOnMain(actor, 28, -1);
        return actor;
      }),
    };
    const duringCooldown = stepMailScene(closeAgain, 16, 1000 + WAVE_MS + 40, input({ random: () => 0 }));
    assert.equal(duringCooldown.actors[0]?.mode === "wave", false);
    assert.equal(duringCooldown.actors[1]?.mode === "wave", false);

    const cooled = stepMailScene(
      closeAgain,
      16,
      1000 + WAVE_MS + WAVE_COOLDOWN_MS + 40,
      input({ random: () => 0 }),
    );
    assert.equal(cooled.actors[0]?.mode, "wave");
    assert.equal(cooled.actors[1]?.mode, "wave");
  });

  it("keeps reduced-motion couriers still, with empty inboxes indoors", () => {
    const start = createMailScene(CAST);
    const settled = settleMailScene(
      start,
      input({
        reducedMotion: true,
        unreadById: {
          "jesusschool711@gmail.com": 0,
          "jesus913@ucsb.edu": 1,
          "doulakit@vigilplace.com": 4,
        },
      }),
    );
    const stepped = stepMailScene(settled, 400, 400, input({ reducedMotion: true }));
    const everyday = settled.actors.find((actor) => actor.persona === "everyday")!;
    assert.equal(everyday.mode, "inside");
    assert.equal(everyday.x, COTTAGES.everyday.inside.x);
    assert.equal(settled.doors.everyday.occupantId, everyday.id);
    assert.equal(
      stepped.actors.find((actor) => actor.persona === "scholar")?.x,
      settled.actors.find((actor) => actor.persona === "scholar")?.x,
    );
  });

  it("steps a selected indoor courier back outside", () => {
    const start = createMailScene(CAST);
    const indoor = settleMailScene(
      start,
      input({
        reducedMotion: true,
        unreadById: {
          "jesusschool711@gmail.com": 0,
          "jesus913@ucsb.edu": 2,
          "doulakit@vigilplace.com": 2,
        },
      }),
    );
    const selected = settleMailScene(
      indoor,
      input({
        reducedMotion: true,
        selectedId: "jesusschool711@gmail.com",
        unreadById: {
          "jesusschool711@gmail.com": 0,
          "jesus913@ucsb.edu": 2,
          "doulakit@vigilplace.com": 2,
        },
      }),
    );
    const everyday = selected.actors.find((actor) => actor.persona === "everyday")!;
    assert.equal(everyday.mode, "selected");
    assert.equal(everyday.indoor, false);
    assert.equal(everyday.x, COTTAGES.everyday.approach.x);
  });
});

describe("mail neighborhood scene contract", () => {
  it("replaces the three courier cards with one shared neighborhood stage", () => {
    const mailroom = readFileSync(new URL("../../components/grove/mailroom.tsx", import.meta.url), "utf8");
    const stage = readFileSync(new URL("../../components/grove/mail-stage.tsx", import.meta.url), "utf8");
    const neighborhood = readFileSync(new URL("../../components/grove/mail-neighborhood.tsx", import.meta.url), "utf8");
    const styles = readFileSync(new URL("../../styles.css", import.meta.url), "utf8");

    assert.doesNotMatch(mailroom, /mail-courier-tab/);
    assert.doesNotMatch(mailroom, /grid-cols-3/);
    assert.match(mailroom, /<MailStage/);
    assert.match(mailroom, /data-mail-panel/);
    assert.match(mailroom, /data-mail-search="true"/);
    assert.match(mailroom, /<input[\s\S]*data-mail-search="true"/);
    assert.match(mailroom, /triggerMailSearchPulse/);
    assert.match(styles, /\.mail-search-pulse/);
    assert.match(styles, /@keyframes mail-search-pulse/);
    assert.match(stage, /data-mail-scene="neighborhood"/);
    assert.match(stage, /data-mail-greeting/);
    assert.match(stage, /data-mail-cottage/);
    assert.match(neighborhood, /data-mail-neighborhood="true"/);
    assert.match(neighborhood, /data-mail-house=\{persona\}/);
    assert.match(neighborhood, /persona="everyday"/);
    assert.match(neighborhood, /persona="scholar"/);
    assert.match(neighborhood, /persona="studio"/);
    assert.match(neighborhood, /data-mail-door=\{persona\}/);
    assert.match(neighborhood, /data-mail-road="main"/);
    assert.match(neighborhood, /data-mail-rest="scholar"/);
    assert.match(styles, /\.mail-courier-actor \{[\s\S]*min-width: 44px;/);
    assert.match(styles, /prefers-reduced-motion: reduce/);
    assert.match(styles, /\.mail-cottage-door/);
  });
});
