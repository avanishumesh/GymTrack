import type { Metadata } from "next";

import { WorkoutCalendar } from "@/components/calendar/workout-calendar";
import { requireUser } from "@/lib/auth";
import { getAllExercisesForUser, getAllSetsForUser } from "@/lib/data";

export const metadata: Metadata = {
  title: "Workout calendar",
};

export default async function WorkoutCalendarPage() {
  // Authentication is checked before anything else on every request.
  const { supabase, user } = await requireUser();
  const [exercises, sets] = await Promise.all([
    getAllExercisesForUser(supabase, user.id),
    getAllSetsForUser(supabase, user.id),
  ]);

  return (
    <div>
      <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">
        Workout calendar
      </h1>
      <p className="mt-2 text-sm text-muted">
        Day-by-day history. Rest days are shown too.
      </p>
      <WorkoutCalendar exercises={exercises} sets={sets} />
    </div>
  );
}
