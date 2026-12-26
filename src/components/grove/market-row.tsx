import { Link, useNavigate } from "@tanstack/react-router";
import { addMonths, format, parseISO } from "date-fns";
import { X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import {
  INVOICE_STATUSES,
  invoiceStatusLabel,
  type InvoiceDetail,
  type InvoiceStatus,
  type InvoiceSummary,
  type JobProfile,
} from "@/lib/grove/invoices";
import {
  cashViewportForWidth,
  formatChalkAmount,
  formatUsd,
  pitchAriaLabel,
  type CashViewport,
} from "@/lib/grove/pitch-cash";
import { profilePeriodTotal, worstPitchStatus } from "@/lib/grove/pitch-status";
import { fetchInvoiceDetail, patchInvoiceStatus, useMonthLedger } from "@/lib/grove/use-invoices";
import { PitchCash } from "./pitch-cash";
import { Robot } from "./robot";
import { Button, useEscape } from "./ui";

const LEDGER_BOT = {
  name: "Ledger",
  role: "ops" as const,
  personality: "precise" as const,
  createdAt: "2024-06-01T00:00:00.000Z",
  interactions: 24,
  routines: [],
  discontinued: false,
};

function currentMonth(): string {
  return format(new Date(), "yyyy-MM");
}

function useCashViewport(): CashViewport {
  const [viewport, setViewport] = useState<CashViewport>("desktop");
  useEffect(() => {
    const update = () => setViewport(cashViewportForWidth(window.innerWidth));
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return viewport;
}

export function MarketRow({
  initialMonth,
  initialInvoiceId,
  initialProfileId,
}: {
  initialMonth?: string;
  initialInvoiceId?: string;
  initialProfileId?: string;
}) {
  const navigate = useNavigate();
  const [month, setMonth] = useState(initialMonth || currentMonth());
  const state = useMonthLedger(month);
  const viewport = useCashViewport();
  const [openProfileId, setOpenProfileId] = useState<string | null>(initialProfileId ?? null);
  const [focusInvoiceId, setFocusInvoiceId] = useState<string | null>(initialInvoiceId ?? null);
  const now = useMemo(() => new Date(), []);

  useEffect(() => {
    if (initialMonth) setMonth(initialMonth);
  }, [initialMonth]);

  useEffect(() => {
    if (initialInvoiceId) setFocusInvoiceId(initialInvoiceId);
  }, [initialInvoiceId]);

  useEffect(() => {
    if (initialProfileId) setOpenProfileId(initialProfileId);
  }, [initialProfileId]);

  useEffect(() => {
    if (!focusInvoiceId || !state.ledger) return;
    const invoice = state.ledger.invoices.find((item) => item.id === focusInvoiceId);
    if (invoice) setOpenProfileId(invoice.jobProfileId);
  }, [focusInvoiceId, state.ledger]);

  const goMonth = (delta: number) => {
    const next = format(addMonths(parseISO(`${month}-01`), delta), "yyyy-MM");
    setMonth(next);
    void navigate({ to: "/marketplace", search: { month: next } });
  };

  const profiles = [...state.profiles].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "rb" ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  const invoices = state.ledger?.invoices ?? [];
  const openProfile = profiles.find((profile) => profile.id === openProfileId) ?? null;
  const openInvoices = invoices.filter((invoice) => invoice.jobProfileId === openProfileId);

  return (
    <section className="market-row" data-market-row="" data-market-month={month}>
      <div className="market-row-toolbar">
        <div>
          <p className="market-row-kicker">Market Row</p>
          <h2 className="font-display text-3xl text-[#f4e9d6]">Invoice pitches</h2>
          <p className="mt-1 max-w-xl text-sm text-[#f4e9d6]/80">
            Ledger keeps a chalk pitch for each job. Tap a square to open that month's invoices.
          </p>
        </div>
        <div className="market-row-period" data-period-selector="">
          <Button variant="quiet" className="h-10 px-3" onClick={() => goMonth(-1)} aria-label="Previous month">
            Previous
          </Button>
          <p className="min-w-32 text-center font-display text-xl text-[#f4e9d6]" data-period-label="">
            {format(parseISO(`${month}-01`), "MMMM yyyy")}
          </p>
          <Button variant="quiet" className="h-10 px-3" onClick={() => goMonth(1)} aria-label="Next month">
            Next
          </Button>
        </div>
      </div>

      {state.status === "pages" ? (
        <p className="market-row-note">This published copy shows sample invoices. Live invoices stay in the Grove app.</p>
      ) : null}
      {state.status === "error" ? <p className="market-row-note is-error">{state.error}</p> : null}

      <div className={cn("market-row-pitches", viewport === "tile" && "is-strip")} data-pitch-row="">
        {profiles.map((profile, index) => {
          const pitchInvoices = invoices.filter((invoice) => invoice.jobProfileId === profile.id);
          const amount = profilePeriodTotal(invoices, profile.id);
          const status = worstPitchStatus(pitchInvoices);
          return (
            <PitchButton
              key={profile.id}
              pitch={index + 1}
              profile={profile}
              amount={amount}
              status={status}
              invoiceCount={pitchInvoices.length}
              viewport={viewport}
              now={now}
              onOpen={() => {
                setOpenProfileId(profile.id);
                setFocusInvoiceId(null);
                void navigate({ to: "/marketplace", search: { month, profile: profile.id } });
              }}
            />
          );
        })}
      </div>

      {openProfile ? (
        <PitchInvoiceSheet
          profile={openProfile}
          invoices={openInvoices}
          focusInvoiceId={focusInvoiceId}
          pages={state.status === "pages"}
          onClose={() => {
            setOpenProfileId(null);
            setFocusInvoiceId(null);
            void navigate({ to: "/marketplace", search: { month } });
          }}
          onChanged={() => void state.reload()}
        />
      ) : null}
    </section>
  );
}

function PitchButton({
  pitch,
  profile,
  amount,
  status,
  invoiceCount,
  viewport,
  now,
  onOpen,
}: {
  pitch: number;
  profile: JobProfile;
  amount: number;
  status: ReturnType<typeof worstPitchStatus>;
  invoiceCount: number;
  viewport: CashViewport;
  now: Date;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      className="market-pitch"
      data-pitch={pitch}
      data-pitch-profile={profile.id}
      data-pitch-status={status}
      data-pitch-amount={amount}
      aria-label={pitchAriaLabel({ pitch, name: profile.name, amount, status, invoiceCount })}
      onClick={onOpen}
    >
      <span className="market-pitch-tile">
        <svg className="market-pitch-chalk-frame" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path
            d="M3.2 5.4 C 8 2.6, 22 3.8, 36 3.2 S 62 2.4, 76 3.6 S 94 3.2, 96.4 8 S 97.6 36, 96.8 52 S 97.8 78, 95.6 92 S 72 97.2, 50 96.4 S 22 97.6, 6.2 93 S 2.4 72, 3.4 52 S 2.2 24, 3.2 5.4"
            fill="none"
            stroke="#f4e9d6"
            strokeWidth="2.1"
            strokeLinecap="round"
            opacity="0.9"
          />
          <path
            d="M6 8 C 20 4.5, 44 5.2, 66 4.6 S 90 6.4, 94 12"
            fill="none"
            stroke="#f4e9d6"
            strokeWidth="0.8"
            opacity="0.32"
          />
        </svg>
        <span className="market-pitch-number" aria-hidden="true">
          {pitch}
        </span>
        <span className="market-pitch-name">{profile.name}</span>
        <span className="market-pitch-bot" aria-hidden="true">
          <Robot bot={LEDGER_BOT} now={now} status="idle" roam="portrait" className="market-pitch-owl" />
        </span>
        <span className="market-pitch-cashline">
          <span className="market-pitch-chalk">{formatChalkAmount(amount)}</span>
          <PitchCash amount={amount} status={status} viewport={viewport} />
        </span>
      </span>
      <span className="market-pitch-amount-under">{formatChalkAmount(amount)}</span>
    </button>
  );
}

function PitchInvoiceSheet({
  profile,
  invoices,
  focusInvoiceId,
  pages,
  onClose,
  onChanged,
}: {
  profile: JobProfile;
  invoices: InvoiceSummary[];
  focusInvoiceId: string | null;
  pages: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [details, setDetails] = useState<Record<string, InvoiceDetail>>({});
  const [error, setError] = useState("");
  const invoiceIds = invoices.map((invoice) => invoice.id).join("|");
  useEscape(true, onClose);

  useEffect(() => {
    let cancelled = false;
    const ids = invoiceIds ? invoiceIds.split("|") : [];
    void Promise.all(ids.map((id) => fetchInvoiceDetail(id)))
      .then((rows) => {
        if (cancelled) return;
        const next: Record<string, InvoiceDetail> = {};
        for (const row of rows) next[row.id] = row;
        setDetails(next);
        setError("");
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not open those invoices.");
      });
    return () => {
      cancelled = true;
    };
  }, [invoiceIds]);

  return (
    <div
      className="market-invoice-sheet"
      role="dialog"
      aria-modal="true"
      aria-label={`${profile.name} invoices`}
      data-invoice-sheet={profile.id}
      onClick={onClose}
    >
      <div className="market-invoice-card" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="market-row-kicker">Pitch invoices</p>
            <h2 className="font-display text-2xl">{profile.name}</h2>
            <p className="text-sm text-mute">
              {profile.billingTo} · {formatUsd(profile.rate)}/hr
            </p>
          </div>
          <button type="button" className="inline-flex size-10 items-center justify-center rounded-full hover:bg-mist" onClick={onClose} aria-label="Close">
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
        {error ? <p className="mt-2 text-sm text-clay">{error}</p> : null}
        {invoices.length === 0 ? <p className="mt-4 text-sm text-mute">No invoices chalked for this pitch this month.</p> : null}
        <div className="mt-4 space-y-4">
          {invoices.map((invoice) => (
            <InvoiceCard
              key={invoice.id}
              invoice={details[invoice.id] ?? null}
              summary={invoice}
              focused={focusInvoiceId === invoice.id}
              pages={pages}
              onStatus={async (status) => {
                await patchInvoiceStatus(invoice.id, status);
                const updated = await fetchInvoiceDetail(invoice.id);
                setDetails((current) => ({ ...current, [invoice.id]: updated }));
                onChanged();
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function InvoiceCard({
  invoice,
  summary,
  focused,
  pages,
  onStatus,
}: {
  invoice: InvoiceDetail | null;
  summary: InvoiceSummary;
  focused: boolean;
  pages: boolean;
  onStatus: (status: InvoiceStatus) => Promise<void>;
}) {
  const detail = invoice;
  const status = detail?.status ?? summary.status;
  return (
    <article className={cn("market-invoice-entry", focused && "is-focused")} data-invoice-card={summary.id}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium">{summary.invoiceNumber}</p>
          <p className="text-sm text-mute">
            {summary.periodStart} to {summary.periodEnd} · {summary.hours.toFixed(2)} hrs · {formatUsd(summary.rate)}/hr
          </p>
        </div>
        <p className="font-display text-2xl">{formatUsd(summary.amount)}</p>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {INVOICE_STATUSES.map((value) => (
          <button
            key={value}
            type="button"
            className={cn("market-status-pill", status === value && "is-active")}
            onClick={() => void onStatus(value)}
          >
            {invoiceStatusLabel(value)}
          </button>
        ))}
      </div>
      {(detail?.flags ?? summary.flags).pending.length || (detail?.flags ?? summary.flags).unlabeled.length ? (
        <div className="mt-3 rounded-2xl bg-sand px-3 py-2 text-sm">
          {(detail?.flags ?? summary.flags).pending.length ? <p>Pending: {(detail?.flags ?? summary.flags).pending.join(", ")}</p> : null}
          {(detail?.flags ?? summary.flags).unlabeled.length ? <p>Unlabeled: {(detail?.flags ?? summary.flags).unlabeled.join(", ")}</p> : null}
        </div>
      ) : null}
      {detail ? (
        <table className="market-invoice-lines">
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
              <tr key={`${line.date}-${line.hours}-${line.services}`}>
                <td>{line.date}</td>
                <td>{line.hours.toFixed(2)}</td>
                <td>{line.services || "—"}</td>
                <td>{formatUsd(line.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="mt-3 text-sm text-mute">Opening line items…</p>
      )}
      {detail ? (
        <ol className="mt-3 space-y-1 text-xs text-mute" data-invoice-history="">
          {detail.history.map((entry) => (
            <li key={entry.id}>
              {invoiceStatusLabel(entry.toStatus)} · {entry.changedAt.slice(0, 16).replace("T", " ")}
            </li>
          ))}
        </ol>
      ) : null}
      {summary.hasPdf && !pages ? (
        <div className="mt-4 flex flex-wrap gap-2">
          <a className="market-invoice-pdf" href={`/api/invoices/${encodeURIComponent(summary.id)}/pdf`} target="_blank" rel="noreferrer">
            Open PDF
          </a>
          <a className="market-invoice-pdf" href={`/api/invoices/${encodeURIComponent(summary.id)}/pdf?download=1`}>
            Download
          </a>
        </div>
      ) : (
        <p className="mt-3 text-sm text-mute">{pages ? "PDFs stay in the live Grove app." : "No PDF stored for this invoice."}</p>
      )}
    </article>
  );
}

export function MarketRowLink({
  className,
  month,
  invoice,
  children = "Open Market Row",
}: {
  className?: string;
  month?: string;
  invoice?: string;
  children?: string;
}) {
  return (
    <Link
      to="/marketplace"
      search={{ month, invoice }}
      className={className}
      data-open-market-row=""
    >
      {children}
    </Link>
  );
}
