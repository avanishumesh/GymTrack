"use client";

import { useMemo, useState, useSyncExternalStore } from "react";

import { DayWorkoutDetails } from "@/components/summary/day-workout-details";
import { cardClass, smallButtonClass } from "@/components/ui";
import type { ExerciseRecord, SetRecord } from "@/lib/action-types";
import {
  formatDayHeading,
  getBrowserTimeZone,
  getLocalDayKey,
} from "@/lib/history";
import { formatVolume } from "@/lib/numbers";
import { buildCalendarDays } from "@/lib/summary";

const PAGE_DAYS = 30;

const subscribe = () => () => {};
const getClientMounted = () => true;
const getServerMounted = () => false;

/**
 * Day-by-day workout history, newest first. Every local day in the window is
 * shown: days with sets show what was trained, days without show a rest-day
 * note. Older days load 30 at a time so long histories stay fast.
 */
export function WorkoutCalendar({
  exercises,
  sets,
}: {
  exercises: ExerciseRecord[];
  sets: SetRecord[];
}) {
  const mounted = useSyncExternalStore(
    subscribe,
    getClientMounted,
    getServerMounted,
  );
  const timeZone = useMemo(() => getBrowserTimeZone(), []);
  const [visibleDays, setVisibleDays] = useState(PAGE_DAYS);

  const todayKey = mounted ? getLocalDayKey(new Date(), timeZone) : null;
  const days = useMemo(
    () =>
      todayKey
        ? buildCalendarDays(exercises, sets, timeZone, todayKey, visibleDays)
        : null,
    [exercises, sets, timeZone, todayKey, visibleDays],
  );

  if (!mounted || !todayKey || !days) {
    return (
      <p
        className={`${cardClass} mt-6 px-4 py-6 text-sm text-muted`}
        aria-busy="true"
      >
        Loading calendar…
      </p>
    );
  }

  return (
    <div className="mt-6 space-y-4">
      {days.map(({ dayKey, workout }) => {
        const heading = formatDayHeading(dayKey, todayKey);

        if (!workout) {
          return (
            <section
              key={dayKey}
              className={cardClass}
              aria-label={`${heading} · Rest day`}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-4 py-3">
                <h2 className="text-base font-medium text-ink">{heading}</h2>
                <p className="text-sm text-muted">No activity · Rest day</p>
              </div>
            </section>
          );
        }

        return (
          <article key={dayKey} aria-label={heading}>
            <section className={cardClass} aria-label={`${heading} totals`}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-4 py-3">
                <h2 className="text-base font-medium text-ink">{heading}</h2>
                <p className="text-sm text-muted">
                  {workout.exerciseCount}{" "}
                  {workout.exerciseCount === 1 ? "exercise" : "exercises"} ·{" "}
                  {workout.setCount}{" "}
                  {workout.setCount === 1 ? "set" : "sets"} · Volume{" "}
                  {formatVolume(workout.totalVolume)} kg
                </p>
              </div>
            </section>
            <div className="mt-3">
              <DayWorkoutDetails workout={workout} />
            </div>
          </article>
        );
      })}

      <button
        type="button"
        onClick={() => setVisibleDays((count) => count + PAGE_DAYS)}
        className={`${smallButtonClass} w-full min-h-12`}
      >
        Show earlier days
      </button>
    </div>
  );
}
