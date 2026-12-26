import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { BOT_CHARACTER_IDS } from "./bot-characters.ts";
import {
  BOT_ARRIVE_CUES,
  BOT_DEPART_CUES,
  BOT_PERSONALITY_MOTION,
  BOT_ROUTINE_CUES,
  BOT_TAP_CUES,
  BOT_TURN_CUES,
  allTapCues,
  cueSignature,
  landmarksFor,
  personalityMotionFor,
  pickTapCue,
  reducedMotionCue,
  restPerformance,
  tapCuesFor,
} from "./bot-choreography.ts";

describe("bot choreography cues", () => {
  it("gives every bot two unique tap timelines plus depart, arrive, routine, and turn cues", () => {
    const signatures = new Set<string>();
    for (const id of BOT_CHARACTER_IDS) {
      const pair = tapCuesFor(id);
      assert.equal(pair.length, 2);
      assert.notEqual(pair[0].id, pair[1].id);
      assert.notEqual(cueSignature(pair[0]), cueSignature(pair[1]));
      signatures.add(cueSignature(pair[0]));
      signatures.add(cueSignature(pair[1]));
      assert.ok(pair[0].labels && Object.keys(pair[0].labels).length >= 3);
      assert.ok(pair[0].tweens.length >= 4);
      assert.ok(BOT_DEPART_CUES[id].kind === "depart");
      assert.ok(BOT_ARRIVE_CUES[id].kind === "arrive");
      assert.ok(BOT_ROUTINE_CUES[id].kind === "routine");
      assert.ok(BOT_TURN_CUES[id].kind === "turn");
      assert.ok(BOT_DEPART_CUES[id].tweens.some((tween) => tween.ease.includes("power") || tween.ease.includes("sine") || tween.ease.includes("back")));
    }
    assert.equal(signatures.size, BOT_CHARACTER_IDS.length * 2);
    assert.equal(allTapCues().length, 16);
    assert.equal(pickTapCue("bramble", 0).id, "compass-rally");
    assert.equal(pickTapCue("bramble", 1).id, "trail-stomp");
    assert.equal(pickTapCue("pippin", 2).id, "spring-leap");
  });

  it("keeps personality motion, particles, and room landmarks distinct", () => {
    const particles = new Set(BOT_CHARACTER_IDS.map((id) => BOT_PERSONALITY_MOTION[id].particle));
    const breaths = new Set(BOT_CHARACTER_IDS.map((id) => BOT_PERSONALITY_MOTION[id].breathPeriod));
    assert.equal(particles.size, BOT_CHARACTER_IDS.length);
    assert.equal(breaths.size, BOT_CHARACTER_IDS.length);
    for (const id of BOT_CHARACTER_IDS) {
      const landmarks = landmarksFor("room", id);
      assert.equal(landmarks.length, 3);
      assert.equal(landmarksFor("portrait", id).length, 0);
      assert.ok(personalityMotionFor(id).anticipateMs >= 120);
    }
    assert.equal(BOT_PERSONALITY_MOTION.moss.landmarks[0]?.y < 50, true);
    assert.equal(BOT_PERSONALITY_MOTION.bramble.particle, "dust");
    assert.equal(BOT_PERSONALITY_MOTION.snip.particle, "glint");
    assert.equal(BOT_PERSONALITY_MOTION.ember.particle, "ember");
    assert.equal(BOT_PERSONALITY_MOTION.ledger.particle, "shimmer");
    assert.equal(BOT_PERSONALITY_MOTION.pippin.particle, "puff");
    assert.equal(BOT_PERSONALITY_MOTION.moss.particle, "pollen");
    assert.equal(BOT_PERSONALITY_MOTION.tallow.particle, "gear");
    assert.equal(BOT_PERSONALITY_MOTION.riffle.particle, "card");
    assert.equal(pickTapCue("riffle", 0).id, "card-shuffle");
    assert.equal(pickTapCue("riffle", 1).id, "watch-check");
  });

  it("strips particles and collapses durations for reduced motion", () => {
    const cue = BOT_TAP_CUES.ember[0];
    const reduced = reducedMotionCue(cue);
    assert.equal(reduced.particle, undefined);
    assert.ok(reduced.tweens.every((tween) => tween.duration === 0));
    const rest = restPerformance();
    assert.equal(rest.squashY, 1);
    assert.equal(rest.fx, 0);
  });
});
