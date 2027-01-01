"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import {
  alertClass,
  cardClass,
  inputClass,
  labelClass,
  mutedLinkClass,
  primaryButtonClass,
  smallButtonClass,
  smallPrimaryButtonClass,
} from "@/components/ui";
import {
  archiveExerciseAction,
  createExerciseAction,
  renameExerciseAction,
} from "@/lib/actions/exercises";
import type { ExerciseRecord } from "@/lib/action-types";
import {
  CATEGORIES,
  getCategoryByKey,
  getCategoryForMuscleGroup,
  type CategoryKey,
  type MuscleGroup,
} from "@/lib/muscles";
import {
  createExerciseSchema,
  exerciseNameSchema,
  firstIssue,
} from "@/lib/validation";

export type PickerView =
  | { type: "root" }
  | { type: "category"; category: CategoryKey }
  | { type: "group"; category: CategoryKey; group: MuscleGroup };

const NETWORK_ERROR = "Could not reach the server. Check your connection and try again.";

function pickerHref(category?: CategoryKey, group?: MuscleGroup): string {
  if (!category) return "/exercises";
  const params = new URLSearchParams({ category });
  if (group) params.set("group", group);
  return `/exercises?${params.toString()}`;
}

function sortByName(exercises: ExerciseRecord[]): ExerciseRecord[] {
  return [...exercises].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
  );
}

function countLabel(count: number): string {
  return `${count} ${count === 1 ? "exercise" : "exercises"}`;
}

