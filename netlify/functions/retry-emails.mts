// Netlify scheduled function: every hour, ask the site to re-send registration
// emails that failed (for example when the Resend daily quota ran out). The
// work happens in app/api/cron/retry-emails; this only triggers it.
// Needs CRON_SECRET set in Netlify (Functions scope).

export default async function retryEmails(): Promise<Response> {
  const base = process.env.URL;
  const secret = process.env.CRON_SECRET;
  if (!base || !secret) {
    console.warn("[meritmun/cron] URL or CRON_SECRET missing, skipping");
    return new Response("skipped", { status: 200 });
  }
  const response = await fetch(`${base}/api/cron/retry-emails`, {
    method: "POST",
    headers: { authorization: `Bearer ${secret}` },
  });
  const body = await response.text();
  console.info("[meritmun/cron] retry-emails", response.status, body);
  return new Response(body, { status: response.status });
}

export const config = { schedule: "@hourly" };
