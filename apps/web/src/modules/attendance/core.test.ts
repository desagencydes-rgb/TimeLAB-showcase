import { describe, expect, it } from 'vitest';
import { dayOf, editable, stage, unjustifiedHours, type AttendanceRules } from './core';

const rules: AttendanceRules = {
  missedSessionMinutes: 105,
  lateBecomesAbsentMinutes: 15,
  thresholdsHours: [8, 10, 14, 16, 20],
  editWindowHours: 48,
};

describe('attendance rules (D3-M2-06)', () => {
  it('ATT-01 weekdays come from the calendar date', () => {
    expect(dayOf('2026-12-11')).toBe('FRI');
    expect(dayOf('2026-12-12')).toBe('SAT');
    expect(dayOf('2026-12-14')).toBe('MON');
  });

  it('ATT-02 marks can be changed from the session day for 48 h, never ahead', () => {
    expect(editable('2026-12-11', '2026-12-11', rules)).toBe(true);
    expect(editable('2026-12-09', '2026-12-11', rules)).toBe(true);
    expect(editable('2026-12-08', '2026-12-11', rules)).toBe(false);
    expect(editable('2026-12-12', '2026-12-11', rules)).toBe(false);
    expect(editable('not-a-date', '2026-12-11', rules)).toBe(false);
  });

  it('ATT-03 absent, and late beyond 15 min, count 1 h 45 each', () => {
    const marks = [
      { status: 'A' as const, minutesLate: 0 },
      { status: 'L' as const, minutesLate: 15 },
      { status: 'L' as const, minutesLate: 16 },
      { status: 'P' as const, minutesLate: 0 },
    ];
    expect(unjustifiedHours(marks, rules)).toBe(3.5);
  });

  it('ATT-04 thresholds reached, boundaries included', () => {
    expect(stage(7.99, rules.thresholdsHours)).toBe(0);
    expect(stage(8, rules.thresholdsHours)).toBe(1);
    expect(stage(15.75, rules.thresholdsHours)).toBe(3);
    expect(stage(21, rules.thresholdsHours)).toBe(5);
  });
});
