import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { isSupabaseConfigured } from "@/lib/supabase/env";

/**
 * The delegate portal's session: a signed cookie naming one delegate. Delegates
 * have no Supabase account, so the server reads their row with the service role
 * after checking the signature.
 */
export const DELEGATE_COOKIE = "meritmun_delegate";
export const DELEGATE_COOKIE_PATH = "/delegate";
export const DELEGATE_SESSION_S = 60 * 60 * 24 * 30;

/** Null when no server secret is set, so a live site can never sign with a known one. */
function secret(): string | null {
  const value =
    process.env.PAYMENT_LINK_SECRET?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (value) return value;
  return isSupabaseConfigured() ? null : "meritmun-demo-delegate-portal";
}

function sign(payload: string): string | null {
  const key = secret();
  // The prefix keeps these signatures apart from the /pay links'.
  return key && createHmac("sha256", key).update(`delegate-session:${payload}`).digest("base64url");
}

export function createDelegateToken(delegateId: string): string | null {
  const payload = `${delegateId}.${Math.floor(Date.now() / 1000) + DELEGATE_SESSION_S}`;
  const signature = sign(payload);
  return signature && `${payload}.${signature}`;
}

/** The delegate id in a valid, unexpired token, else null. */
export function readDelegateToken(token: string | undefined): string | null {
  const [id, expires, signature] = (token ?? "").split(".");
  if (!id || !expires || !signature) return null;
  const good = sign(`${id}.${expires}`);
  if (!good) return null;
  const expected = Buffer.from(good);
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return Number(expires) > Date.now() / 1000 ? id : null;
}
