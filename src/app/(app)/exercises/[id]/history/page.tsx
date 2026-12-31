import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { HistoryView } from "@/components/history/history-view";
import { requireUser } from "@/lib/auth";
import { getExerciseById, getExerciseSets } from "@/lib/data";

export const metadata: Metadata = {
  title: "History",
};

export default async function ExerciseHistoryPage({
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

  // Archived exercises keep their history here; active ones link back to the logger.
  const sets = await getExerciseSets(supabase, user.id, exercise.id);

  return <HistoryView exercise={exercise} initialSets={sets} />;
}
