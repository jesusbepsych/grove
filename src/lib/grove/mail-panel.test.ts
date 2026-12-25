import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MAIL_LIST_VISIBLE_ROWS } from "./mail.ts";

describe("mail panel layout", () => {
  it("keeps eight inbox rows visible before the list scrolls inside", () => {
    assert.equal(MAIL_LIST_VISIBLE_ROWS, 8);

    const mailroom = readFileSync(new URL("../../components/grove/mailroom.tsx", import.meta.url), "utf8");
    const styles = readFileSync(new URL("../../styles.css", import.meta.url), "utf8");

    assert.match(mailroom, /MAIL_LIST_VISIBLE_ROWS/);
    assert.match(mailroom, /data-mail-list="true"/);
    assert.match(mailroom, /data-mail-list-visible=\{MAIL_LIST_VISIBLE_ROWS\}/);
    assert.match(mailroom, /rail-panel mail-list/);
    assert.match(styles, /\.mail-list \{[\s\S]*max-height: calc\(var\(--mail-list-visible, 8\) \* var\(--mail-row-height\)\)/);
    assert.match(styles, /\.rail-panel \{[\s\S]*overflow-y: auto/);
  });

  it("places Mark as read under the search box and collapses the other actions", () => {
    const mailroom = readFileSync(new URL("../../components/grove/mailroom.tsx", import.meta.url), "utf8");
    const searchAt = mailroom.indexOf('data-mail-search="true"');
    const actionsAt = mailroom.indexOf('data-mail-actions="true"');
    const closeAt = mailroom.indexOf('data-mail-close-inbox="true"');
    const markAt = mailroom.indexOf('data-mail-mark-read="true"');
    const moreAt = mailroom.indexOf('data-mail-more-actions="true"');
    const readerAt = mailroom.indexOf("data-mail-reader=");

    assert.ok(searchAt >= 0 && actionsAt > searchAt);
    assert.ok(closeAt > actionsAt);
    assert.ok(markAt > closeAt);
    assert.ok(moreAt > markAt);
    assert.ok(readerAt > moreAt);
    assert.match(mailroom, /Mark as read/);
    assert.match(mailroom, /Mark as unread/);
    assert.match(mailroom, /aria-label="Close inbox"/);
    assert.match(mailroom, /title="Close inbox"/);
    assert.match(mailroom, /MoreHorizontal/);
    assert.match(mailroom, /aria-label="More mail actions"/);
    assert.match(mailroom, /data-mail-action-menu="true"/);
    assert.match(mailroom, /Turn into Jot/);
    assert.match(mailroom, /Send to Calendar/);
    assert.match(mailroom, /label="Reply"/);
    assert.match(mailroom, /useEscape\(menuOpen/);
    assert.match(mailroom, /data-mail-mark-all-read="true"/);
    assert.match(mailroom, /Mark all read/);
    assert.doesNotMatch(mailroom, /label=\{message\.isArchived \? "Unarchive" : "Archive"\}/);
    assert.doesNotMatch(mailroom, />\s*Archive\s*</);
    assert.doesNotMatch(mailroom, /Unarchive/);

    const reader = mailroom.slice(mailroom.indexOf("function MailReader"));
    assert.doesNotMatch(reader, /Mark as read|Turn into Jot|Send to Calendar|Unstar|Unarchive/);
    assert.match(reader, /data-mail-reply="true"/);
  });
});