export function ExercisePicker({
  initialExercises,
  view,
}: {
  initialExercises: ExerciseRecord[];
  view: PickerView;
}) {
  // The page remounts this component per view (key), so the initial server
  // list is all we need; every action updates it locally from its own result.
  const [exercises, setExercises] = useState(initialExercises);

  const active = sortByName(exercises.filter((exercise) => !exercise.archived));
  const archived = sortByName(exercises.filter((exercise) => exercise.archived));

  return (
    <div className="mt-6">
      {view.type === "root" ? (
        <RootView exercises={exercises} archived={archived} />
      ) : view.type === "category" ? (
        <CategoryView category={view.category} exercises={exercises} />
      ) : (
        <GroupView
          category={view.category}
          group={view.group}
          active={active}
          archived={archived}
          setExercises={setExercises}
        />
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Root: category cards + all removed exercises                               */
/* -------------------------------------------------------------------------- */

function RootView({
  exercises,
  archived,
}: {
  exercises: ExerciseRecord[];
  archived: ExerciseRecord[];
}) {
  return (
    <>
      <h2 className="text-sm text-muted">Choose a category</h2>
      <ul className="mt-3 space-y-3">
        {CATEGORIES.map((category) => {
          const count = exercises.filter(
            (exercise) =>
              !exercise.archived &&
              getCategoryForMuscleGroup(exercise.muscle_group).key === category.key,
          ).length;

          return (
            <li key={category.key}>
              <Link
                href={pickerHref(category.key)}
                className={`${cardClass} flex min-h-20 items-center justify-between gap-4 px-4 py-4 transition-colors hover:border-muted`}
              >
                <span className="min-w-0">
                  <span className="block text-lg font-medium text-ink">
                    {category.label}
                  </span>
                  <span className="mt-1 block text-sm leading-relaxed text-muted">
                    {category.muscleGroups.join(" · ")}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1 text-sm text-muted">
                  <span>{countLabel(count)}</span>
                  <span aria-hidden="true">→</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <RemovedExercises exercises={archived} />
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Category: muscle-group cards                                               */
/* -------------------------------------------------------------------------- */

function CategoryView({
  category,
  exercises,
}: {
  category: CategoryKey;
  exercises: ExerciseRecord[];
}) {
  const current = getCategoryByKey(category);

  return (
    <>
      <Link
        href={pickerHref()}
        className={`${mutedLinkClass} inline-flex min-h-11 items-center text-sm`}
      >
        ← All categories
      </Link>
      <h2 className="mt-1 text-2xl font-medium tracking-tight">
        {current.label}
      </h2>
      <p className="mt-1 text-sm text-muted">Choose a muscle group.</p>

      <ul className="mt-5 space-y-3">
        {current.muscleGroups.map((group) => {
          const count = exercises.filter(
            (exercise) => !exercise.archived && exercise.muscle_group === group,
          ).length;

          return (
            <li key={group}>
              <Link
                href={pickerHref(category, group)}
                className={`${cardClass} flex min-h-16 items-center justify-between gap-4 px-4 py-3 transition-colors hover:border-muted`}
              >
                <span className="min-w-0 break-words text-lg font-medium text-ink">
                  {group}
                </span>
                <span className="flex shrink-0 items-center gap-3 text-sm text-muted">
                  <span>{countLabel(count)}</span>
                  <span aria-hidden="true">→</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Group: add form, active exercises (rename/remove), removed exercises       */
/* -------------------------------------------------------------------------- */

function GroupView({
  category,
  group,
  active,
  archived,
  setExercises,
}: {
  category: CategoryKey;
  group: MuscleGroup;
  active: ExerciseRecord[];
  archived: ExerciseRecord[];
  setExercises: (updater: (previous: ExerciseRecord[]) => ExerciseRecord[]) => void;
}) {
  const current = getCategoryByKey(category);
  // Exercises live under exactly one muscle group: only show this group's
  // exercises here, even though add/rename/remove update the full list.
  const groupActive = active.filter(
    (exercise) => exercise.muscle_group === group,
  );
  const groupArchived = archived.filter(
    (exercise) => exercise.muscle_group === group,
  );

  const [newName, setNewName] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);

  const [removingId, setRemovingId] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = createExerciseSchema.safeParse({
      muscleGroup: group,
      name: newName,
    });
    if (!parsed.success) {
      setAddError(firstIssue(parsed.error));
      return;
    }

    setAdding(true);
    setAddError(null);
    try {
      const result = await createExerciseAction(parsed.data);
      if (!result.ok) {
        setAddError(result.error);
        return;
      }
      setExercises((previous) => [...previous, result.exercise]);
      setNewName("");
    } catch {
      setAddError(NETWORK_ERROR);
    } finally {
      setAdding(false);
    }
  }

  function startRename(exercise: ExerciseRecord) {
    setEditingId(exercise.id);
    setEditName(exercise.name);
    setEditError(null);
    setRemovingId(null);
    setRemoveError(null);
  }

  function cancelRename() {
    setEditingId(null);
    setEditError(null);
  }

  async function handleRename(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const parsed = exerciseNameSchema.safeParse(editName);
    if (!parsed.success) {
      setEditError(firstIssue(parsed.error));
      return;
    }

    setRenaming(true);
    setEditError(null);
    try {
      const result = await renameExerciseAction({ id, name: parsed.data });
      if (!result.ok) {
        setEditError(result.error);
        return;
      }
      setExercises((previous) =>
        previous.map((exercise) =>
          exercise.id === id ? result.exercise : exercise,
        ),
      );
      setEditingId(null);
    } catch {
      setEditError(NETWORK_ERROR);
    } finally {
      setRenaming(false);
    }
  }

  function startRemove(id: string) {
    setRemovingId(id);
    setRemoveError(null);
    setEditingId(null);
  }

  function cancelRemove() {
    setRemovingId(null);
    setRemoveError(null);
  }

  async function handleRemove(id: string) {
    setRemoving(true);
    setRemoveError(null);
    try {
      const result = await archiveExerciseAction({ id });
      if (!result.ok) {
        setRemoveError(result.error);
        return;
      }
      setExercises((previous) =>
        previous.map((exercise) =>
          exercise.id === id ? result.exercise : exercise,
        ),
      );
      setRemovingId(null);
    } catch {
      setRemoveError(NETWORK_ERROR);
    } finally {
      setRemoving(false);
    }
  }

  return (
    <>
      <Link
        href={pickerHref(category)}
        className={`${mutedLinkClass} inline-flex min-h-11 items-center text-sm`}
      >
        ← {current.label}
      </Link>
      <h2 className="mt-1 text-2xl font-medium tracking-tight">{group}</h2>
      <p className="mt-1 text-sm text-muted">{current.label}</p>

      <form onSubmit={handleAdd} noValidate className={`${cardClass} mt-5 p-4`}>
        <label htmlFor="add-exercise-name" className={labelClass}>
          Add exercise to {group}
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="add-exercise-name"
            name="exerciseName"
            value={newName}
            onChange={(event) => {
              setNewName(event.target.value);
              if (addError) setAddError(null);
            }}
            maxLength={60}
            autoComplete="off"
            enterKeyHint="done"
            placeholder="Exercise name"
            className={inputClass}
          />
          <button
            type="submit"
            disabled={adding}
            className={`${primaryButtonClass} sm:w-auto sm:shrink-0`}
          >
            {adding ? "Adding…" : "Add exercise"}
          </button>
        </div>
        {addError ? (
          <p role="alert" className={`${alertClass} mt-3`}>
            {addError}
          </p>
        ) : null}
      </form>

      <section className="mt-8">
        <h3 className="text-sm text-muted">
          Exercises{groupActive.length > 0 ? ` (${groupActive.length})` : ""}
        </h3>
        {groupActive.length === 0 ? (
          <p className={`${cardClass} mt-3 px-4 py-5 text-sm leading-relaxed text-muted`}>
            No exercises in {group} yet. Add your first one above.
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {groupActive.map((exercise) => (
              <li key={exercise.id} className={`${cardClass} px-4 py-3`}>
                {editingId === exercise.id ? (
                  <form
                    onSubmit={(event) => handleRename(event, exercise.id)}
                    noValidate
                    className="space-y-3"
                  >
                    <label
                      htmlFor={`rename-${exercise.id}`}
                      className="sr-only"
                    >
                      Exercise name
                    </label>
                    <input
                      id={`rename-${exercise.id}`}
                      value={editName}
                      onChange={(event) => {
                        setEditName(event.target.value);
                        if (editError) setEditError(null);
                      }}
                      maxLength={60}
                      autoComplete="off"
                      autoFocus
                      className={inputClass}
                    />
                    {editError ? (
                      <p role="alert" className={alertClass}>
                        {editError}
                      </p>
                    ) : null}
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        disabled={renaming}
                        className={smallPrimaryButtonClass}
                      >
                        {renaming ? "Saving…" : "Save name"}
                      </button>
                      <button
                        type="button"
                        onClick={cancelRename}
                        disabled={renaming}
                        className={smallButtonClass}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : removingId === exercise.id ? (
                  <div className="space-y-3">
                    <p className="break-words text-base text-ink">
                      Remove “{exercise.name}”?
                    </p>
                    <p className="text-sm leading-relaxed text-muted">
                      It will stop appearing in {group} and can’t log new sets.
                      Its history is kept and stays available under Removed
                      exercises.
                    </p>
                    {removeError ? (
                      <p role="alert" className={alertClass}>
                        {removeError}
                      </p>
                    ) : null}
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleRemove(exercise.id)}
                        disabled={removing}
                        className={smallPrimaryButtonClass}
                      >
                        {removing ? "Removing…" : "Remove"}
                      </button>
                      <button
                        type="button"
                        onClick={cancelRemove}
                        disabled={removing}
                        className={smallButtonClass}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <Link
                      href={`/exercises/${exercise.id}`}
                      className="flex min-h-12 items-center justify-between gap-3 rounded-lg text-base font-medium text-ink"
                    >
                      <span className="min-w-0 break-words">{exercise.name}</span>
                      <span aria-hidden="true" className="shrink-0 text-muted">
                        →
                      </span>
                    </Link>
                    <div className="mt-1 flex gap-2">
                      <button
                        type="button"
                        onClick={() => startRename(exercise)}
                        className={smallButtonClass}
                      >
                        Rename
                      </button>
                      <button
                        type="button"
                        onClick={() => startRemove(exercise.id)}
                        className={smallButtonClass}
                      >
                        Remove
                      </button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <RemovedExercises exercises={groupArchived} />
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Removed exercises (archived): links straight to preserved history          */
/* -------------------------------------------------------------------------- */

function RemovedExercises({ exercises }: { exercises: ExerciseRecord[] }) {
  if (exercises.length === 0) return null;

  return (
    <section className="mt-9">
      <h2 className="text-sm text-muted">
        Removed exercises ({exercises.length})
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-muted">
        Removed exercises can’t log new sets. Their history is kept.
      </p>
      <ul className="mt-3 space-y-2">
        {exercises.map((exercise) => (
          <li key={exercise.id}>
            <Link
              href={`/exercises/${exercise.id}/history`}
              className={`${cardClass} flex min-h-14 flex-col justify-center gap-1 px-4 py-3 transition-colors hover:border-muted`}
            >
              <span className="break-words text-base text-ink">
                {exercise.name}
              </span>
              <span className="text-sm text-muted">
                {exercise.muscle_group} · View history →
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
