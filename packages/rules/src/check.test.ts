// The rules test table (D0-M4-01) as Vitest cases (D1-M4-01). Each test is named after its row
// in CASES.md. Times use the Normal grid (1 h 45 slots) unless a case needs exact boundaries.
import { describe, expect, it } from 'vitest';
import type { Session, Snapshot, Violation } from '@timelab/contracts';
import en from '../../i18n/messages/en/rules.json';
import fr from '../../i18n/messages/fr/rules.json';
import { check, emptySnapshot, sampleViolations } from './index';

const NORMAL: [string, string][] = [
  ['08:30', '10:15'],
  ['10:30', '12:15'],
  ['14:30', '16:15'],
  ['16:30', '18:15'],
];
const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] as const;
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const slotsFor = (grid: [string, string][]) =>
  DAYS.flatMap((day) =>
    grid.map(([start, end], i) => ({
      id: `${day}${i + 1}`,
      day,
      start,
      end,
      minutes: toMin(end) - toMin(start),
    })),
  );

function base(over: Partial<Snapshot> = {}): Snapshot {
  return {
    classId: 'sd',
    semesterWeeks: 14,
    sessions: [],
    otherSessions: [],
    professors: [
      { id: 'p1', name: 'Pr. Amrani', dailyLimitMinutes: 240 },
      { id: 'p2', name: 'Pr. Benali', dailyLimitMinutes: 240 },
      { id: 'p3', name: 'M. El Fassi', dailyLimitMinutes: 120 },
    ],
    groups: [
      { id: 'all', code: 'CI1', kind: 'CLASS', parentGroupId: null, size: 60 },
      { id: 'td1', code: 'TD1', kind: 'TD', parentGroupId: 'all', size: 30 },
      { id: 'td2', code: 'TD2', kind: 'TD', parentGroupId: 'all', size: 30 },
      { id: 'tp1', code: 'TP1', kind: 'TP', parentGroupId: 'td1', size: 15 },
      { id: 'tp2', code: 'TP2', kind: 'TP', parentGroupId: 'td1', size: 15 },
      { id: 'tp3', code: 'TP3', kind: 'TP', parentGroupId: 'td2', size: 15 },
      { id: 'de', code: 'DEIS-CI1', kind: 'CLASS', parentGroupId: null, size: 45 },
    ],
    rooms: [
      { id: 'amphi', name: 'Amphi A', kind: 'AMPHI', capacity: 120 },
      { id: 'salle', name: 'Salle 1', kind: 'CLASSROOM', capacity: 40 },
      { id: 'small', name: 'Salle 9', kind: 'CLASSROOM', capacity: 30 },
      { id: 'lab', name: 'Labo info 1', kind: 'LAB', capacity: 20 },
    ],
    modules: [
      { id: 'm-an', name: 'Analyse' },
      { id: 'm-algo', name: 'Algorithmique' },
    ],
    elements: [
      { id: 'e-an', name: 'Analyse' },
      { id: 'e-algo', name: 'Algorithmique' },
    ],
    budgets: [
      { elementId: 'e-an', moduleId: 'm-an', type: 'CM', hours: 24.5 },
      { elementId: 'e-an', moduleId: 'm-an', type: 'TD', hours: 24.5 },
      { elementId: 'e-algo', moduleId: 'm-algo', type: 'CM', hours: 24.5 },
      { elementId: 'e-algo', moduleId: 'm-algo', type: 'TP', hours: 24.5 },
    ],
    availability: [],
    slots: slotsFor(NORMAL),
    settings: { remoteCapPercent: 30, remoteWarnMarginPoints: 2 },
    ...over,
  };
}

/** A session: "MON1" is Monday's first slot. Defaults to an Analyse CM for the whole class. */
function s(id: string, at: string, over: Partial<Session> = {}): Session {
  return {
    id,
    elementId: 'e-an',
    moduleId: 'm-an',
    type: 'CM',
    groupId: 'all',
    professorId: 'p1',
    roomId: 'amphi',
    remote: false,
    day: at.slice(0, 3) as Session['day'],
    slotId: at,
    ...over,
  };
}

/** Every key the engine can emit and the params it sends. Every case below is checked against it. */
const emitted: Record<string, string[]> = {
  'H1.overLimit': ['professor', 'day', 'minutes', 'limit'],
  'H2.clash': ['professor', 'day', 'start', 'end'],
  'H3.clash': ['groups', 'day', 'start', 'end'],
  'H4.noBudget': ['element', 'type'],
  'H4.overBudget': ['element', 'type', 'group', 'planned', 'budget'],
  'H5.nearCap': ['module', 'percent', 'cap'],
  'H5.overCap': ['module', 'percent', 'cap'],
  'H6.unavailable': ['professor', 'day', 'start', 'end'],
  'H7.roomClash': ['room', 'day', 'start', 'end'],
  'H7.notLab': ['room'],
  'H7.capacity': ['room', 'capacity', 'group', 'size'],
  'H8.notInMode': ['day'],
  'H8.sunday': [],
};

