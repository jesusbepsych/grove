import { Link, useNavigate } from "@tanstack/react-router";
import { addMonths, format, parseISO } from "date-fns";
import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/cn";
import { grovePublicUrl, resolveBotCharacter } from "@/lib/grove/bot-characters";
import { formatUsd } from "@/lib/grove/cash-pile";
import {
  INVOICE_STATUSES,
  invoiceStatusLabel,
  nextInvoiceStatus,
  type InvoiceDetail,
  type InvoiceStatus,
  type InvoiceSummary,
  type JobProfile,
} from "@/lib/grove/invoices";
import { fetchInvoiceDetail, patchInvoiceStatus, patchJobProfile, useMonthLedger } from "@/lib/grove/use-invoices";
import { ensureGsapClient, prefersReducedMotion } from "./gsap-setup";
import { CashPile } from "./cash-pile";
import { Button, fieldClass } from "./ui";

const SEEN_KEY = "grove-ledger-seen";

function currentMonth(): string {
  return format(new Date(), "yyyy-MM");
}

function readSeen(): string[] {
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function writeSeen(ids: string[]) {
  localStorage.setItem(SEEN_KEY, JSON.stringify(ids.slice(-80)));
}

function sealSrc(status: InvoiceStatus): string {
  return grovePublicUrl(`/ledger/seal-${status}.webp`);
}

export function CountingHouse({
  initialMonth,
  initialInvoiceId,
}: {
  initialMonth?: string;
  initialInvoiceId?: string;
}) {
  const navigate = useNavigate();
  const [month, setMonth] = useState(initialMonth || currentMonth());
  const state = useMonthLedger(month);
  const reduce = useReducedMotion();
  const [openId, setOpenId] = useState<string | null>(initialInvoiceId ?? null);
  const [detail, setDetail] = useState<InvoiceDetail | null>(null);
  const [detailError, setDetailError] = useState("");
  const [arrivalId, setArrivalId] = useState<string | null>(null);
  const [stampId, setStampId] = useState<string | null>(null);
  const bookRef = useRef<HTMLDivElement>(null);
  const owlRef = useRef<HTMLImageElement>(null);
  const ledgerCharacter = resolveBotCharacter("ledger");

  useEffect(() => {
    if (initialMonth) setMonth(initialMonth);
  }, [initialMonth]);

  useEffect(() => {
    if (initialInvoiceId) setOpenId(initialInvoiceId);
  }, [initialInvoiceId]);

  useEffect(() => {
    const invoices = state.ledger?.invoices ?? [];
    if (!invoices.length || state.status === "loading") return;
    const seen = new Set(readSeen());
    const fresh = invoices.find((invoice) => !seen.has(invoice.id));
    writeSeen([...seen, ...invoices.map((invoice) => invoice.id)]);
    if (fresh && seen.size > 0) setArrivalId(fresh.id);
  }, [state.ledger, state.status]);

  useEffect(() => {
    if (!arrivalId) return;
    const gsap = ensureGsapClient();
    if (!gsap || prefersReducedMotion() || reduce) {
      const timer = window.setTimeout(() => setArrivalId(null), 900);
      return () => window.clearTimeout(timer);
    }
    const ctx = gsap.context(() => {
      if (owlRef.current) {
        gsap.fromTo(owlRef.current, { x: 40, opacity: 0, rotate: 6 }, { x: 0, opacity: 1, rotate: 0, duration: 0.45 });
        gsap.to(owlRef.current, { y: -4, duration: 0.28, yoyo: true, repeat: 5, ease: "sine.inOut" });
      }
      gsap.fromTo(
        `[data-invoice-row="${arrivalId}"]`,
        { opacity: 0.15, filter: "blur(1px)" },
        { opacity: 1, filter: "blur(0px)", duration: 0.8 },
      );
      gsap.fromTo(".ledger-coin-drop", { y: -24, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, stagger: 0.08 });
    }, bookRef);
    const timer = window.setTimeout(() => setArrivalId(null), 2400);
    return () => {
      window.clearTimeout(timer);
      ctx.revert();
    };
  }, [arrivalId, reduce]);

  useEffect(() => {
    if (!openId) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    void fetchInvoiceDetail(openId)
      .then((invoice) => {
        if (!cancelled) {
          setDetail(invoice);
          setDetailError("");
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setDetailError(err instanceof Error ? err.message : "Could not open that invoice.");
      });
    return () => {
      cancelled = true;
    };
  }, [openId]);

  const goMonth = (delta: number) => {
    const next = format(addMonths(parseISO(`${month}-01`), delta), "yyyy-MM");
    setMonth(next);
    void navigate({ to: "/ledger", search: { month: next } });
  };

  async function cycleStatus(invoice: InvoiceSummary) {
    const next = nextInvoiceStatus(invoice.status);
    try {
      const updated = await patchInvoiceStatus(invoice.id, next);
      if (next === "paid") setStampId(invoice.id);
      await state.reload();
      if (openId === invoice.id) setDetail(updated);
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : "Could not change that seal.");
    }
  }

  const invoices = [...(state.ledger?.invoices ?? [])].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "rb" ? -1 : 1;
    return a.periodStart.localeCompare(b.periodStart);
  });

  return (
    <div className="counting-house" data-counting-house="">
      <div className="counting-house-toolbar">
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-[#f6e7d4]/80">Ledger's Counting House</p>
          <h1 className="font-display text-3xl text-[#f6e7d4] md:text-4xl">{format(parseISO(`${month}-01`), "MMMM yyyy")}</h1>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="quiet" className="h-10 px-3" onClick={() => goMonth(-1)} aria-label="Previous month">
            Previous
          </Button>
          <Button variant="quiet" className="h-10 px-3" onClick={() => goMonth(1)} aria-label="Next month">
            Next
          </Button>
        </div>
      </div>

      {state.status === "pages" ? (
        <p className="counting-house-note">This published copy shows a sample Counting House. Live invoices stay in the Grove app.</p>
      ) : null}
      {state.status === "error" ? <p className="counting-house-note is-error">{state.error}</p> : null}

      {state.yearStrip.length > 0 ? (
        <div className="counting-house-year" data-year-strip="">
          {state.yearStrip.map((entry) => (
            <button
              key={entry.month}
              type="button"
              className={cn("counting-house-year-item", entry.month === month && "is-active")}
              onClick={() => {
                setMonth(entry.month);
                void navigate({ to: "/ledger", search: { month: entry.month } });
              }}
            >
              <span className="counting-house-year-label">
                {format(parseISO(`${entry.month}-01`), "MMM")} · {formatUsd(entry.billed).replace(/\.00$/, "")}
              </span>
              <CashPile amount={entry.billed} seed={`year-${entry.month}`} size="sm" showAmount={false} />
            </button>
          ))}
        </div>
      ) : null}

      <div className="counting-house-stage" ref={bookRef}>
        <img src={grovePublicUrl("/ledger/ledger-book.webp")} alt="" className="counting-house-book" />
        {arrivalId ? (
          <img
            ref={owlRef}
            src={grovePublicUrl(ledgerCharacter.src)}
            alt=""
            className="counting-house-owl"
          />
        ) : null}
        <div className="counting-house-spread">
          <section className="counting-house-page" data-ledger-page="left">
            <MonthSummary ledger={state.ledger} />
          </section>
          <section className="counting-house-page" data-ledger-page="right">
            <p className="counting-house-kicker">Entries</p>
            <InvoiceList
              invoices={invoices}
              stampId={stampId}
              arrivalId={arrivalId}
              onOpen={setOpenId}
              onSeal={cycleStatus}
            />
            {invoices.length === 0 && state.status !== "loading" ? (
              <p className="mt-6 text-sm text-[#5c4a3a]">No invoices inked for this month yet.</p>
            ) : null}
          </section>
        </div>
      </div>
      <JobProfiles profiles={state.profiles} onSaved={() => void state.reload()} />

      {openId ? (
        <InvoiceDetailSheet
          detail={detail}
          error={detailError}
          onClose={() => {
            setOpenId(null);
            void navigate({ to: "/ledger", search: { month } });
          }}
          onStatus={async (status) => {
            const updated = await patchInvoiceStatus(openId, status);
            if (status === "paid") setStampId(openId);
            setDetail(updated);
            await state.reload();
          }}
        />
      ) : null}
    </div>
  );
}

