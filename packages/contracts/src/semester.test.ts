import { describe, expect, it } from 'vitest';
import { SemesterInput, semesterIndexesOf } from './structure';

describe('semester halves', () => {
  it('SEM-02 autumn teaches the odd module semesters, spring the even ones', () => {
    expect(semesterIndexesOf('AUTUMN')).toEqual([1, 3, 5, 7, 9]);
    expect(semesterIndexesOf('SPRING')).toEqual([2, 4, 6, 8, 10]);
  });
  it('SEM-03 a semester must say which half of the year it is', () => {
    const base = {
      code: 'AUT-2026',
      name: 'Automne',
      start: '2026-10-05',
      end: '2027-01-29',
      weeks: 14,
    };
    expect(SemesterInput.safeParse(base).success).toBe(false);
    expect(SemesterInput.safeParse({ ...base, half: 'AUTUMN' }).success).toBe(true);
    expect(SemesterInput.safeParse({ ...base, half: 'WINTER' }).success).toBe(false);
  });
});
