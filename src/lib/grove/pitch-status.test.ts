import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { OVERDUE_DAYS, isInvoiceOverdue, mapInvoiceStatus, pitchStatusForInvoice, worstPitchStatus } from "./pitch-status.ts";

describe("pitch status mapping", () => {
  it("keeps the overdue window in one constant", () => {
    assert.equal(OVERDUE_DAYS, 30);
  });

  it("maps draft and reviewed to draft, submitted to sent, and paid to paid", () => {
    assert.equal(mapInvoiceStatus("draft"), "draft");
    assert.equal(mapInvoiceStatus("reviewed"), "draft");
    assert.equal(mapInvoiceStatus("submitted"), "sent");
    assert.equal(mapInvoiceStatus("paid"), "paid");
  });

  it("derives overdue only for submitted invoices more than 30 days after period end", () => {
    const submitted = { status: "submitted" as const, periodEnd: "2026-11-16" };
    assert.equal(isInvoiceOverdue(submitted, new Date("2026-12-16T12:00:00Z")), false);
    assert.equal(isInvoiceOverdue(submitted, new Date("2026-12-17T12:00:00Z")), true);
    assert.equal(pitchStatusForInvoice(submitted, new Date("2026-12-17T12:00:00Z")), "overdue");
    assert.equal(pitchStatusForInvoice({ status: "paid", periodEnd: "2026-11-16" }, new Date("2026-12-20T12:00:00Z")), "paid");
    assert.equal(pitchStatusForInvoice({ status: "reviewed", periodEnd: "2026-11-16" }, new Date("2026-12-20T12:00:00Z")), "draft");
    assert.equal(pitchStatusForInvoice({ status: "draft", periodEnd: "2026-11-16" }, new Date("2026-12-20T12:00:00Z")), "draft");
  });

  it("uses the worst pitch state among the period invoices", () => {
    const today = new Date("2026-12-10T12:00:00Z");
    assert.equal(
      worstPitchStatus(
        [
          { status: "paid", periodEnd: "2026-11-16" },
          { status: "reviewed", periodEnd: "2026-11-30" },
        ],
        today,
      ),
      "draft",
    );
    assert.equal(
      worstPitchStatus(
        [
          { status: "reviewed", periodEnd: "2026-11-16" },
          { status: "submitted", periodEnd: "2026-11-30" },
        ],
        today,
      ),
      "sent",
    );
    assert.equal(
      worstPitchStatus(
        [
          { status: "submitted", periodEnd: "2026-11-30" },
          { status: "submitted", periodEnd: "2026-11-16" },
        ],
        new Date("2026-12-17T12:00:00Z"),
      ),
      "overdue",
    );
  });
});
