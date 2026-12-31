import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import type { Database } from "@/lib/database.types";

type PendingCookie = {
  name: string;
  value: string;
  options: CookieOptions;
};

/** Auth entry pages: signed-in users are sent on to the app. */
const AUTH_ENTRY_PATHS = new Set(["/login", "/signup", "/forgot-password"]);

/**
 * Pages that must stay reachable without a session (or with a recovery
 * session): email confirmation/error and the reset-password form.
 */
const ALWAYS_PUBLIC_PATHS = new Set([
  "/auth/confirm",
  "/auth/auth-error",
  "/reset-password",
]);

export async function updateSession(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.",
    );
  }

  let supabaseResponse = NextResponse.next({ request });
  let pendingCookies: PendingCookie[] = [];
  let pendingHeaders: Record<string, string> = {};

  // Do not run code between createServerClient and getClaims(): a mistake
  // here can cause random logouts. getClaims() verifies the JWT signature.
  const supabase = createServerClient<Database>(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        pendingCookies = cookiesToSet;
        pendingHeaders = headers;

        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options),
        );
        Object.entries(headers).forEach(([key, value]) =>
          supabaseResponse.headers.set(key, value),
        );
      },
    },
  });

  const { data, error } = await supabase.auth.getClaims();
  const claims = error ? null : data?.claims;
  const isAuthenticated = Boolean(claims?.sub);
  const pathname = request.nextUrl.pathname;

  /** Copy refreshed cookies and cache headers onto a redirect/JSON response. */
  const withSession = (response: NextResponse) => {
    pendingCookies.forEach(({ name, value, options }) =>
      response.cookies.set(name, value, options),
    );
    Object.entries(pendingHeaders).forEach(([key, value]) =>
      response.headers.set(key, value),
    );
    if (!response.headers.has("Cache-Control")) {
      response.headers.set("Cache-Control", "private, no-store");
    }
    return response;
  };

  const redirectTo = (pathnameToGoTo: string) => {
    const url = request.nextUrl.clone();
    url.pathname = pathnameToGoTo;
    url.search = "";
    return withSession(NextResponse.redirect(url));
  };

  if (!isAuthenticated) {
    // Signed-out visitors can only see the auth pages. API requests get a
    // JSON 401 so data can never be read or written without a session.
    if (pathname.startsWith("/api/")) {
      return withSession(
        NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
      );
    }
    if (AUTH_ENTRY_PATHS.has(pathname) || ALWAYS_PUBLIC_PATHS.has(pathname)) {
      return supabaseResponse;
    }
    return redirectTo("/login");
  }

  // Signed-in users do not need the login/signup/forgot pages.
  if (AUTH_ENTRY_PATHS.has(pathname)) {
    return redirectTo("/exercises");
  }
  if (pathname === "/") {
    return redirectTo("/exercises");
  }

  // IMPORTANT: return the exact supabaseResponse so refreshed cookies are kept.
  return supabaseResponse;
}
