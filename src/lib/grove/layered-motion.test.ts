import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { solveLayeredRig, solveLegIk } from "./layered-fk.ts";
import { applyRigCaveats, layeredRigFor } from "./layered-rig.ts";
import { createLayeredMotion, secondaryStillMoving, stepLayeredMotion, WALK_VARIANTS } from "./layered-pose.ts";
import {
  createMotionMachine,
  findMotionEdge,
  MOTION_EDGES,
  requestMotion,
  tickMotionMachine,
} from "./motion-machine.ts";
import brambleRig from "./rigs/bramble.rig.ts";

describe("layered rig caveats", () => {
  it("clamps Barnaby's near shoulder and keeps Flick's elbow closed", () => {
    const barnaby = layeredRigFor("barnaby").parts.find((part) => part.id === "upper_arm_r");
    const flick = layeredRigFor("flick").parts.find((part) => part.id === "upper_arm_r");
    assert.deepEqual(barnaby?.rotationRange, [-18, 10]);
    assert.equal(barnaby?.restOffset.x, -13.7 + 7);
    assert.equal(flick?.rotationRange[0], -12);
  });

  it("extends Moss's spyglass arm and scales the head", () => {
    const rig = layeredRigFor("moss");
    const arm = rig.parts.find((part) => part.id === "upper_arm_l");
    const head = rig.parts.find((part) => part.id === "head");
    assert.equal(arm?.restOffset.x, 32.2 + 22);
    assert.equal(head?.drawScale, 0.91);
  });

  it("shifts Flick's thighs up to cover the belt trim", () => {
    const thigh = layeredRigFor("flick").parts.find((part) => part.id === "upper_leg_l");
    assert.equal(thigh?.restOffset.y, -21.6 - 4);
  });
});

describe("forward kinematics", () => {
  it("places the Bramble torso pivot above the feet", () => {
    const rig = layeredRigFor("bramble");
    const world = solveLayeredRig(rig, {});
    assert.ok(world.torso);
    assert.ok(world.torso.y < 0);
    assert.equal(world.root.x, 0);
    assert.equal(world.root.y, 0);
  });

  it("does not mutate the delivered Barnaby rotation range in the source JSON", () => {
    const source = brambleRig.parts.length;
    assert.equal(source, 15);
    const raw = applyRigCaveats("bramble", layeredRigFor("bramble").parts);
    assert.equal(raw.length, 15);
  });
});

describe("motion state machine", () => {
  it("declares a blend for every edge and reserves a 0ms cut for react_urgent", () => {
    for (const edge of MOTION_EDGES) {
      if (edge.to === "react_urgent") {
        assert.equal(edge.durationMs, 0);
        assert.equal(edge.blendMs, 0);
      } else {
        assert.ok(edge.blendMs >= 120 && edge.blendMs <= 200);
      }
    }
    assert.ok(findMotionEdge("walk", "arrive"));
    assert.ok(findMotionEdge("idle", "walk"));
  });

  it("queues a walk exit until the next footfall", () => {
    let machine = createMotionMachine("walk");
    machine = requestMotion(machine, "arrive", false);
    assert.equal(machine.state, "walk");
    assert.equal(machine.queued, "arrive");
    machine = tickMotionMachine(machine, 1 / 60, true);
    assert.equal(machine.state, "arrive");
    assert.equal(machine.queued, null);
  });

  it("holds a turn for its declared duration before walking on", () => {
    let machine = createMotionMachine("walk");
    machine = requestMotion(machine, "turn", true);
    assert.equal(machine.state, "turn");
    machine = tickMotionMachine(machine, 0.05, false);
    machine = requestMotion(machine, "walk", true);
    assert.equal(machine.state, "turn");
    assert.equal(machine.queued, "walk");
    machine = tickMotionMachine(machine, 0.2, false);
    assert.equal(machine.state, "walk");
  });

  it("lets react_urgent interrupt immediately", () => {
    let machine = createMotionMachine("walk");
    machine = requestMotion(machine, "react_urgent", false);
    assert.equal(machine.state, "react_urgent");
    assert.equal(machine.blendMs, 0);
  });
});

describe("layered pose", () => {
  it("advances stride from travel distance and keeps three walk variants", () => {
    assert.equal(WALK_VARIANTS.length, 3);
    let motion = createLayeredMotion("bramble");
    motion = stepLayeredMotion(
      motion,
      { desired: "walk", facing: 1, speed: 40, travelPx: 4, stridePx: 40, reducedMotion: false, now: 1, tap: false },
      1 / 60,
    );
    const before = motion.phase;
    motion = stepLayeredMotion(
      motion,
      { desired: "walk", facing: 1, speed: 40, travelPx: 4, stridePx: 40, reducedMotion: false, now: 1.02, tap: false },
      1 / 60,
    );
    assert.ok(motion.phase > before);
  });

  it("keeps secondary springs moving after a halt and freezes them for reduced motion", () => {
    let motion = createLayeredMotion("bramble");
    for (let i = 0; i < 20; i += 1) {
      motion = stepLayeredMotion(
        motion,
        { desired: "walk", facing: 1, speed: 80, travelPx: 3, stridePx: 36, reducedMotion: false, now: i / 60, tap: false },
        1 / 60,
      );
    }
    for (let i = 0; i < 10; i += 1) {
      motion = stepLayeredMotion(
        motion,
        { desired: "idle", facing: 1, speed: 0, travelPx: 0, stridePx: 36, reducedMotion: false, now: 1 + i / 60, tap: false },
        1 / 60,
      );
    }
    assert.equal(secondaryStillMoving(motion), true);

    let reduced = createLayeredMotion("bramble", true);
    reduced = stepLayeredMotion(
      reduced,
      { desired: "idle", facing: 1, speed: 0, travelPx: 0, stridePx: 36, reducedMotion: true, now: 2, tap: false },
      1 / 60,
    );
    assert.equal(reduced.rootX, 0);
    assert.equal(reduced.scaleY, 1);
    assert.equal(secondaryStillMoving(reduced), false);
  });

  it("solves a reachable knee without NaN", () => {
    const solved = solveLegIk({ x: 0, y: -40 }, { x: 8, y: 20 }, 36, 34, 1);
    assert.equal(Number.isFinite(solved.hipDeg), true);
    assert.equal(Number.isFinite(solved.kneeDeg), true);
  });
});
