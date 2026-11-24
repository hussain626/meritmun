import "server-only";
import {
  mapBankAccount,
  mapDelegateRow,
  mapDelegation,
  mapPricing,
} from "@/lib/admin/data";
import { createServiceClient } from "@/lib/supabase/server";
import { sendHealthCheck } from "@/lib/email/send";
import { sendRegistrationEmailFor } from "@/lib/registration-email";

/** Registration emails worth retrying; the rest are sent again by staff. */
const TEMPLATES = ["registration-confirmation", "delegation-registration-confirmation"];

/**
 * Per request, kept small so it finishes well inside the ~10 second limit on
 * Netlify functions. The scheduled function calls again while more remain.
 */
const MAX_PER_RUN = 8;

/** How often the test email may go out. */
const HEALTH_CHECK_EVERY_MS = 24 * 60 * 60 * 1000;

/** Resend's default limit is 2 requests a second. */
const GAP_MS = 600;

/** Stop retrying a registration this long after its first failure. */
const GIVE_UP_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

export type RetryReport = {
  pending: number;
  sent: number;
  failed: number;
  skipped: number;
  /** Still to send after this request (the scheduler calls again if > 0). */
  remaining: number;
  /** The test email: sent now, already sent in the last 24h, or refused. */
  healthCheck?: "sent" | "recent" | "failed";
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
 * details. Before any of them, a test email goes to HEALTH_CHECK_EMAIL (at
 * most once a day); if Resend refuses it, nothing else is attempted. The run
 * also stops at the first failed registration email.
 */
export async function retryFailedRegistrationEmails(): Promise<RetryReport> {
  const report: RetryReport = {
    pending: 0,
    sent: 0,
    failed: 0,
    skipped: 0,
    remaining: 0,
    stoppedEarly: false,
  };
  const client = createServiceClient();
  if (!client) return { ...report, note: "SUPABASE_SERVICE_ROLE_KEY is not set." };

  const since = new Date(Date.now() - GIVE_UP_AFTER_MS).toISOString();
  const { data: logs, error } = await client
    .from("email_logs")
    .select("template, related_type, related_id, status, created_at")
    .in("template", TEMPLATES)
    .not("related_id", "is", null)
    .gte("created_at", since)
    // Newest first, so a row cap can only drop old attempts, never the latest.
    .order("created_at", { ascending: false })
    .range(0, 9999);
  if (error) throw error;

  // Latest attempt per registration: the first row seen for each.
  const latest = new Map<string, LogRow>();
  for (const row of (logs ?? []) as LogRow[]) {
    const key = `${row.related_type}:${row.related_id}`;
    if (!latest.has(key)) latest.set(key, row);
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

  type Target = Parameters<typeof sendRegistrationEmailFor>[0];
  const sendable: Target[] = [];
  for (const row of due) {
    const delegate = row.related_type === "delegate" ? delegates.get(row.related_id!) : undefined;
    const delegation =
      row.related_type === "delegation" ? delegations.get(row.related_id!) : undefined;
    // Gone, or already paid: nothing useful left to tell them.
    if (delegate && delegate.paymentStatus !== "confirmed") {
      sendable.push({ kind: "delegate", delegate });
    } else if (delegation && delegation.paymentStatus !== "confirmed") {
      sendable.push({ kind: "delegation", delegation });
    } else {
      report.skipped += 1;
    }
  }
  if (sendable.length === 0) return report;

  // Test email first, at most once a day: if Resend refuses it (quota
  // reached), no registration email is attempted this run.
  const probe = await dailyHealthCheck(client);
  report.healthCheck = probe.status;
  if (probe.status === "failed") {
    report.stoppedEarly = true;
    report.remaining = sendable.length;
    report.note = `Test email refused, registration emails held: ${probe.error}`;
    return report;
  }

  for (const [index, target] of sendable.entries()) {
    if (index >= MAX_PER_RUN) break;
    if (index > 0) await sleep(GAP_MS);
    const sent = await sendRegistrationEmailFor(target, ctx);
    if (sent.ok && !sent.mocked) {
      report.sent += 1;
      continue;
    }
    // Most likely the quota ran out mid-run: stop, the rest wait for later.
    report.failed += 1;
    report.stoppedEarly = true;
    report.note = sent.ok ? "RESEND_API_KEY is not set." : sent.error;
    break;
  }
  report.remaining = sendable.length - report.sent - report.failed;
  return report;
}

/**
 * Send the test email unless one already went through in the last 24 hours.
 */
async function dailyHealthCheck(
  client: NonNullable<ReturnType<typeof createServiceClient>>,
): Promise<{ status: RetryReport["healthCheck"]; error?: string }> {
  const since = new Date(Date.now() - HEALTH_CHECK_EVERY_MS).toISOString();
  const { data, error } = await client
    .from("email_logs")
    .select("id")
    .eq("template", "health-check")
    .eq("status", "sent")
    .gte("created_at", since)
    .limit(1);
  if (error) throw error;
  if (data && data.length > 0) return { status: "recent" };

  const sent = await sendHealthCheck();
  if (sent.ok && !sent.mocked) return { status: "sent" };
  return { status: "failed", error: sent.ok ? "RESEND_API_KEY is not set." : sent.error };
}
