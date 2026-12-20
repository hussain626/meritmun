"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isDaisPortalRole } from "@/lib/dais/types";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export type DaisSignInState = { message: string } | null;

/** Only paths inside the portal, never the sign-in page itself. */
function safeDaisNext(value: string | null): string {
  if (!value || !value.startsWith("/dais")) return "/dais";
  if (value.startsWith("//") || value.includes("\\")) return "/dais";
  if (value === "/dais/login" || value.startsWith("/dais/login?")) return "/dais";
  return value;
}

function mapSignInError(message: string, code?: string): string {
  const haystack = `${code ?? ""} ${message}`.toLowerCase();
  if (haystack.includes("invalid_credentials") || haystack.includes("invalid login")) {
    return "That email and password do not match. Check them, or ask the Secretariat to reset your password.";
  }
  if (haystack.includes("email_not_confirmed") || haystack.includes("email not confirmed")) {
    return "This account has not been confirmed yet. Ask the Secretariat to confirm it, then sign in again.";
  }
  if (haystack.includes("rate limit") || haystack.includes("too many")) {
    return "Too many attempts. Wait a minute, then try again.";
  }
  return message;
}

/**
 * Dais sign-in. Committee Directors and ACDs run their committee; admin and
 * EB may sign in here to look. Anyone else is signed straight back out.
 */
export async function signInDais(
  _prev: DaisSignInState,
  formData: FormData,
): Promise<DaisSignInState> {
  if (!isSupabaseConfigured()) redirect("/dais");

  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const next = safeDaisNext(String(formData.get("next") ?? ""));

  if (!email || !password) {
    return { message: "Enter both your email and your password." };
  }

  const client = await createClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) return { message: mapSignInError(error.message, error.code) };

  const userId = data.user?.id;
  if (!userId) return { message: "Sign-in did not return a session. Try again." };

  const { data: profile, error: profileError } = await client
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .maybeSingle();

  if (profileError || !profile) {
    await client.auth.signOut();
    return {
      message: "This account has no team profile yet. Ask the Secretariat to set up your dais account.",
    };
  }

  if (!isDaisPortalRole(profile.role)) {
    await client.auth.signOut();
    return {
      message:
        "This account is not on a committee dais. Team members without a dais role sign in at /admin/login.",
    };
  }

  revalidatePath("/dais", "layout");
  redirect(next);
}

export async function signOutDais(): Promise<void> {
  if (isSupabaseConfigured()) {
    try {
      const client = await createClient();
      await client.auth.signOut();
    } catch (error) {
      console.warn("[meritmun/dais] sign out", error);
    }
  }
  redirect("/dais/login");
}
