import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { BOT_CHARACTER_IDS } from "./bot-characters.ts";
import {
  BOT_RIG_MAP,
  BOT_RIGS,
  buildMesh,
  deformVertices,
  ellipseWeight,
  poseDeformParams,
  precomputeWeights,
  rotateAroundPivot,
  sampleGaitMotion,
  samplePointWeights,
  sampleTapReaction,
  tapReactionSignature,
  tapReactionsFor,
  type BotPose,
} from "./bot-rigs.ts";

const POSES: BotPose[] = ["idle", "working", "sleeping"];

function maxDisplacement(rest: Float32Array, deformed: Float32Array, predicate?: (u: number, v: number) => boolean) {
  let max = 0;
  for (let i = 0; i < rest.length; i += 2) {
    const u = rest[i]!;
    const v = rest[i + 1]!;
    if (predicate && !predicate(u, v)) continue;
    const du = deformed[i]! - u;
    const dv = deformed[i + 1]! - v;
    max = Math.max(max, Math.hypot(du, dv));
  }
  return max;
}

describe("bot rig map", () => {
  it("covers all eight locked Grove characters with the verified sprite metrics", () => {
    assert.equal(BOT_RIG_MAP.version, 1);
    assert.deepEqual(Object.keys(BOT_RIGS).sort(), [...BOT_CHARACTER_IDS].sort());
    assert.equal(BOT_RIGS.bramble.width, 490);
    assert.equal(BOT_RIGS.bramble.height, 512);
    assert.equal(BOT_RIGS.snip.width, 512);
    assert.equal(BOT_RIGS.tallow.height, 502);
    assert.equal(BOT_RIGS.riffle.width, 433);
    assert.equal(BOT_RIGS.riffle.height, 512);
    assert.equal(BOT_RIGS.moss.hovering, true);
    assert.equal(BOT_RIGS.moss.feetPinY, null);
    assert.equal(BOT_RIGS.ledger.eyes.preserveGlasses, true);
    assert.equal(BOT_RIGS.ledger.eyes.glassesRings?.length, 2);
    for (const id of BOT_CHARACTER_IDS) {
      const rig = BOT_RIGS[id];
      assert.equal(rig.src, `/bots/${id}.webp`);
      assert.equal(rig.secondary.length, 3);
      assert.ok(rig.eyes.lidColor.startsWith("#"));
      assert.ok(rig.eyes.lashColor.startsWith("#"));
    }
    assert.deepEqual(
      BOT_RIGS.bramble.secondary.map((part) => part.name),
      ["lantern", "scarf", "scroll"],
    );
    assert.deepEqual(
      BOT_RIGS.snip.secondary.map((part) => part.name),
      ["leftWing", "shears", "scarf"],
    );
    assert.deepEqual(
      BOT_RIGS.ember.secondary.map((part) => part.name),
      ["flameTail", "clapperboard", "ears"],
    );
    assert.deepEqual(
      BOT_RIGS.ledger.secondary.map((part) => part.name),
      ["pointer", "book", "wing"],
    );
    assert.deepEqual(
      BOT_RIGS.pippin.secondary.map((part) => part.name),
      ["loupe", "clipboard", "throat"],
    );
    assert.deepEqual(
      BOT_RIGS.moss.secondary.map((part) => part.name),
      ["leftWing", "rightWing", "spyglass"],
    );
    assert.deepEqual(
      BOT_RIGS.tallow.secondary.map((part) => part.name),
      ["bell", "scarf", "shellGears"],
    );
    assert.deepEqual(
      BOT_RIGS.riffle.secondary.map((part) => part.name),
      ["watch", "cards", "ears"],
    );
  });
});

describe("mesh weights", () => {
  it("keeps every precomputed weight inside 0..1 for all eight rigs", () => {
    const mesh = buildMesh(20);
    assert.equal(mesh.vertexCount, 21 * 21);
    assert.equal(mesh.indices.length, 20 * 20 * 6);
    for (const id of BOT_CHARACTER_IDS) {
      const weights = precomputeWeights(BOT_RIGS[id], mesh.uvs);
      const channels = [weights.torso, weights.head, weights.pin, ...weights.secondary];
      for (const channel of channels) {
        assert.equal(channel.length, mesh.vertexCount);
        for (const value of channel) {
          assert.ok(value >= 0 && value <= 1, `${id} weight ${value} out of bounds`);
        }
      }
      const sampled = samplePointWeights(BOT_RIGS[id], BOT_RIGS[id].head.cx, BOT_RIGS[id].head.cy);
      assert.ok(sampled.head > 0.5);
      assert.equal(ellipseWeight(0, 0, BOT_RIGS[id].torso) >= 0, true);
    }
  });
});

