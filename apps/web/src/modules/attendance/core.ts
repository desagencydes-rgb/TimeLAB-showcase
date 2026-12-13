// Attendance rules (D3-M2-06, FR-50, FR-51, règlement art. 3). Pure. Owner: M2.
// v1.0: professors mark P / A / L; students see their unjustified hours against the thresholds.
// Justifications (FR-52) and the actions at each threshold (FR-53) come in v1.1: until then
// every absence counts as unjustified.
import type { Day } from '@timelab/contracts';

export type Mark = 'P' | 'A' | 'L';
export type AttendanceRules = {
  /** Minutes counted for one missed session (one slot, 1 h 45 at ENSIASD). */
  missedSessionMinutes: number;
  /** Late by more than this counts as absent. */
  lateBecomesAbsentMinutes: number;
  thresholdsHours: number[];
  editWindowHours: number;
};

const DAYS: Day[] = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

/** "2026-12-11" → its weekday, read as a calendar date (no time zone shift). */
export function dayOf(date: string): Day {
  return DAYS[new Date(`${date}T12:00:00Z`).getUTCDay()]!;
}

export const isIsoDate = (s: unknown): s is string =>
  typeof s === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

/** A session's attendance can be marked from its day on, for the edit window (48 h by default). */
export function editable(
  date: string,
  today: string,
  rules: Pick<AttendanceRules, 'editWindowHours'>,
): boolean {
  if (!isIsoDate(date) || date > today) return false;
  const days = (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 86_400_000;
  return days * 24 <= rules.editWindowHours;
}

export const countsAsAbsent = (r: { status: Mark; minutesLate: number }, rules: AttendanceRules) =>
  r.status === 'A' || (r.status === 'L' && r.minutesLate > rules.lateBecomesAbsentMinutes);

/** Unjustified hours from a student's marks (every absence, until justifications in v1.1). */
export function unjustifiedHours(
  records: { status: Mark; minutesLate: number }[],
  rules: AttendanceRules,
) {
  const minutes =
    records.filter((r) => countsAsAbsent(r, rules)).length * rules.missedSessionMinutes;
  return Math.round((minutes / 60) * 100) / 100;
}

/** How many thresholds the hours have reached (0 = none). */
export function stage(hours: number, thresholds: number[]): number {
  return [...thresholds].sort((a, b) => a - b).filter((t) => hours >= t).length;
}
