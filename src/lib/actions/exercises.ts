"use server";

import { revalidatePath } from "next/cache";

import type { ExerciseActionResult, ExerciseRecord } from "@/lib/action-types";
import { getAuthUser } from "@/lib/auth";
import { isMuscleGroup } from "@/lib/muscles";
import {
  archiveExerciseSchema,
  createExerciseSchema,
  firstIssue,
  renameExerciseSchema,
} from "@/lib/validation";

const SESSION_EXPIRED = "Your session has expired. Log in again.";
const EXERCISE_COLUMNS = "id, muscle_group, name, archived";

type ExerciseDbRow = {
  id: string;
  muscle_group: string;
  name: string;
  archived: boolean;
};

function toRecord(row: ExerciseDbRow): ExerciseRecord {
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

export async function createExerciseAction(
  input: unknown,
): Promise<ExerciseActionResult> {
  const auth = await getAuthUser();
  if (!auth) return { ok: false, error: SESSION_EXPIRED };

  const parsed = createExerciseSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const { data, error } = await auth.supabase
    .from("exercises")
    .insert({
      user_id: auth.user.id,
      muscle_group: parsed.data.muscleGroup,
      name: parsed.data.name,
    })
    .select(EXERCISE_COLUMNS)
    .single();

  if (error) {
    if (error.code === "23505") {
      return {
        ok: false,
        error: `You already have an active exercise named "${parsed.data.name}".`,
      };
    }
    return { ok: false, error: "Could not add the exercise. Please try again." };
  }

  revalidatePath("/exercises");
  return { ok: true, exercise: toRecord(data) };
}

export async function renameExerciseAction(
  input: unknown,
): Promise<ExerciseActionResult> {
  const auth = await getAuthUser();
  if (!auth) return { ok: false, error: SESSION_EXPIRED };

  const parsed = renameExerciseSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const { data, error } = await auth.supabase
    .from("exercises")
    .update({ name: parsed.data.name })
    .eq("id", parsed.data.id)
    .eq("user_id", auth.user.id)
    .select(EXERCISE_COLUMNS)
    .maybeSingle();

  if (error) {
    if (error.code === "23505") {
      return {
        ok: false,
        error: `You already have an active exercise named "${parsed.data.name}".`,
      };
    }
    return { ok: false, error: "Could not rename the exercise. Please try again." };
  }

  if (!data) {
    return { ok: false, error: "Exercise not found." };
  }

  revalidatePath("/exercises");
  revalidatePath(`/exercises/${data.id}`);
  revalidatePath(`/exercises/${data.id}/history`);
  return { ok: true, exercise: toRecord(data) };
}

/**
 * Removing an exercise archives it. No DELETE is issued: sets keep their
 * exercise (the FK is ON DELETE RESTRICT), so history is preserved.
 */
export async function archiveExerciseAction(
  input: unknown,
): Promise<ExerciseActionResult> {
  const auth = await getAuthUser();
  if (!auth) return { ok: false, error: SESSION_EXPIRED };

  const parsed = archiveExerciseSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const { data, error } = await auth.supabase
    .from("exercises")
    .update({ archived: true })
    .eq("id", parsed.data.id)
    .eq("user_id", auth.user.id)
    .select(EXERCISE_COLUMNS)
    .maybeSingle();

  if (error) {
    return { ok: false, error: "Could not remove the exercise. Please try again." };
  }

  if (!data) {
    return { ok: false, error: "Exercise not found." };
  }

  revalidatePath("/exercises");
  revalidatePath(`/exercises/${data.id}`);
  revalidatePath(`/exercises/${data.id}/history`);
  return { ok: true, exercise: toRecord(data) };
}
