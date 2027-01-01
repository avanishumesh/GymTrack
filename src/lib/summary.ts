import type { ExerciseRecord, SetRecord } from "@/lib/action-types";
import {
  compareSetsChronologically,
  getLocalDayKey,
  shiftDayKey,
} from "@/lib/history";
import {
  CATEGORIES,
  getCategoryForMuscleGroup,
  type CategoryKey,
  type MuscleGroup,
} from "@/lib/muscles";
import { roundToTwoDecimals } from "@/lib/numbers";

/**
 * Cross-exercise day summaries shared by the Daily summary and Workout
 * calendar pages. Pure and timezone-explicit like `history.ts`: a "day" is a
 * calendar day in the given IANA timezone, set numbers are per exercise and
 * day, and volumes are derived on every read (never stored).
 */

export type SummarySet = {
  id: string;
  /** 1..n within this exercise and local day, chronological order. */
  setNumber: number;
  weight: number;
  reps: number;
  loggedAt: string;
  volume: number;
};

export type SummaryExercise = {
  exerciseId: string;
  exerciseName: string;
  muscleGroup: MuscleGroup;
  archived: boolean;
  sets: SummarySet[];
  setCount: number;
  totalVolume: number;
};

export type SummaryMuscleGroup = {
  group: MuscleGroup;
  exercises: SummaryExercise[];
  setCount: number;
  totalVolume: number;
};

export type SummaryCategory = {
  key: CategoryKey;
  label: string;
  groups: SummaryMuscleGroup[];
  exerciseCount: number;
  setCount: number;
  totalVolume: number;
};

export type DayWorkout = {
  /** Local calendar day, "YYYY-MM-DD". */
  dayKey: string;
  /** Only categories with at least one logged set, in Upper/Lower order. */
  categories: SummaryCategory[];
  exerciseCount: number;
  setCount: number;
  totalVolume: number;
};

export type CalendarDay = {
  dayKey: string;
  workout: DayWorkout | null;
};

type MutableExercise = {
  exercise: ExerciseRecord;
  sets: SummarySet[];
  totalVolume: number;
};

function toSummaryExercise(entry: MutableExercise): SummaryExercise {
  return {
    exerciseId: entry.exercise.id,
    exerciseName: entry.exercise.name,
    muscleGroup: entry.exercise.muscle_group,
    archived: entry.exercise.archived,
    sets: entry.sets,
    setCount: entry.sets.length,
    totalVolume: roundToTwoDecimals(entry.totalVolume),
  };
}

function compareExerciseNames(a: SummaryExercise, b: SummaryExercise): number {
  return a.exerciseName.localeCompare(b.exerciseName, undefined, {
    sensitivity: "base",
  });
}

/**
 * Groups every set by its local calendar day, then by category (Upper/Lower),
 * muscle group and exercise. Only days, categories and groups with sets are
 * returned. Days are newest first; categories follow `CATEGORIES` order;
 * muscle groups follow their category order; exercises are alphabetical; sets
 * are chronological and numbered 1..n per exercise and day.
 */
