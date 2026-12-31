export const MUSCLE_GROUPS = [
  "Back",
  "Chest",
  "Shoulders",
  "Arms",
  "Abs",
  "Quads",
  "Hamstrings",
  "Glutes",
  "Calves",
] as const;

export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export const CATEGORY_KEYS = ["upper", "lower"] as const;
export type CategoryKey = (typeof CATEGORY_KEYS)[number];

export type Category = {
  key: CategoryKey;
  label: string;
  muscleGroups: readonly MuscleGroup[];
};

export const CATEGORIES: readonly Category[] = [
  {
    key: "upper",
    label: "Upper body",
    muscleGroups: ["Back", "Chest", "Shoulders", "Arms", "Abs"],
  },
  {
    key: "lower",
    label: "Lower body",
    muscleGroups: ["Quads", "Hamstrings", "Glutes", "Calves"],
  },
];

const CATEGORY_BY_GROUP: Record<MuscleGroup, Category> = {
  Back: CATEGORIES[0],
  Chest: CATEGORIES[0],
  Shoulders: CATEGORIES[0],
  Arms: CATEGORIES[0],
  Abs: CATEGORIES[0],
  Quads: CATEGORIES[1],
  Hamstrings: CATEGORIES[1],
  Glutes: CATEGORIES[1],
  Calves: CATEGORIES[1],
};

export function isMuscleGroup(value: unknown): value is MuscleGroup {
  return (
    typeof value === "string" &&
    (MUSCLE_GROUPS as readonly string[]).includes(value)
  );
}

export function isCategoryKey(value: unknown): value is CategoryKey {
  return value === "upper" || value === "lower";
}

export function getCategoryByKey(key: CategoryKey): Category {
  return key === "upper" ? CATEGORIES[0] : CATEGORIES[1];
}

export function getCategoryForMuscleGroup(group: MuscleGroup): Category {
  return CATEGORY_BY_GROUP[group];
}

/** "Upper body" or "Lower body" — used for display and Excel export. */
export function getCategoryLabel(group: MuscleGroup): string {
  return CATEGORY_BY_GROUP[group].label;
}
