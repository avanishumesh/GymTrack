import type { Metadata } from "next";

import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = {
  title: "Log in",
};

type LoginPageProps = {
  searchParams: Promise<{ reset?: string | string[] }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const notice =
    params.reset === "1"
      ? "Password updated. Log in with your new password."
      : undefined;

  return (
    <AuthShell title="Log in">
      <LoginForm notice={notice} />
    </AuthShell>
  );
}
