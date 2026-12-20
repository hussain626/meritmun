import "server-only";
import { revalidatePath } from "next/cache";
import { getDaisSession, type DaisSession } from "@/lib/dais/auth";
import { getDaisCommittee, type DaisCommittee } from "@/lib/dais/committee";

/** Who is acting, on which committee, or why they may not run the floor. */
export async function authorizeDais(): Promise<
  { ok: true; session: DaisSession; committee: DaisCommittee } | { ok: false; message: string }
> {
  const session = await getDaisSession();
  if (!session) {
    return { ok: false, message: "Your sign-in has expired. Sign in again, then retry." };
  }
  if (session.readOnly) {
    return {
      ok: false,
      message:
        "Executive Board accounts can view the floor but not run it. Sign in with the committee's dais account to make changes.",
    };
  }
  const committee = await getDaisCommittee(session);
  if (!committee) {
    return {
      ok: false,
      message: "Your account is not seated on a committee yet. Ask the Secretariat to assign you one.",
    };
  }
  return { ok: true, session, committee };
}

/** Database errors carry our own plain-language messages; others get a generic one. */
export function daisDbMessage(
  error: { message?: string; code?: string } | null,
  fallback: string,
): string {
  if (!error) return fallback;
  if (error.code === "PGRST202" || error.code === "42883" || error.code === "42P01") {
    return "The dais database is not set up yet. Run supabase/meritmungavel.sql in Supabase, then retry.";
  }
  if (error.code === "23505") {
    return "Another dais laptop just changed this. Refresh the page, then try again.";
  }
  // Codes raised by supabase/meritmungavel.sql with a message meant for the dais.
  const OWN_CODES = new Set(["P0001", "P0002", "42501", "22023"]);
  return error.code && OWN_CODES.has(error.code) && error.message ? error.message : fallback;
}

export function refreshDais() {
  revalidatePath("/dais", "layout");
}
