import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  NEIGHBORHOOD_PATHS,
  PROXIMITY,
  REST_SPOTS,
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
    ...partial,
  };
}

function placeOnMain(actor: CourierActor, progress: number, dir: 1 | -1 = 1): CourierActor {
  const point = pointOnPath(NEIGHBORHOOD_PATHS[0]!, progress);
  return { ...actor, pathIndex: 0, progress, dir, facing: dir, x: point.x, y: point.y, mode: "roam" };
}

describe("mail neighborhood roaming", () => {
  it("walks faster when a courier has a heavier unread stack", () => {
    assert.equal(roamSpeed(0) > 0, true);
    assert.equal(roamSpeed(2) < roamSpeed(5), true);
    assert.equal(roamSpeed(1), roamSpeed(3));
  });

  it("moves roaming couriers along the shared paths", () => {
    const start = createMailScene(CAST);
    const next = stepMailScene(start, 400, 400, input());
    assert.equal(next.some((actor, index) => actor.x !== start[index]?.x || actor.y !== start[index]?.y), true);
    assert.equal(next.every((actor) => actor.mode === "roam"), true);
  });

  it("sends a caught-up courier to a resting spot and then naps", () => {
    let actors = createMailScene(CAST);
    const sleepy = input({
      unreadById: {
        "jesusschool711@gmail.com": 0,
        "jesus913@ucsb.edu": 2,
        "doulakit@vigilplace.com": 2,
      },
    });
    for (let i = 0; i < 80; i += 1) {
      actors = stepMailScene(actors, 48, i * 48, sleepy);
    }
    const everyday = actors.find((actor) => actor.persona === "everyday");
    assert.equal(everyday?.mode, "sleep");
    assert.equal(sceneDistance(everyday!, REST_SPOTS.everyday) < 0.01, true);
    assert.equal(actors.find((actor) => actor.persona === "scholar")?.mode, "roam");
  });

  it("freezes the selected courier while the others keep roaming", () => {
    const start = createMailScene(CAST);
    const selectedId = "jesus913@ucsb.edu";
    const frozen = stepMailScene(start, 16, 16, input({ selectedId }));
    const later = stepMailScene(frozen, 400, 416, input({ selectedId }));
    const scholarStart = frozen.find((actor) => actor.id === selectedId)!;
    const scholarLater = later.find((actor) => actor.id === selectedId)!;
    const everydayStart = frozen.find((actor) => actor.persona === "everyday")!;
    const everydayLater = later.find((actor) => actor.persona === "everyday")!;
    assert.equal(scholarLater.mode, "selected");
    assert.equal(scholarLater.facing, 1);
    assert.equal(scholarLater.x, scholarStart.x);
    assert.equal(scholarLater.y, scholarStart.y);
    assert.equal(everydayLater.x !== everydayStart.x || everydayLater.y !== everydayStart.y, true);
  });

  it("waves when two roaming couriers come within proximity, then cools down", () => {
    const start = createMailScene(CAST).map((actor, index) => {
      if (index === 0) return placeOnMain(actor, 22, 1);
      if (index === 1) return placeOnMain(actor, 28, -1);
      return actor;
    });
    assert.equal(sceneDistance(start[0]!, start[1]!) < PROXIMITY, true);
    const waved = stepMailScene(start, 16, 1000, input());
    assert.equal(waved[0]?.mode, "wave");
    assert.equal(waved[1]?.mode, "wave");
    assert.equal(waved[0]?.partnerId, waved[1]?.id);
    assert.equal(waved[0]?.facing, 1);
    assert.equal(waved[1]?.facing, -1);

    const afterWave = stepMailScene(waved, 16, 1000 + WAVE_MS + 20, input());
    assert.equal(afterWave[0]?.mode, "roam");
    assert.equal(canGreet(afterWave[0]!, 1000 + WAVE_MS + 20, input()), false);

    const closeAgain = afterWave.map((actor, index) => {
      if (index === 0) return placeOnMain(actor, 22, 1);
      if (index === 1) return placeOnMain(actor, 28, -1);
      return actor;
    });
    const duringCooldown = stepMailScene(closeAgain, 16, 1000 + WAVE_MS + 40, input());
    assert.equal(duringCooldown[0]?.mode, "roam");
    assert.equal(duringCooldown[1]?.mode, "roam");

    const cooled = stepMailScene(
      closeAgain,
      16,
      1000 + WAVE_MS + WAVE_COOLDOWN_MS + 40,
      input(),
    );
    assert.equal(cooled[0]?.mode, "wave");
    assert.equal(cooled[1]?.mode, "wave");
  });

  it("keeps reduced-motion couriers still, with nappers on their rest spots", () => {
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
    const everyday = settled.find((actor) => actor.persona === "everyday")!;
    assert.equal(everyday.mode, "sleep");
    assert.equal(everyday.x, REST_SPOTS.everyday.x);
    assert.equal(stepped.find((actor) => actor.persona === "scholar")?.x, settled.find((actor) => actor.persona === "scholar")?.x);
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
    assert.match(stage, /data-mail-scene="neighborhood"/);
    assert.match(stage, /data-mail-greeting/);
    assert.match(neighborhood, /data-mail-neighborhood="true"/);
    assert.match(neighborhood, /data-mail-house="everyday"/);
    assert.match(neighborhood, /data-mail-house="scholar"/);
    assert.match(neighborhood, /data-mail-house="studio"/);
    assert.match(neighborhood, /data-mail-road="main"/);
    assert.match(neighborhood, /data-mail-rest="scholar"/);
    assert.match(styles, /\.mail-courier-actor \{[\s\S]*min-width: 44px;/);
    assert.match(styles, /prefers-reduced-motion: reduce/);
  });
});
