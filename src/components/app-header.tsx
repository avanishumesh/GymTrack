import Link from "next/link";

import { AppNav } from "@/components/app-nav";
import { logoutAction } from "@/lib/actions/auth";

export function AppHeader({ email }: { email: string | null }) {
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex h-16 w-full max-w-2xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link
          href="/exercises"
          className="inline-flex min-h-11 shrink-0 items-center text-lg font-semibold tracking-tight text-ink"
        >
          GymTrack
        </Link>
        <div className="flex min-w-0 items-center gap-3">
          {email ? (
            <span
              className="hidden max-w-[220px] truncate text-sm text-muted sm:block"
              title={email}
            >
              {email}
            </span>
          ) : null}
          <form action={logoutAction}>
            <button
              type="submit"
              className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-line px-3.5 text-sm text-ink transition-colors hover:bg-card"
            >
              Log out
            </button>
          </form>
        </div>
      </div>
      <AppNav />
    </header>
  );
}