/** check() on the base data, also asserting each violation's params match its message's. */
function run(over: Partial<Snapshot>) {
  const v = check(base(over));
  for (const x of v)
    expect(Object.keys(x.params).sort(), x.messageKey).toEqual(
      [...(emitted[x.messageKey] ?? ['(unknown key)'])].sort(),
    );
  return v;
}
const only = (v: Violation[], rule: string) => v.filter((x) => x.rule === rule);

describe('H1 · daily teaching limit per professor', () => {
  it('H1-01 three 1 h 45 sessions on one day (315 min) break the 4 h limit', () => {
    const v = run({
      sessions: [
        s('a', 'TUE1'),
        s('b', 'TUE2', { groupId: 'td1', type: 'TD', roomId: 'salle' }),
        s('c', 'TUE3', { groupId: 'td2', type: 'TD', roomId: 'salle' }),
      ],
    });
    expect(v).toEqual([
      {
        rule: 'H1',
        severity: 'error',
        sessionIds: ['a', 'b', 'c'],
        messageKey: 'H1.overLimit',
        params: { professor: 'Pr. Amrani', day: 'TUE', minutes: 315, limit: 240 },
      },
    ]);
  });
  it('H1-02 two sessions (210 min) with a 210 min limit are allowed', () => {
    const v = run({
      professors: [{ id: 'p1', name: 'Pr. Amrani', dailyLimitMinutes: 210 }],
      sessions: [s('a', 'MON1'), s('b', 'MON2', { groupId: 'td1', roomId: 'salle' })],
    });
    expect(only(v, 'H1')).toEqual([]);
  });
  it('H1-03 the same two sessions with a 209 min limit are refused', () => {
    const v = run({
      professors: [{ id: 'p1', name: 'Pr. Amrani', dailyLimitMinutes: 209 }],
      sessions: [s('a', 'MON1'), s('b', 'MON2', { groupId: 'td1', roomId: 'salle' })],
    });
    expect(only(v, 'H1')).toHaveLength(1);
  });
  it('H1-04 exactly 4 h (two 2 h slots that touch) is allowed', () => {
    const v = run({
      slots: slotsFor([
        ['08:00', '10:00'],
        ['10:00', '12:00'],
      ]),
      sessions: [s('a', 'MON1'), s('b', 'MON2', { groupId: 'td1', roomId: 'salle' })],
    });
    expect(only(v, 'H1')).toEqual([]);
  });
  it('H1-05 remote sessions count toward the limit', () => {
    const v = run({
      sessions: [
        s('a', 'WED1'),
        s('b', 'WED2', { remote: true, roomId: null, groupId: 'td1', type: 'TD' }),
        s('c', 'WED3', { groupId: 'td2', type: 'TD', roomId: 'salle' }),
      ],
    });
    expect(only(v, 'H1')).toHaveLength(1);
  });
  it('H1-06 CM, TD and TP all count', () => {
    const v = run({
      sessions: [
        s('a', 'THU1', { elementId: 'e-algo', moduleId: 'm-algo' }),
        s('b', 'THU2', { groupId: 'td1', type: 'TD', roomId: 'salle' }),
        s('c', 'THU3', {
          elementId: 'e-algo',
          moduleId: 'm-algo',
          groupId: 'tp1',
          type: 'TP',
          roomId: 'lab',
        }),
      ],
    });
    expect(only(v, 'H1')[0]?.params.minutes).toBe(315);
  });
  it('H1-07 hours taught in DEIS count for an SDBDIA day (cross-filière)', () => {
    const v = run({
      sessions: [s('a', 'FRI1'), s('b', 'FRI2', { groupId: 'td1', roomId: 'salle' })],
      otherSessions: [s('deis', 'FRI3', { groupId: 'de', elementId: 'x', moduleId: 'y' })],
    });
    expect(only(v, 'H1')).toEqual([
      expect.objectContaining({
        sessionIds: ['a', 'b', 'deis'],
        params: expect.objectContaining({ minutes: 315 }),
      }),
    ]);
  });
  it('H1-08 another class over the limit on a day this class does not use is not reported', () => {
    const v = run({
      sessions: [s('a', 'MON1')],
      otherSessions: [
        s('x1', 'SAT1', { groupId: 'de' }),
        s('x2', 'SAT2', { groupId: 'de' }),
        s('x3', 'SAT3', { groupId: 'de' }),
      ],
    });
    expect(v).toEqual([]);
  });
  it('H1-09 sessions on different days are not added together', () => {
    const v = run({
      sessions: [
        s('a', 'MON1'),
        s('b', 'MON2', { groupId: 'td1', roomId: 'salle' }),
        s('c', 'TUE1', { groupId: 'td2', roomId: 'salle' }),
      ],
    });
    expect(only(v, 'H1')).toEqual([]);
  });
  it('H1-10 the limit comes from the professor type (vacataire, 2 h)', () => {
    const v = run({
      sessions: [
        s('a', 'MON1', { professorId: 'p3' }),
        s('b', 'MON2', { professorId: 'p3', groupId: 'td1', roomId: 'salle' }),
      ],
    });
    expect(only(v, 'H1')).toEqual([
      expect.objectContaining({
        params: { professor: 'M. El Fassi', day: 'MON', minutes: 210, limit: 120 },
      }),
    ]);
  });
});

