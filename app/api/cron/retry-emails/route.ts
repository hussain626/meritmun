import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { retryFailedRegistrationEmails } from "@/lib/email-retry";

export const dynamic = "force-dynamic";

function authorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Called every hour by the Netlify scheduled function in
 * `netlify/functions/retry-emails.mts`. Re-sends registration emails that
 * failed (e.g. the Resend daily quota ran out), so registrants get their
 * payment details once sending works again.
 */
export async function POST(request: NextRequest) {
  if (!process.env.CRON_SECRET?.trim()) {
    return NextResponse.json({ error: "CRON_SECRET is not set" }, { status: 503 });
  }
  if (!authorized(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const report = await retryFailedRegistrationEmails();
    if (report.pending > 0) console.info("[meritmun/cron] retry-emails", report);
    return NextResponse.json(report);
  } catch (error) {
    console.warn("[meritmun/cron] retry-emails", error);
    return NextResponse.json({ error: "retry failed" }, { status: 500 });
  }
}