function MonthSummary({ ledger }: { ledger: ReturnType<typeof useMonthLedger>["ledger"] }) {
  if (!ledger) return <p className="text-sm text-[#5c4a3a]">Opening the ledger…</p>;
  return (
    <div data-month-summary="">
      <p className="counting-house-kicker">Month summary</p>
      <dl className="counting-house-stats">
        <div>
          <dt>Billed</dt>
          <dd>{formatUsd(ledger.billed)}</dd>
        </div>
        <div>
          <dt>Paid</dt>
          <dd>{formatUsd(ledger.paid)}</dd>
        </div>
        <div>
          <dt>Unpaid</dt>
          <dd>{formatUsd(ledger.unpaid)}</dd>
        </div>
        <div>
          <dt>Hours</dt>
          <dd>{ledger.hours.toFixed(2)}</dd>
        </div>
      </dl>
      <div className="counting-house-summary-pile">
        <CashPile amount={ledger.billed} seed={`month-${ledger.month}`} size="lg" />
      </div>
    </div>
  );
}

function InvoiceList({
  invoices,
  stampId,
  arrivalId,
  onOpen,
  onSeal,
}: {
  invoices: InvoiceSummary[];
  stampId: string | null;
  arrivalId: string | null;
  onOpen: (id: string) => void;
  onSeal: (invoice: InvoiceSummary) => void;
}) {
  return (
    <ul className="counting-house-entries">
      {invoices.map((invoice) => (
        <li key={invoice.id}>
          <InvoiceRow
            invoice={invoice}
            stamped={stampId === invoice.id}
            arriving={arrivalId === invoice.id}
            onOpen={() => onOpen(invoice.id)}
            onSeal={() => onSeal(invoice)}
          />
        </li>
      ))}
    </ul>
  );
}