describe('H2 · a professor in one session at a time', () => {
  it('H2-01 one professor in two groups at the same time', () => {
    const v = run({
      sessions: [
        s('a', 'MON1', { groupId: 'td1', roomId: 'salle' }),
        s('b', 'MON1', { groupId: 'td2', roomId: 'small' }),
      ],
    });
    expect(only(v, 'H2')).toEqual([
      {
        rule: 'H2',
        severity: 'error',
        sessionIds: ['a', 'b'],
        messageKey: 'H2.clash',
        params: { professor: 'Pr. Amrani', day: 'MON', start: '08:30', end: '10:15' },
      },
    ]);
  });
  it('H2-02 back-to-back slots (10:00 then 10:00) do not clash', () => {
    const v = run({
      slots: slotsFor([
        ['08:00', '10:00'],
        ['10:00', '12:00'],
      ]),
      sessions: [s('a', 'MON1'), s('b', 'MON2', { groupId: 'td1', roomId: 'salle' })],
    });
    expect(only(v, 'H2')).toEqual([]);
  });
  it('H2-03 a professor busy in DEIS blocks the same slot in SDBDIA (cross-filière)', () => {
    const v = run({
      sessions: [s('a', 'TUE2')],
      otherSessions: [s('deis', 'TUE2', { groupId: 'de', roomId: 'salle' })],
    });
    expect(only(v, 'H2')).toEqual([expect.objectContaining({ sessionIds: ['a', 'deis'] })]);
  });
  it('H2-04 three sessions at once give one violation, not three', () => {
    const v = run({
      sessions: [
        s('a', 'MON1', {
          groupId: 'tp1',
          type: 'TP',
          roomId: 'lab',
          elementId: 'e-algo',
          moduleId: 'm-algo',
        }),
        s('b', 'MON1', { groupId: 'tp3', type: 'TD', roomId: 'salle' }),
      ],
      otherSessions: [s('deis', 'MON1', { groupId: 'de', roomId: 'small' })],
    });
    expect(only(v, 'H2')).toEqual([expect.objectContaining({ sessionIds: ['a', 'b', 'deis'] })]);
  });
  it('H2-05 two professors at the same time is fine', () => {
    const v = run({
      sessions: [
        s('a', 'MON1', { groupId: 'td1', roomId: 'salle' }),
        s('b', 'MON1', { groupId: 'td2', roomId: 'small', professorId: 'p2' }),
      ],
    });
    expect(v).toEqual([]);
  });
});