describe("feet pinning and fluid deformation", () => {
  it("pins grounded boots at v >= feetPinY and leaves hovering Moss unpinned", () => {
    const mesh = buildMesh(20);
    for (const id of BOT_CHARACTER_IDS) {
      const rig = BOT_RIGS[id];
      const weights = precomputeWeights(rig, mesh.uvs);
      const out = new Float32Array(mesh.uvs.length);
      deformVertices(rig, mesh.uvs, weights, poseDeformParams("working", 1.35, rig.hovering), out);
      if (rig.hovering || rig.feetPinY == null) {
        assert.equal(rig.feetPinY, null);
        let moved = 0;
        for (let i = 0; i < mesh.vertexCount; i += 1) {
          const v = mesh.uvs[i * 2 + 1]!;
          if (v < 0.86) continue;
          const du = out[i * 2]! - mesh.uvs[i * 2]!;
          const dv = out[i * 2 + 1]! - mesh.uvs[i * 2 + 1]!;
          if (Math.hypot(du, dv) > 1e-4) moved += 1;
        }
        assert.ok(moved > 0, "Moss feet/lower body should float instead of pinning");
        continue;
      }
      for (let i = 0; i < mesh.vertexCount; i += 1) {
        const v = mesh.uvs[i * 2 + 1]!;
        if (v + 1e-9 < rig.feetPinY) continue;
        assert.ok(Math.abs(out[i * 2]! - mesh.uvs[i * 2]!) < 1e-6, `${id} foot u drifted`);
        assert.ok(Math.abs(out[i * 2 + 1]! - mesh.uvs[i * 2 + 1]!) < 1e-6, `${id} foot v drifted`);
      }
    }
  });

  it("produces non-zero fluid deformation in idle, working, and sleeping", () => {
    const mesh = buildMesh(20);
    for (const id of BOT_CHARACTER_IDS) {
      const rig = BOT_RIGS[id];
      const weights = precomputeWeights(rig, mesh.uvs);
      for (const pose of POSES) {
        const out = new Float32Array(mesh.uvs.length);
        deformVertices(rig, mesh.uvs, weights, poseDeformParams(pose, 1.8, rig.hovering), out);
        const motion = maxDisplacement(mesh.uvs, out, (_u, v) => v < (rig.feetPinY ?? 0.84));
        assert.ok(motion > 0.002, `${id} ${pose} deformation too small: ${motion}`);
      }
    }
  });
});

describe("aspect-corrected head rotation", () => {
  it("preserves pixel-space radius on non-square sprites so heads never shear", () => {
    for (const id of BOT_CHARACTER_IDS) {
      const rig = BOT_RIGS[id];
      const pivotX = rig.head.pivotX;
      const pivotY = rig.head.pivotY;
      const pointU = pivotX + 0.08;
      const pointV = pivotY - 0.05;
      const rotated = rotateAroundPivot(pointU, pointV, pivotX, pivotY, Math.PI / 2, rig.width, rig.height);
      const before = Math.hypot((pointU - pivotX) * rig.width, (pointV - pivotY) * rig.height);
      const after = Math.hypot((rotated.u - pivotX) * rig.width, (rotated.v - pivotY) * rig.height);
      assert.ok(Math.abs(before - after) < 1e-6, `${id} radius changed from ${before} to ${after}`);
      const uvShear = Math.abs(rotated.u - pivotX - -(pointV - pivotY));
      if (Math.abs(rig.width - rig.height) >= 8) {
        assert.ok(uvShear > 1e-4, `${id} rotation stayed in uncorrected UV space`);
      }
    }
  });
});

describe("personality tap reactions and gaits", () => {
  it("gives every bot two distinct tap reactions that are not shared across the cast", () => {
    const signatures = new Set<string>();
    for (const id of BOT_CHARACTER_IDS) {
      const pair = tapReactionsFor(id);
      assert.equal(pair.length, 2);
      assert.notEqual(pair[0].id, pair[1].id);
      assert.notEqual(tapReactionSignature(pair[0]), tapReactionSignature(pair[1]));
      signatures.add(tapReactionSignature(pair[0]));
      signatures.add(tapReactionSignature(pair[1]));
      const peak = sampleTapReaction(pair[0], pair[0].durationSec * 0.4);
      assert.ok(peak.squashY !== 1 || peak.hop !== 0 || peak.headAngle !== 0 || peak.secondary.some((value) => value > 0.2));
    }
    assert.equal(signatures.size, BOT_CHARACTER_IDS.length * 2);
    assert.equal(tapReactionsFor("bramble")[0].id, "lantern-salute");
    assert.equal(tapReactionsFor("snip")[0].id, "twin-shear");
    assert.equal(tapReactionsFor("ember")[0].id, "action-clap");
    assert.equal(tapReactionsFor("ledger")[0].id, "owl-swivel");
    assert.equal(tapReactionsFor("pippin")[0].id, "spring-leap");
    assert.equal(tapReactionsFor("moss")[0].id, "wing-burst");
    assert.equal(tapReactionsFor("tallow")[0].id, "bell-stomp");
    assert.equal(tapReactionsFor("riffle")[0].id, "card-shuffle");
    assert.equal(tapReactionsFor("riffle")[1].id, "watch-check");
  });

  it("samples character gaits with locomotion squash, hop, and loosened foot pins", () => {
    const march = sampleGaitMotion("march", 0.25, 0.4, 0, true);
    const leap = sampleGaitMotion("frog-leap", 0.4, 0.9, 0, true);
    const aerial = sampleGaitMotion("aerial", 0.3, 0.2, 1, true);
    const idle = sampleGaitMotion("march", 0.25, 0, 0, false);
    assert.ok(march.hop > idle.hop);
    assert.ok(leap.hop > march.hop);
    assert.ok(aerial.wingBoost > 1);
    assert.ok(march.pinScale < 1);
    assert.equal(idle.pinScale, 1);
  });
});
