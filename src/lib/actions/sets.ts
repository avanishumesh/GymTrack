"use server";

import { revalidatePath } from "next/cache";

import type {
  DeleteSetResult,
  SaveSetsResult,
  SetRecord,
  UpdateSetResult,
} from "@/lib/action-types";
import { getAuthUser } from "@/lib/auth";
import { compareSetsChronologically } from "@/lib/history";
import {
  deleteSetSchema,
  firstIssue,
  saveSetsSchema,
  updateSetSchema,
} from "@/lib/validation";

const SESSION_EXPIRED = "Your session has expired. Log in again.";
const SET_COLUMNS = "id, exercise_id, weight, reps, logged_at";

type SetDbRow = {
  id: string;
  exercise_id: string;
  weight: number | string;
  reps: number;
  logged_at: string;
};

function toRecord(row: SetDbRow): SetRecord {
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

function revalidateExercise(exerciseId: string): void {
  revalidatePath(`/exercises/${exerciseId}`);
  revalidatePath(`/exercises/${exerciseId}/history`);
}

/**
 * Saves a draft of sets for one exercise in a single multi-row INSERT.
 * - Auth: getClaims() via getAuthUser(); every row is scoped to auth user id.
 * - Validation: Zod here (same rules as client) + CHECK/FK/RLS in Postgres.
 * - logged_at is never sent by the client; the database assigns each row
 *   clock_timestamp() as its default.
 * - The whole batch is atomic: one failed row saves nothing.
 */
export async function saveSetsAction(input: unknown): Promise<SaveSetsResult> {
  const auth = await getAuthUser();
  if (!auth) return { ok: false, error: SESSION_EXPIRED };

  const parsed = saveSetsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const { exerciseId, sets } = parsed.data;

  // Removed (archived) exercises keep their history but cannot log new sets.
  const { data: exercise, error: exerciseError } = await auth.supabase
    .from("exercises")
    .select("id, archived")
    .eq("id", exerciseId)
    .eq("user_id", auth.user.id)
    .maybeSingle();

  if (exerciseError) {
    return { ok: false, error: "Could not save sets. Your draft was kept — please try again." };
  }
  if (!exercise) {
    return { ok: false, error: "Exercise not found." };
  }
  if (exercise.archived) {
    return {
      ok: false,
      error: "This exercise has been removed and can’t log new sets.",
    };
  }

  const { data, error } = await auth.supabase
    .from("sets")
    .insert(
      sets.map((set) => ({
        user_id: auth.user.id,
        exercise_id: exerciseId,
        weight: set.weight,
        reps: set.reps,
      })),
    )
    .select(SET_COLUMNS);

  if (error) {
    if (error.code === "23503") {
      return { ok: false, error: "Exercise not found." };
    }
    if (error.code === "23514") {
      return { ok: false, error: "Enter a valid weight and reps. Nothing was saved." };
    }
    return { ok: false, error: "Could not save sets. Your draft was kept — please try again." };
  }

  const saved = (data ?? []).map(toRecord).sort(compareSetsChronologically);
  if (saved.length !== sets.length) {
    return {
      ok: false,
      error: "Could not confirm every set. Check your history before trying again.",
    };
  }

  revalidateExercise(exerciseId);
  return { ok: true, sets: saved };
}

/** Edits the weight and reps of one of the signed-in user's sets. */
export async function updateSetAction(input: unknown): Promise<UpdateSetResult> {
  const auth = await getAuthUser();
  if (!auth) return { ok: false, error: SESSION_EXPIRED };

  const parsed = updateSetSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const { data, error } = await auth.supabase
    .from("sets")
    .update({ weight: parsed.data.weight, reps: parsed.data.reps })
    .eq("id", parsed.data.id)
    .eq("user_id", auth.user.id)
    .select(SET_COLUMNS)
    .maybeSingle();

  if (error) {
    if (error.code === "23514") {
      return { ok: false, error: "Enter a valid weight and reps." };
    }
    return { ok: false, error: "Could not update the set. Please try again." };
  }
  if (!data) {
    return { ok: false, error: "Set not found." };
  }

  const set = toRecord(data);
  revalidateExercise(set.exercise_id);
  return { ok: true, set };
}

/** Deletes one of the signed-in user's sets. */
export async function deleteSetAction(input: unknown): Promise<DeleteSetResult> {
  const auth = await getAuthUser();
  if (!auth) return { ok: false, error: SESSION_EXPIRED };

  const parsed = deleteSetSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const { data, error } = await auth.supabase
    .from("sets")
    .delete()
    .eq("id", parsed.data.id)
    .eq("user_id", auth.user.id)
    .select("id, exercise_id")
    .maybeSingle();

  if (error) {
    return { ok: false, error: "Could not delete the set. Please try again." };
  }
  if (!data) {
    return { ok: false, error: "Set not found." };
  }

  revalidateExercise(data.exercise_id);
  return { ok: true, id: data.id };
}
