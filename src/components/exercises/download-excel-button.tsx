"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

function getServerHref(): string {
  return "/api/export";
}

/**
 * The export endpoint formats date/time in the user's local timezone. The
 * browser's IANA timezone is only known on the client, so the server snapshot
 * (also used for hydration) is the plain URL and the client snapshot adds
 * `?tz=`. Without a usable timezone the endpoint falls back to UTC.
 */
function getClientHref(): string {
  try {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (timeZone) {
      return `/api/export?tz=${encodeURIComponent(timeZone)}`;
    }
  } catch {
    // Fall back to the plain URL (UTC on the server).
  }
  return "/api/export";
}

export function DownloadExcelButton() {
  const href = useSyncExternalStore(subscribe, getClientHref, getServerHref);

  return (
    <a
      href={href}
      download
      className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-line px-3.5 text-sm text-ink transition-colors hover:bg-card"
    >
      Download Excel
    </a>
  );
}
