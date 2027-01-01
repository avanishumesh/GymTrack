import type { Metadata } from "next";

import { DailySummary } from "@/components/summary/daily-summary";
import { requireUser } from "@/lib/auth";
import { getAllExercisesForUser, getAllSetsForUser } from "@/lib/data";

export const metadata: Metadata = {
  title: "Daily summary",
};

export default async function DailySummaryPage() {
  // Authentication is checked before anything else on every request.
  const { supabase, user } = await requireUser();
  const [exercises, sets] = await Promise.all([
    getAllExercisesForUser(supabase, user.id),
    getAllSetsForUser(supabase, user.id),
  ]);

  return (
    <div>
      <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">
        Daily summary
      </h1>
      <p className="mt-2 text-sm text-muted">
        Today’s workouts, grouped by Upper body and Lower body.
      </p>
      <DailySummary exercises={exercises} sets={sets} />
    </div>
  );
}
