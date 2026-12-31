import { z } from "zod";

import { MUSCLE_GROUPS } from "@/lib/muscles";
import { REPS_MAX, SETS_PER_SAVE_MAX, WEIGHT_MAX } from "@/lib/numbers";

/* Shared validation schemas. The same rules run in the browser (before a
 * Server Action is called) and on the server inside every action. Database
 * CHECK/FK/RLS constraints are the final layer. */

export const emailSchema = z
  .string({ error: "Enter your email address." })
  .trim()
  .toLowerCase()
  .min(1, { error: "Enter your email address." })
  .max(254, { error: "Email address is too long." })
  .pipe(z.email({ error: "Enter a valid email address." }));

export const newPasswordSchema = z
  .string({ error: "Enter a password." })
  .min(8, { error: "Password must be at least 8 characters." })
  .max(72, { error: "Password must be 72 characters or fewer." });

export const loginPasswordSchema = z
  .string({ error: "Enter your password." })
  .min(1, { error: "Enter your password." })
  .max(200, { error: "Incorrect email or password." });

export const signUpSchema = z.object({
  email: emailSchema,
  password: newPasswordSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: loginPasswordSchema,
});

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z
  .object({
    password: newPasswordSchema,
    confirmPassword: z.string({ error: "Confirm your new password." }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    error: "Passwords do not match.",
    path: ["confirmPassword"],
  });

/* -------------------------------------------------------------------------- */
/* Exercises                                                                  */
/* -------------------------------------------------------------------------- */

export const exerciseNameSchema = z
  .string({ error: "Enter an exercise name." })
  .trim()
  .min(1, { error: "Enter an exercise name." })
  .max(60, { error: "Keep the name to 60 characters or fewer." });

export const muscleGroupSchema = z.enum(MUSCLE_GROUPS, {
  error: "Choose a muscle group.",
});

export const createExerciseSchema = z.object({
  muscleGroup: muscleGroupSchema,
  name: exerciseNameSchema,
});

export const renameExerciseSchema = z.object({
  id: z.uuid({ error: "Invalid exercise." }),
  name: exerciseNameSchema,
});

export const archiveExerciseSchema = z.object({
  id: z.uuid({ error: "Invalid exercise." }),
});

/* -------------------------------------------------------------------------- */
/* Sets                                                                        */
/* -------------------------------------------------------------------------- */

export const weightSchema = z
  .number({ error: "Enter a valid weight." })
  .min(0, { error: `Weight must be between 0 and ${WEIGHT_MAX} kg.` })
  .max(WEIGHT_MAX, { error: `Weight must be between 0 and ${WEIGHT_MAX} kg.` })
  .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6, {
    error: "Weight can have at most 2 decimal places.",
  });

export const repsSchema = z
  .number({ error: "Enter a valid number of reps." })
  .int({ error: "Reps must be a whole number." })
  .min(1, { error: `Reps must be a whole number between 1 and ${REPS_MAX}.` })
  .max(REPS_MAX, { error: `Reps must be a whole number between 1 and ${REPS_MAX}.` });

export const setInputSchema = z.object({
  weight: weightSchema,
  reps: repsSchema,
});

export const saveSetsSchema = z.object({
  exerciseId: z.uuid({ error: "Invalid exercise." }),
  sets: z
    .array(setInputSchema, { error: "Add at least one set." })
    .min(1, { error: "Add at least one set." })
    .max(SETS_PER_SAVE_MAX, {
      error: `You can save up to ${SETS_PER_SAVE_MAX} sets at once.`,
    }),
});

export const updateSetSchema = z.object({
  id: z.uuid({ error: "Invalid set." }),
  weight: weightSchema,
  reps: repsSchema,
});

export const deleteSetSchema = z.object({
  id: z.uuid({ error: "Invalid set." }),
});

export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Check your input and try again.";
}
