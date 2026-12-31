import type { Metadata } from "next";

import { AuthShell } from "@/components/auth/auth-shell";
import { SignupForm } from "@/components/auth/signup-form";

export const metadata: Metadata = {
  title: "Create account",
};

export default function SignupPage() {
  return (
    <AuthShell
      title="Create account"
      subtitle="Sign-up is limited to allowlisted emails. You will confirm your email before logging in."
    >
      <SignupForm />
    </AuthShell>
  );
}
