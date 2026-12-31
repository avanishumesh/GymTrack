"use client";

import Link from "next/link";
import { useActionState, useState, type FormEvent } from "react";

import { alertClass, inputClass, labelClass, mutedLinkClass, primaryButtonClass } from "@/components/ui";
import { loginAction } from "@/lib/actions/auth";
import type { AuthActionState } from "@/lib/action-types";
import { firstIssue, loginSchema } from "@/lib/validation";

const INITIAL_STATE: AuthActionState = {};

export function LoginForm({ notice }: { notice?: string }) {
  const [state, formAction, isPending] = useActionState(loginAction, INITIAL_STATE);
  const [clientError, setClientError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    const formData = new FormData(event.currentTarget);
    const parsed = loginSchema.safeParse({
      email: formData.get("email") ?? "",
      password: formData.get("password") ?? "",
    });

    if (!parsed.success) {
      event.preventDefault();
      setClientError(firstIssue(parsed.error));
      return;
    }
    setClientError(null);
  }

  const message = clientError ?? state.error;

  return (
    <form
      action={formAction}
      onSubmit={handleSubmit}
      onChange={() => {
        if (clientError) setClientError(null);
      }}
      noValidate
      className="space-y-5"
    >
      {notice ? (
        <p className={alertClass} role="status">
          {notice}
        </p>
      ) : null}
      {state.notice ? (
        <p className={alertClass} role="status">
          {state.notice}
        </p>
      ) : null}
      {message ? (
        <p className={alertClass} role="alert">
          {message}
        </p>
      ) : null}

      <div>
        <label htmlFor="login-email" className={labelClass}>
          Email
        </label>
        <input
          id="login-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          maxLength={254}
          className={inputClass}
          placeholder="you@example.com"
        />
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between gap-3">
          <label htmlFor="login-password" className="text-sm text-muted">
            Password
          </label>
          <Link href="/forgot-password" className="text-sm text-muted underline decoration-line underline-offset-4 transition-colors hover:text-ink">
            Forgot password?
          </Link>
        </div>
        <input
          id="login-password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className={inputClass}
          placeholder="Your password"
        />
      </div>

      <button type="submit" className={primaryButtonClass} disabled={isPending}>
        {isPending ? "Logging in…" : "Log in"}
      </button>

      <p className="text-center text-sm text-muted">
        New to GymTrack?{" "}
        <Link href="/signup" className={mutedLinkClass}>
          Create an account
        </Link>
      </p>
    </form>
  );
}
