"use client";

import Link from "next/link";
import { useMemo, useSyncExternalStore } from "react";

import {
  DayWorkoutDetails,
  DayWorkoutTotals,
} from "@/components/summary/day-workout-details";
import { cardClass, outlineButtonClass } from "@/components/ui";
import type { ExerciseRecord, SetRecord } from "@/lib/action-types";
import {
  formatDayHeading,
  getBrowserTimeZone,
  getLocalDayKey,
} from "@/lib/history";
import { getDayWorkout } from "@/lib/summary";

const subscribe = () => () => {};
const getClientMounted = () => true;
const getServerMounted = () => false;

/**
 * Today's workout across all exercises, grouped by Upper/Lower body and
 * muscle group. "Today" is a calendar day in the browser's timezone, matching
 * the history and export grouping.
 */
export function DailySummary({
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
  const todayKey = mounted ? getLocalDayKey(new Date(), timeZone) : null;
  const workout = useMemo(
    () =>
      todayKey ? getDayWorkout(exercises, sets, timeZone, todayKey) : null,
    [exercises, sets, timeZone, todayKey],
  );

  if (!mounted || !todayKey) {
    return (
      <p
        className={`${cardClass} mt-6 px-4 py-6 text-sm text-muted`}
        aria-busy="true"
      >
        Loading today’s summary…
      </p>
    );
  }

  if (!workout) {
    return (
      <div className={`${cardClass} mt-6 px-4 py-6`}>
        <p className="text-base text-ink">No workouts yet.</p>
        <p className="mt-1 text-sm leading-relaxed text-muted">
          Nothing logged today. Log your first set and it will show up here,
          grouped by Upper body and Lower body.
        </p>
        <Link href="/exercises" className={`${outlineButtonClass} mt-4`}>
          Browse exercises
        </Link>
      </div>
    );
  }

  return (
    <div className="mt-6">
      <section className={`${cardClass} px-4 py-4`} aria-label="Today’s totals">
        <h2 className="text-base font-medium text-ink">
          {formatDayHeading(todayKey, todayKey)}
        </h2>
        <div className="mt-1">
          <DayWorkoutTotals workout={workout} />
        </div>
      </section>
      <div className="mt-4">
        <DayWorkoutDetails workout={workout} />
      </div>
    </div>
  );
}
