import { getAdminSession } from "@/lib/admin/auth";
import { renderDaisAccessEmail } from "@/lib/email/gavel";

/**
 * The MERITMUN Gavel welcome email exactly as a dais member receives it,
 * with sample details. `?reset=1` shows the new-password version.
 */
export async function GET(request: Request): Promise<Response> {
  const session = await getAdminSession();
  if (!session || (session.role !== "admin" && session.role !== "eb")) {
    return new Response("Not allowed.", { status: 403 });
  }

  const reset = new URL(request.url).searchParams.get("reset") === "1";
  const html = renderDaisAccessEmail({
    to: "ayesha.khan@example.com",
    name: "Ayesha Khan",
    committeeName: "United Nations Security Council",
    committeeAbbr: "UNSC",
    position: "cd",
    password: "Gavel-K7QM-3XPA-H9TZ",
    isReset: reset,
  });

  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-robots-tag": "noindex",
    },
  });
}
