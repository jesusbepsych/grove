import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { bearerMatches, groveSignatureMatches } from "./calendar-sync-auth.ts";
import {
  applyMailTriage,
  courierPose,
  courierSpeech,
  inboxUrgency,
  filterMailMessages,
  jotTitleFromMail,
  readMailActionInput,
  readMailActionsInput,
  readMailSyncPush,
  replySubject,
  unreadCountFor,
  type MailMessage,
} from "./mail.ts";

function letter(partial: Partial<MailMessage> & Pick<MailMessage, "id">): MailMessage {
  return {
    accountEmail: "jesusschool711@gmail.com",
    externalId: partial.id,
    threadId: null,
    fromName: "Prof. Alvarez",
    fromEmail: "alvarez@example.com",
    toEmail: "jesusschool711@gmail.com",
    subject: "Office hours",
    snippet: "Can we meet Thursday?",
    bodyText: "Can we meet Thursday afternoon?",
    receivedAt: "2026-12-22T18:00:00.000Z",
    isUnread: true,
    isStarred: false,
    isArchived: false,
    updatedAt: null,
    ...partial,
  };
}

describe("mail courier state", () => {
  it("derives sleep, idle, busy, and selected poses from unread counts", () => {
    assert.equal(courierPose(0, false), "sleep");
    assert.equal(courierPose(1, false), "idle");
    assert.equal(courierPose(3, false), "idle");
    assert.equal(courierPose(4, false), "busy");
    assert.equal(courierPose(9, true), "selected");
    assert.equal(courierPose(0, true), "selected");
    assert.equal(courierPose(9, false, "everyday"), "idle");
    assert.equal(courierPose(10, false, "scholar"), "busy");
    assert.equal(courierPose(4, false, "studio"), "busy");
  });

  it("bands inbox urgency as empty, calm, active, and packed", () => {
    assert.equal(inboxUrgency(0), "empty");
    assert.equal(inboxUrgency(1), "calm");
    assert.equal(inboxUrgency(3), "calm");
    assert.equal(inboxUrgency(4), "active");
    assert.equal(inboxUrgency(9), "active");
    assert.equal(inboxUrgency(10), "urgent");
    assert.equal(inboxUrgency(0, "studio"), "empty");
    assert.equal(inboxUrgency(3, "studio"), "calm");
    assert.equal(inboxUrgency(4, "studio"), "active");
    assert.equal(inboxUrgency(9, "studio"), "active");
    assert.equal(inboxUrgency(10, "studio"), "urgent");
  });

  it("uses a calmer unread scale for everyday and scholar couriers", () => {
    for (const persona of ["everyday", "scholar"] as const) {
      assert.equal(inboxUrgency(0, persona), "empty");
      assert.equal(inboxUrgency(1, persona), "calm");
      assert.equal(inboxUrgency(9, persona), "calm");
      assert.equal(inboxUrgency(10, persona), "active");
      assert.equal(inboxUrgency(15, persona), "active");
      assert.equal(inboxUrgency(16, persona), "urgent");
    }
  });

  it("writes hover speech from unread count and latest sender", () => {
    assert.equal(courierSpeech(0), "All caught up");
    assert.equal(courierSpeech(2, { fromName: "Prof. Alvarez" }), "2 new — latest from Prof. Alvarez");
  });
});

