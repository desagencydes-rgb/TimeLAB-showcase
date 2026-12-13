// Hour-budget calculator (D2-M4-02). Totals are computed by hand in each case.
// Normal grid: every slot is 1 h 45 (105 min); the semester has 14 weeks, so one weekly session
// = 105 × 14 / 60 = 24.5 h.
import { describe, expect, it } from 'vitest';
import type { Session, Snapshot } from '@timelab/contracts';
import { budgetReport, emptySnapshot } from './index';
import { studentPaths } from './budget';

const slots: Snapshot['slots'] = ['MON', 'TUE', 'WED'].flatMap((day) =>
  [
    ['08:30', '10:15'],
    ['10:30', '12:15'],
  ].map(([start, end], i) => ({
    id: `${day}${i + 1}`,
    day: day as Session['day'],
    start: start!,
    end: end!,
    minutes: 105,
  })),
);

const groups: Snapshot['groups'] = [
  { id: 'all', code: 'CI1', kind: 'CLASS', parentGroupId: null, size: 60 },
  { id: 'td1', code: 'TD1', kind: 'TD', parentGroupId: 'all', size: 30 },
  { id: 'td2', code: 'TD2', kind: 'TD', parentGroupId: 'all', size: 30 },
  { id: 'tp1', code: 'TP1', kind: 'TP', parentGroupId: 'td1', size: 15 },
];

let n = 0;
const s = (over: Partial<Session>): Session => ({
  id: `s${++n}`,
  elementId: 'e-an',
  moduleId: 'm-an',
  type: 'CM',
  groupId: 'all',
  professorId: 'p1',
  roomId: null,
  remote: false,
  day: 'MON',
  slotId: 'MON1',
  ...over,
});

function snap(sessions: Session[], over: Partial<Snapshot> = {}): Snapshot {
  return {
    ...emptySnapshot,
    semesterWeeks: 14,
    groups,
    slots,
    sessions,
    budgets: [
      { elementId: 'e-an', moduleId: 'm-an', type: 'CM', hours: 49 },
      { elementId: 'e-an', moduleId: 'm-an', type: 'TD', hours: 24.5 },
      { elementId: 'e-an', moduleId: 'm-an', type: 'TP', hours: 24.5 },
    ],
    ...over,
  };
}

const line = (r: ReturnType<typeof budgetReport>, type: string) =>
  r.lines.find((l) => l.elementId === 'e-an' && l.type === type);

describe('budgetReport (D2-M4-02)', () => {
  it('B-01 nothing planned: every budget line is fully remaining', () => {
    const r = budgetReport(snap([]));
    expect(r.lines).toHaveLength(3);
    expect(line(r, 'CM')).toMatchObject({ budgetHours: 49, plannedHours: 0, remainingHours: 49 });
  });

  it('B-02 one weekly CM for the whole class = 24.5 h of the 49 h budget', () => {
    const r = budgetReport(snap([s({})]));
    expect(line(r, 'CM')).toMatchObject({ plannedHours: 24.5, remainingHours: 24.5 });
  });

  it('B-03 TD1 and TD2 each get the full TD budget: one TD each plans 24.5 h, not 49 h', () => {
    const r = budgetReport(
      snap([
        s({ type: 'TD', groupId: 'td1', slotId: 'TUE1', day: 'TUE' }),
        s({ type: 'TD', groupId: 'td2', slotId: 'TUE2', day: 'TUE' }),
      ]),
    );
    expect(line(r, 'TD')).toMatchObject({ plannedHours: 24.5, remainingHours: 0 });
  });

  it('B-04 a whole-class TD adds to TD1 for TP1 students: 2 × 24.5 = 49 h, 24.5 h over', () => {
    const r = budgetReport(
      snap([
        s({ type: 'TD', groupId: 'all', slotId: 'TUE1', day: 'TUE' }),
        s({ type: 'TD', groupId: 'td1', slotId: 'TUE2', day: 'TUE' }),
      ]),
    );
    expect(line(r, 'TD')).toMatchObject({ plannedHours: 49, remainingHours: -24.5 });
  });

  it('B-05 a planned element with no budget line shows with a budget of 0', () => {
    const r = budgetReport(snap([s({ elementId: 'e-x', moduleId: 'm-x' })]));
    expect(r.lines.find((l) => l.elementId === 'e-x')).toMatchObject({
      budgetHours: 0,
      plannedHours: 24.5,
      remainingHours: -24.5,
    });
  });

  it('B-06 remote share per module: 24.5 h remote of a 98 h module = 25 %', () => {
    const r = budgetReport(snap([s({ remote: true }), s({ slotId: 'MON2' })]));
    expect(r.remoteShare).toEqual([
      { moduleId: 'm-an', remoteHours: 24.5, totalHours: 98, percent: 25 },
    ]);
  });

  it('B-07 a class without groups counts every session', () => {
    const r = budgetReport(snap([s({}), s({ slotId: 'MON2' })], { groups: [] }));
    expect(line(r, 'CM')).toMatchObject({ plannedHours: 49, remainingHours: 0 });
  });

  it('B-08 a session on an unknown slot counts 0 minutes and never throws', () => {
    const r = budgetReport(snap([s({ slotId: 'nope' })]));
    expect(line(r, 'CM')).toMatchObject({ plannedHours: 0 });
  });

  it('B-09 student paths go from each leaf group up to the whole class', () => {
    expect(studentPaths(groups).map((p) => [...p].sort())).toEqual([
      ['all', 'td2'],
      ['all', 'td1', 'tp1'],
    ]);
  });
});