describe('H3 · a group in one session at a time', () => {
  const td = (id: string, at: string, groupId: string, roomId: string, professorId: string) =>
    s(id, at, { groupId, roomId, professorId, type: 'TD' });
  it('H3-01 the same group twice at the same time', () => {
    const v = run({
      sessions: [td('a', 'MON1', 'td1', 'salle', 'p1'), td('b', 'MON1', 'td1', 'small', 'p2')],
    });
    expect(only(v, 'H3')).toEqual([
      {
        rule: 'H3',
        severity: 'error',
        sessionIds: ['a', 'b'],
        messageKey: 'H3.clash',
        params: { groups: 'TD1', day: 'MON', start: '08:30', end: '10:15' },
      },
    ]);
  });
  it('H3-02 a whole-class CM clashes with a TD of one of its groups', () => {
    const v = run({ sessions: [s('cm', 'MON1'), td('t', 'MON1', 'td1', 'salle', 'p2')] });
    expect(only(v, 'H3')[0]?.params.groups).toBe('CI1, TD1');
  });
  it('H3-03 a whole-class CM clashes with a TP two levels down', () => {
    const v = run({ sessions: [s('cm', 'MON1'), td('t', 'MON1', 'tp1', 'lab', 'p2')] });
    expect(only(v, 'H3')).toHaveLength(1);
  });
  it('H3-04 TD1 and TD2 at the same time is fine', () => {
    const v = run({
      sessions: [td('a', 'MON1', 'td1', 'salle', 'p1'), td('b', 'MON1', 'td2', 'small', 'p2')],
    });
    expect(v).toEqual([]);
  });
  it('H3-05 TP groups under different TD groups at the same time is fine', () => {
    const v = run({
      sessions: [td('a', 'MON1', 'tp1', 'salle', 'p1'), td('b', 'MON1', 'tp3', 'small', 'p2')],
    });
    expect(only(v, 'H3')).toEqual([]);
  });
  it('H3-06 TD1 clashes with TP2, which is part of TD1', () => {
    const v = run({
      sessions: [td('a', 'MON1', 'td1', 'salle', 'p1'), td('b', 'MON1', 'tp2', 'small', 'p2')],
    });
    expect(only(v, 'H3')).toHaveLength(1);
  });
  it('H3-07 a loop in the group data does not hang the check', () => {
    const v = run({
      groups: [
        { id: 'x', code: 'X', kind: 'TD', parentGroupId: 'y', size: 10 },
        { id: 'y', code: 'Y', kind: 'TD', parentGroupId: 'x', size: 10 },
      ],
      sessions: [td('a', 'MON1', 'x', 'salle', 'p1'), td('b', 'MON1', 'y', 'small', 'p2')],
    });
    expect(only(v, 'H3')).toHaveLength(1);
  });
  it('H3-08 a whole-class CM, TD1 and TD2 at once give one violation', () => {
    const v = run({
      sessions: [
        s('cm', 'MON1'),
        td('a', 'MON1', 'td1', 'salle', 'p2'),
        td('b', 'MON1', 'td2', 'small', 'p3'),
      ],
    });
    expect(only(v, 'H3')).toEqual([expect.objectContaining({ sessionIds: ['a', 'b', 'cm'] })]);
  });
});

describe('H4 · hour budget per element, type and group', () => {
  const tdAn = (id: string, at: string, groupId = 'td1', roomId = 'salle') =>
    s(id, at, { type: 'TD', groupId, roomId });
  it('H4-01 one weekly TD over 14 weeks is exactly the 24.5 h budget', () => {
    expect(run({ sessions: [tdAn('a', 'MON1')] })).toEqual([]);
  });
  it('H4-02 two weekly TD for the same group (49 h) exceed 24.5 h', () => {
    const v = run({ sessions: [tdAn('a', 'MON1'), tdAn('b', 'TUE1')] });
    expect(only(v, 'H4')).toEqual([
      {
        rule: 'H4',
        severity: 'error',
        sessionIds: ['a', 'b'],
        messageKey: 'H4.overBudget',
        params: { element: 'Analyse', type: 'TD', group: 'TD1', planned: 49, budget: 24.5 },
      },
    ]);
  });
  it('H4-03 TD1 and TD2 each get the full TD budget', () => {
    expect(
      run({
        sessions: [tdAn('a', 'MON1', 'td1'), tdAn('b', 'MON1', 'td2', 'small')].map((x, i) => ({
          ...x,
          professorId: i ? 'p2' : 'p1',
        })),
      }),
    ).toEqual([]);
  });
  it('H4-04 a type with no budget is reported', () => {
    const v = run({ sessions: [s('a', 'MON1', { type: 'TP', groupId: 'tp1', roomId: 'lab' })] });
    expect(only(v, 'H4')).toEqual([
      expect.objectContaining({
        messageKey: 'H4.noBudget',
        params: { element: 'Analyse', type: 'TP' },
      }),
    ]);
  });
  it('H4-05 a 15-week semester makes one weekly TD 26.25 h, above 24.5 h', () => {
    const v = run({ semesterWeeks: 15, sessions: [tdAn('a', 'MON1')] });
    expect(only(v, 'H4')[0]?.params).toMatchObject({ planned: 26.25, budget: 24.5 });
  });
  it("H4-06 other classes' sessions never count toward this class's budgets", () => {
    const v = run({
      sessions: [tdAn('a', 'MON1')],
      otherSessions: [tdAn('x', 'TUE1', 'de', 'small')],
    });
    expect(v).toEqual([]);
  });
  it('H4-07 a whole-class TD and a TD1 TD add up for TD1 students (49 h)', () => {
    const v = run({
      sessions: [tdAn('all', 'MON1', 'all', 'amphi'), tdAn('one', 'TUE1', 'td1')],
    });
    expect(only(v, 'H4')).toEqual([
      expect.objectContaining({
        sessionIds: ['all', 'one'],
        params: { element: 'Analyse', type: 'TD', group: 'TD1', planned: 49, budget: 24.5 },
      }),
    ]);
  });
  it('H4-08 a whole-class TD on its own is within budget', () => {
    expect(run({ sessions: [tdAn('all', 'MON1', 'all', 'amphi')] })).toEqual([]);
  });
});

