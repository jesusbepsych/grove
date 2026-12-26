import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import type { Sql } from "../db.ts";
import {
  dispatchIdFor,
  dispatchSnippet,
  filterDispatchesByRoutine,
  jotTitleFromDispatch,
  mergeDispatchReadState,
  readDispatchListQuery,
  readDispatchReadInput,
  readDispatchSync,
  readOptionalDispatches,
  routineNamesFor,
  unreadByBotId,
} from "./dispatches.ts";
import {
  listDispatches,
  markDispatchesRead,
  setDispatchSqlForTests,
  upsertDispatches,
} from "./dispatch-store.server.ts";

function toSql(pg: PGlite): Sql {
  const sql = (async <T = Record<string, unknown>>(strings: TemplateStringsArray, ...values: unknown[]): Promise<T[]> => {
    let text = strings[0] ?? "";
    for (let i = 0; i < values.length; i += 1) text += `$${i + 1}${strings[i + 1] ?? ""}`;
    const result = await pg.query<T>(text, values);
    return result.rows;
  }) as unknown as Sql;
  sql.query = async <T = Record<string, unknown>>(text: string, params: unknown[] = []) => {
    const result = await pg.query<T>(text, params);
    return result.rows;
  };
  return sql;
}

describe("dispatch payloads", () => {
  it("reads a verbatim markdown body and builds a deterministic id", () => {
    const push = readDispatchSync({
      dispatches: [
        {
          botId: "pip",
          botName: "Pip",
          routineId: "pip-brief",
          routineName: "Morning brief",
          runAt: "2026-12-23T14:00:00.000Z",
          bodyMarkdown: "# Brief\n\nKept **every** line.\n",
        },
      ],
    });
    assert.equal(push.dispatches[0]?.id, "pip:pip-brief:2026-12-23T14:00:00.000Z");
    assert.equal(push.dispatches[0]?.bodyMarkdown, "# Brief\n\nKept **every** line.\n");
    const shuffler = readDispatchSync({
      dispatches: [
        {
          botId: "4a1cc3f2-eb64-4aa1-8c1d-5cb4aa974de8",
          botName: "Bot Schedule SHUFFLER",
          runAt: "2026-12-26T12:00:00.000Z",
          bodyMarkdown: "Times shuffled.",
        },
      ],
    });
    assert.equal(shuffler.dispatches[0]?.botId, "4a1cc3f2-eb64-4aa1-8c1d-5cb4aa974de8");
    assert.equal(shuffler.dispatches[0]?.botName, "Bot Schedule SHUFFLER");
    assert.equal(
      dispatchIdFor({ id: "pip:run-9", botId: "pip", runAt: "2026-12-23T14:00:00.000Z" }),
      "pip:run-9",
    );
  });

  it("accepts optional dispatches on a routines sync body and rejects a missing body", () => {
    assert.equal(readOptionalDispatches({ syncedAt: "2026-12-23T14:00:00.000Z" }), null);
    const items = readOptionalDispatches({
      dispatches: [
        {
          id: "mara:1",
          botId: "mara",
          runAt: "2026-12-23T15:00:00.000Z",
          bodyMarkdown: "Draft moved forward.",
        },
      ],
    });
    assert.equal(items?.[0]?.botName, "mara");
    assert.throws(() => readDispatchSync({ dispatches: [{ botId: "pip", runAt: "2026-12-23T15:00:00.000Z" }] }), /bodyMarkdown/);
  });

  it("parses list and mark-read inputs", () => {
    const query = readDispatchListQuery(new URL("https://grove.test/api/bots/dispatches?botId=pip&limit=12"));
    assert.deepEqual(query, { botId: "pip", limit: 12 });
    assert.equal(readDispatchListQuery(new URL("https://grove.test/api/bots/dispatches")).limit, 50);
    assert.deepEqual(readDispatchReadInput({ botId: "pip" }), { id: undefined, botId: "pip" });
    assert.throws(() => readDispatchReadInput({}), /id or botId/);
  });

  it("counts unread reports, filters routines, and titles a jot from the verbatim heading", () => {
    const rows = [
      { botId: "pip", isRead: false, routineName: "Morning brief" },
      { botId: "pip", isRead: true, routineName: "Source sweep" },
      { botId: "mara", isRead: false, routineName: "Draft block" },
    ];
    assert.deepEqual(unreadByBotId(rows), { pip: 1, mara: 1 });
    assert.deepEqual(routineNamesFor(rows), ["Morning brief", "Source sweep", "Draft block"]);
    assert.equal(filterDispatchesByRoutine(rows, "Morning brief").length, 1);
    assert.equal(
      jotTitleFromDispatch({ botName: "Pip", routineName: "Morning brief", bodyMarkdown: "# Shade trees\n\nKeep this." }),
      "Pip: Shade trees",
    );
    assert.equal(mergeDispatchReadState({ isRead: true }, false), true);
    assert.equal(mergeDispatchReadState({ isRead: false }, false), false);
    assert.equal(dispatchSnippet("# Shade trees\n\nKeep this canopy note."), "Shade trees");
    assert.equal(dispatchSnippet("A".repeat(120)).endsWith("…"), true);
  });
});

