import { type EmailOtpType } from "@supabase/supabase-js";
import { type NextRequest, NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";

const OTP_TYPES = new Set<EmailOtpType>(["email", "recovery"]);

/**
 * Only ever redirect to the known internal destination for the flow.
 * Anything else falls back to the safe default, preventing open redirects.
 */
function resolveNext(
  requested: string | null,
  type: string | null,
): string {
  const fallback =
    type === "recovery" || (!type && requested === "/reset-password")
      ? "/reset-password"
      : "/exercises";

  if (!requested) return fallback;

  try {
    const parsed = new URL(requested, "http://gymtrack.internal");
    if (parsed.origin !== "http://gymtrack.internal") return fallback;
    if (parsed.pathname === fallback) return parsed.pathname;
  } catch {
    // Ignore malformed values.
  }

  return fallback;
}

function redirectToPath(request: NextRequest, pathname: string) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = "";
  return NextResponse.redirect(url);
}

/**
 * Handles links from Supabase Auth emails.
 * Preferred: ?token_hash=...&type=email|recovery&next=/exercises|/reset-password
 * Fallback: ?code=... (PKCE code from the default email templates).
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const rawType = searchParams.get("type");
  const type = rawType && OTP_TYPES.has(rawType as EmailOtpType) ? rawType : null;
  const code = searchParams.get("code");
  const next = resolveNext(searchParams.get("next"), type);

  const supabase = await createClient();
  let failed = false;

  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      type: type as EmailOtpType,
      token_hash: tokenHash,
    });
    failed = Boolean(error);
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    failed = Boolean(error);
  } else {
    failed = true;
  }

  if (failed) {
    return redirectToPath(request, "/auth/auth-error");
  }

  return redirectToPath(request, next);
}
