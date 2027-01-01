"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/exercises", label: "Exercises" },
  { href: "/summary", label: "Daily summary" },
  { href: "/calendar", label: "Calendar" },
] as const;

function isActive(pathname: string, href: string): boolean {
  // Exercise sub-pages (logger, history) belong to the Exercises section.
  if (href === "/exercises") {
    return pathname === "/exercises" || pathname.startsWith("/exercises/");
  }
  return pathname === href;
}

export function AppNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="App sections"
      className="mx-auto flex w-full max-w-2xl gap-2 overflow-x-auto px-4 pb-3 sm:px-6"
    >
      {LINKS.map((link) => {
        const active = isActive(pathname, link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={`inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border px-3.5 text-sm transition-colors ${
              active
                ? "border-line bg-card text-ink"
                : "border-transparent text-muted hover:text-ink"
            }`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