describe('H5 · remote share of a module', () => {
  // One-hour slots and a chosen number of weeks make the percentages exact.
  const hourSlots = slotsFor([
    ['08:00', '09:00'],
    ['09:00', '10:00'],
  ]);
  const h5 = (
    weeks: number,
    budgets: [string, number][],
    sessions: Session[],
    settings?: Snapshot['settings'],
  ) =>
    run({
      slots: hourSlots,
      semesterWeeks: weeks,
      budgets: budgets.map(([type, hours]) => ({
        elementId: 'e-an',
        moduleId: 'm-an',
        type: type as 'CM',
        hours,
      })),
      sessions,
      ...(settings ? { settings } : {}),
    });
  const remote = (id: string, at: string, groupId = 'all', type: Session['type'] = 'CM') =>
    s(id, at, { remote: true, roomId: null, groupId, type });

  it('H5-01 exactly 30.0 % is allowed, with a warning', () => {
    const v = h5(12, [['CM', 40]], [remote('a', 'MON1')]);
    expect(v).toEqual([
      {
        rule: 'H5',
        severity: 'warning',
        sessionIds: ['a'],
        messageKey: 'H5.nearCap',
        params: { module: 'Analyse', percent: 30, cap: 30 },
      },
    ]);
  });
  it('H5-02 30.8 % is above the cap', () => {
    const v = h5(12, [['CM', 39]], [remote('a', 'MON1')]);
    expect(v).toEqual([
      expect.objectContaining({
        severity: 'error',
        messageKey: 'H5.overCap',
        params: { module: 'Analyse', percent: 30.8, cap: 30 },
      }),
    ]);
  });
  it('H5-03 exactly 28.0 % (cap − 2 points) is a warning', () => {
    const v = h5(7, [['CM', 25]], [remote('a', 'MON1')]);
    expect(v).toEqual([
      expect.objectContaining({
        severity: 'warning',
        params: expect.objectContaining({ percent: 28 }),
      }),
    ]);
  });
  it('H5-04 27.9 % gives nothing', () => {
    const v = h5(12, [['CM', 43]], [remote('a', 'MON1')]);
    expect(v).toEqual([]);
  });
  it('H5-05 the total is the whole module: CM + TD budgets', () => {
    // 12 h remote over 25 + 15 = 40 h: 30 %, a warning, not an error over the 25 h CM alone.
    const v = h5(
      12,
      [
        ['CM', 25],
        ['TD', 15],
      ],
      [remote('a', 'MON1')],
    );
    expect(v).toEqual([expect.objectContaining({ severity: 'warning' })]);
  });
  it("H5-06 a student's remote CM and remote TD add up (whole class + TD1)", () => {
    const v = h5(
      12,
      [
        ['CM', 30],
        ['TD', 30],
      ],
      [remote('cm', 'MON1'), remote('td', 'MON2', 'td1', 'TD')],
    );
    expect(v).toEqual([
      expect.objectContaining({
        messageKey: 'H5.overCap',
        sessionIds: ['cm', 'td'],
        params: expect.objectContaining({ percent: 40 }),
      }),
    ]);
  });
  it('H5-07 remote TD for TD1 and for TD2 are not added (no student has both)', () => {
    const v = h5(
      12,
      [
        ['CM', 30],
        ['TD', 30],
      ],
      [remote('a', 'MON1', 'td1', 'TD'), remote('b', 'MON1', 'td2', 'TD')],
    );
    expect(only(v, 'H5')).toEqual([]);
  });
  it('H5-08 a module without a budget gets H4, not H5', () => {
    const v = run({ budgets: [], sessions: [remote('a', 'MON1')] });
    expect(v.map((x) => x.messageKey)).toEqual(['H4.noBudget']);
  });
  it('H5-09 the cap and the warning margin come from the settings', () => {
    const v = h5(12, [['CM', 40]], [remote('a', 'MON1')], {
      remoteCapPercent: 50,
      remoteWarnMarginPoints: 25,
    });
    expect(v).toEqual([
      expect.objectContaining({
        severity: 'warning',
        params: expect.objectContaining({ cap: 50 }),
      }),
    ]);
  });
});

describe('H6 · professor availability', () => {
  const at = (level: 'PREFERRED' | 'AVAILABLE' | 'UNAVAILABLE', professorId = 'p1') => [
    { professorId, day: 'MON' as const, slotId: 'MON1', level },
  ];
  it('H6-01 a slot the professor declared unavailable', () => {
    const v = run({ availability: at('UNAVAILABLE'), sessions: [s('a', 'MON1')] });
    expect(v).toEqual([
      {
        rule: 'H6',
        severity: 'error',
        sessionIds: ['a'],
        messageKey: 'H6.unavailable',
        params: { professor: 'Pr. Amrani', day: 'MON', start: '08:30', end: '10:15' },
      },
    ]);
  });
  it('H6-02 preferred and available slots are fine', () => {
    expect(run({ availability: at('PREFERRED'), sessions: [s('a', 'MON1')] })).toEqual([]);
    expect(run({ availability: at('AVAILABLE'), sessions: [s('a', 'MON1')] })).toEqual([]);
  });
  it('H6-03 a professor who declared nothing can be placed anywhere', () => {
    expect(run({ sessions: [s('a', 'SAT4')] })).toEqual([]);
  });
  it("H6-04 another professor's unavailability does not apply", () => {
    expect(run({ availability: at('UNAVAILABLE', 'p2'), sessions: [s('a', 'MON1')] })).toEqual([]);
  });
});

