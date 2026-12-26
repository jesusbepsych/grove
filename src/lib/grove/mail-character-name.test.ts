import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import type { Sql } from "../db.ts";
import {
  MAIL_CHARACTER_NAME_MAX,
  MAIL_HOUSE_CLICK_DELAY_MS,
  createMailHouseClickGate,
  defaultMailCharacterName,
  mailCharacterNamePlacement,
  parseMailCharacterName,
  readMailRenameInput,
  resolveMailCharacterName,
  storedMailCharacterName,
} from "./mail-character-name.ts";

function toSql(pg: PGlite): Sql {
  const sql = (async () => {
    throw new Error("tagged SQL is unused in this test");
  }) as unknown as Sql;
  sql.query = async <T>(text: string, params: unknown[] = []) => (await pg.query<T>(text, params)).rows;
  return sql;
}

describe("mail character names", () => {
  it("opens rename on a double-click and leaves a single click pending", async () => {
    const scheduled: Array<{ fn: () => void; ms: number; id: number }> = [];
    let nextId = 1;
    const gate = createMailHouseClickGate({
      delayMs: MAIL_HOUSE_CLICK_DELAY_MS,
      scheduler: {
        setTimeout: (fn, ms) => {
          const id = nextId++;
          scheduled.push({ fn, ms, id });
          return id;
        },
        clearTimeout: (id) => {
          const index = scheduled.findIndex((item) => item.id === id);
          if (index >= 0) scheduled.splice(index, 1);
        },
      },
    });

    let singles = 0;
    let doubles = 0;
    assert.equal(
      gate.click(1000, {
        onSingle: () => {
          singles += 1;
        },
        onDouble: () => {
          doubles += 1;
        },
      }),
      "pending",
    );
    assert.equal(singles, 0);
    assert.equal(doubles, 0);
    assert.equal(scheduled.length, 1);

    assert.equal(
      gate.click(1000 + MAIL_HOUSE_CLICK_DELAY_MS - 20, {
        onSingle: () => {
          singles += 1;
        },
        onDouble: () => {
          doubles += 1;
        },
      }),
      "double",
    );
    assert.equal(singles, 0);
    assert.equal(doubles, 1);
    assert.equal(scheduled.length, 0);

    gate.click(2000, {
      onSingle: () => {
        singles += 1;
      },
      onDouble: () => {
        doubles += 1;
      },
    });
    scheduled[0]?.fn();
    assert.equal(singles, 1);
    assert.equal(doubles, 1);
  });

  it("rejects empty names, trims whitespace, and caps length at 20", () => {
    assert.equal(MAIL_CHARACTER_NAME_MAX, 20);
    assert.deepEqual(parseMailCharacterName("  Moss  Lane "), { ok: true, name: "Moss Lane" });
    assert.equal(parseMailCharacterName("").ok, false);
    assert.equal(parseMailCharacterName("   ").ok, false);
    assert.equal(parseMailCharacterName("abcdefghijklmnopqrstu").ok, false);
    assert.equal(parseMailCharacterName("abcdefghijklmnopqrst").ok, true);
    assert.equal(resolveMailCharacterName("everyday", null), "Everyday");
    assert.equal(resolveMailCharacterName("scholar", "  "), "Scholar");
    assert.equal(resolveMailCharacterName("studio", "Atelier"), "Atelier");
    assert.equal(storedMailCharacterName("everyday", "Everyday"), null);
    assert.equal(storedMailCharacterName("everyday", "Harbor"), "Harbor");
    assert.equal(defaultMailCharacterName("scholar"), "Scholar");
    assert.throws(() => readMailRenameInput({ persona: "everyday", name: "" }), /empty/);
    assert.deepEqual(readMailRenameInput({ persona: "studio", reset: true }), {
      persona: "studio",
      name: null,
      reset: true,
    });
  });

  it("places the name on the house while inside and on the courier while outside", () => {
    assert.equal(mailCharacterNamePlacement(true), "house");
    assert.equal(mailCharacterNamePlacement(false), "courier");

    const stage = readFileSync(new URL("../../components/grove/mail-stage.tsx", import.meta.url), "utf8");
    const styles = readFileSync(new URL("../../styles.css", import.meta.url), "utf8");
    const rename = readFileSync(new URL("../../components/grove/mail-rename.tsx", import.meta.url), "utf8");
    assert.match(stage, /mailCharacterNamePlacement/);
    assert.match(stage, /data-mail-house-name=\{persona\}/);
    assert.match(stage, /data-mail-rename-anchor=\{account.persona\}/);
    assert.match(stage, /data-mail-courier-name=\{account.persona\}/);
    assert.match(stage, /createMailHouseClickGate/);
    assert.match(stage, /data-mail-house-unread=\{persona\}/);
    assert.match(stage, /<HouseUnreadBadge/);
    assert.match(rename, /Reset to default/);
    assert.match(rename, /maxLength=\{MAIL_CHARACTER_NAME_MAX\}/);
    assert.match(styles, /\.mail-house-nameplate \{/);
    assert.match(styles, /\.mail-house-nameplate \.mail-house-unread|\.mail-house-unread \{/);
    assert.match(styles, /prefers-reduced-motion: reduce[\s\S]*\.mail-house-nameplate/);
  });

  it("persists custom names in Postgres and falls back to the defaults", async () => {
    const pg = new PGlite();
    await pg.exec(readFileSync(new URL("../../../migrations/0006_mailroom.sql", import.meta.url), "utf8"));
    await pg.exec(readFileSync(new URL("../../../migrations/0007_bot_dispatches.sql", import.meta.url), "utf8"));
    await pg.exec(readFileSync(new URL("../../../migrations/0009_mail_dispatch_owner.sql", import.meta.url), "utf8"));
    await pg.exec(readFileSync(new URL("../../../migrations/0012_mail_character_names.sql", import.meta.url), "utf8"));
    const sql = toSql(pg);
    const store = await import("./mail-store.server.ts");
    const owner = await import("./grove-owner.server.ts");
    store.setMailSqlForTests(sql);
    owner.setGroveOwnerSqlForTests(sql);
    try {
      const seeded = await store.readMailState();
      assert.deepEqual(
        seeded.accounts.map((account) => account.displayName),
        ["Everyday", "Scholar", "Studio"],
      );

      let state = await store.renameMailCharacter({ persona: "everyday", name: "Harbor" });
      assert.equal(state.accounts.find((account) => account.persona === "everyday")?.displayName, "Harbor");
      assert.equal(state.accounts.find((account) => account.persona === "scholar")?.displayName, "Scholar");

      await store.applyMailSync({
        accounts: [{ email: "jesusschool711@gmail.com", label: "Everyday Courier", persona: "everyday", connected: true }],
        messages: [],
        appliedActionIds: [],
      });
      state = await store.readMailState();
      assert.equal(state.accounts.find((account) => account.persona === "everyday")?.displayName, "Harbor");
      assert.equal(state.accounts.find((account) => account.persona === "everyday")?.label, "Everyday Courier");

      state = await store.renameMailCharacter({ persona: "everyday", name: null });
      assert.equal(state.accounts.find((account) => account.persona === "everyday")?.displayName, "Everyday");
    } finally {
      store.setMailSqlForTests(null);
      owner.setGroveOwnerSqlForTests(null);
      await pg.close();
    }
  });
});
