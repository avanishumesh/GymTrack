import type { Metadata } from "next";
import Link from "next/link";

import { AuthShell } from "@/components/auth/auth-shell";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { mutedLinkClass, primaryButtonClass } from "@/components/ui";
import { getAuthUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Reset password",
};

export default async function ResetPasswordPage() {
  const auth = await getAuthUser();

  if (!auth) {
    return (
      <AuthShell
        title="Reset password"
        subtitle="This reset link is invalid or has expired."
        footer={
          <Link href="/login" className={mutedLinkClass}>
            Back to log in
          </Link>
        }
      >
        <Link href="/forgot-password" className={primaryButtonClass}>
          Request a new reset link
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Choose a new password"
      subtitle="Choose a new password for your GymTrack account."
    >
      <ResetPasswordForm />
    </AuthShell>
  );
}
