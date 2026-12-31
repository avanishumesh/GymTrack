import type { SetRecord } from "@/lib/action-types";
import { roundToTwoDecimals } from "@/lib/numbers";

/**
 * Local-day helpers shared by the logger, the history view and the Excel
 * export. Everything here is pure and timezone-explicit: a "day" is a calendar
 * day in the given IANA timezone, and set numbers / volumes are derived from
 * the raw sets on every read (never stored).
 */

export type SessionSet = {
  id: string;
  /** 1..n within this exercise and local day, ordered by logged_at then id. */
  setNumber: number;
  weight: number;
  reps: number;
  /** ISO timestamp as stored in the database (UTC instant). */
  loggedAt: string;
  volume: number;
};

export type SessionGroup = {
  /** Local calendar day, "YYYY-MM-DD". */
  dayKey: string;
  /** Chronological (ascending) order, numbered 1..n. */
  sets: SessionSet[];
  totalVolume: number;
};

export type LastSession = {
  dayKey: string;
  sets: SessionSet[];
  totalVolume: number;
  /** The most recent set of the newest local day; use its weight to prefill. */
  lastSet: SessionSet;
};

const dateTimeFormatters = new Map<string, Intl.DateTimeFormat>();
const longDateFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});

function getDateTimeFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = dateTimeFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    dateTimeFormatters.set(timeZone, formatter);
  }
  return formatter;
}

/** True when Intl accepts the value as an IANA timezone name (e.g. "Europe/London"). */
export function isValidTimeZone(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0 || value.length > 100) {
    return false;
  }
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** Browser IANA timezone, or "UTC" when it cannot be read. */
export function getBrowserTimeZone(): string {
  try {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (timeZone) return timeZone;
  } catch {
    // Fall through to UTC.
  }
  return "UTC";
}

/** Local calendar day and 24h "HH:mm" time of an instant in a timezone. */
export function getLocalDateTime(
  instant: Date | string,
  timeZone: string,
): { dayKey: string; time: string } {
  const date = typeof instant === "string" ? new Date(instant) : instant;
  const parts = getDateTimeFormatter(timeZone).formatToParts(date);

  let year = "";
  let month = "";
  let day = "";
  let hour = "";
  let minute = "";
  for (const part of parts) {
    if (part.type === "year") year = part.value;
    else if (part.type === "month") month = part.value;
    else if (part.type === "day") day = part.value;
    else if (part.type === "hour") hour = part.value;
    else if (part.type === "minute") minute = part.value;
  }

  return { dayKey: `${year}-${month}-${day}`, time: `${hour}:${minute}` };
}

export function getLocalDayKey(instant: Date | string, timeZone: string): string {
  return getLocalDateTime(instant, timeZone).dayKey;
}

export function getLocalTime(instant: Date | string, timeZone: string): string {
  return getLocalDateTime(instant, timeZone).time;
}

const TIMESTAMP_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?(Z|[+-]\d{2}:?\d{2})$/;

/**
 * Microseconds since the Unix epoch for a Postgres timestamptz string such as
 * "2026-12-31T09:36:05.992768+00:00". JavaScript Dates only keep milliseconds,
 * which would make sets saved in the same millisecond look simultaneous and
 * let the id tie-break scramble their order; this keeps Postgres's full
 * microsecond precision. Falls back to Date.parse for any unexpected format.
 */
export function timestampToMicros(timestamp: string): number {
  const match = TIMESTAMP_PATTERN.exec(timestamp);
  if (!match) return Date.parse(timestamp) * 1000;

  const [, year, month, day, hour, minute, second, fraction = "", zone] = match;
  const wholeMillis = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    Number(second),
  );

  let offsetMinutes = 0;
  if (zone !== "Z") {
    const sign = zone.startsWith("-") ? -1 : 1;
    const digits = zone.slice(1).replace(":", "");
    offsetMinutes =
      sign * (Number(digits.slice(0, 2)) * 60 + Number(digits.slice(2, 4)));
  }

  const micros = Number(`${fraction}000000`.slice(0, 6));
  return (wholeMillis - offsetMinutes * 60_000) * 1000 + micros;
}

