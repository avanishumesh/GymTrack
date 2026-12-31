"use client";

import Link from "next/link";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";

import { LastSessionCard } from "@/components/sets/last-session-card";
import {
  alertClass,
  cardClass,
  compactInputClass,
  mutedLinkClass,
  outlineButtonClass,
  primaryButtonClass,
  textLinkClass,
} from "@/components/ui";
import { saveSetsAction } from "@/lib/actions/sets";
import type { ExerciseRecord, SetRecord } from "@/lib/action-types";
import { getBrowserTimeZone, getLastSession } from "@/lib/history";
import { getCategoryForMuscleGroup } from "@/lib/muscles";
import {
  formatWeightValue,
  parseRepsInput,
  parseWeightInput,
  SETS_PER_SAVE_MAX,
} from "@/lib/numbers";

const NETWORK_ERROR =
  "Could not reach the server. Your draft was kept — check your connection and try again.";

const subscribe = () => () => {};
const getClientMounted = () => true;
const getServerMounted = () => false;

const ROW_GRID =
  "grid grid-cols-[1.5rem_minmax(0,1fr)_minmax(0,1fr)_2.75rem] items-center gap-2";

type DraftRow = {
  key: number;
  weight: string;
  reps: string;
};

type Field = "weight" | "reps";

type InvalidField = {
  key: number;
  field: Field;
};

/**
 * Set logger. Rows are auto-numbered drafts; nothing is persisted until Save.
 * The draft survives a failed save so the user can retry, and "Saved" only
 * appears after the Server Action returns the rows the database stored.
 */
