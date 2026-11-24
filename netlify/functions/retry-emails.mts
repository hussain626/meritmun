// Netlify scheduled function: every hour, ask the site to re-send registration
// emails that failed (for example when the Resend daily quota ran out). The
// site first sends a test email (at most once a day) and only re-sends if that
// goes through. The work happens in app/api/cron/retry-emails; this calls it
// in small batches until nothing is left, something fails, or time runs out.
// Needs CRON_SECRET set in Netlify (Functions scope).

type Report = { remaining?: number; failed?: number; healthCheck?: string };

/** Scheduled functions get 30 seconds; leave room for one last batch. */
const BUDGET_MS = 20_000;

export default async function retryEmails(): Promise<Response> {
  const base = process.env.URL;
  const secret = process.env.CRON_SECRET;
  if (!base || !secret) {
    console.warn("[meritmun/cron] URL or CRON_SECRET missing, skipping");
    return new Response("skipped", { status: 200 });
  }

  const started = Date.now();
  const log: string[] = [];
  while (Date.now() - started < BUDGET_MS) {
    const response = await fetch(`${base}/api/cron/retry-emails`, {
      method: "POST",
      headers: { authorization: `Bearer ${secret}` },
    });
    const body = await response.text();
    log.push(`${response.status} ${body}`);
    if (!response.ok) break;

    let report: Report;
    try {
      report = JSON.parse(body) as Report;
    } catch {
      break;
    }
    if (report.healthCheck === "failed" || (report.failed ?? 0) > 0) break;
    if (!report.remaining) break;
  }

  console.info("[meritmun/cron] retry-emails", log.join(" | "));
  return new Response(log.join("\n"), { status: 200 });
}

export const config = { schedule: "@hourly" };
