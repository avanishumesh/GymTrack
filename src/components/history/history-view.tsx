"use client";

import Link from "next/link";
import {
  useMemo,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";

import {
  alertClass,
  cardClass,
  compactInputClass,
  mutedLinkClass,
  outlineButtonClass,
  smallButtonClass,
  smallPrimaryButtonClass,
  textLinkClass,
} from "@/components/ui";
import { deleteSetAction, updateSetAction } from "@/lib/actions/sets";
import type { ExerciseRecord, SetRecord } from "@/lib/action-types";
import {
  formatDayHeading,
  getBrowserTimeZone,
  getLocalDayKey,
  groupSetsByLocalDay,
} from "@/lib/history";
import { getCategoryForMuscleGroup } from "@/lib/muscles";
import {
  formatVolume,
  formatWeightValue,
  parseRepsInput,
  parseWeightInput,
} from "@/lib/numbers";

const NETWORK_ERROR =
  "Could not reach the server. Check your connection and try again.";

const subscribe = () => () => {};
const getClientMounted = () => true;
const getServerMounted = () => false;

/**
 * History for one exercise. Sets arrive oldest-first; they are grouped into
 * local calendar days in the browser's timezone, newest day first. Set numbers
 * and per-day volume are derived on every render, so edit/delete update them
 * immediately. The server re-validates and re-checks ownership for every change.
 */
export function HistoryView({
  exercise,
  initialSets,
}: {
  exercise: ExerciseRecord;
  initialSets: SetRecord[];
}) {
  const mounted = useSyncExternalStore(
    subscribe,
    getClientMounted,
    getServerMounted,
  );
  const timeZone = useMemo(() => getBrowserTimeZone(), []);

  const [sets, setSets] = useState<SetRecord[]>(initialSets);
  const groups = useMemo(
    () => (mounted ? groupSetsByLocalDay(sets, timeZone) : null),
    [mounted, sets, timeZone],
  );
  const todayKey = mounted ? getLocalDayKey(new Date(), timeZone) : null;

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editWeight, setEditWeight] = useState("");
  const [editReps, setEditReps] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const [editPending, setEditPending] = useState(false);

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deletePending, setDeletePending] = useState(false);

  function startEdit(set: { id: string; weight: number; reps: number }) {
    setEditingId(set.id);
    setEditWeight(formatWeightValue(set.weight));
    setEditReps(String(set.reps));
    setEditError(null);
    setDeletingId(null);
    setDeleteError(null);
  }

  function cancelEdit() {
    if (editPending) return;
    setEditingId(null);
    setEditError(null);
  }

  async function handleUpdate(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    if (editPending) return;
    setEditError(null);

    if (editWeight.trim() === "") {
      setEditError("Enter weight.");
      return;
    }
    const weight = parseWeightInput(editWeight);
    if (weight === null) {
      setEditError(
        "Weight must be between 0 and 99999.99 kg, with at most 2 decimals.",
      );
      return;
    }
    if (editReps.trim() === "") {
      setEditError("Enter reps.");
      return;
    }
    const reps = parseRepsInput(editReps);
    if (reps === null) {
      setEditError("Reps must be a whole number from 1 to 100000.");
      return;
    }

    setEditPending(true);
    try {
      const result = await updateSetAction({ id, weight, reps });
      if (!result.ok) {
        setEditError(result.error);
        return;
      }
      setSets((previous) =>
        previous.map((set) => (set.id === id ? result.set : set)),
      );
      setEditingId(null);
    } catch {
      setEditError(NETWORK_ERROR);
    } finally {
      setEditPending(false);
    }
  }

  function startDelete(id: string) {
    setDeletingId(id);
    setDeleteError(null);
    setEditingId(null);
    setEditError(null);
  }

  function cancelDelete() {
    if (deletePending) return;
    setDeletingId(null);
    setDeleteError(null);
  }

  async function handleDelete(id: string) {
    if (deletePending) return;
    setDeleteError(null);
    setDeletePending(true);
    try {
      const result = await deleteSetAction({ id });
      if (!result.ok) {
        setDeleteError(result.error);
        return;
      }
      setSets((previous) => previous.filter((set) => set.id !== id));
      setDeletingId(null);
    } catch {
      setDeleteError(NETWORK_ERROR);
    } finally {
      setDeletePending(false);
    }
  }

  const category = getCategoryForMuscleGroup(exercise.muscle_group);
  const backHref = `/exercises?category=${category.key}&group=${encodeURIComponent(exercise.muscle_group)}`;

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <Link
          href={backHref}
          className={`${mutedLinkClass} inline-flex min-h-11 items-center text-sm`}
        >
          ← {exercise.muscle_group}
        </Link>
        {exercise.archived ? null : (
          <Link
            href={`/exercises/${exercise.id}`}
            className={`${textLinkClass} inline-flex min-h-11 items-center text-sm`}
          >
            Log sets →
          </Link>
        )}
      </div>

      <h1 className="mt-1 break-words text-3xl font-medium tracking-tight sm:text-4xl">
        {exercise.name}
      </h1>
      <p className="mt-2 text-sm text-muted">
        GymTrack · {exercise.muscle_group} · History
      </p>

      {exercise.archived ? (
        <p className={`${alertClass} mt-4`}>
          This exercise has been removed. Its history is kept here and it
          can’t log new sets.
        </p>
      ) : null}

      {groups === null ? (
        <p
          className={`${cardClass} mt-6 px-4 py-6 text-sm text-muted`}
          aria-busy="true"
        >
          Loading history…
        </p>
      ) : groups.length === 0 ? (
        <div className={`${cardClass} mt-6 px-4 py-6`}>
          <p className="text-base text-ink">No sets logged yet.</p>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            {exercise.archived
              ? "Nothing was logged for this exercise before it was removed."
              : "Log your first set and this is where your history will appear."}
          </p>
          {exercise.archived ? null : (
            <Link
              href={`/exercises/${exercise.id}`}
              className={`${outlineButtonClass} mt-4`}
            >
              Log sets
            </Link>
          )}
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {groups.map((group) => {
            const heading = formatDayHeading(
              group.dayKey,
              todayKey ?? group.dayKey,
            );

            return (
              <section
                key={group.dayKey}
                className={cardClass}
                aria-label={heading}
              >
                <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-line px-4 py-3">
                  <h2 className="text-base font-medium text-ink">{heading}</h2>
                  <p className="text-sm text-muted">
                    Volume {formatVolume(group.totalVolume)} kg
                  </p>
                </header>

                <ol className="divide-y divide-line px-4">
                  {group.sets.map((set) => (
                    <li key={set.id} className="py-3">
                      {editingId === set.id ? (
                        <form
                          onSubmit={(event) => handleUpdate(event, set.id)}
                          noValidate
                        >
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label
                                htmlFor={`edit-weight-${set.id}`}
                                className="mb-1 block text-xs text-muted"
                              >
                                Weight (kg)
                              </label>
                              <input
                                id={`edit-weight-${set.id}`}
                                type="text"
                                inputMode="decimal"
                                autoComplete="off"
                                autoCorrect="off"
                                spellCheck={false}
                                maxLength={9}
                                disabled={editPending}
                                value={editWeight}
                                onChange={(event) => {
                                  setEditWeight(event.target.value);
                                  if (editError) setEditError(null);
                                }}
                                className={compactInputClass}
                              />
                            </div>
                            <div>
                              <label
                                htmlFor={`edit-reps-${set.id}`}
                                className="mb-1 block text-xs text-muted"
                              >
                                Reps
                              </label>
                              <input
                                id={`edit-reps-${set.id}`}
                                type="text"
                                inputMode="numeric"
                                pattern="[0-9]*"
                                autoComplete="off"
                                autoCorrect="off"
                                spellCheck={false}
                                maxLength={6}
                                disabled={editPending}
                                value={editReps}
                                onChange={(event) => {
                                  setEditReps(event.target.value);
                                  if (editError) setEditError(null);
                                }}
                                className={compactInputClass}
                              />
                            </div>
                          </div>
                          {editError ? (
                            <p role="alert" className={`${alertClass} mt-2`}>
                              {editError}
                            </p>
                          ) : null}
                          <div className="mt-2 flex gap-2">
                            <button
                              type="submit"
                              disabled={editPending}
                              className={smallPrimaryButtonClass}
                            >
                              {editPending ? "Saving…" : "Save"}
                            </button>
                            <button
                              type="button"
                              onClick={cancelEdit}
                              disabled={editPending}
                              className={smallButtonClass}
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      ) : deletingId === set.id ? (
                        <div>
                          <p className="text-base text-ink">
                            Delete set {set.setNumber}?
                          </p>
                          <p className="mt-1 text-sm leading-relaxed text-muted">
                            {formatWeightValue(set.weight)} kg × {set.reps} will
                            be removed permanently. Later sets renumber
                            automatically.
                          </p>
                          {deleteError ? (
                            <p role="alert" className={`${alertClass} mt-2`}>
                              {deleteError}
                            </p>
                          ) : null}
                          <div className="mt-2 flex gap-2">
                            <button
                              type="button"
                              onClick={() => handleDelete(set.id)}
                              disabled={deletePending}
                              className={smallPrimaryButtonClass}
                            >
                              {deletePending ? "Deleting…" : "Delete set"}
                            </button>
                            <button
                              type="button"
                              onClick={cancelDelete}
                              disabled={deletePending}
                              className={smallButtonClass}
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                          <div className="flex min-w-0 flex-1 basis-32 items-baseline gap-2">
                            <span className="shrink-0 text-sm text-muted">
                              #{set.setNumber}
                            </span>
                            <span className="min-w-0 break-words text-base text-ink">
                              {formatWeightValue(set.weight)} kg × {set.reps}
                            </span>
                          </div>
                          <div className="flex shrink-0 gap-2">
                            <button
                              type="button"
                              onClick={() => startEdit(set)}
                              className={smallButtonClass}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => startDelete(set.id)}
                              className={smallButtonClass}
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  ))}
                </ol>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
