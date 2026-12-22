import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { SEED_JOT_IDS, seedJots, stripSeedJots } from "./seed.ts";
import type { Jot } from "./types.ts";

function jot(id: string, title: string): Jot {
  return { id, title, date: "2026-12-21", repeat: "none", done: false, completedOn: [] };
}

describe("sample jots", () => {
  it("starts new sessions with zero seeded jots", () => {
    assert.deepEqual(seedJots(), []);
  });

  it("strips leftover seed jot IDs from persisted localStorage without dropping user jots", () => {
    const kept = stripSeedJots([
      jot("jot-fern", "Water the fern"),
      jot("jot-user", "Buy oat milk"),
      jot("jot-books", "Return library books"),
      jot("jot-landlord", "Call the landlord"),
      jot("jot-bag", "Pack the overnight bag"),
      jot("jot-abc123", "Custom reminder"),
    ]);
    assert.deepEqual(
      kept.map((item) => item.id),
      ["jot-user", "jot-abc123"],
    );
    assert.deepEqual([...SEED_JOT_IDS], ["jot-fern", "jot-books", "jot-landlord", "jot-bag"]);
  });
});