describe("mail triage and filters", () => {
  it("applies optimistic triage without claiming a send", () => {
    const unread = letter({ id: "m1" });
    assert.equal(applyMailTriage(unread, "mark_read").isUnread, false);
    assert.equal(applyMailTriage({ ...unread, isUnread: false }, "mark_unread").isUnread, true);
    assert.equal(applyMailTriage(unread, "star").isStarred, true);
    assert.equal(applyMailTriage({ ...unread, isStarred: true }, "unstar").isStarred, false);
    assert.equal(applyMailTriage(unread, "archive").isArchived, true);
    assert.equal(applyMailTriage({ ...unread, isArchived: true }, "unarchive").isArchived, false);
    assert.equal(applyMailTriage(unread, "reply_draft").isUnread, true);
  });

  it("filters inbox, unread, starred, archived, and search", () => {
    const messages = [
      letter({ id: "a", isUnread: true }),
      letter({ id: "b", isUnread: false, isStarred: true, subject: "Studio invoice" }),
      letter({ id: "c", isArchived: true, isUnread: false, subject: "Old note" }),
    ];
    assert.equal(filterMailMessages(messages, { accountEmail: "jesusschool711@gmail.com", filter: "all", query: "" }).length, 2);
    assert.equal(filterMailMessages(messages, { accountEmail: "jesusschool711@gmail.com", filter: "unread", query: "" })[0]?.id, "a");
    assert.equal(filterMailMessages(messages, { accountEmail: "jesusschool711@gmail.com", filter: "starred", query: "" })[0]?.id, "b");
    assert.equal(filterMailMessages(messages, { accountEmail: "jesusschool711@gmail.com", filter: "archived", query: "" })[0]?.id, "c");
    assert.equal(filterMailMessages(messages, { accountEmail: "jesusschool711@gmail.com", filter: "all", query: "invoice" })[0]?.id, "b");
    assert.equal(unreadCountFor(messages, "jesusschool711@gmail.com"), 1);
  });

  it("builds jot titles, reply subjects, and action payloads", () => {
    assert.equal(jotTitleFromMail({ subject: "Office hours", snippet: "Can we meet Thursday?" }), "Office hours — Can we meet Thursday?");
    assert.equal(replySubject("Office hours"), "Re: Office hours");
    assert.equal(replySubject("Re: Office hours"), "Re: Office hours");
    const action = readMailActionInput({
      accountEmail: "Jesus913@ucsb.edu",
      messageId: "m1",
      actionType: "reply_draft",
      payload: { to: "alvarez@example.com", subject: "Re: Office hours", body: "Thursday works." },
    });
    assert.equal(action.accountEmail, "jesus913@ucsb.edu");
    assert.throws(() => readMailActionInput({ accountEmail: "nobody@example.com", actionType: "sync_now" }), /Unknown/);
    const batch = readMailActionsInput({
      actions: [
        { accountEmail: "jesusschool711@gmail.com", messageId: "m1", actionType: "mark_read" },
        { accountEmail: "jesusschool711@gmail.com", messageId: "m2", actionType: "mark_read" },
      ],
    });
    assert.equal(batch.length, 2);
    assert.equal(readMailActionsInput({ accountEmail: "jesusschool711@gmail.com", messageId: "m1", actionType: "star" }).length, 1);
    assert.throws(() => readMailActionsInput({ actions: [] }), /At least one/);
  });
});

describe("mail sync payload", () => {
  it("reads accounts, messages, and applied action ids", () => {
    const push = readMailSyncPush({
      accounts: [{ email: "doulakit@vigilplace.com", connected: true }],
      messages: [
        {
          accountEmail: "doulakit@vigilplace.com",
          externalId: "ext-1",
          fromName: "Ada",
          subject: "Call sheet",
          snippet: "Tomorrow 9am",
          bodyText: "Tomorrow 9am on set.",
          isUnread: true,
        },
      ],
      appliedActionIds: ["act-1"],
    });
    assert.equal(push.accounts[0]?.email, "doulakit@vigilplace.com");
    assert.equal(push.messages[0]?.externalId, "ext-1");
    assert.deepEqual(push.appliedActionIds, ["act-1"]);
    assert.throws(() => readMailSyncPush({ messages: [{ accountEmail: "nope", externalId: "x" }] }), /Unknown|missing/);
  });

  it("accepts an empty messages array and a pull-only inspect payload", () => {
    const empty = readMailSyncPush({ messages: [] });
    assert.deepEqual(empty.messages, []);
    assert.deepEqual(empty.accounts, []);
    assert.deepEqual(empty.appliedActionIds, []);
    assert.equal(empty.pullOnly, undefined);

    const pullOnly = readMailSyncPush({ pullOnly: true });
    assert.equal(pullOnly.pullOnly, true);
    assert.deepEqual(pullOnly.messages, []);
    assert.deepEqual(pullOnly.appliedActionIds, []);
  });

  it("accepts a matching bearer secret and HMAC signature", () => {
    const secret = "grove-secret";
    const rawBody = JSON.stringify({ messages: [] });
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
    assert.equal(bearerMatches(`Bearer ${secret}`, secret), true);
    assert.equal(groveSignatureMatches(`t=${timestamp},v1=${signature}`, secret, rawBody), true);
    assert.equal(groveSignatureMatches(`t=${timestamp},v1=${signature}`, secret, "{}"), false);
    assert.equal(groveSignatureMatches(null, secret, rawBody), false);
  });
});

