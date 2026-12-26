import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import type { Sql } from "../db.ts";
import { computeClinicTotals, computeRbTotals } from "./invoice-totals.ts";
import { readInvoiceSync } from "./invoices.ts";
import { handleInvoicePdfGet, handleInvoiceSyncPost } from "./invoice-handlers.server.ts";
import {
  applyIncomingInvoices,
  listJobProfiles,
  readInvoice,
  readInvoicePdf,
  setInvoiceSqlForTests,
  setInvoiceStatus,
} from "./invoice-store.server.ts";
import { setCalendarSqlForTests } from "./calendar-store.server.ts";
import { claimGroveOwner, setGroveOwnerSqlForTests } from "./grove-owner.server.ts";

const SECRET = "grove-invoice-secret";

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

function fixture(name: string): unknown {
  return JSON.parse(readFileSync(new URL(`./fixtures/ledger/${name}`, import.meta.url), "utf8")) as unknown;
}

function pdfBase64(name: string): string {
  return readFileSync(new URL(`./fixtures/ledger/${name}`, import.meta.url)).toString("base64");
}

async function withInvoiceDb(run: (pg: PGlite) => Promise<void>): Promise<void> {
  const pg = new PGlite();
  await pg.exec(readFileSync(new URL("../../../migrations/0001_calendar_sync.sql", import.meta.url), "utf8"));
  await pg.exec(readFileSync(new URL("../../../migrations/0002_calendar_owner.sql", import.meta.url), "utf8"));
  await pg.exec(readFileSync(new URL("../../../migrations/0006_mailroom.sql", import.meta.url), "utf8"));
  await pg.exec(readFileSync(new URL("../../../migrations/0007_bot_dispatches.sql", import.meta.url), "utf8"));
  await pg.exec(readFileSync(new URL("../../../migrations/0009_mail_dispatch_owner.sql", import.meta.url), "utf8"));
  await pg.exec(readFileSync(new URL("../../../migrations/0012_mail_character_names.sql", import.meta.url), "utf8"));
  await pg.exec(readFileSync(new URL("../../../migrations/0013_ledger_invoices.sql", import.meta.url), "utf8"));
  const sql = toSql(pg);
  setInvoiceSqlForTests(sql);
  setCalendarSqlForTests(sql);
  setGroveOwnerSqlForTests(sql);
  const previous = process.env.GROVE_SYNC_SECRET;
  process.env.GROVE_SYNC_SECRET = SECRET;
  try {
    await run(pg);
  } finally {
    if (previous == null) delete process.env.GROVE_SYNC_SECRET;
    else process.env.GROVE_SYNC_SECRET = previous;
    setInvoiceSqlForTests(null);
    setCalendarSqlForTests(null);
    setGroveOwnerSqlForTests(null);
    await pg.close();
  }
}

function signedRequest(body: string, extra: Record<string, string> = {}): Request {
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHmac("sha256", SECRET).update(`${timestamp}.${body}`).digest("hex");
  return new Request("https://grove.test/api/bots/invoices/sync", {
    method: "POST",
    headers: {
      authorization: `Bearer ${SECRET}`,
      "content-type": "application/json",
      "x-grove-signature": `t=${timestamp},v1=${signature}`,
      ...extra,
    },
    body,
  });
}

const PROFILES = [
  { id: "rb", name: "Behavioral Care R.B", kind: "rb" as const, rate: 20, billingTo: "Chad/Private", color: "#823F6D", jobCode: "BEHA" },
  { id: "clinic", name: "Clinic Work", kind: "clinic" as const, rate: 22, billingTo: "Mariposas Project / M.P Health", color: "#823F6D", jobCode: "CLIN" },
];

describe("invoice totals", () => {
  it("matches the November R.B and Clinic sample JSONs", () => {
    const first = computeRbTotals(fixture("rb_2026-11_1-16.json"), 20);
    assert.equal(first.hours, 54);
    assert.equal(first.amount, 1080);
    const second = computeRbTotals(fixture("rb_2026-11_17-30.json"), 20);
    assert.equal(second.hours, 50);
    assert.equal(second.amount, 1000);
    const clinic = computeClinicTotals(fixture("clinic_2026-11.json"), 22);
    assert.equal(clinic.hours, 26);
    assert.equal(clinic.amount, 572);
    assert.equal(clinic.lines.find((line) => line.date === "2026-11-02")?.services, "SLP Translation Services");
  });

  it("merges R.B hours on the same date and drops zeros", () => {
    const totals = computeRbTotals(
      {
        rate: 20,
        entries: [
          { date: "11/01/2026", hours: 2 },
          { date: "2026-11-01", hours: 3.5 },
          { date: "11/02/2026", hours: 0 },
        ],
      },
      20,
    );
    assert.equal(totals.lines.length, 1);
    assert.equal(totals.hours, 5.5);
    assert.equal(totals.amount, 110);
  });
});