export function groupWorkoutsByLocalDay(
  exercises: readonly ExerciseRecord[],
  sets: readonly SetRecord[],
  timeZone: string,
): DayWorkout[] {
  const byId = new Map<string, ExerciseRecord>();
  for (const exercise of exercises) byId.set(exercise.id, exercise);

  const sorted = [...sets].sort(compareSetsChronologically);
  // dayKey -> exerciseId -> accumulated sets (also counts set numbers).
  const days = new Map<string, Map<string, MutableExercise>>();
  const setCounters = new Map<string, number>();

  for (const set of sorted) {
    const exercise = byId.get(set.exercise_id);
    if (!exercise) continue;

    const dayKey = getLocalDayKey(set.logged_at, timeZone);
    let day = days.get(dayKey);
    if (!day) {
      day = new Map<string, MutableExercise>();
      days.set(dayKey, day);
    }

    let entry = day.get(exercise.id);
    if (!entry) {
      entry = { exercise, sets: [], totalVolume: 0 };
      day.set(exercise.id, entry);
    }

    const counterKey = `${dayKey}|${exercise.id}`;
    const setNumber = (setCounters.get(counterKey) ?? 0) + 1;
    setCounters.set(counterKey, setNumber);

    const volume = roundToTwoDecimals(set.weight * set.reps);
    entry.sets.push({
      id: set.id,
      setNumber,
      weight: set.weight,
      reps: set.reps,
      loggedAt: set.logged_at,
      volume,
    });
    entry.totalVolume = roundToTwoDecimals(entry.totalVolume + volume);
  }

  const workouts: DayWorkout[] = [];
  for (const [dayKey, day] of days) {
    const summaries = [...day.values()].map(toSummaryExercise);
    summaries.sort(compareExerciseNames);

    const categories: SummaryCategory[] = [];
    let exerciseCount = 0;
    let setCount = 0;
    let totalVolume = 0;

    for (const category of CATEGORIES) {
      const groups: SummaryMuscleGroup[] = [];
      let categoryExercises = 0;
      let categorySets = 0;
      let categoryVolume = 0;

      for (const group of category.muscleGroups) {
        const groupExercises = summaries.filter(
          (summary) => summary.muscleGroup === group,
        );
        if (groupExercises.length === 0) continue;

        let groupSets = 0;
        let groupVolume = 0;
        for (const summary of groupExercises) {
          groupSets += summary.setCount;
          groupVolume = roundToTwoDecimals(groupVolume + summary.totalVolume);
        }

        groups.push({
          group,
          exercises: groupExercises,
          setCount: groupSets,
          totalVolume: groupVolume,
        });
        categoryExercises += groupExercises.length;
        categorySets += groupSets;
        categoryVolume = roundToTwoDecimals(categoryVolume + groupVolume);
      }

      if (groups.length === 0) continue;

      categories.push({
        key: category.key,
        label: category.label,
        groups,
        exerciseCount: categoryExercises,
        setCount: categorySets,
        totalVolume: categoryVolume,
      });
      exerciseCount += categoryExercises;
      setCount += categorySets;
      totalVolume = roundToTwoDecimals(totalVolume + categoryVolume);
    }

    workouts.push({
      dayKey,
      categories,
      exerciseCount,
      setCount,
      totalVolume,
    });
  }

  // "YYYY-MM-DD" keys sort chronologically as strings; reverse for newest first.
  workouts.sort((a, b) =>
    a.dayKey < b.dayKey ? 1 : a.dayKey > b.dayKey ? -1 : 0,
  );
  return workouts;
}

/** The workout for one local day, or null when nothing was logged that day. */
export function getDayWorkout(
  exercises: readonly ExerciseRecord[],
  sets: readonly SetRecord[],
  timeZone: string,
  dayKey: string,
): DayWorkout | null {
  const daySets = sets.filter(
    (set) => getLocalDayKey(set.logged_at, timeZone) === dayKey,
  );
  if (daySets.length === 0) return null;
  return groupWorkoutsByLocalDay(exercises, daySets, timeZone)[0] ?? null;
}

/**
 * Builds a day-by-day calendar window ending today: `dayCount` consecutive
 * local days, newest first. Days without sets get `workout: null` so the UI
 * can render them as rest days.
 */
export function buildCalendarDays(
  exercises: readonly ExerciseRecord[],
  sets: readonly SetRecord[],
  timeZone: string,
  todayKey: string,
  dayCount: number,
): CalendarDay[] {
  const workouts = new Map<string, DayWorkout>();
  for (const workout of groupWorkoutsByLocalDay(exercises, sets, timeZone)) {
    workouts.set(workout.dayKey, workout);
  }

  const days: CalendarDay[] = [];
  for (let offset = 0; offset < dayCount; offset += 1) {
    const dayKey = shiftDayKey(todayKey, -offset);
    days.push({ dayKey, workout: workouts.get(dayKey) ?? null });
  }
  return days;
}

/** Category label for a summary exercise (convenience for muted subtitles). */
export function getSummaryCategoryLabel(muscleGroup: MuscleGroup): string {
  return getCategoryForMuscleGroup(muscleGroup).label;
}
