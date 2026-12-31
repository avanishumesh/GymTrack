import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { DownloadExcelButton } from "@/components/exercises/download-excel-button";
import {
  ExercisePicker,
  type PickerView,
} from "@/components/exercises/exercise-picker";
import { requireUser } from "@/lib/auth";
import { getAllExercisesForUser } from "@/lib/data";
import {
  getCategoryByKey,
  isCategoryKey,
  isMuscleGroup,
} from "@/lib/muscles";

export const metadata: Metadata = {
  title: "Exercises",
};

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function resolveView(params: SearchParams): PickerView {
  const categoryParam = single(params.category);
  const groupParam = single(params.group);

  if (categoryParam === undefined) {
    if (groupParam !== undefined) redirect("/exercises");
    return { type: "root" };
  }

  if (!isCategoryKey(categoryParam)) redirect("/exercises");
  const category = getCategoryByKey(categoryParam);

  if (groupParam === undefined) {
    return { type: "category", category: category.key };
  }

  if (!isMuscleGroup(groupParam) || !category.muscleGroups.includes(groupParam)) {
    redirect(`/exercises?category=${category.key}`);
  }

  return { type: "group", category: category.key, group: groupParam };
}

export default async function ExercisesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  // Authentication is checked before anything else on every request.
  const { supabase, user } = await requireUser();
  const params = await searchParams;
  const view = resolveView(params);
  const exercises = await getAllExercisesForUser(supabase, user.id);

  const viewKey =
    view.type === "root"
      ? "root"
      : view.type === "category"
        ? `category:${view.category}`
        : `group:${view.category}:${view.group}`;

  return (
    <div>
      <div className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">
          Exercises
        </h1>
        <DownloadExcelButton />
      </div>
      <ExercisePicker key={viewKey} initialExercises={exercises} view={view} />
    </div>
  );
}
