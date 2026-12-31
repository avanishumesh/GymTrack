import "server-only";

import type { ExerciseRecord, SetRecord } from "@/lib/action-types";
import { isMuscleGroup } from "@/lib/muscles";
import type { SupabaseServerClient } from "@/lib/supabase/server";

const PAGE_SIZE = 1000;
const MAX_PAGES = 1000;

type ExerciseDbRow = {
  id: string;
  muscle_group: string;
  name: string;
  archived: boolean;
};

type SetDbRow = {
  id: string;
  exercise_id: string;
  weight: number | string;
  reps: number;
  logged_at: string;
};

function mapExerciseRow(row: ExerciseDbRow): ExerciseRecord {
  if (!isMuscleGroup(row.muscle_group)) {
    throw new Error("Unexpected muscle group stored in the database.");
  }
  return {
    id: row.id,
    muscle_group: row.muscle_group,
    name: row.name,
    archived: row.archived,
  };
}

function mapSetRow(row: SetDbRow): SetRecord {
  const weight = Number(row.weight);
  if (!Number.isFinite(weight)) {
    throw new Error("Unexpected weight stored in the database.");
  }
  return {
    id: row.id,
    exercise_id: row.exercise_id,
    weight,
    reps: Number(row.reps),
    logged_at: row.logged_at,
  };
}

/**
 * All exercises (active and archived) for the signed-in user. Paginates past
 * PostgREST's default 1000-row page size.
 */
export async function getAllExercisesForUser(
  supabase: SupabaseServerClient,
  userId: string,
): Promise<ExerciseRecord[]> {
  const exercises: ExerciseRecord[] = [];

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const from = page * PAGE_SIZE;
    const { data, error } = await supabase
      .from("exercises")
      .select("id, muscle_group, name, archived")
      .eq("user_id", userId)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (error) {
      throw new Error("Could not load exercises.");
    }

    const rows = data ?? [];
    exercises.push(...rows.map(mapExerciseRow));

    if (rows.length < PAGE_SIZE) break;
  }

  return exercises;
}

export async function getExerciseById(
  supabase: SupabaseServerClient,
  userId: string,
  exerciseId: string,
): Promise<ExerciseRecord | null> {
  // Guard against invalid UUID text before it reaches Postgres.
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(exerciseId)) {
    return null;
  }

  const { data, error } = await supabase
    .from("exercises")
    .select("id, muscle_group, name, archived")
    .eq("id", exerciseId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw new Error("Could not load exercise.");
  }

  return data ? mapExerciseRow(data) : null;
}

/**
 * Every set for one exercise, oldest first, paginated. RLS and the explicit
 * user filter both apply.
 */
export async function getExerciseSets(
  supabase: SupabaseServerClient,
  userId: string,
  exerciseId: string,
): Promise<SetRecord[]> {
  const sets: SetRecord[] = [];

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const from = page * PAGE_SIZE;
    const { data, error } = await supabase
      .from("sets")
      .select("id, exercise_id, weight, reps, logged_at")
      .eq("user_id", userId)
      .eq("exercise_id", exerciseId)
      .order("logged_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (error) {
      throw new Error("Could not load sets.");
    }

    const rows = data ?? [];
    sets.push(...rows.map(mapSetRow));

    if (rows.length < PAGE_SIZE) break;
  }

  return sets;
}

/** Every set belonging to the signed-in user (used by the Excel export). */
export async function getAllSetsForUser(
  supabase: SupabaseServerClient,
  userId: string,
): Promise<SetRecord[]> {
  const sets: SetRecord[] = [];

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const from = page * PAGE_SIZE;
    const { data, error } = await supabase
      .from("sets")
      .select("id, exercise_id, weight, reps, logged_at")
      .eq("user_id", userId)
      .order("logged_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (error) {
      throw new Error("Could not load sets.");
    }

    const rows = data ?? [];
    sets.push(...rows.map(mapSetRow));

    if (rows.length < PAGE_SIZE) break;
  }

  return sets;
}
