import type { MuscleGroup } from "@/lib/muscles";

/** Shared result/prop types for auth and (in later phases) exercises and sets. */

export type AuthActionState = {
  error?: string;
  notice?: string;
};

export type ExerciseRecord = {
  id: string;
  muscle_group: MuscleGroup;
  name: string;
  archived: boolean;
};

export type SetRecord = {
  id: string;
  exercise_id: string;
  weight: number;
  reps: number;
  logged_at: string;
};

export type ExerciseActionResult =
  | { ok: true; exercise: ExerciseRecord }
  | { ok: false; error: string };

export type SaveSetsResult =
  | { ok: true; sets: SetRecord[] }
  | { ok: false; error: string };

export type UpdateSetResult =
  | { ok: true; set: SetRecord }
  | { ok: false; error: string };

export type DeleteSetResult =
  | { ok: true; id: string }
  | { ok: false; error: string };