function InvoiceRow({
  invoice,
  stamped,
  arriving,
  onOpen,
  onSeal,
}: {
  invoice: InvoiceSummary;
  stamped: boolean;
  arriving: boolean;
  onOpen: () => void;
  onSeal: () => void;
}) {
  const reduce = useReducedMotion();
  return (
    <div
      className={cn("counting-house-entry", arriving && "is-arriving")}
      data-invoice-row={invoice.id}
    >
      <button type="button" className="counting-house-entry-main" onClick={onOpen}>
        <span className="counting-house-job">{invoice.jobProfileName}</span>
        <span className="counting-house-meta">
          {invoice.periodStart.slice(5)} – {invoice.periodEnd.slice(5)} · {invoice.hours.toFixed(2)} hrs · {formatUsd(invoice.rate)}/hr
        </span>
        <span className="counting-house-number">{invoice.invoiceNumber}</span>
      </button>
      <CashPile amount={invoice.amount} seed={invoice.id} size="sm" />
      <button
        type="button"
        className="counting-house-seal"
        onClick={onSeal}
        aria-label={`Status ${invoiceStatusLabel(invoice.status)}. Tap to change.`}
        data-invoice-seal={invoice.status}
      >
        <motion.img
          src={sealSrc(invoice.status)}
          alt=""
          animate={stamped && !reduce ? { scale: [1.35, 0.92, 1], rotate: [-12, 4, 0] } : { scale: 1, rotate: 0 }}
          transition={{ duration: 0.45 }}
        />
        {arriving ? <span className="ledger-coin-drop" /> : null}
      </button>
    </div>
  );
}

