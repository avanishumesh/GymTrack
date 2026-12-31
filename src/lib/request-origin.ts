import "server-only";

import { headers } from "next/headers";

/**
 * Returns the current app origin for Supabase email redirect URLs.
 * Prefers the browser's Origin header, falling back to forwarded host headers.
 * Supabase's redirect URL allowlist is the final guard against spoofed origins.
 */
export async function getRequestOrigin(): Promise<string> {
  const headerStore = await headers();
  const origin = headerStore.get("origin");

  if (origin) {
    try {
      const parsed = new URL(origin);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.origin;
      }
    } catch {
      // Fall through to host headers.
    }
  }

  const host =
    headerStore.get("x-forwarded-host") ?? headerStore.get("host") ?? null;
  const forwardedProto = headerStore.get("x-forwarded-proto");
  const protocol =
    forwardedProto?.split(",")[0]?.trim() ||
    (process.env.NODE_ENV === "development" ? "http" : "https");

  if (host) {
    return `${protocol}://${host}`;
  }

  return "http://localhost:3000";
}
