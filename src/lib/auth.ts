import "server-only";

import { redirect } from "next/navigation";

import { createClient, type SupabaseServerClient } from "@/lib/supabase/server";

export type AuthUser = {
  id: string;
  email: string | null;
};

export type AuthContext = {
  supabase: SupabaseServerClient;
  user: AuthUser;
};

/**
 * Verifies the current session on the server using getClaims() (never
 * getSession()) and returns a request-scoped Supabase client plus the user.
 * Returns null when there is no valid session.
 */
export async function getAuthUser(): Promise<AuthContext | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;

  if (error || !claims || typeof claims.sub !== "string" || !claims.sub) {
    return null;
  }

  return {
    supabase,
    user: {
      id: claims.sub,
      email: typeof claims.email === "string" ? claims.email : null,
    },
  };
}

/** Same as getAuthUser(), but redirects to /login when there is no session. */
export async function requireUser(): Promise<AuthContext> {
  const auth = await getAuthUser();
  if (!auth) {
    redirect("/login");
  }
  return auth;
}
