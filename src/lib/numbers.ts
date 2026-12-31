export const WEIGHT_MAX = 99999.99;
export const REPS_MAX = 100000;
export const SETS_PER_SAVE_MAX = 100;

/**
 * Parses a weight typed in the logger / inline editor.
 * Accepts digits with an optional "." or "," and up to two decimals.
 * Returns null for anything else (negative, more than 2 decimals, junk, too large).
 */
export function parseWeightInput(raw: string): number | null {
  const normalized = raw.trim().replace(",", ".");
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return null;

  const value = Number(normalized);
  if (!Number.isFinite(value) || value < 0 || value > WEIGHT_MAX) return null;

  return Math.round(value * 100) / 100;
}

/** Parses reps typed in the logger / inline editor. Positive whole number only. */
export function parseRepsInput(raw: string): number | null {
  const normalized = raw.trim();
  if (!/^\d+$/.test(normalized)) return null;

  const value = Number(normalized);
  if (!Number.isSafeInteger(value) || value < 1 || value > REPS_MAX) return null;

  return value;
}

export function roundToTwoDecimals(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** 40 -> "40", 42.5 -> "42.5", 42.05 -> "42.05". Used for input prefills and labels. */
export function formatWeightValue(value: number): string {
  return roundToTwoDecimals(value).toFixed(2).replace(/\.?0+$/, "");
}

const volumeFormatter = new Intl.NumberFormat("en-GB", {
  maximumFractionDigits: 2,
});

/** 2340 -> "2,340", 1234.5 -> "1,234.5". */
export function formatVolume(value: number): string {
  return volumeFormatter.format(roundToTwoDecimals(value));
}

export function formatSetSummary(weight: number, reps: number): string {
  return `${formatWeightValue(weight)} kg × ${reps} ${reps === 1 ? "rep" : "reps"}`;
}
