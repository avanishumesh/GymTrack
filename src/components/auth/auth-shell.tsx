import Link from "next/link";
import type { ReactNode } from "react";

type AuthShellProps = {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
};

export function AuthShell({ title, subtitle, children, footer }: AuthShellProps) {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6 sm:py-16">
      <div className="w-full max-w-md">
        <Link
          href="/"
          className="inline-block text-sm text-muted transition-colors hover:text-ink"
        >
          GymTrack
        </Link>
        <h1 className="mt-7 text-3xl font-medium tracking-tight text-ink sm:text-4xl">
          {title}
        </h1>
        {subtitle ? (
          <p className="mt-3 text-base leading-relaxed text-muted">{subtitle}</p>
        ) : null}
        <div className="mt-7 rounded-2xl border border-line bg-card p-5 sm:p-6">
          {children}
        </div>
        {footer ? (
          <div className="mt-5 text-sm leading-relaxed text-muted">{footer}</div>
        ) : null}
      </div>
    </main>
  );
}