function JobProfiles({ profiles, onSaved }: { profiles: JobProfile[]; onSaved: () => void }) {
  const [drafts, setDrafts] = useState<Record<string, { rate: string; billingTo: string }>>({});
  const values = useMemo(() => {
    const next: Record<string, { rate: string; billingTo: string }> = {};
    for (const profile of profiles) {
      next[profile.id] = drafts[profile.id] ?? { rate: String(profile.rate), billingTo: profile.billingTo };
    }
    return next;
  }, [drafts, profiles]);

  if (profiles.length === 0) return null;
  return (
    <div className="counting-house-profiles" data-job-profiles="">
      <p className="counting-house-kicker">Job profiles</p>
      {profiles.map((profile) => (
        <form
          key={profile.id}
          className="counting-house-profile"
          onSubmit={(event) => {
            event.preventDefault();
            const draft = values[profile.id]!;
            void patchJobProfile({ id: profile.id, rate: Number(draft.rate), billingTo: draft.billingTo }).then(onSaved);
          }}
        >
          <p className="font-medium">{profile.name}</p>
          <label>
            Rate
            <input
              className={fieldClass}
              inputMode="decimal"
              value={values[profile.id]?.rate ?? ""}
              onChange={(event) =>
                setDrafts((current) => ({
                  ...current,
                  [profile.id]: { rate: event.target.value, billingTo: values[profile.id]?.billingTo ?? profile.billingTo },
                }))
              }
            />
          </label>
          <label>
            Billing to
            <input
              className={fieldClass}
              value={values[profile.id]?.billingTo ?? ""}
              onChange={(event) =>
                setDrafts((current) => ({
                  ...current,
                  [profile.id]: { rate: values[profile.id]?.rate ?? String(profile.rate), billingTo: event.target.value },
                }))
              }
            />
          </label>
          <Button type="submit" variant="quiet" className="h-9 px-3 text-xs">
            Save
          </Button>
        </form>
      ))}
    </div>
  );
}

function InvoiceDetailSheet({
  detail,
  error,
  onClose,
  onStatus,
}: {
  detail: InvoiceDetail | null;
  error: string;
  onClose: () => void;
  onStatus: (status: InvoiceStatus) => Promise<void>;
}) {
  return (
    <div className="counting-house-detail" role="dialog" aria-label="Invoice detail" data-invoice-detail="">
      <div className="counting-house-detail-card">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="counting-house-kicker">{detail?.invoiceNumber ?? "Invoice"}</p>
            <h2 className="font-display text-2xl">{detail?.jobProfileName ?? "Opening…"}</h2>
          </div>
          <Button variant="ghost" className="h-10 px-3" onClick={onClose}>
            Close
          </Button>
        </div>
        {error ? <p className="mt-2 text-sm text-clay">{error}</p> : null}
        {detail ? (
          <>
            <p className="mt-2 text-sm text-mute">
              {detail.periodStart} to {detail.periodEnd} · billed to {detail.billingTo}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {INVOICE_STATUSES.map((status) => (
                <button
                  key={status}
                  type="button"
                  className={cn("counting-house-status-pill", detail.status === status && "is-active")}
                  onClick={() => void onStatus(status)}
                >
                  {invoiceStatusLabel(status)}
                </button>
              ))}
            </div>
            {detail.flags.pending.length || detail.flags.unlabeled.length ? (
              <div className="mt-3 rounded-2xl bg-sand px-3 py-2 text-sm">
                {detail.flags.pending.length ? <p>Pending: {detail.flags.pending.join(", ")}</p> : null}
                {detail.flags.unlabeled.length ? <p>Unlabeled: {detail.flags.unlabeled.join(", ")}</p> : null}
              </div>
            ) : null}
            <table className="counting-house-lines">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Hours</th>
                  <th>Services</th>
                  <th>Amount</th>
                </tr>
              </thead>
              <tbody>
                {detail.lines.map((line) => (
                  <tr key={line.date}>
                    <td>{line.date}</td>
                    <td>{line.hours.toFixed(2)}</td>
                    <td>{line.services || "—"}</td>
                    <td>{formatUsd(line.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ol className="mt-3 space-y-1 text-xs text-mute">
              {detail.history.map((entry) => (
                <li key={entry.id}>
                  {invoiceStatusLabel(entry.toStatus)} · {entry.changedAt.slice(0, 16).replace("T", " ")}
                </li>
              ))}
            </ol>
            {detail.hasPdf ? (
              <div className="mt-4 flex flex-wrap gap-2">
                <a className="counting-house-pdf" href={`/api/invoices/${encodeURIComponent(detail.id)}/pdf`} target="_blank" rel="noreferrer">
                  Open PDF
                </a>
                <a className="counting-house-pdf" href={`/api/invoices/${encodeURIComponent(detail.id)}/pdf?download=1`}>
                  Download
                </a>
              </div>
            ) : (
              <p className="mt-3 text-sm text-mute">No PDF stored for this sample.</p>
            )}
          </>
        ) : null}
      </div>
    </div>
  );
}

export function CountingHouseLink({ className }: { className?: string }) {
  return (
    <Link to="/ledger" className={className} data-open-counting-house="">
      Open Counting House
    </Link>
  );
}