describe("mail store", () => {
  it("upserts synced mail, keeps pending triage, and returns remaining actions", async () => {
    const { PGlite } = await import("@electric-sql/pglite");
    const { readFile } = await import("node:fs/promises");
    const pg = new PGlite();
    await pg.exec(await readFile(new URL("../../../migrations/0006_mailroom.sql", import.meta.url), "utf8"));
    await pg.exec(await readFile(new URL("../../../migrations/0007_bot_dispatches.sql", import.meta.url), "utf8"));
    await pg.exec(await readFile(new URL("../../../migrations/0009_mail_dispatch_owner.sql", import.meta.url), "utf8"));
    await pg.exec(await readFile(new URL("../../../migrations/0012_mail_character_names.sql", import.meta.url), "utf8"));
    const sql = Object.assign(
      async () => {
        throw new Error("tagged SQL is unused in this test");
      },
      {
        query: async <T>(text: string, params: unknown[] = []) => (await pg.query<T>(text, params)).rows,
      },
    );
    const store = await import("./mail-store.server.ts");
    const owner = await import("./grove-owner.server.ts");
    store.setMailSqlForTests(sql as never);
    owner.setGroveOwnerSqlForTests(sql as never);

    const seeded = await store.readMailState();
    assert.equal(seeded.accounts.length, 3);
    assert.equal(seeded.accounts.every((account) => account.unreadCount === 0), true);

    await store.applyMailSync({
      accounts: [{ email: "jesusschool711@gmail.com", connected: true }],
      messages: [
        {
          accountEmail: "jesusschool711@gmail.com",
          externalId: "g-1",
          fromName: "Prof. Alvarez",
          fromEmail: "alvarez@example.com",
          subject: "Office hours",
          snippet: "Thursday?",
          bodyText: "Can we meet Thursday?",
          receivedAt: "2026-12-22T18:00:00.000Z",
          isUnread: true,
        },
        {
          accountEmail: "jesusschool711@gmail.com",
          externalId: "g-2",
          fromName: "Campus Rec",
          subject: "Pool hours",
          snippet: "Open late",
          receivedAt: "2026-12-22T17:00:00.000Z",
          isUnread: true,
        },
      ],
      appliedActionIds: [],
    });

    let state = await store.readMailState();
    const everyday = state.accounts.find((account) => account.email === "jesusschool711@gmail.com");
    assert.equal(everyday?.unreadCount, 2);
    assert.equal(everyday?.connected, true);
    const first = state.messages.find((message) => message.externalId === "g-1");
    assert.ok(first);

    const queued = await store.queueMailAction({
      accountEmail: "jesusschool711@gmail.com",
      messageId: first.id,
      actionType: "mark_read",
    });
    assert.equal(queued.state.accounts.find((account) => account.email === "jesusschool711@gmail.com")?.unreadCount, 1);
    assert.equal(queued.action.actionType, "mark_read");

    await store.applyMailSync({
      accounts: [],
      messages: [
        {
          accountEmail: "jesusschool711@gmail.com",
          externalId: "g-1",
          fromName: "Prof. Alvarez",
          subject: "Office hours",
          snippet: "Thursday?",
          isUnread: true,
        },
      ],
      appliedActionIds: [],
    });
    state = await store.readMailState();
    assert.equal(state.messages.find((message) => message.externalId === "g-1")?.isUnread, false);

    const inspected = await store.applyMailSync({
      accounts: [],
      messages: [],
      appliedActionIds: [],
      pullOnly: true,
    });
    assert.equal(inspected.pendingActions.some((action) => action.id === queued.action.id), true);

    const emptyPush = await store.applyMailSync({
      accounts: [],
      messages: [],
      appliedActionIds: [],
    });
    assert.equal(emptyPush.pendingActions.some((action) => action.id === queued.action.id), true);

    const applied = await store.applyMailSync({
      accounts: [],
      messages: [],
      appliedActionIds: [queued.action.id],
    });
    assert.equal(applied.pendingActions.some((action) => action.id === queued.action.id), false);

    store.setMailSqlForTests(null);
    owner.setGroveOwnerSqlForTests(null);
    await pg.close();
  });
});