describe('H7 · rooms', () => {
  it('H7-01 one room booked twice by this class', () => {
    const v = run({
      sessions: [
        s('a', 'MON1', { groupId: 'td1', type: 'TD', roomId: 'salle' }),
        s('b', 'MON1', { groupId: 'td2', type: 'TD', roomId: 'salle', professorId: 'p2' }),
      ],
    });
    expect(v).toEqual([
      {
        rule: 'H7',
        severity: 'error',
        sessionIds: ['a', 'b'],
        messageKey: 'H7.roomClash',
        params: { room: 'Salle 1', day: 'MON', start: '08:30', end: '10:15' },
      },
    ]);
  });
  it('H7-02 a room booked by DEIS at the same time (cross-filière)', () => {
    const v = run({
      sessions: [s('a', 'MON1')],
      otherSessions: [s('deis', 'MON1', { groupId: 'de', professorId: 'p2' })],
    });
    expect(only(v, 'H7')).toEqual([expect.objectContaining({ sessionIds: ['a', 'deis'] })]);
  });
  it('H7-03 a TP in a classroom', () => {
    const v = run({
      sessions: [
        s('a', 'MON1', {
          elementId: 'e-algo',
          moduleId: 'm-algo',
          type: 'TP',
          groupId: 'tp1',
          roomId: 'salle',
        }),
      ],
    });
    expect(v).toEqual([
      expect.objectContaining({ rule: 'H7', messageKey: 'H7.notLab', params: { room: 'Salle 1' } }),
    ]);
  });
  it('H7-04 a TP in a lab is fine', () => {
    const v = run({
      sessions: [
        s('a', 'MON1', {
          elementId: 'e-algo',
          moduleId: 'm-algo',
          type: 'TP',
          groupId: 'tp1',
          roomId: 'lab',
        }),
      ],
    });
    expect(v).toEqual([]);
  });
  it('H7-05 a room too small for the group', () => {
    const v = run({ sessions: [s('a', 'MON1', { roomId: 'salle' })] });
    expect(v).toEqual([
      expect.objectContaining({
        messageKey: 'H7.capacity',
        params: { room: 'Salle 1', capacity: 40, group: 'CI1', size: 60 },
      }),
    ]);
  });
  it('H7-06 a room exactly the size of the group is fine', () => {
    expect(
      run({ sessions: [s('a', 'MON1', { type: 'TD', groupId: 'td1', roomId: 'small' })] }),
    ).toEqual([]);
  });
  it('H7-07 no room assigned: no room check (rooms are optional)', () => {
    const v = run({
      sessions: [
        s('a', 'MON1', { roomId: null, type: 'TD', groupId: 'td1' }),
        s('b', 'MON1', { roomId: null, type: 'TD', groupId: 'td2', professorId: 'p2' }),
      ],
    });
    expect(v).toEqual([]);
  });
  it('H7-08 a remote session does not occupy its room', () => {
    const v = run({
      budgets: [{ elementId: 'e-an', moduleId: 'm-an', type: 'CM', hours: 200 }],
      sessions: [
        s('a', 'MON1', { remote: true }),
        s('b', 'MON1', { type: 'CM', groupId: 'de', professorId: 'p2', moduleId: 'm-x' }),
      ],
    });
    expect(only(v, 'H7')).toEqual([]);
  });
});

describe('H8 · days and slots of the active schedule', () => {
  it('H8-01 a session on Sunday', () => {
    const v = run({ sessions: [s('a', 'SUN1')] });
    expect(v).toEqual([
      { rule: 'H8', severity: 'error', sessionIds: ['a'], messageKey: 'H8.sunday', params: {} },
    ]);
  });
  it('H8-02 a slot that is not in the active mode (and no other rule judges it)', () => {
    const v = run({ sessions: [s('a', 'MON9'), s('b', 'MON9', { groupId: 'all' })] });
    expect(v.map((x) => x.messageKey)).toEqual(['H8.notInMode', 'H8.notInMode']);
  });
  it("H8-03 a session whose day doesn't match its slot's day", () => {
    const v = run({ sessions: [{ ...s('a', 'MON1'), day: 'TUE' }] });
    expect(v).toEqual([
      expect.objectContaining({ messageKey: 'H8.notInMode', params: { day: 'TUE' } }),
    ]);
  });
  it('H8-04 Saturday is a teaching day', () => {
    expect(run({ sessions: [s('a', 'SAT1')] })).toEqual([]);
  });
  it('H8-05 a Sunday slot in a mode is still refused', () => {
    const v = run({
      slots: [{ id: 'SUN1', day: 'SUN', start: '08:30', end: '10:15', minutes: 105 }],
      sessions: [s('a', 'SUN1')],
    });
    expect(v.map((x) => x.messageKey)).toEqual(['H8.sunday']);
  });
});