export function SetLogger({
  exercise,
  initialSets,
}: {
  exercise: ExerciseRecord;
  initialSets: SetRecord[];
}) {
  // Local calendar days depend on the browser timezone, which is unknown during
  // SSR/hydration. Time-dependent UI stays neutral until mounted, then switches
  // to the real data with no hydration mismatch.
  const mounted = useSyncExternalStore(
    subscribe,
    getClientMounted,
    getServerMounted,
  );
  const timeZone = useMemo(() => getBrowserTimeZone(), []);

  const [allSets, setAllSets] = useState<SetRecord[]>(initialSets);
  const lastSession = useMemo(
    () => (mounted ? getLastSession(allSets, timeZone) : undefined),
    [mounted, allSets, timeZone],
  );

  const [rows, setRows] = useState<DraftRow[]>([
    { key: 0, weight: "", reps: "" },
  ]);
  const [prefilled, setPrefilled] = useState(false);
  const nextKeyRef = useRef(1);

  // First client render after hydration: prefill row 1 from the last session.
  if (mounted && !prefilled) {
    setPrefilled(true);
    const first = rows[0];
    if (
      rows.length === 1 &&
      first.key === 0 &&
      first.weight === "" &&
      first.reps === ""
    ) {
      setRows([
        {
          key: 0,
          weight: lastSession ? formatWeightValue(lastSession.lastSet.weight) : "",
          reps: "",
        },
      ]);
    }
  }

  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invalid, setInvalid] = useState<InvalidField | null>(null);

  function newRowKey(): number {
    const key = nextKeyRef.current;
    nextKeyRef.current += 1;
    return key;
  }

  function clearStatus() {
    setSaved(false);
    setError(null);
    setInvalid(null);
  }

  function updateRow(key: number, field: Field, value: string) {
    clearStatus();
    setRows((previous) =>
      previous.map((row) =>
        row.key === key ? { ...row, [field]: value } : row,
      ),
    );
  }

  function addSet() {
    if (saving || rows.length >= SETS_PER_SAVE_MAX) return;
    clearStatus();
    const previousRow = rows[rows.length - 1];
    const previousWeight = previousRow
      ? parseWeightInput(previousRow.weight)
      : null;
    const weight =
      previousWeight !== null ? formatWeightValue(previousWeight) : "";
    setRows([...rows, { key: newRowKey(), weight, reps: "" }]);
  }

  function removeRow(key: number) {
    if (saving) return;
    clearStatus();
    if (rows.length === 1) {
      // Keep one (cleared) row so the draft always has a set numbered 1.
      setRows([{ ...rows[0], weight: "", reps: "" }]);
      return;
    }
    setRows(rows.filter((row) => row.key !== key));
  }

  async function handleSave() {
    if (saving) return;
    setSaved(false);
    setError(null);
    setInvalid(null);

    if (rows.length === 0) {
      setError("Add at least one set.");
      return;
    }
    if (rows.length > SETS_PER_SAVE_MAX) {
      setError(`You can save up to ${SETS_PER_SAVE_MAX} sets at once.`);
      return;
    }

    const payload: { weight: number; reps: number }[] = [];
    for (let index = 0; index < rows.length; index += 1) {
      const row = rows[index];
      const setNumber = index + 1;

      if (row.weight.trim() === "") {
        setInvalid({ key: row.key, field: "weight" });
        setError(`Enter weight for set ${setNumber}.`);
        return;
      }
      const weight = parseWeightInput(row.weight);
      if (weight === null) {
        setInvalid({ key: row.key, field: "weight" });
        setError(
          `Weight for set ${setNumber} must be between 0 and 99999.99 kg, with at most 2 decimals.`,
        );
        return;
      }

      if (row.reps.trim() === "") {
        setInvalid({ key: row.key, field: "reps" });
        setError(`Enter reps for set ${setNumber}.`);
        return;
      }
      const reps = parseRepsInput(row.reps);
      if (reps === null) {
        setInvalid({ key: row.key, field: "reps" });
        setError(
          `Reps for set ${setNumber} must be a whole number from 1 to 100000.`,
        );
        return;
      }

      payload.push({ weight, reps });
    }

    setSaving(true);
    try {
      const result = await saveSetsAction({
        exerciseId: exercise.id,
        sets: payload,
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      // Confirmed by the database: record the saved rows and start a fresh
      // draft at row 1, prefilled from the set that was just saved.
      setAllSets((previous) => [...previous, ...result.sets]);
      const lastSaved = result.sets[result.sets.length - 1];
      setRows([
        {
          key: newRowKey(),
          weight: lastSaved ? formatWeightValue(lastSaved.weight) : "",
          reps: "",
        },
      ]);
      setSaved(true);
    } catch {
      setError(NETWORK_ERROR);
    } finally {
      setSaving(false);
    }
  }

  const category = getCategoryForMuscleGroup(exercise.muscle_group);
  const backHref = `/exercises?category=${category.key}&group=${encodeURIComponent(exercise.muscle_group)}`;
  const atRowLimit = rows.length >= SETS_PER_SAVE_MAX;

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <Link
          href={backHref}
          className={`${mutedLinkClass} inline-flex min-h-11 items-center text-sm`}
        >
          ← {exercise.muscle_group}
        </Link>
        <Link
          href={`/exercises/${exercise.id}/history`}
          className={`${textLinkClass} inline-flex min-h-11 items-center text-sm`}
        >
          History →
        </Link>
      </div>

      <h1 className="mt-1 break-words text-3xl font-medium tracking-tight sm:text-4xl">
        {exercise.name}
      </h1>
      <p className="mt-2 text-sm text-muted">
        GymTrack · {exercise.muscle_group}
      </p>

      <LastSessionCard lastSession={lastSession} timeZone={timeZone} />

      <section className={`${cardClass} mt-4 p-3 sm:p-4`} aria-label="New sets">
        <div
          className={`${ROW_GRID} px-1 pb-2 text-xs text-muted`}
          aria-hidden="true"
        >
          <span>#</span>
          <span>Weight (kg)</span>
          <span>Reps</span>
          <span />
        </div>

        <ol className="space-y-2">
          {rows.map((row, index) => {
            const setNumber = index + 1;
            const weightInvalid =
              invalid?.key === row.key && invalid.field === "weight";
            const repsInvalid =
              invalid?.key === row.key && invalid.field === "reps";

            return (
              <li key={row.key} className={ROW_GRID}>
                <span
                  className="text-center text-sm text-muted"
                  aria-hidden="true"
                >
                  {setNumber}
                </span>
                <input
                  type="text"
                  value={row.weight}
                  onChange={(event) =>
                    updateRow(row.key, "weight", event.target.value)
                  }
                  disabled={saving}
                  aria-label={`Weight in kg for set ${setNumber}`}
                  aria-invalid={weightInvalid ? true : undefined}
                  inputMode="decimal"
                  enterKeyHint="next"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="kg"
                  maxLength={9}
                  className={`${compactInputClass} ${weightInvalid ? "border-ink" : ""}`}
                />
                <input
                  type="text"
                  value={row.reps}
                  onChange={(event) =>
                    updateRow(row.key, "reps", event.target.value)
                  }
                  disabled={saving}
                  aria-label={`Reps for set ${setNumber}`}
                  aria-invalid={repsInvalid ? true : undefined}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  enterKeyHint="done"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="reps"
                  maxLength={6}
                  className={`${compactInputClass} ${repsInvalid ? "border-ink" : ""}`}
                />
                <button
                  type="button"
                  onClick={() => removeRow(row.key)}
                  disabled={saving}
                  aria-label={
                    rows.length === 1
                      ? `Clear set ${setNumber}`
                      : `Remove set ${setNumber}`
                  }
                  className="inline-flex h-12 w-11 items-center justify-center rounded-xl border border-line text-lg leading-none text-muted transition-colors hover:bg-background hover:text-ink disabled:opacity-50"
                >
                  <span aria-hidden="true">×</span>
                </button>
              </li>
            );
          })}
        </ol>
      </section>

      <button
        type="button"
        onClick={addSet}
        disabled={saving || atRowLimit}
        className={`${outlineButtonClass} mt-3`}
      >
        + Add set
      </button>

      <button
        type="button"
        onClick={handleSave}
        disabled={saving}
        className={`${primaryButtonClass} mt-3`}
      >
        {saving ? "Saving…" : "Save"}
      </button>

      {atRowLimit ? (
        <p className="mt-3 text-sm text-muted">
          You’ve reached the limit of {SETS_PER_SAVE_MAX} sets per save. Save
          these, then add more.
        </p>
      ) : null}

      <div className="mt-3" aria-live="polite">
        {error ? (
          <p role="alert" className={alertClass}>
            {error}
          </p>
        ) : saved ? (
          <p role="status" className="text-base text-ink">
            Saved
          </p>
        ) : null}
      </div>
    </div>
  );
}
