import { cardClass } from "@/components/ui";
import {
  formatDayHeading,
  getLocalDayKey,
  type LastSession,
} from "@/lib/history";
import { formatWeightValue } from "@/lib/numbers";

/**
 * Compact summary of the exercise's most recent local day with sets.
 * `undefined` means the browser's timezone is not known yet (SSR / hydration),
 * so a neutral placeholder is shown instead of guessing a day.
 */
export function LastSessionCard({
  lastSession,
  timeZone,
}: {
  lastSession: LastSession | null | undefined;
  timeZone: string;
}) {
  const heading =
    lastSession === null || lastSession === undefined
      ? null
      : formatDayHeading(
          lastSession.dayKey,
          getLocalDayKey(new Date(), timeZone),
        );

  return (
    <section
      className={`${cardClass} mt-5 px-4 py-4`}
      aria-label="Last session"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="text-sm text-muted">Last session</h2>
        {heading ? (
          <span className="text-sm text-muted">{heading}</span>
        ) : null}
      </div>

      {lastSession === undefined ? (
        <p className="mt-2 text-base text-muted" aria-hidden="true">
          …
        </p>
      ) : lastSession ? (
        <p className="mt-2 break-words text-base leading-relaxed text-ink">
          {lastSession.sets
            .map((set) => `${formatWeightValue(set.weight)} kg × ${set.reps}`)
            .join(" · ")}
        </p>
      ) : (
        <p className="mt-2 text-sm leading-relaxed text-muted">
          No sets logged yet. Your first session starts here.
        </p>
      )}
    </section>
  );
}