describe('General', () => {
  it('GEN-01 an empty snapshot has no violations', () => {
    expect(check(emptySnapshot)).toEqual([]);
  });
  it("GEN-02 clashes between two other classes' sessions are not this class's to fix", () => {
    const v = run({
      sessions: [s('a', 'TUE1')],
      otherSessions: [s('x', 'MON1', { groupId: 'de' }), s('y', 'MON1', { groupId: 'de' })],
    });
    expect(v).toEqual([]);
  });
  it('GEN-03 results come in a stable order: rule, message, sessions', () => {
    const sessions = [
      s('h7', 'MON2', {
        type: 'TD',
        groupId: 'td1',
        roomId: 'salle',
        professorId: 'p2',
        elementId: 'e-algo',
        moduleId: 'm-algo',
      }),
      s('h8', 'SUN1'),
      s('h3a', 'MON1', { type: 'TD', groupId: 'td1', roomId: 'salle' }),
      s('h3b', 'MON1', { type: 'TD', groupId: 'td1', roomId: 'small', professorId: 'p2' }),
    ];
    const v = run({ sessions });
    expect(v.map((x) => x.messageKey)).toEqual([
      'H3.clash',
      'H4.noBudget',
      'H4.overBudget',
      'H8.sunday',
    ]);
    expect(run({ sessions: [...sessions].reverse() })).toEqual(v);
  });
  it('GEN-04 unknown professors, rooms and groups are skipped, never thrown on', () => {
    const v = run({
      professors: [],
      rooms: [],
      groups: [],
      modules: [],
      elements: [],
      sessions: [
        s('a', 'MON1', { professorId: 'ghost', roomId: 'nowhere', groupId: 'nobody' }),
        s('b', 'MON1', {
          professorId: 'ghost',
          roomId: 'elsewhere',
          groupId: 'nobody',
          type: 'TD',
          moduleId: 'other',
        }),
        s('c', 'MON2', { professorId: 'ghost', remote: true, roomId: null, groupId: 'nobody' }),
      ],
    });
    expect(v.map((x) => x.messageKey)).toEqual([
      'H2.clash',
      'H3.clash',
      'H4.overBudget',
      'H5.overCap',
    ]);
    expect(v.find((x) => x.rule === 'H2')?.params.professor).toBe('');
  });
  it('GEN-05 a draft session that replaces its published copy does not clash with it', () => {
    const v = run({ sessions: [s('a', 'MON1')], otherSessions: [s('a', 'MON1')] });
    expect(v).toEqual([]);
  });
  it('GEN-06 a school-sized snapshot (10 classes, 400 sessions) checks quickly', () => {
    const big = base({
      professors: Array.from({ length: 40 }, (_, i) => ({
        id: `p${i}`,
        name: `P${i}`,
        dailyLimitMinutes: 240,
      })),
      rooms: Array.from({ length: 40 }, (_, i) => ({
        id: `r${i}`,
        name: `R${i}`,
        kind: 'CLASSROOM' as const,
        capacity: 60,
      })),
      sessions: Array.from({ length: 40 }, (_, i) =>
        s(`own${i}`, `${DAYS[i % 6]}${(i % 4) + 1}`, {
          professorId: `p${i}`,
          roomId: `r${i}`,
          groupId: `g${i}`,
        }),
      ),
      otherSessions: Array.from({ length: 360 }, (_, i) =>
        s(`o${i}`, `${DAYS[i % 6]}${(i % 4) + 1}`, {
          professorId: `p${i % 40}`,
          roomId: `r${(i + 7) % 40}`,
          groupId: `x${i}`,
        }),
      ),
    });
    const t = performance.now();
    check(big);
    const ms = performance.now() - t;
    console.info(`check() on 400 sessions: ${ms.toFixed(1)} ms`);
    // The goal is < 150 ms for one class week; the generous limit keeps slow CI machines green.
    expect(ms).toBeLessThan(2000);
  });
});

