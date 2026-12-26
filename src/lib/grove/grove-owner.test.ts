import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import type { Sql } from "../db.ts";
import { setCalendarSqlForTests } from "./calendar-store.server.ts";
import { claimGroveOwner, setGroveOwnerSqlForTests } from "./grove-owner.server.ts";
import { readMailState, setMailSqlForTests } from "./mail-store.server.ts";
import { listDispatches, setDispatchSqlForTests, upsertDispatches } from "./dispatch-store.server.ts";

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

describe("grove owner authorization", () => {
  it("claims one owner and hides mail and dispatches from anyone else", async () => {
    const pg = new PGlite();
    await pg.exec(readFileSync(new URL("../../../migrations/0001_calendar_sync.sql", import.meta.url), "utf8"));
    await pg.exec(readFileSync(new URL("../../../migrations/0002_calendar_owner.sql", import.meta.url), "utf8"));
    await pg.exec(readFileSync(new URL("../../../migrations/0006_mailroom.sql", import.meta.url), "utf8"));
    await pg.exec(readFileSync(new URL("../../../migrations/0007_bot_dispatches.sql", import.meta.url), "utf8"));
    await pg.exec(readFileSync(new URL("../../../migrations/0009_mail_dispatch_owner.sql", import.meta.url), "utf8"));
    await pg.exec(readFileSync(new URL("../../../migrations/0012_mail_character_names.sql", import.meta.url), "utf8"));
    const sql = toSql(pg);
    setCalendarSqlForTests(sql);
    setGroveOwnerSqlForTests(sql);
    setMailSqlForTests(sql);
    setDispatchSqlForTests(sql);
    try {
      await upsertDispatches([
        {
          id: "pip:brief:1",
          botId: "pip",
          botName: "Pip",
          routineId: "pip-brief",
          routineName: "Morning brief",
          runAt: "2026-12-23T14:00:00.000Z",
          bodyMarkdown: "Owner only.",
        },
      ]);
      await claimGroveOwner("user:owner");
      const ownerMail = await readMailState("user:owner");
      const ownerDispatches = await listDispatches({ limit: 50 }, "user:owner");
      assert.equal(ownerMail.accounts.length, 3);
      assert.equal(ownerDispatches.dispatches[0]?.id, "pip:brief:1");

      await assert.rejects(() => claimGroveOwner("user:other"), /Unauthorized/);
      await assert.rejects(() => readMailState("user:other"), /Unauthorized/);
      await assert.rejects(() => listDispatches({ limit: 50 }, "user:other"), /Unauthorized/);
    } finally {
      setCalendarSqlForTests(null);
      setGroveOwnerSqlForTests(null);
      setMailSqlForTests(null);
      setDispatchSqlForTests(null);
      await pg.close();
    }
  });

  it("keeps the mail and dispatch routes on the claimed owner id", () => {
    const mailState = readFileSync(new URL("../../routes/api/mail/state.ts", import.meta.url), "utf8");
    const mailAction = readFileSync(new URL("../../routes/api/mail/action.ts", import.meta.url), "utf8");
    const mailRename = readFileSync(new URL("../../routes/api/mail/rename.ts", import.meta.url), "utf8");
    const dispatches = readFileSync(new URL("../../routes/api/bots/dispatches/index.ts", import.meta.url), "utf8");
    const dispatchRead = readFileSync(new URL("../../routes/api/bots/dispatches/read.ts", import.meta.url), "utf8");
    assert.match(mailState, /requireMailOwner/);
    assert.match(mailState, /readMailState\(userId\)/);
    assert.match(mailAction, /requireMailOwner/);
    assert.match(mailAction, /queueMailActions\(inputs, userId\)/);
    assert.match(mailRename, /requireMailOwner/);
    assert.match(mailRename, /renameMailCharacter\(input, userId\)/);
    assert.match(dispatches, /requireDispatchOwner/);
    assert.match(dispatches, /listDispatches\(query, userId\)/);
    assert.match(dispatchRead, /requireDispatchOwner/);
    assert.match(dispatchRead, /markDispatchesRead\(input, userId\)/);
  });
});
