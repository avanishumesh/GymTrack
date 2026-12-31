"use server";

import { redirect } from "next/navigation";

import type { AuthActionState } from "@/lib/action-types";
import { getRequestOrigin } from "@/lib/request-origin";
import { createClient } from "@/lib/supabase/server";
import {
  firstIssue,
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  signUpSchema,
} from "@/lib/validation";

function text(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value : "";
}

function mapSignUpError(message: string): string {
  const lower = message.toLowerCase();

  if (lower.includes("allowlist")) {
    return "This email is not on the GymTrack allowlist.";
  }
  if (lower.includes("already registered") || lower.includes("already exists")) {
    return "An account with this email already exists. Log in instead.";
  }
  if (lower.includes("rate limit") || lower.includes("too many")) {
    return "Too many attempts. Wait a moment and try again.";
  }
  if (lower.includes("password")) {
    return "Password does not meet the requirements. Use at least 8 characters.";
  }
  return "Could not create your account. Please try again.";
}

function mapLoginError(message: string): string {
  const lower = message.toLowerCase();

  if (lower.includes("invalid login credentials")) {
    return "Incorrect email or password.";
  }
  if (lower.includes("email not confirmed")) {
    return "Confirm your email before logging in. Check your inbox for the confirmation link.";
  }
  if (lower.includes("rate limit") || lower.includes("too many")) {
    return "Too many attempts. Wait a moment and try again.";
  }
  return "Could not log you in. Please try again.";
}

export async function signUpAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = signUpSchema.safeParse({
    email: text(formData.get("email")),
    password: text(formData.get("password")),
  });

  if (!parsed.success) {
    return { error: firstIssue(parsed.error) };
  }

  const supabase = await createClient();
  const origin = await getRequestOrigin();

  const { error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${origin}/auth/confirm`,
    },
  });

  if (error) {
    return { error: mapSignUpError(error.message) };
  }

  // Whether or not the address already existed, show the same response so the
  // form cannot be used to enumerate accounts. Non-allowlisted addresses are
  // rejected before reaching this point by the Before User Created auth hook.
  return {
    notice: "Check your email to confirm your address, then log in.",
  };
}

export async function loginAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = loginSchema.safeParse({
    email: text(formData.get("email")),
    password: text(formData.get("password")),
  });

  if (!parsed.success) {
    return { error: firstIssue(parsed.error) };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    return { error: mapLoginError(error.message) };
  }

  redirect("/exercises");
}

export async function requestPasswordResetAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = forgotPasswordSchema.safeParse({
    email: text(formData.get("email")),
  });

  if (!parsed.success) {
    return { error: firstIssue(parsed.error) };
  }

  const supabase = await createClient();
  const origin = await getRequestOrigin();

  const { error } = await supabase.auth.resetPasswordForEmail(
    parsed.data.email,
    {
      redirectTo: `${origin}/auth/confirm`,
    },
  );

  if (error) {
    // Do not reveal whether an account exists or why delivery failed; log a
    // short, non-sensitive message for the project owner instead.
    console.error("Password reset request failed:", error.message);
  }

  return {
    notice:
      "If that email has a GymTrack account, a password reset link is on its way.",
  };
}

export async function updatePasswordAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = resetPasswordSchema.safeParse({
    password: text(formData.get("password")),
    confirmPassword: text(formData.get("confirmPassword")),
  });

  if (!parsed.success) {
    return { error: firstIssue(parsed.error) };
  }

  const supabase = await createClient();
  const { data, error: claimsError } = await supabase.auth.getClaims();

  if (claimsError || !data?.claims?.sub) {
    return {
      error: "Your reset session has expired. Request a new reset link.",
    };
  }

  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (error) {
    const lower = error.message.toLowerCase();
    if (lower.includes("different") || lower.includes("same")) {
      return { error: "Choose a password that is different from your current one." };
    }
    if (lower.includes("password")) {
      return {
        error: "Password does not meet the requirements. Use at least 8 characters.",
      };
    }
    return {
      error: "Could not update your password. Request a new reset link and try again.",
    };
  }

  // End the recovery session so the user logs in again with the new password.
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login?reset=1");
}

export async function logoutAction(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}
