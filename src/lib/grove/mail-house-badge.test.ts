import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  HOUSE_UNREAD_BADGE_ANCHOR,
  HOUSE_UNREAD_BADGE_CAP,
  formatHouseUnreadBadge,
  houseUnreadBadgeLabel,
  houseUnreadBadgeVisible,
} from "./mail-house-badge.ts";

describe("mail house unread badge", () => {
  it("shows only when the courier is inside and the inbox has unread mail", () => {
    assert.equal(houseUnreadBadgeVisible(true, 1), true);
    assert.equal(houseUnreadBadgeVisible(true, 12), true);
    assert.equal(houseUnreadBadgeVisible(true, 0), false);
    assert.equal(houseUnreadBadgeVisible(true, -3), false);
    assert.equal(houseUnreadBadgeVisible(false, 4), false);
    assert.equal(houseUnreadBadgeVisible(false, 0), false);
  });

  it("caps the displayed count at 99+", () => {
    assert.equal(HOUSE_UNREAD_BADGE_CAP, 99);
    assert.equal(formatHouseUnreadBadge(1), "1");
    assert.equal(formatHouseUnreadBadge(99), "99");
    assert.equal(formatHouseUnreadBadge(100), "99+");
    assert.equal(formatHouseUnreadBadge(240), "99+");
    assert.equal(houseUnreadBadgeLabel(1), "1 unread letter");
    assert.equal(houseUnreadBadgeLabel(4), "4 unread letters");
    assert.equal(houseUnreadBadgeLabel(120), "99+ unread letters");
  });

  it("anchors a badge above every Mailroom cottage and wires the stage to the visibility rule", () => {
    assert.deepEqual(Object.keys(HOUSE_UNREAD_BADGE_ANCHOR).sort(), ["everyday", "scholar", "studio"]);
    for (const persona of ["everyday", "scholar", "studio"] as const) {
      const anchor = HOUSE_UNREAD_BADGE_ANCHOR[persona];
      assert.equal(anchor.x > 0 && anchor.x < 100, true);
      assert.equal(anchor.y > 0 && anchor.y < 28, true);
    }

    const stage = readFileSync(new URL("../../components/grove/mail-stage.tsx", import.meta.url), "utf8");
    const styles = readFileSync(new URL("../../styles.css", import.meta.url), "utf8");
    assert.match(stage, /houseUnreadBadgeVisible/);
    assert.match(stage, /formatHouseUnreadBadge/);
    assert.match(stage, /data-mail-house-unread=\{persona\}/);
    assert.match(stage, /HOUSE_UNREAD_BADGE_ANCHOR/);
    assert.match(styles, /\.mail-house-unread \{/);
    assert.match(styles, /@keyframes mail-house-unread-pop/);
    assert.match(styles, /prefers-reduced-motion: reduce[\s\S]*\.mail-house-unread/);
  });
});
