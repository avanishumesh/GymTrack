"use client";

import { useActionState, useState, type FormEvent } from "react";

import { alertClass, inputClass, labelClass, primaryButtonClass } from "@/components/ui";
import { requestPasswordResetAction } from "@/lib/actions/auth";
import type { AuthActionState } from "@/lib/action-types";
import { firstIssue, forgotPasswordSchema } from "@/lib/validation";

const INITIAL_STATE: AuthActionState = {};

export function ForgotPasswordForm() {
  const [state, formAction, isPending] = useActionState(
    requestPasswordResetAction,
    INITIAL_STATE,
  );
  const [clientError, setClientError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    const formData = new FormData(event.currentTarget);
    const parsed = forgotPasswordSchema.safeParse({
      email: formData.get("email") ?? "",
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
        <label htmlFor="forgot-email" className={labelClass}>
          Email
        </label>
        <input
          id="forgot-email"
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

      <button type="submit" className={primaryButtonClass} disabled={isPending}>
        {isPending ? "Sending…" : "Send reset link"}
      </button>
    </form>
  );
}
