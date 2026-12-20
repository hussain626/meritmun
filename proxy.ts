import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import {
  getSupabaseAnonKey,
  getSupabaseUrl,
  isSupabaseConfigured,
} from "@/lib/supabase/env";
import { updateSession } from "@/lib/supabase/middleware";

/**
 * Refresh the auth session and gate `/admin/*` and `/dais/*` (except their
 * login pages) when Supabase is configured. Each sends a signed-out visitor
 * to its own sign-in. Demo mode (no env) lets both through.
 */
export async function proxy(request: NextRequest) {
  const response = await updateSession(request);
  const { pathname } = request.nextUrl;

  const isAdmin = pathname.startsWith("/admin");
  const isDais = pathname === "/dais" || pathname.startsWith("/dais/");
  const isLogin = pathname === "/admin/login" || pathname === "/dais/login";

  if ((!isAdmin && !isDais) || isLogin || !isSupabaseConfigured()) {
    return response;
  }

  try {
    const supabase = createServerClient(getSupabaseUrl(), getSupabaseAnonKey(), {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    });

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = isDais ? "/dais/login" : "/admin/login";
      // Keep the query (e.g. a roll-call filter) in `next`, not on the login URL.
      loginUrl.search = "";
      loginUrl.searchParams.set("next", pathname + request.nextUrl.search);
      return NextResponse.redirect(loginUrl);
    }
  } catch {
    return response;
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