describe('Messages', () => {
  const lookup = (file: Record<string, Record<string, string>>, key: string) => {
    const [rule, name] = key.split('.') as [string, string];
    return file[rule]?.[name];
  };
  const keysOf = (file: Record<string, Record<string, string>>) =>
    Object.entries(file)
      .flatMap(([rule, msgs]) => Object.keys(msgs).map((k) => `${rule}.${k}`))
      .sort();

  it('MSG-01 FR and EN have a message for every key, and only those', () => {
    expect(keysOf(en)).toEqual(Object.keys(emitted).sort());
    expect(keysOf(fr)).toEqual(Object.keys(emitted).sort());
  });
  it("MSG-02 every placeholder in a message is one of that violation's params", () => {
    for (const [key, params] of Object.entries(emitted))
      for (const file of [en, fr]) {
        const used = [...lookup(file, key)!.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
        expect(params, `${key}: ${lookup(file, key)}`).toEqual(expect.arrayContaining(used));
      }
  });
  it('MSG-03 the sample violations for screens use real keys and params', () => {
    for (const v of sampleViolations)
      expect(emitted[v.messageKey]).toEqual(expect.arrayContaining(Object.keys(v.params)));
  });
});

describe('JOINT · one professor teaching several classes or modules together', () => {
  it('JOINT-01 same professor, same room, same slot in two classes is one session, not a clash', () => {
    const v = run({
      sessions: [s('a', 'MON1', { groupId: 'cls' })],
      otherSessions: [s('b', 'MON1', { groupId: 'cls2' })],
      groups: [
        ...base().groups,
        {
          id: 'cls2',
          code: 'OTHER',
          kind: 'CLASS',
          size: 10,
          parentGroupId: null,
          classId: 'c2',
        } as never,
      ],
    });
    expect(v.filter((x) => ['H2', 'H3', 'H7'].includes(x.rule))).toEqual([]);
  });
  it('JOINT-02 the same professor in two different rooms at once still clashes', () => {
    const v = run({
      sessions: [s('a', 'MON1', { roomId: 'salle' })],
      otherSessions: [
        s('b', 'MON1', { roomId: 'small', groupId: 'td1', type: 'TD', moduleId: 'other' }),
      ],
    });
    expect(v.some((x) => x.rule === 'H2')).toBe(true);
  });
  it('JOINT-03 two professors in one room at once still clash', () => {
    const v = run({
      sessions: [s('a', 'MON1', { roomId: 'salle' })],
      otherSessions: [
        s('b', 'MON1', { roomId: 'salle', professorId: 'p2', groupId: 'td1', type: 'TD' }),
      ],
    });
    expect(v.some((x) => x.rule === 'H7')).toBe(true);
  });
  it('JOINT-04 a joint slot counts once toward the daily limit', () => {
    const v = run({
      professors: [{ id: 'p1', name: 'P1', dailyLimitMinutes: 120 }],
      sessions: [s('a', 'MON1', { roomId: 'salle' }), s('b', 'MON1', { roomId: 'salle' })],
    });
    expect(v.some((x) => x.rule === 'H1')).toBe(false);
  });
  it('JOINT-05 one module whole-class part and a sub-group part, same professor, two rooms, are joint', () => {
    const v = run({
      sessions: [
        s('a', 'MON1', { roomId: 'salle', groupId: 'all', type: 'CM' }),
        s('b', 'MON1', { roomId: 'lab', groupId: 'td1', type: 'TP' }),
      ],
    });
    expect(v.filter((x) => ['H2', 'H3'].includes(x.rule))).toEqual([]);
  });
  it('JOINT-06 two unrelated groups with one professor in two rooms still clash', () => {
    const v = run({
      sessions: [
        s('a', 'MON1', { roomId: 'salle', groupId: 'td1', type: 'TD' }),
        s('b', 'MON1', { roomId: 'lab', groupId: 'td2', type: 'TD' }),
      ],
    });
    expect(v.some((x) => x.rule === 'H2')).toBe(true);
  });
  it('JOINT-07 two professors co-teaching one module in one room are not a room or group clash', () => {
    const v = run({
      sessions: [
        s('a', 'MON1', { roomId: 'salle', groupId: 'td1', type: 'CM' }),
        s('b', 'MON1', { roomId: 'salle', groupId: 'td1', type: 'TP', professorId: 'p2' }),
      ],
    });
    expect(
      v.filter((x) => ['H2', 'H3', 'H7'].includes(x.rule) && x.messageKey !== 'H7.notLab'),
    ).toEqual([]);
  });
  it('JOINT-08 two professors in one room for different modules still clash', () => {
    const v = run({
      sessions: [
        s('a', 'MON1', { roomId: 'salle', groupId: 'td1', type: 'TD' }),
        s('b', 'MON1', {
          roomId: 'salle',
          groupId: 'td1',
          type: 'TD',
          professorId: 'p2',
          moduleId: 'other',
        }),
      ],
    });
    expect(v.some((x) => x.rule === 'H7' && x.messageKey === 'H7.roomClash')).toBe(true);
  });
});
