import { describe, expect, it } from 'vitest';
import { nextStep, setupSteps, type SetupCounts } from './checklist';

const empty: SetupCounts = {
  activeSemester: 0,
  semesters: 0,
  professorTypes: 4,
  classesWithGroups: 0,
  rooms: 0,
  professors: 0,
  assignments: 0,
  coordinators: 0,
  publishedVersions: 0,
};

describe('setup checklist', () => {
  it('SETUP-01 a fresh install (base seed only) starts at the semester', () => {
    const steps = setupSteps(empty);
    expect(steps.filter((s) => s.done).map((s) => s.key)).toEqual(['professorTypes']);
    expect(nextStep(steps)?.key).toBe('semester');
    expect(steps.find((s) => s.key === 'professorTypes')?.note).toBe('provided');
    expect(steps.find((s) => s.key === 'semester')?.note).toBeUndefined();
  });
  it('SETUP-03 semesters without an active one keep the step open and say why', () => {
    const steps = setupSteps({ ...empty, semesters: 2 });
    const semester = steps.find((s) => s.key === 'semester');
    expect(semester).toMatchObject({ done: false, note: 'noneActive' });
    expect(setupSteps({ ...empty, semesters: 2, activeSemester: 1 })[0]).toMatchObject({
      done: true,
    });
  });
  it('SETUP-02 steps tick from data, in any order, and end with nothing to do', () => {
    const half = setupSteps({ ...empty, rooms: 3, publishedVersions: 1 });
    expect(nextStep(half)?.key).toBe('semester');
    expect(half.find((s) => s.key === 'publish')?.done).toBe(true);
    const all = setupSteps({
      activeSemester: 1,
      semesters: 2,
      professorTypes: 4,
      classesWithGroups: 2,
      rooms: 3,
      professors: 5,
      assignments: 9,
      coordinators: 1,
      publishedVersions: 1,
    });
    expect(all.every((s) => s.done)).toBe(true);
    expect(nextStep(all)).toBeNull();
  });
});
