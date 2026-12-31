import type { Metadata } from "next";
import Link from "next/link";

import { AuthShell } from "@/components/auth/auth-shell";
import { mutedLinkClass, primaryButtonClass } from "@/components/ui";

export const metadata: Metadata = {
  title: "Link not valid",
};

export default function AuthErrorPage() {
  return (
    <AuthShell
      title="Link not valid"
      subtitle="This link is invalid or has expired. Request a new one and try again."
    >
      <div className="space-y-3">
        <Link href="/forgot-password" className={primaryButtonClass}>
          Request a new link
        </Link>
        <Link
          href="/login"
          className="inline-flex min-h-12 w-full items-center justify-center rounded-2xl border border-line px-5 text-base text-ink transition-colors hover:bg-background"
        >
          Back to log in
        </Link>
      </div>
      <p className="mt-5 text-center text-sm text-muted">
        <Link href="/signup" className={mutedLinkClass}>
          Create a new account
        </Link>
      </p>
    </AuthShell>
  );
}
