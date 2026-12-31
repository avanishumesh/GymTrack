import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-5 py-16 text-center">
      <p className="text-sm text-muted">GymTrack</p>
      <h1 className="mt-3 text-3xl font-medium tracking-tight sm:text-4xl">
        Page not found
      </h1>
      <p className="mt-3 text-base text-muted">
        That page does not exist or is no longer available.
      </p>
      <Link
        href="/"
        className="mt-8 inline-flex min-h-12 items-center justify-center rounded-2xl bg-ink px-6 text-base font-medium text-background transition-opacity hover:opacity-90"
      >
        Go back
      </Link>
    </main>
  );
}
