"use client";

import Link from "next/link";
import { useActionState, useState, type FormEvent } from "react";

import { alertClass, inputClass, labelClass, mutedLinkClass, primaryButtonClass } from "@/components/ui";
import { signUpAction } from "@/lib/actions/auth";
import type { AuthActionState } from "@/lib/action-types";
import { firstIssue, signUpSchema } from "@/lib/validation";

const INITIAL_STATE: AuthActionState = {};

export function SignupForm() {
  const [state, formAction, isPending] = useActionState(signUpAction, INITIAL_STATE);
  const [clientError, setClientError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    const formData = new FormData(event.currentTarget);
    const parsed = signUpSchema.safeParse({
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
        <label htmlFor="signup-email" className={labelClass}>
          Email
        </label>
        <input
          id="signup-email"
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
        <label htmlFor="signup-password" className={labelClass}>
          Password
        </label>
        <input
          id="signup-password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={72}
          className={inputClass}
          placeholder="At least 8 characters"
          aria-describedby="signup-password-hint"
        />
        <p id="signup-password-hint" className="mt-2 text-xs leading-relaxed text-muted">
          At least 8 characters. The email must be on the allowlist.
        </p>
      </div>

      <button type="submit" className={primaryButtonClass} disabled={isPending}>
        {isPending ? "Creating account…" : "Create account"}
      </button>

      <p className="text-center text-sm text-muted">
        Already have an account?{" "}
        <Link href="/login" className={mutedLinkClass}>
          Log in
        </Link>
      </p>
    </form>
  );
}
