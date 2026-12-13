// Small snapshots for tests and for building screens before the real engine exists.
import type { Snapshot, Violation } from '@timelab/contracts';

export const emptySnapshot: Snapshot = {
  classId: 'class-1',
  semesterWeeks: 14,
  sessions: [],
  otherSessions: [],
  professors: [{ id: 'prof-1', name: 'Pr. Demo', dailyLimitMinutes: 240 }],
  groups: [{ id: 'g-class', code: 'CI1', kind: 'CLASS', parentGroupId: null, size: 60 }],
  rooms: [{ id: 'room-1', name: 'Amphi A', kind: 'AMPHI', capacity: 120 }],
  modules: [{ id: 'mod-1', name: 'Analyse' }],
  elements: [{ id: 'el-1', name: 'Analyse' }],
  budgets: [{ elementId: 'el-1', moduleId: 'mod-1', type: 'CM', hours: 21 }],
  availability: [],
  slots: [
    { id: 's1', day: 'MON', start: '08:30', end: '10:15', minutes: 105 },
    { id: 's2', day: 'MON', start: '10:30', end: '12:15', minutes: 105 },
  ],
  settings: { remoteCapPercent: 30, remoteWarnMarginPoints: 2 },
};

/** Violations a screen can display while the engine is still a stub (M3 live check, D3-M3-01). */
export const sampleViolations: Violation[] = [
  {
    rule: 'H1',
    severity: 'error',
    sessionIds: ['sess-1', 'sess-2', 'sess-3'],
    messageKey: 'H1.overLimit',
    params: { professor: 'Pr. Demo', day: 'TUE', minutes: 315, limit: 240 },
  },
  {
    rule: 'H5',
    severity: 'warning',
    sessionIds: ['sess-4'],
    messageKey: 'H5.nearCap',
    params: { module: 'Analyse', percent: 29, cap: 30 },
  },
];