describe("dispatch store", () => {
  it("upserts idempotently, keeps a read flag, and marks one or all read", async () => {
    const pg = new PGlite();
    await pg.exec(readFileSync(new URL("../../../migrations/0006_mailroom.sql", import.meta.url), "utf8"));
    await pg.exec(readFileSync(new URL("../../../migrations/0007_bot_dispatches.sql", import.meta.url), "utf8"));
    await pg.exec(readFileSync(new URL("../../../migrations/0009_mail_dispatch_owner.sql", import.meta.url), "utf8"));
    const sql = toSql(pg);
    setDispatchSqlForTests(sql);
    const { setGroveOwnerSqlForTests } = await import("./grove-owner.server.ts");
    setGroveOwnerSqlForTests(sql);
    try {
      const first = await upsertDispatches([
        {
          id: "pip:brief:1",
          botId: "pip",
          botName: "Pip",
          routineId: "pip-brief",
          routineName: "Morning brief",
          runAt: "2026-12-23T14:00:00.000Z",
          bodyMarkdown: "# Brief\n\nFull verbatim report.",
        },
        {
          id: "pip:sweep:1",
          botId: "pip",
          botName: "Pip",
          routineId: "pip-sweep",
          routineName: "Source sweep",
          runAt: "2026-12-23T16:30:00.000Z",
          bodyMarkdown: "One source worth keeping.",
        },
      ]);
      assert.equal(first.upsertedCount, 2);

      const listed = await listDispatches({ botId: "pip", limit: 50 });
      assert.equal(listed.dispatches[0]?.id, "pip:sweep:1");
      assert.equal(listed.dispatches[1]?.bodyMarkdown, "# Brief\n\nFull verbatim report.");
      assert.equal(listed.unreadByBotId.pip, 2);

      await markDispatchesRead({ id: "pip:brief:1" });
      await upsertDispatches([
        {
          id: "pip:brief:1",
          botId: "pip",
          botName: "Pip",
          routineId: "pip-brief",
          routineName: "Morning brief",
          runAt: "2026-12-23T14:00:00.000Z",
          bodyMarkdown: "# Brief\n\nFull verbatim report, synced again.",
        },
      ]);
      const after = await listDispatches({ botId: "pip", limit: 50 });
      const brief = after.dispatches.find((item) => item.id === "pip:brief:1");
      assert.equal(brief?.isRead, true);
      assert.equal(brief?.bodyMarkdown, "# Brief\n\nFull verbatim report, synced again.");
      assert.equal(after.unreadByBotId.pip, 1);

      const marked = await markDispatchesRead({ botId: "pip" });
      assert.equal(marked.unreadByBotId.pip ?? 0, 0);
    } finally {
      setDispatchSqlForTests(null);
      setGroveOwnerSqlForTests(null);
      await pg.close();
    }
  });
});
