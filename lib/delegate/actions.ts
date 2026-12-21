"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDemoStore } from "@/lib/admin/demo-store";
import {
  createDelegateToken,
  DELEGATE_COOKIE,
  DELEGATE_COOKIE_PATH,
  DELEGATE_SESSION_S,
} from "@/lib/delegate/token";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createServiceClient } from "@/lib/supabase/server";

export type DelegateSignInState = { message: string; code: string } | null;

/**
 * Wrong IDs allowed per address before a pause. Generous, because a whole
 * venue can share one address, and best effort: each server instance counts
 * its own. The ID's 32^8 combinations are the real protection.
 */
const MAX_MISSES = 40;
const WINDOW_MS = 10 * 60_000;
const misses = new Map<string, { count: number; resetAt: number }>();

function isBlocked(ip: string): boolean {
  const entry = misses.get(ip);
  return Boolean(entry && entry.resetAt > Date.now() && entry.count >= MAX_MISSES);
}

function recordMiss(ip: string): void {
  const now = Date.now();
  for (const [key, entry] of misses) if (entry.resetAt <= now) misses.delete(key);
  const entry = misses.get(ip) ?? { count: 0, resetAt: now + WINDOW_MS };
  entry.count += 1;
  misses.set(ip, entry);
}

async function findDelegateId(code: string): Promise<string | null> {
  if (!isSupabaseConfigured()) {
    return getDemoStore().delegates.find((d) => d.delegateCode === code)?.id ?? null;
  }
  const client = createServiceClient();
  if (!client) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
  const { data, error } = await client
    .from("delegates")
    .select("id")
    .eq("delegate_code", code)
    .maybeSingle();
  if (error) throw error;
  return data ? String(data.id) : null;
}

export async function signInDelegate(
  _prev: DelegateSignInState,
  formData: FormData,
): Promise<DelegateSignInState> {
  const typed = String(formData.get("code") ?? "").trim().slice(0, 40);
  const code = typed.toUpperCase().replace(/[^A-Z0-9]/g, "");

  if (!code) return { message: "Enter your delegate ID.", code: typed };
  if (code.startsWith("MMIII")) {
    return {
      message: "That is a registration reference. Enter your 8-character delegate code instead.",
      code: typed,
    };
  }

  const requestHeaders = await headers();
  const ip =
    requestHeaders.get("x-nf-client-connection-ip") ??
    requestHeaders.get("x-forwarded-for")?.split(",")[0].trim() ??
    "unknown";
  if (isBlocked(ip)) {
    return { message: "Too many attempts. Wait ten minutes, then try again.", code: typed };
  }

  let token: string | null = null;
  try {
    const id = await findDelegateId(code);
    if (!id) {
      recordMiss(ip);
      return {
        message: "No delegate has that ID. Check your registration email, or ask your head delegate.",
        code: typed,
      };
    }
    token = createDelegateToken(id);
  } catch (error) {
    console.warn("[meritmun/delegate] sign in", error);
  }
  if (!token) return { message: "Sign-in is not working right now. Try again shortly.", code: typed };

  (await cookies()).set(DELEGATE_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: DELEGATE_COOKIE_PATH,
    maxAge: DELEGATE_SESSION_S,
  });
  redirect("/delegate");
}

export async function signOutDelegate(): Promise<void> {
  (await cookies()).set(DELEGATE_COOKIE, "", { path: DELEGATE_COOKIE_PATH, maxAge: 0 });
  redirect("/delegate/login");
}
