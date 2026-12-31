"use client";

import { useActionState, useState, type FormEvent } from "react";

import { alertClass, inputClass, labelClass, primaryButtonClass } from "@/components/ui";
import { updatePasswordAction } from "@/lib/actions/auth";
import type { AuthActionState } from "@/lib/action-types";
import { firstIssue, resetPasswordSchema } from "@/lib/validation";

const INITIAL_STATE: AuthActionState = {};

export function ResetPasswordForm() {
  const [state, formAction, isPending] = useActionState(
    updatePasswordAction,
    INITIAL_STATE,
  );
  const [clientError, setClientError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    const formData = new FormData(event.currentTarget);
    const parsed = resetPasswordSchema.safeParse({
      password: formData.get("password") ?? "",
      confirmPassword: formData.get("confirmPassword") ?? "",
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
      {message ? (
        <p className={alertClass} role="alert">
          {message}
        </p>
      ) : null}

      <div>
        <label htmlFor="reset-password" className={labelClass}>
          New password
        </label>
        <input
          id="reset-password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={72}
          className={inputClass}
          placeholder="At least 8 characters"
        />
      </div>

      <div>
        <label htmlFor="reset-confirm" className={labelClass}>
          Confirm new password
        </label>
        <input
          id="reset-confirm"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={72}
          className={inputClass}
          placeholder="Repeat your new password"
        />
      </div>

      <button type="submit" className={primaryButtonClass} disabled={isPending}>
        {isPending ? "Updating…" : "Update password"}
      </button>

      <p className="text-xs leading-relaxed text-muted">
        After updating, you will be logged out and asked to log in with your new
        password.
      </p>
    </form>
  );
}
