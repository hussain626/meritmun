import "server-only";
import {
  mapBankAccount,
  mapDelegateRow,
  mapDelegation,
  mapPricing,
} from "@/lib/admin/data";
import { createServiceClient } from "@/lib/supabase/server";
import { sendRegistrationEmailFor } from "@/lib/registration-email";

/** Registration emails worth retrying; the rest are sent again by staff. */
const TEMPLATES = ["registration-confirmation", "delegation-registration-confirmation"];

/** Kept small so one run fits the scheduled function's time limit. */
const MAX_PER_RUN = 25;

/** Resend's default limit is 2 requests a second. */
const GAP_MS = 600;

/** Stop retrying a registration this long after its first failure. */
const GIVE_UP_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

export type RetryReport = {
  pending: number;
  sent: number;
  failed: number;
  skipped: number;
  stoppedEarly: boolean;
  note?: string;
};

type LogRow = {
  template: string;
  related_type: string | null;
  related_id: string | null;
  status: string;
  created_at: string;
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Re-send registration emails the provider refused (most often: the daily
 * quota was used up). A registration qualifies when its latest attempt at that
 * email failed. Paid registrations are skipped: they no longer need payment
 * details. The run stops at the first failure, because when the quota is
 * still full every other attempt would fail the same way.
 */
export async function retryFailedRegistrationEmails(): Promise<RetryReport> {
  const report: RetryReport = { pending: 0, sent: 0, failed: 0, skipped: 0, stoppedEarly: false };
  const client = createServiceClient();
  if (!client) return { ...report, note: "SUPABASE_SERVICE_ROLE_KEY is not set." };

  const since = new Date(Date.now() - GIVE_UP_AFTER_MS).toISOString();
  const { data: logs, error } = await client
    .from("email_logs")
    .select("template, related_type, related_id, status, created_at")
    .in("template", TEMPLATES)
    .not("related_id", "is", null)
    .gte("created_at", since)
    .order("created_at", { ascending: true });
  if (error) throw error;

  // Latest attempt per registration; earlier rows are overwritten.
  const latest = new Map<string, LogRow>();
  for (const row of (logs ?? []) as LogRow[]) {
    latest.set(`${row.related_type}:${row.related_id}`, row);
  }
  const due = [...latest.values()].filter((row) => row.status === "failed");
  report.pending = due.length;
  if (due.length === 0) return report;

  const delegateIds = due.filter((r) => r.related_type === "delegate").map((r) => r.related_id!);
  const delegationIds = due
    .filter((r) => r.related_type === "delegation")
    .map((r) => r.related_id!);

  const [pricingRes, banksRes, delegatesRes, delegationsRes, rosterRes] = await Promise.all([
    client.from("pricing_settings").select("*").eq("id", 1).maybeSingle(),
    client.from("bank_accounts").select("*").order("sort_order", { ascending: true }),
    delegateIds.length
      ? client.from("delegates").select("*").in("id", delegateIds)
      : Promise.resolve({ data: [], error: null }),
    delegationIds.length
      ? client.from("delegations").select("*").in("id", delegationIds)
      : Promise.resolve({ data: [], error: null }),
    delegationIds.length
      ? client.from("delegates").select("*").in("delegation_id", delegationIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  for (const res of [pricingRes, banksRes, delegatesRes, delegationsRes, rosterRes]) {
    if (res.error) throw res.error;
  }
  if (!pricingRes.data) return { ...report, note: "pricing_settings row 1 is missing." };

  const ctx = {
    pricing: mapPricing(pricingRes.data as Record<string, unknown>),
    bankAccounts: (banksRes.data ?? []).map((r) => mapBankAccount(r as Record<string, unknown>)),
    delegates: (rosterRes.data ?? []).map((r) => mapDelegateRow(r as Record<string, unknown>)),
  };
  const delegates = new Map(
    (delegatesRes.data ?? []).map((r) => {
      const d = mapDelegateRow(r as Record<string, unknown>);
      return [d.id, d];
    }),
  );
  const delegations = new Map(
    (delegationsRes.data ?? []).map((r) => {
      const g = mapDelegation(r as Record<string, unknown>);
      return [g.id, g];
    }),
  );

  let attempts = 0;
  for (const row of due) {
    if (attempts >= MAX_PER_RUN) {
      report.stoppedEarly = true;
      break;
    }
    const delegate = row.related_type === "delegate" ? delegates.get(row.related_id!) : undefined;
    const delegation =
      row.related_type === "delegation" ? delegations.get(row.related_id!) : undefined;
    const target = delegate
      ? ({ kind: "delegate", delegate } as const)
      : delegation
        ? ({ kind: "delegation", delegation } as const)
        : null;
    // Gone, or already paid: nothing useful left to tell them.
    if (!target || (delegate ?? delegation)!.paymentStatus === "confirmed") {
      report.skipped += 1;
      continue;
    }

    if (attempts > 0) await sleep(GAP_MS);
    attempts += 1;
    const sent = await sendRegistrationEmailFor(target, ctx);

    if (sent.ok && !sent.mocked) {
      report.sent += 1;
      continue;
    }
    report.failed += 1;
    report.stoppedEarly = true;
    report.note = sent.ok ? "RESEND_API_KEY is not set." : sent.error;
    break;
  }
  return report;
}
