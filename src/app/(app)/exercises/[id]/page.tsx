import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { SetLogger } from "@/components/sets/set-logger";
import { requireUser } from "@/lib/auth";
import { getExerciseById, getExerciseSets } from "@/lib/data";

export const metadata: Metadata = {
  title: "Log sets",
};

export default async function ExerciseLoggerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, user } = await requireUser();

  const exercise = await getExerciseById(supabase, user.id, id);
  if (!exercise) {
    notFound();
  }

  // Removed exercises keep their history but cannot log new sets.
  if (exercise.archived) {
    redirect(`/exercises/${exercise.id}/history`);
  }

  const sets = await getExerciseSets(supabase, user.id, exercise.id);

  return <SetLogger exercise={exercise} initialSets={sets} />;
}
