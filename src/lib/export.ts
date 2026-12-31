import ExcelJS from "exceljs";

import type { ExerciseRecord, SetRecord } from "@/lib/action-types";
import { compareSetsChronologically, getLocalDateTime } from "@/lib/history";
import { getCategoryLabel } from "@/lib/muscles";

/**
 * Excel export helpers. One worksheet, one row per set. Only text and numbers
 * are written (never formula objects); every text cell additionally goes
 * through the formula guard below so spreadsheet apps never evaluate it.
 */

export type ExportRow = {
  /** Local calendar day, "YYYY-MM-DD". */
  date: string;
  /** Local 24h time, "HH:mm". */
  time: string;
  category: string;
  muscleGroup: string;
  exercise: string;
  /** Derived 1..n within this exercise and local day. */
  setNumber: number;
  weight: number;
  reps: number;
};

const FORMULA_TRIGGERS = new Set(["=", "+", "-", "@", "\t", "\r"]);
// Control characters that are not allowed in XML 1.0 (tab, LF and CR are).
const INVALID_XML_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/**
 * Formula-safe text for spreadsheet cells: prefixes an apostrophe when the
 * value starts with =, +, -, @, tab or carriage return, also when it does so
 * after leading whitespace. XML-invalid control characters are dropped.
 */
export function sanitizeSpreadsheetText(value: string): string {
  const cleaned = value.replace(INVALID_XML_CHARS, "");
  if (cleaned.length === 0) return cleaned;

  const firstNonWhitespace = cleaned.trimStart().charAt(0);
  const startsWithTrigger =
    FORMULA_TRIGGERS.has(cleaned[0]) ||
    (firstNonWhitespace !== "" && FORMULA_TRIGGERS.has(firstNonWhitespace));

  return startsWithTrigger ? `'${cleaned}` : cleaned;
}

/**
 * Flattens the user's sets into export rows in chronological order. Set numbers
 * are derived per exercise and local day (same rule as the history view), and
 * date/time are the local date/time in `timeZone`.
 */
export function buildExportRows(
  sets: readonly SetRecord[],
  exercisesById: ReadonlyMap<string, ExerciseRecord>,
  timeZone: string,
): ExportRow[] {
  const sorted = [...sets].sort(compareSetsChronologically);
  const counters = new Map<string, number>();
  const rows: ExportRow[] = [];

  for (const set of sorted) {
    const exercise = exercisesById.get(set.exercise_id);
    if (!exercise) {
      throw new Error("A set references an exercise missing from the export data.");
    }

    const { dayKey, time } = getLocalDateTime(set.logged_at, timeZone);
    const counterKey = `${set.exercise_id}|${dayKey}`;
    const setNumber = (counters.get(counterKey) ?? 0) + 1;
    counters.set(counterKey, setNumber);

    rows.push({
      date: dayKey,
      time,
      category: getCategoryLabel(exercise.muscle_group),
      muscleGroup: exercise.muscle_group,
      exercise: exercise.name,
      setNumber,
      weight: set.weight,
      reps: set.reps,
    });
  }

  return rows;
}

/** Builds the "Sets" workbook: header row plus one row per set. */
export function buildExportWorkbook(rows: readonly ExportRow[]): ExcelJS.Workbook {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "GymTrack";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Sets", {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  sheet.columns = [
    { header: "Date", key: "date", width: 12 },
    { header: "Time", key: "time", width: 8 },
    { header: "Category", key: "category", width: 12 },
    { header: "Muscle group", key: "muscleGroup", width: 14 },
    { header: "Exercise", key: "exercise", width: 28 },
    { header: "Set number", key: "setNumber", width: 11 },
    { header: "Weight (kg)", key: "weight", width: 12 },
    { header: "Reps", key: "reps", width: 8 },
  ];

  for (const row of rows) {
    // Text is sanitised; setNumber, weight and reps are plain JavaScript
    // numbers, so they are stored as numeric cells (never formulas).
    sheet.addRow({
      date: sanitizeSpreadsheetText(row.date),
      time: sanitizeSpreadsheetText(row.time),
      category: sanitizeSpreadsheetText(row.category),
      muscleGroup: sanitizeSpreadsheetText(row.muscleGroup),
      exercise: sanitizeSpreadsheetText(row.exercise),
      setNumber: row.setNumber,
      weight: row.weight,
      reps: row.reps,
    });
  }

  sheet.getRow(1).font = { bold: true };
  sheet.getColumn("setNumber").numFmt = "0";
  sheet.getColumn("reps").numFmt = "0";

  return workbook;
}
