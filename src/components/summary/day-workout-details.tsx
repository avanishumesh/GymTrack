import Link from "next/link";

import { cardClass, textLinkClass } from "@/components/ui";
import type { DayWorkout } from "@/lib/summary";
import { formatVolume, formatWeightValue } from "@/lib/numbers";

function exerciseLabel(count: number): string {
  return `${count} ${count === 1 ? "exercise" : "exercises"}`;
}

function setLabel(count: number): string {
  return `${count} ${count === 1 ? "set" : "sets"}`;
}

/**
 * Category → muscle group → exercise breakdown of one day's workout. Only
 * categories and groups with logged sets are present in `workout` (see
 * `groupWorkoutsByLocalDay`), so nothing empty is rendered.
 */
export function DayWorkoutDetails({ workout }: { workout: DayWorkout }) {
  return (
    <div className="space-y-4">
      {workout.categories.map((category) => (
        <section
          key={category.key}
          className={cardClass}
          aria-label={category.label}
        >
          <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-line px-4 py-3">
            <h3 className="text-base font-medium text-ink">{category.label}</h3>
            <p className="text-sm text-muted">
              Volume {formatVolume(category.totalVolume)} kg
            </p>
          </header>

          <div className="divide-y divide-line">
            {category.groups.map((group) => (
              <div key={group.group} className="px-4 py-3">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <h4 className="text-sm font-medium text-ink">{group.group}</h4>
                  <p className="text-sm text-muted">
                    {setLabel(group.setCount)}
                  </p>
                </div>

                <ul className="mt-2 space-y-3">
                  {group.exercises.map((exercise) => (
                    <li key={exercise.exerciseId}>
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                        <Link
                          href={`/exercises/${exercise.exerciseId}/history`}
                          className={`${textLinkClass} inline-flex min-h-11 min-w-0 items-center break-words text-left text-sm`}
                        >
                          {exercise.exerciseName}
                        </Link>
                        <span className="shrink-0 text-sm text-muted">
                          {formatVolume(exercise.totalVolume)} kg
                        </span>
                      </div>
                      {exercise.archived ? (
                        <p className="mt-0.5 text-xs text-muted">
                          Removed · history kept
                        </p>
                      ) : null}
                      <p className="mt-0.5 break-words text-sm leading-relaxed text-muted">
                        {exercise.sets
                          .map(
                            (set) =>
                              `#${set.setNumber} ${formatWeightValue(set.weight)} kg × ${set.reps}`,
                          )
                          .join(" · ")}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/** "3 exercises · 8 sets · Volume 1,209 kg" one-line day totals. */
export function DayWorkoutTotals({ workout }: { workout: DayWorkout }) {
  return (
    <p className="text-sm text-muted">
      {exerciseLabel(workout.exerciseCount)} · {setLabel(workout.setCount)} ·
      Volume {formatVolume(workout.totalVolume)} kg
    </p>
  );
}
