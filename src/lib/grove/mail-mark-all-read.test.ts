import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  applyDisplayedMarkRead,
  filterMailMessages,
  inboxUrgency,
  markAllReadDisabled,
  markReadActionsForDisplayed,
  unreadCountFor,
  type MailAccount,
  type MailMessage,
  type MailState,
} from "./mail.ts";
import { houseUnreadBadgeVisible } from "./mail-house-badge.ts";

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

function account(email: string, unreadCount: number, persona: MailAccount["persona"] = "everyday"): MailAccount {
  return {
    email,
    label: email,
    persona,
    connected: true,
    lastSyncedAt: "2026-12-22T18:00:00.000Z",
    unreadCount,
    updatedAt: null,
    displayName: persona === "everyday" ? "Everyday" : persona === "scholar" ? "Scholar" : "Studio",
  };
}

function inboxState(messages: MailMessage[]): MailState {
  return {
    accounts: [
      account("jesusschool711@gmail.com", unreadCountFor(messages, "jesusschool711@gmail.com"), "everyday"),
      account("jesus913@ucsb.edu", unreadCountFor(messages, "jesus913@ucsb.edu"), "scholar"),
    ],
    messages,
    pendingActions: [],
    pendingActionCount: 0,
  };
}

describe("mail mark all read", () => {
  it("marks only unread letters in the currently displayed inbox view", () => {
    const displayed = [
      letter({ id: "shown-unread", isUnread: true, receivedAt: "2026-12-22T19:00:00.000Z" }),
      letter({ id: "shown-read", isUnread: false, receivedAt: "2026-12-22T18:30:00.000Z" }),
      letter({ id: "shown-starred-unread", isUnread: true, isStarred: true, receivedAt: "2026-12-22T18:00:00.000Z" }),
    ];
    const hidden = [
      letter({
        id: "other-inbox",
        accountEmail: "jesus913@ucsb.edu",
        toEmail: "jesus913@ucsb.edu",
        isUnread: true,
      }),
      letter({ id: "archived-unread", isUnread: true, isArchived: true }),
      letter({ id: "search-miss", isUnread: true, subject: "Pool hours", snippet: "Open late", bodyText: "Open late" }),
    ];
    const messages = [...displayed, ...hidden];
    const visible = filterMailMessages(messages, {
      accountEmail: "jesusschool711@gmail.com",
      filter: "all",
      query: "office",
    });
    assert.deepEqual(
      visible.map((message) => message.id),
      ["shown-unread", "shown-read", "shown-starred-unread"],
    );

    const actions = markReadActionsForDisplayed(visible);
    assert.deepEqual(
      actions.map((action) => action.messageId),
      ["shown-unread", "shown-starred-unread"],
    );
    assert.equal(
      actions.every((action) => action.actionType === "mark_read" && action.accountEmail === "jesusschool711@gmail.com"),
      true,
    );

    const next = applyDisplayedMarkRead(inboxState(messages), visible);
    assert.equal(next.messages.find((message) => message.id === "shown-unread")?.isUnread, false);
    assert.equal(next.messages.find((message) => message.id === "shown-starred-unread")?.isUnread, false);
    assert.equal(next.messages.find((message) => message.id === "shown-read")?.isUnread, false);
    assert.equal(next.messages.find((message) => message.id === "other-inbox")?.isUnread, true);
    assert.equal(next.messages.find((message) => message.id === "archived-unread")?.isUnread, true);
    assert.equal(next.messages.find((message) => message.id === "search-miss")?.isUnread, true);
    assert.equal(unreadCountFor(next.messages, "jesusschool711@gmail.com"), 1);
    assert.equal(next.accounts.find((item) => item.email === "jesusschool711@gmail.com")?.unreadCount, 1);
    assert.equal(unreadCountFor(next.messages, "jesus913@ucsb.edu"), 1);
  });

  it("queues mark_read only for the 20 letters the inbox currently displays", () => {
    const displayed = Array.from({ length: 20 }, (_, index) =>
      letter({
        id: `shown-${index}`,
        isUnread: index % 4 !== 0,
        receivedAt: `2026-12-22T${String(index).padStart(2, "0")}:00:00.000Z`,
      }),
    );
    const extra = letter({
      id: "not-displayed",
      isUnread: true,
      receivedAt: "2026-12-21T08:00:00.000Z",
    });
    const actions = markReadActionsForDisplayed(displayed);
    assert.equal(displayed.length, 20);
    assert.equal(actions.length, 15);
    assert.equal(actions.some((action) => action.messageId === "not-displayed"), false);
    const next = applyDisplayedMarkRead(inboxState([...displayed, extra]), displayed);
    assert.equal(next.messages.find((message) => message.id === "not-displayed")?.isUnread, true);
    assert.equal(
      next.messages.filter((message) => message.id.startsWith("shown-") && message.isUnread).length,
      0,
    );
  });

  it("limits Starred and unread views to the letters currently shown", () => {
    const messages = [
      letter({ id: "star-unread", isStarred: true, isUnread: true, receivedAt: "2026-12-22T19:00:00.000Z" }),
      letter({ id: "star-read", isStarred: true, isUnread: false, receivedAt: "2026-12-22T18:00:00.000Z" }),
      letter({ id: "plain-unread", isStarred: false, isUnread: true, receivedAt: "2026-12-22T17:00:00.000Z" }),
    ];
    const starred = filterMailMessages(messages, {
      accountEmail: "jesusschool711@gmail.com",
      filter: "starred",
      query: "",
    });
    assert.deepEqual(
      markReadActionsForDisplayed(starred).map((action) => action.messageId),
      ["star-unread"],
    );
    const unread = filterMailMessages(messages, {
      accountEmail: "jesusschool711@gmail.com",
      filter: "unread",
      query: "",
    });
    assert.deepEqual(
      markReadActionsForDisplayed(unread).map((action) => action.messageId),
      ["star-unread", "plain-unread"],
    );
  });

  it("skips already-read letters and disables the control when none shown are unread", () => {
    const readOnly = [
      letter({ id: "a", isUnread: false }),
      letter({ id: "b", isUnread: false, isStarred: true }),
    ];
    assert.deepEqual(markReadActionsForDisplayed(readOnly), []);
    assert.equal(markAllReadDisabled(readOnly), true);
    assert.equal(markAllReadDisabled([]), true);
    assert.equal(markAllReadDisabled([letter({ id: "c", isUnread: true })]), false);
    const unchanged = applyDisplayedMarkRead(inboxState(readOnly), readOnly);
    assert.equal(unchanged.messages.every((message) => message.isUnread === false), true);
  });

  it("updates persona urgency and house unread badges from the optimistic unread count", () => {
    const messages = Array.from({ length: 12 }, (_, index) =>
      letter({
        id: `m${index}`,
        isUnread: true,
        receivedAt: `2026-12-22T${String(10 + index).padStart(2, "0")}:00:00.000Z`,
      }),
    );
    const visible = filterMailMessages(messages, {
      accountEmail: "jesusschool711@gmail.com",
      filter: "all",
      query: "",
    });
    assert.equal(visible.length, 12);
    assert.equal(inboxUrgency(unreadCountFor(messages, "jesusschool711@gmail.com"), "everyday"), "active");
    assert.equal(houseUnreadBadgeVisible(true, unreadCountFor(messages, "jesusschool711@gmail.com")), true);

    const next = applyDisplayedMarkRead(inboxState(messages), visible);
    const unread = unreadCountFor(next.messages, "jesusschool711@gmail.com");
    assert.equal(unread, 0);
    assert.equal(inboxUrgency(unread, "everyday"), "empty");
    assert.equal(houseUnreadBadgeVisible(true, unread), false);
    assert.equal(markAllReadDisabled(filterMailMessages(next.messages, {
      accountEmail: "jesusschool711@gmail.com",
      filter: "all",
      query: "",
    })), true);
  });

  it("queues one mark_read action per unread displayed letter through the existing store path", async () => {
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

    await store.applyMailSync({
      accounts: [
        { email: "jesusschool711@gmail.com", connected: true },
        { email: "jesus913@ucsb.edu", connected: true },
      ],
      messages: [
        {
          accountEmail: "jesusschool711@gmail.com",
          externalId: "shown-1",
          subject: "Office hours",
          snippet: "Thursday?",
          receivedAt: "2026-12-22T19:00:00.000Z",
          isUnread: true,
        },
        {
          accountEmail: "jesusschool711@gmail.com",
          externalId: "shown-2",
          subject: "Office hours follow-up",
          snippet: "Thursday works",
          receivedAt: "2026-12-22T18:00:00.000Z",
          isUnread: false,
        },
        {
          accountEmail: "jesusschool711@gmail.com",
          externalId: "shown-3",
          subject: "Office hours notes",
          snippet: "Bring notes",
          receivedAt: "2026-12-22T17:00:00.000Z",
          isUnread: true,
          isStarred: true,
        },
        {
          accountEmail: "jesus913@ucsb.edu",
          externalId: "other-1",
          subject: "Campus form",
          snippet: "Due Friday",
          receivedAt: "2026-12-22T16:00:00.000Z",
          isUnread: true,
        },
      ],
      appliedActionIds: [],
    });

    let state = await store.readMailState();
    const visible = filterMailMessages(state.messages, {
      accountEmail: "jesusschool711@gmail.com",
      filter: "all",
      query: "",
    });
    const actions = markReadActionsForDisplayed(visible);
    assert.equal(actions.length, 2);

    for (const action of actions) {
      const queued = await store.queueMailAction(action);
      assert.equal(queued.action.actionType, "mark_read");
    }

    state = await store.readMailState();
    assert.equal(state.messages.find((message) => message.externalId === "shown-1")?.isUnread, false);
    assert.equal(state.messages.find((message) => message.externalId === "shown-2")?.isUnread, false);
    assert.equal(state.messages.find((message) => message.externalId === "shown-3")?.isUnread, false);
    assert.equal(state.messages.find((message) => message.externalId === "other-1")?.isUnread, true);
    assert.equal(state.accounts.find((item) => item.email === "jesusschool711@gmail.com")?.unreadCount, 0);
    assert.equal(state.accounts.find((item) => item.email === "jesus913@ucsb.edu")?.unreadCount, 1);
    const pendingReads = state.pendingActions.filter((action) => action.actionType === "mark_read");
    assert.equal(pendingReads.length, 2);
    assert.deepEqual(
      pendingReads.map((action) => action.externalId).sort(),
      ["shown-1", "shown-3"],
    );

    store.setMailSqlForTests(null);
    owner.setGroveOwnerSqlForTests(null);
    await pg.close();
  });

  it("places Mark all read next to the Starred filter and uses the existing action queue", () => {
    const mailroom = readFileSync(new URL("../../components/grove/mailroom.tsx", import.meta.url), "utf8");
    const starredAt = mailroom.indexOf('{item}');
    const markAllAt = mailroom.indexOf('data-mail-mark-all-read="true"');
    const listAt = mailroom.indexOf('data-mail-list="true"');
    assert.ok(starredAt >= 0 && markAllAt > starredAt);
    assert.ok(listAt > markAllAt);
    assert.match(mailroom, /Mark all read/);
    assert.match(mailroom, /markReadActionsForDisplayed\(displayed\)/);
    assert.match(mailroom, /postMailAction\(\{ actions \}\)/);
    assert.doesNotMatch(mailroom, /for \(const action of actions\)/);
    assert.match(mailroom, /applyDisplayedMarkRead\(current, displayed\)/);
    assert.match(mailroom, /markAllReadDisabled\(visible\)/);
    assert.match(mailroom, /aria-label=\{markAllDone \? "Marked read" : "Mark all read"\}/);
  });
});
