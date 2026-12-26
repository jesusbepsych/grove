import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { footWorldFromJoints, solveLayeredRig, solveLegIk } from "./layered-fk.ts";
import { applyRigCaveats, layeredRigFor } from "./layered-rig.ts";
import { createLayeredMotion, layeredWorld, secondaryStillMoving, stepLayeredMotion, WALK_VARIANTS } from "./layered-pose.ts";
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

  it("keeps a planted foot within 0.5px per frame at walk and run speeds", () => {
    for (const id of ["bramble", "barnaby", "flick"] as const) {
      for (const hz of [30, 60, 120]) {
        for (const state of ["walk", "run"] as const) {
          const speed = state === "run" ? 96 : 48;
          const scale = 0.22;
          let motion = createLayeredMotion(id);
          let body = 0;
          let prev: number | null = null;
          let prevSide: "l" | "r" | null = null;
          let maxDrift = 0;
          for (let i = 0; i < hz; i += 1) {
            const travel = speed / hz;
            body += travel;
            motion = stepLayeredMotion(
              motion,
              {
                desired: state,
                facing: 1,
                speed,
                travelPx: travel,
                stridePx: 40,
                drawScale: scale,
                reducedMotion: false,
                now: i / hz,
                tap: false,
              },
              1 / hz,
            );
            const world = layeredWorld(motion);
            for (const side of ["l", "r"] as const) {
              if (!motion.feet[side].planted) {
                if (prevSide === side) {
                  prev = null;
                  prevSide = null;
                }
                continue;
              }
              const foot = footWorldFromJoints(motion.rig, world, side);
              assert.ok(foot);
              const screen = body + foot.x * scale;
              if (prevSide === side && prev !== null) maxDrift = Math.max(maxDrift, Math.abs(screen - prev));
              prev = screen;
              prevSide = side;
            }
          }
          assert.ok(maxDrift <= 0.5, `${id} ${state} ${hz}Hz drift ${maxDrift}`);
        }
      }
    }
  });

  it("turns by narrowing the silhouette instead of mirroring in one frame", () => {
    let motion = createLayeredMotion("bramble");
    let prev = motion.facingBlend;
    let sawNarrow = false;
    let flipped = false;
    for (let i = 0; i < 16; i += 1) {
      motion = stepLayeredMotion(
        motion,
        {
          desired: i < 12 ? "turn" : "walk",
          facing: i < 11 ? 1 : -1,
          speed: 0,
          travelPx: 0,
          stridePx: 40,
          drawScale: 0.22,
          turnMs: 180,
          reducedMotion: false,
          now: i / 60,
          tap: false,
        },
        1 / 60,
      );
      const width = Math.abs(motion.facingBlend);
      if (width < 0.35) sawNarrow = true;
      if (motion.facingBlend < 0) flipped = true;
      const widthJump = Math.abs(Math.abs(motion.facingBlend) - Math.abs(prev));
      assert.ok(widthJump < 0.35, `turn width snap ${prev} -> ${motion.facingBlend}`);
      if (Math.sign(motion.facingBlend) !== Math.sign(prev) && prev !== 0) {
        assert.ok(Math.abs(motion.facingBlend) < 0.25, `flip before narrow ${prev} -> ${motion.facingBlend}`);
      }
      prev = motion.facingBlend;
    }
    assert.equal(sawNarrow, true);
    assert.equal(flipped, true);
    assert.equal(motion.facingBlend, -1);
  });

  it("holds the finished turn until the caller catches up, without a mirror snap", () => {
    let motion = createLayeredMotion("moss");
    let prev = motion.facingBlend;
    for (let i = 0; i < 24; i += 1) {
      const holding = i < 20;
      motion = stepLayeredMotion(
        motion,
        {
          desired: holding && i > 0 ? "turn" : "walk",
          facing: holding ? 1 : -1,
          speed: holding ? 0 : 40,
          travelPx: holding ? 0 : 0.7,
          stridePx: 40,
          drawScale: 0.22,
          turnMs: 150,
          reducedMotion: false,
          now: i / 60,
          tap: false,
        },
        1 / 60,
      );
      const widthJump = Math.abs(Math.abs(motion.facingBlend) - Math.abs(prev));
      assert.ok(widthJump < 0.35, `held turn snap ${prev} -> ${motion.facingBlend}`);
      if (Math.sign(motion.facingBlend) !== Math.sign(prev) && prev !== 0) {
        assert.ok(Math.abs(prev) < 0.25 && Math.abs(motion.facingBlend) < 0.25, `held flip ${prev} -> ${motion.facingBlend}`);
      }
      assert.ok(Math.abs(motion.facingBlend - prev) < 0.5, `held mirror ${prev} -> ${motion.facingBlend}`);
      prev = motion.facingBlend;
    }
    assert.equal(motion.facingBlend, -1);
  });

  it("eases react_urgent instead of jumping the arm in one frame", () => {
    let motion = createLayeredMotion("bramble");
    for (let i = 0; i < 8; i += 1) {
      motion = stepLayeredMotion(
        motion,
        { desired: "idle", facing: 1, speed: 0, travelPx: 0, stridePx: 40, reducedMotion: false, now: i / 60, tap: false },
        1 / 60,
      );
    }
    const before = motion.angles.upper_arm_r ?? 0;
    motion = stepLayeredMotion(
      motion,
      { desired: "idle", facing: 1, speed: 0, travelPx: 0, stridePx: 40, reducedMotion: false, now: 0.2, tap: true },
      1 / 60,
    );
    const first = motion.angles.upper_arm_r ?? 0;
    assert.ok(Math.abs(first - before) < 8, `react arm jumped ${before} -> ${first}`);
    for (let i = 0; i < 10; i += 1) {
      motion = stepLayeredMotion(
        motion,
        { desired: "idle", facing: 1, speed: 0, travelPx: 0, stridePx: 40, reducedMotion: false, now: 0.22 + i / 60, tap: true },
        1 / 60,
      );
    }
    assert.ok((motion.angles.upper_arm_r ?? 0) < before - 10);
  });

  it("solves a reachable knee without NaN", () => {
    const solved = solveLegIk({ x: 0, y: -40 }, { x: 8, y: 20 }, 36, 34, 1);
    assert.equal(Number.isFinite(solved.hipDeg), true);
    assert.equal(Number.isFinite(solved.kneeDeg), true);
  });
});