describe("invoice sync", () => {
  it("computes totals from source even when payload totals disagree", () => {
    const items = readInvoiceSync(
      {
        invoices: [
          {
            idempotencyKey: "r-b-biweekly-billing-record:2026-11-01:2026-11-16",
            kind: "rb",
            routineName: "R.B Biweekly Billing Record",
            jobProfile: "Behavioral Care R.B",
            periodStart: "2026-11-01",
            periodEnd: "2026-11-16",
            source: fixture("rb_2026-11_1-16.json"),
            totals: { hours: 1, amount: 1 },
          },
        ],
      },
      PROFILES,
    );
    assert.equal(items[0]?.totals.hours, 54);
    assert.equal(items[0]?.totals.amount, 1080);
  });

  it("updates a rerun without resetting the status the owner set", async () => {
    await withInvoiceDb(async () => {
      const profiles = await listJobProfiles();
      const payload = {
        invoices: [
          {
            idempotencyKey: "r-b-biweekly-billing-record:2026-11-01:2026-11-16",
            kind: "rb",
            routineName: "R.B Biweekly Billing Record",
            jobProfile: "Behavioral Care R.B",
            periodStart: "2026-11-01",
            periodEnd: "2026-11-16",
            source: fixture("rb_2026-11_1-16.json"),
            pdf: { filename: "rb.pdf", base64: pdfBase64("RB_Billing_Record_2026-11_1-16.pdf") },
          },
        ],
      };
      const first = readInvoiceSync(payload, profiles);
      await applyIncomingInvoices(first);
      await claimGroveOwner("user:owner");
      await setInvoiceStatus(first[0]!.idempotencyKey, "paid", "user:owner");
      const rerunSource = {
        ...(fixture("rb_2026-11_1-16.json") as Record<string, unknown>),
        entries: [
          ...((fixture("rb_2026-11_1-16.json") as { entries: unknown[] }).entries),
          { date: "11/16/2026", hours: 1 },
        ],
      };
      const second = readInvoiceSync(
        { invoices: [{ ...payload.invoices[0], source: rerunSource }] },
        profiles,
      );
      await applyIncomingInvoices(second);
      const invoice = await readInvoice(first[0]!.idempotencyKey, "user:owner");
      assert.equal(invoice.status, "paid");
      assert.equal(invoice.hours, 55);
      assert.equal(invoice.amount, 1100);
    });
  });

  it("rejects a bad HMAC signature", async () => {
    await withInvoiceDb(async () => {
      const body = JSON.stringify({ invoices: [] });
      const timestamp = Math.floor(Date.now() / 1000);
      const bad = await handleInvoiceSyncPost(
        new Request("https://grove.test/api/bots/invoices/sync", {
          method: "POST",
          headers: {
            authorization: `Bearer ${SECRET}`,
            "content-type": "application/json",
            "x-grove-signature": `t=${timestamp},v1=${"0".repeat(64)}`,
          },
          body,
        }),
      );
      assert.equal(bad.status, 401);

      const missing = await handleInvoiceSyncPost(
        new Request("https://grove.test/api/bots/invoices/sync", {
          method: "POST",
          headers: { authorization: `Bearer ${SECRET}`, "content-type": "application/json" },
          body,
        }),
      );
      assert.equal(missing.status, 401);

      const ok = await handleInvoiceSyncPost(signedRequest(body));
      assert.equal(ok.status, 200);
    });
  });

  it("serves PDFs only to the claimed owner", async () => {
    await withInvoiceDb(async () => {
      const profiles = await listJobProfiles();
      const items = readInvoiceSync(
        {
          invoices: [
            {
              idempotencyKey: "clinic-work-monthly-timesheet:2026-11-01:2026-11-30",
              kind: "clinic",
              routineName: "Clinic Work Monthly Timesheet",
              jobProfile: "Clinic Work",
              periodStart: "2026-11-01",
              periodEnd: "2026-11-30",
              source: fixture("clinic_2026-11.json"),
              pdf: { filename: "clinic.pdf", base64: pdfBase64("Jesus_Garcia_November_2026_Clinic.pdf") },
            },
          ],
        },
        profiles,
      );
      await applyIncomingInvoices(items);
      await claimGroveOwner("user:owner");
      const pdf = await readInvoicePdf(items[0]!.idempotencyKey, "user:owner");
      assert.equal(pdf.filename, "clinic.pdf");
      assert.ok(pdf.bytes.byteLength > 100);
      await assert.rejects(() => readInvoicePdf(items[0]!.idempotencyKey, "user:other"), /Unauthorized/);
      await assert.rejects(() => readInvoice(items[0]!.idempotencyKey, "user:other"), /Unauthorized/);

      const route = readFileSync(new URL("../../routes/api/invoices/$invoiceId/pdf.ts", import.meta.url), "utf8");
      assert.match(route, /handleInvoicePdfGet/);
      const handler = readFileSync(new URL("./invoice-handlers.server.ts", import.meta.url), "utf8");
      assert.match(handler, /requireInvoiceOwner/);
      assert.equal(typeof handleInvoicePdfGet, "function");
    });
  });
});
