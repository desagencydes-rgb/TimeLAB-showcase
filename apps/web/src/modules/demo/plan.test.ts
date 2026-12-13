// The demo dataset obeys the rules engine (D4-M2): every shipped timetable, checked school-wide
// like the app does (the other classes' sessions are context for H1, H2, H3 and H7). If the
// dataset or the engine changes so that a real ENSIASD timetable breaks a hard rule, this fails.
import { describe, expect, it } from 'vitest';
import type { Day, Session, Snapshot } from '@timelab/contracts';
import { check } from '@timelab/rules';
import { PROFESSOR_DAILY_LIMIT_MINUTES, WEEKS, demoPlan } from './plan';

const DAYS: Day[] = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const TIMES = [
  ['08:30', '10:15'],
  ['10:30', '12:15'],
  ['14:30', '16:15'],
  ['16:30', '18:15'],
] as const;
const slots = DAYS.flatMap((day) =>
  TIMES.map(([start, end], i) => ({ id: `${day}${i + 1}`, day, start, end, minutes: 105 })),
);

// Real clashes in the school's timetables, as published (autumn 2026-2027), not reading mistakes:
// - Pr. Naima SABRI, Monday afternoon: IL S3 and MGSI S3 (Amphi 1, Salle 10) and both Masters (Salle 15).
// - Pr. Jamal YACOUBI, Friday morning: MGSI S5 (Salle 8) and Master IDIA (Salle Formation 1).
// - Salle 1 INFO booked twice: SDBDIA S1 and S3 on Tuesday afternoon, SDBDIA S3 and SITCN S1 on Thursday morning.
// - SITCN S1, Wednesday afternoon: M113_2 CM for the whole class while group G2 is in a TP with another professor.
const KNOWN_SOURCE_CLASHES = [
  'IL-CI2 H2.clash Naima SABRI MON',
  'MGSI-CI2 H2.clash Naima SABRI MON',
  'MIDIA-M1 H2.clash Naima SABRI MON',
  'MSSIC-M1 H2.clash Naima SABRI MON',
  'MGSI-CI3 H2.clash Jamal YACOUBI FRI',
  'MIDIA-M1 H2.clash Jamal YACOUBI FRI',
  'SDBDIA-CI1 H7.roomClash Salle 1 INFO TUE',
  'SDBDIA-CI2 H7.roomClash Salle 1 INFO TUE',
  'SDBDIA-CI2 H7.roomClash Salle 1 INFO THU',
  'SITCN-CI1 H7.roomClash Salle 1 INFO THU',
  'SITCN-CI1 H3.clash ALL, G2 WED',
];

describe('demo dataset against the rules engine', () => {
  const plan = demoPlan();
  const elementModule = new Map(plan.elements.map((e) => [e.id, e.moduleId]));
  const toSessions = (t: (typeof plan.timetables)[number]): Session[] =>
    t.sessions.map((s, i) => ({
      id: `${t.classCode}#${i}`,
      elementId: s.elementId,
      moduleId: elementModule.get(s.elementId)!,
      type: s.type,
      groupId: s.groupId,
      professorId: s.professorId,
      roomId: s.roomId,
      remote: s.remote,
      day: s.day,
      slotId: `${s.day}${s.order}`,
    }));

  it('DEMO-01 every timetable passes every hard rule and every warning', () => {
    const all = plan.timetables.map((t) => ({ t, sessions: toSessions(t) }));
    const problems: string[] = [];
    for (const { t, sessions } of all) {
      const classElements = plan.elements.filter((e) =>
        e.moduleId.startsWith(`module:${t.classCode}:`),
      );
      const snapshot: Snapshot = {
        classId: t.classId,
        semesterWeeks: WEEKS,
        sessions,
        otherSessions: all.filter((o) => o.t !== t).flatMap((o) => o.sessions),
        professors: plan.professors.map((p) => ({
          id: p.id,
          name: p.name,
          dailyLimitMinutes: PROFESSOR_DAILY_LIMIT_MINUTES,
        })),
        groups: plan.groups.map(({ id, code, kind, parentGroupId, size }) => ({
          id,
          code,
          kind,
          parentGroupId,
          size,
        })),
        rooms: plan.rooms,
        modules: plan.modules.filter((m) => m.classId === t.classId),
        elements: classElements,
        budgets: plan.budgets
          .filter((b) => classElements.some((e) => e.id === b.elementId))
          .map((b) => ({ ...b, moduleId: elementModule.get(b.elementId)! })),
        availability: [],
        slots,
        settings: { remoteCapPercent: 30, remoteWarnMarginPoints: 2 },
      };
      for (const v of check(snapshot)) {
        const who = v.params.professor ?? v.params.room ?? v.params.groups;
        problems.push(`${t.classCode} ${v.messageKey} ${who} ${v.params.day}`);
      }
    }
    // The school's own PDFs collide in four places (see KNOWN_SOURCE_CLASHES). Anything else, or
    // one of these disappearing, fails here: the dataset and the engine must stay in step.
    expect([...new Set(problems)].sort()).toEqual([...KNOWN_SOURCE_CLASHES].sort());
  });

  it('DEMO-02 every session points at a known element, group, professor and room', () => {
    const ids = {
      element: new Set(plan.elements.map((e) => e.id)),
      group: new Set(plan.groups.map((g) => g.id)),
      professor: new Set(plan.professors.map((p) => p.id)),
      room: new Set(plan.rooms.map((r) => r.id)),
    };
    for (const t of plan.timetables)
      for (const s of t.sessions) {
        expect(ids.element.has(s.elementId), s.elementId).toBe(true);
        expect(ids.group.has(s.groupId), s.groupId).toBe(true);
        expect(ids.professor.has(s.professorId), s.professorId).toBe(true);
        expect(s.roomId === null || ids.room.has(s.roomId), String(s.roomId)).toBe(true);
      }
  });

  it('DEMO-03 16 timetables and 327 sessions, as read from the school PDFs', () => {
    expect(plan.timetables).toHaveLength(16);
    expect(plan.timetables.reduce((n, t) => n + t.sessions.length, 0)).toBe(327);
  });
});
