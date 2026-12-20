import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { isDaisPortalRole, type DaisPortalRole } from "@/lib/dais/types";

export type DaisSession = {
  user: {
    id: string;
    email: string;
    fullName: string;
  };
  role: DaisPortalRole;
  /** EB may look at real committees; only a CD or ACD runs one. */
  readOnly: boolean;
  /**
   * Admin accounts get a sandbox: a sample committee kept in memory, so they
   * can try every control without touching real committee data.
   */
  sandbox: boolean;
};

const DEMO_SESSION: DaisSession = {
  user: {
    id: "demo-dais",
    email: "chair.demo@meritmun.systemsummit.online",
    fullName: "Demo Chair",
  },
  role: "cd",
  readOnly: false,
  sandbox: false,
};

/**
 * The signed-in dais user, or null. Admin (sandbox) and EB (read-only) count; every
 * other role, and a missing profile, return null. Without Supabase this is a
 * demo CD so the portal can be previewed offline.
 */
export async function getDaisSession(): Promise<DaisSession | null> {
  if (!isSupabaseConfigured()) return DEMO_SESSION;

  try {
    const client = await createClient();
    const {
      data: { user },
      error: userError,
    } = await client.auth.getUser();
    if (userError || !user) return null;

    const { data: profile, error: profileError } = await client
      .from("profiles")
      .select("full_name, email, role")
      .eq("id", user.id)
      .maybeSingle();
    if (profileError || !profile) return null;

    const role: unknown = profile.role;
    if (!isDaisPortalRole(role)) return null;

    return {
      user: {
        id: user.id,
        email: String(profile.email ?? user.email ?? ""),
        fullName: String(profile.full_name ?? user.email ?? "Dais"),
      },
      role,
      readOnly: role === "eb",
      sandbox: role === "admin",
    };
  } catch (error) {
    console.warn("[meritmun/dais] session lookup", error);
    return null;
  }
}

/** Require a dais session for a portal page; otherwise go to the dais sign-in. */
export async function requireDaisSession(): Promise<DaisSession> {
  const session = await getDaisSession();
  if (!session) redirect("/dais/login");
  return session;
}