/** Chronological order: logged_at ascending, then id as a stable tie-break. */
export function compareSetsChronologically(
  a: Pick<SetRecord, "id" | "logged_at">,
  b: Pick<SetRecord, "id" | "logged_at">,
): number {
  const timeA = timestampToMicros(a.logged_at);
  const timeB = timestampToMicros(b.logged_at);
  if (timeA !== timeB) return timeA - timeB;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * Groups one exercise's sets by local calendar day in the given timezone.
 * Days are returned newest first; sets inside a day are chronological and
 * numbered 1..n. Volume is sum(weight × reps) for each day.
 */
export function groupSetsByLocalDay(
  sets: readonly SetRecord[],
  timeZone: string,
): SessionGroup[] {
  const sorted = [...sets].sort(compareSetsChronologically);
  const groupsByDay = new Map<string, SessionGroup>();

  for (const set of sorted) {
    const dayKey = getLocalDayKey(set.logged_at, timeZone);
    let group = groupsByDay.get(dayKey);
    if (!group) {
      group = { dayKey, sets: [], totalVolume: 0 };
      groupsByDay.set(dayKey, group);
    }

    const volume = roundToTwoDecimals(set.weight * set.reps);
    group.sets.push({
      id: set.id,
      setNumber: group.sets.length + 1,
      weight: set.weight,
      reps: set.reps,
      loggedAt: set.logged_at,
      volume,
    });
    group.totalVolume = roundToTwoDecimals(group.totalVolume + volume);
  }

  // "YYYY-MM-DD" keys sort chronologically as strings; reverse for newest first.
  return [...groupsByDay.values()].sort((a, b) =>
    a.dayKey < b.dayKey ? 1 : a.dayKey > b.dayKey ? -1 : 0,
  );
}

/** Newest local day with sets, or null when the exercise has no history. */
export function getLastSession(
  sets: readonly SetRecord[],
  timeZone: string,
): LastSession | null {
  const newest = groupSetsByLocalDay(sets, timeZone)[0];
  if (!newest || newest.sets.length === 0) return null;

  return {
    dayKey: newest.dayKey,
    sets: newest.sets,
    totalVolume: newest.totalVolume,
    lastSet: newest.sets[newest.sets.length - 1],
  };
}

function parseDayKey(dayKey: string): [number, number, number] {
  const [year, month, day] = dayKey.split("-").map(Number);
  return [year, month, day];
}

/** Shifts a "YYYY-MM-DD" key by whole calendar days. */
export function shiftDayKey(dayKey: string, deltaDays: number): string {
  const [year, month, day] = parseDayKey(dayKey);
  return new Date(Date.UTC(year, month - 1, day + deltaDays))
    .toISOString()
    .slice(0, 10);
}

/** "Today", "Yesterday", or null for any other local day. */
export function getRelativeDayLabel(
  dayKey: string,
  todayKey: string,
): string | null {
  if (dayKey === todayKey) return "Today";
  if (dayKey === shiftDayKey(todayKey, -1)) return "Yesterday";
  return null;
}

/** "Thu, 31 Dec 2026" for a "YYYY-MM-DD" key. */
export function formatDayKeyLong(dayKey: string): string {
  const [year, month, day] = parseDayKey(dayKey);
  return longDateFormatter.format(new Date(Date.UTC(year, month - 1, day, 12)));
}

/** "Today · Thu, 31 Dec 2026", "Yesterday · Wed, 30 Dec 2026" or "Tue, 29 Dec 2026". */
export function formatDayHeading(dayKey: string, todayKey: string): string {
  const relative = getRelativeDayLabel(dayKey, todayKey);
  const long = formatDayKeyLong(dayKey);
  return relative ? `${relative} · ${long}` : long;
}
