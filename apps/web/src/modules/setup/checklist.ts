// First-run setup checklist (the welcome prompt). Owner: M1.
// Computed from the database each time, never stored: a step is done when the data exists, so
// an import, a teammate or the wizard itself all tick it the same way.
export type SetupCounts = {
  activeSemester: number;
  semesters: number;
  professorTypes: number;
  classesWithGroups: number;
  rooms: number;
  professors: number;
  assignments: number;
  coordinators: number;
  publishedVersions: number;
};

export type SetupStep = {
  key:
    | 'semester'
    | 'professorTypes'
    | 'classes'
    | 'rooms'
    | 'professors'
    | 'teaching'
    | 'coordinators'
    | 'publish';
  href: string;
  done: boolean;
  /** Why the step looks the way it does, when the title alone would mislead. */
  note?: 'noneActive' | 'provided';
};

export function setupSteps(c: SetupCounts): SetupStep[] {
  return [
    {
      key: 'semester',
      href: '/structure/semesters',
      done: c.activeSemester > 0,
      // Semesters exist but none is active: the step is open for that reason only.
      ...(c.activeSemester === 0 && c.semesters > 0 ? { note: 'noneActive' as const } : {}),
    },
    {
      key: 'professorTypes',
      href: '/structure/professors',
      done: c.professorTypes > 0,
      // The installation provides the four statutory types: ticked from the start, to check.
      ...(c.professorTypes > 0 ? { note: 'provided' as const } : {}),
    },
    { key: 'classes', href: '/structure', done: c.classesWithGroups > 0 },
    { key: 'rooms', href: '/structure/rooms', done: c.rooms > 0 },
    { key: 'professors', href: '/structure/professors', done: c.professors > 0 },
    { key: 'teaching', href: '/structure/teaching', done: c.assignments > 0 },
    { key: 'coordinators', href: '/admin/accounts', done: c.coordinators > 0 },
    { key: 'publish', href: '/builder', done: c.publishedVersions > 0 },
  ];
}

/** The step to do next: the first one not done, or null when the school is set up. */
export const nextStep = (steps: SetupStep[]) => steps.find((s) => !s.done) ?? null;
