import { useCallback, useEffect, useState } from "react";
import { isStaticPagesRuntime } from "./google-calendar";
import type { InvoiceDetail, InvoiceStatus, InvoiceSummary, JobProfile, MonthLedger } from "./invoices";
import { SAMPLE_JOB_PROFILES, sampleInvoiceDetail, sampleMonthLedger } from "./invoice-sample";

export type LedgerState = {
  status: "loading" | "ready" | "error" | "pages";
  error: string;
  profiles: JobProfile[];
  ledger: MonthLedger | null;
  yearStrip: Array<{ month: string; billed: number }>;
  reload: () => Promise<void>;
};

function monthNow(month?: string): string {
  return month || new Date().toISOString().slice(0, 7);
}

export function useMonthLedger(month: string): LedgerState {
  const staticSite = isStaticPagesRuntime();
  const [status, setStatus] = useState<LedgerState["status"]>(staticSite ? "pages" : "loading");
  const [error, setError] = useState("");
  const [profiles, setProfiles] = useState<JobProfile[]>(staticSite ? SAMPLE_JOB_PROFILES : []);
  const [ledger, setLedger] = useState<MonthLedger | null>(staticSite ? sampleMonthLedger(monthNow(month)) : null);
  const [yearStrip, setYearStrip] = useState<Array<{ month: string; billed: number }>>([]);

  const reload = useCallback(async () => {
    if (staticSite) {
      setProfiles(SAMPLE_JOB_PROFILES);
      setLedger(sampleMonthLedger(monthNow(month)));
      setYearStrip([{ month: "2026-11", billed: sampleMonthLedger("2026-11").billed }]);
      setStatus("pages");
      return;
    }
    try {
      const year = monthNow(month).slice(0, 4);
      const response = await fetch(`/api/invoices?month=${encodeURIComponent(monthNow(month))}&year=${year}`, {
        headers: { accept: "application/json" },
      });
      const body = (await response.json()) as {
        ok?: boolean;
        error?: string;
        profiles?: JobProfile[];
        ledger?: MonthLedger;
      };
      if (!response.ok || body.ok === false) throw new Error(body.error || "Could not open the Counting House.");
      setProfiles(body.profiles ?? []);
      setLedger(body.ledger ?? { month: monthNow(month), billed: 0, paid: 0, unpaid: 0, hours: 0, invoices: [] });
      const yearResponse = await fetch(`/api/invoices?year=${year}`, { headers: { accept: "application/json" } });
      const yearBody = (await yearResponse.json()) as { yearStrip?: Array<{ month: string; billed: number }> };
      setYearStrip(yearBody.yearStrip ?? []);
      setStatus("ready");
      setError("");
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "Could not open the Counting House.");
    }
  }, [month, staticSite]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { status, error, profiles, ledger, yearStrip, reload };
}

export async function fetchInvoiceDetail(id: string): Promise<InvoiceDetail> {
  if (isStaticPagesRuntime()) {
    const sample = sampleInvoiceDetail(id);
    if (!sample) throw new Error("Invoice not found.");
    return sample;
  }
  const response = await fetch(`/api/invoices/${encodeURIComponent(id)}`, { headers: { accept: "application/json" } });
  const body = (await response.json()) as { ok?: boolean; error?: string; invoice?: InvoiceDetail };
  if (!response.ok || !body.invoice) throw new Error(body.error || "Could not open that invoice.");
  return body.invoice;
}

export async function patchInvoiceStatus(id: string, status: InvoiceStatus): Promise<InvoiceDetail> {
  if (isStaticPagesRuntime()) {
    const sample = sampleInvoiceDetail(id);
    if (!sample) throw new Error("Invoice not found.");
    return { ...sample, status };
  }
  const response = await fetch(`/api/invoices/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ status }),
  });
  const body = (await response.json()) as { ok?: boolean; error?: string; invoice?: InvoiceDetail };
  if (!response.ok || !body.invoice) throw new Error(body.error || "Could not update that seal.");
  return body.invoice;
}

export async function patchJobProfile(input: { id: string; rate?: number; billingTo?: string }): Promise<void> {
  if (isStaticPagesRuntime()) return;
  const response = await fetch("/api/invoices", {
    method: "PATCH",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(input),
  });
  const body = (await response.json()) as { ok?: boolean; error?: string };
  if (!response.ok || body.ok === false) throw new Error(body.error || "Could not save that job profile.");
}

export function useHomeLedger(month: string) {
  const staticSite = isStaticPagesRuntime();
  const [billed, setBilled] = useState(staticSite ? sampleMonthLedger("2026-11").billed : 0);
  const [unpaidCount, setUnpaidCount] = useState(
    staticSite ? sampleMonthLedger("2026-11").invoices.filter((invoice) => invoice.status !== "paid").length : 0,
  );
  const [ready, setReady] = useState(staticSite);

  useEffect(() => {
    if (staticSite) return;
    let cancelled = false;
    void fetch(`/api/invoices?home=1&month=${encodeURIComponent(month)}`, { headers: { accept: "application/json" } })
      .then(async (response) => {
        const body = (await response.json()) as { billed?: number; unpaidCount?: number };
        if (cancelled || !response.ok) return;
        setBilled(body.billed ?? 0);
        setUnpaidCount(body.unpaidCount ?? 0);
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [month, staticSite]);

  return { billed, unpaidCount, ready, staticSite };
}

export async function matchDispatchInvoice(dispatch: {
  id: string;
  routineName: string | null;
  runAt: string;
}): Promise<InvoiceSummary | null> {
  if (isStaticPagesRuntime()) {
    return sampleMonthLedger("2026-11").invoices.find((invoice) => invoice.routineName === dispatch.routineName) ?? null;
  }
  const params = new URLSearchParams({
    dispatchId: dispatch.id,
    routineName: dispatch.routineName ?? "",
    runAt: dispatch.runAt,
  });
  const response = await fetch(`/api/invoices?${params.toString()}`, { headers: { accept: "application/json" } });
  if (!response.ok) return null;
  const body = (await response.json()) as { invoice?: InvoiceSummary | null };
  return body.invoice ?? null;
}
