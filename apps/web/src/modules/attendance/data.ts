// Attendance, database side (D3-M2-06, FR-50, FR-51). Owner: M2.
// Published sessions only; a professor marks only their own sessions, for the students of the
// session's group (and its TD/TP groups), within the edit window. Every save is audited, and a
// student who reaches a new threshold is notified, with the scolarité.
import 'server-only';
import { prisma } from '@timelab/db';
import type { CurrentUser, Day } from '@timelab/contracts';
import { audit } from '@/modules/audit';
import { currentSemester } from '@/modules/builder/load';
import { notify } from '@/modules/notify';
import { getSetting } from '@/modules/settings/get-setting';
import {
  dayOf,
  editable,
  isIsoDate,
  stage,
  unjustifiedHours,
  type AttendanceRules,
  type Mark,
} from './core';

export const SCHOOL_TIME_ZONE = 'Africa/Casablanca';

/** Today's date at the school, as YYYY-MM-DD. */
export const schoolToday = (now = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: SCHOOL_TIME_ZONE }).format(now);

export async function attendanceRules(): Promise<AttendanceRules> {
  const [missedSessionMinutes, lateBecomesAbsentMinutes, thresholdsHours, editWindowHours] =
    await Promise.all([
      getSetting<number>('absences.missedSessionMinutes'),
      getSetting<number>('absences.lateBecomesAbsentMinutes'),
      getSetting<number[]>('absences.thresholdsHours'),
      getSetting<number>('attendance.editWindowHours'),
    ]);
  return { missedSessionMinutes, lateBecomesAbsentMinutes, thresholdsHours, editWindowHours };
}

/** The current published version of every timetable of the semester. */
async function currentVersionIds(semesterId: string) {
  const timetables = await prisma.timetable.findMany({
    where: { semesterId },
    select: { versions: { orderBy: { number: 'desc' }, take: 1, select: { id: true } } },
  });
  return timetables.flatMap((t) => t.versions.map((v) => v.id));
}

const sessionInclude = {
  element: { select: { name: true } },
  group: { select: { id: true, code: true, classId: true, class: { select: { code: true } } } },
  room: { select: { name: true } },
  slot: { select: { start: true, end: true } },
} as const;

/** A professor's published sessions on one date. */
export async function professorSessionsOn(userId: string, date: string) {
  const [prof, semester] = await Promise.all([
    prisma.professor.findUnique({ where: { userId }, select: { id: true } }),
    currentSemester(),
  ]);
  if (!prof || !semester || !isIsoDate(date)) return [];
  const versions = await currentVersionIds(semester.id);
  const rows = await prisma.sessionTemplate.findMany({
    where: { versionId: { in: versions }, professorId: prof.id, day: dayOf(date) as Day },
    include: sessionInclude,
    orderBy: { slot: { start: 'asc' } },
  });
  const marked = await prisma.attendance.groupBy({
    by: ['sessionTemplateId'],
    where: {
      sessionTemplateId: { in: rows.map((r) => r.id) },
      sessionDate: new Date(`${date}T00:00:00Z`),
    },
    _count: true,
  });
  const count = new Map(marked.map((m) => [m.sessionTemplateId, m._count]));
  return rows.map((r) => ({ ...r, marked: count.get(r.id) ?? 0 }));
}

/** Students of a group and of the groups under it. */
async function studentsOf(groupId: string, classId: string) {
  const groups = await prisma.group.findMany({
    where: { classId },
    select: { id: true, parentGroupId: true },
  });
  const within = new Set([groupId]);
  for (let grew = true; grew;) {
    grew = false;
    for (const g of groups)
      if (g.parentGroupId && within.has(g.parentGroupId) && !within.has(g.id)) {
        within.add(g.id);
        grew = true;
      }
  }
  const members = await prisma.studentGroup.findMany({
    where: { groupId: { in: [...within] }, user: { status: 'ACTIVE' } },
    select: { user: { select: { id: true, name: true } } },
    distinct: ['userId'],
  });
  return members.map((m) => m.user).sort((a, b) => a.name.localeCompare(b.name));
}

/** One of the professor's current published sessions, or null. */
async function ownSession(userId: string, sessionId: string) {
  const [prof, semester] = await Promise.all([
    prisma.professor.findUnique({ where: { userId }, select: { id: true } }),
    currentSemester(),
  ]);
  if (!prof || !semester) return null;
  const session = await prisma.sessionTemplate.findFirst({
    where: {
      id: sessionId,
      professorId: prof.id,
      versionId: { in: await currentVersionIds(semester.id) },
    },
    include: sessionInclude,
  });
  return session;
}

export async function roster(
  user: CurrentUser,
  sessionId: string,
  date: string,
  today = schoolToday(),
) {
  const session = await ownSession(user.id, sessionId);
  if (!session || !isIsoDate(date) || dayOf(date) !== session.day) return null;
  const [students, marks, rules] = await Promise.all([
    studentsOf(session.group.id, session.group.classId),
    prisma.attendance.findMany({
      where: { sessionTemplateId: session.id, sessionDate: new Date(`${date}T00:00:00Z`) },
      select: { studentId: true, status: true, minutesLate: true },
    }),
    attendanceRules(),
  ]);
  const byStudent = new Map(marks.map((m) => [m.studentId, m]));
  return {
    session,
    date,
    editable: editable(date, today, rules),
    students: students.map((s) => ({
      ...s,
      status: (byStudent.get(s.id)?.status ?? null) as Mark | null,
      minutesLate: byStudent.get(s.id)?.minutesLate ?? 0,
    })),
  };
}

export type SaveResult =
  { ok: true; saved: number } | { ok: false; error: 'NOT_FOUND' | 'CLOSED' | 'INVALID' };

export async function saveMarks(
  user: CurrentUser,
  sessionId: string,
  date: string,
  marks: { studentId: string; status: Mark; minutesLate: number }[],
  today = schoolToday(),
): Promise<SaveResult> {
  const r = await roster(user, sessionId, date, today);
  if (!r) return { ok: false, error: 'NOT_FOUND' };
  if (!r.editable) return { ok: false, error: 'CLOSED' };
  const allowed = new Set(r.students.map((s) => s.id));
  if (marks.some((m) => !allowed.has(m.studentId) || !['P', 'A', 'L'].includes(m.status)))
    return { ok: false, error: 'INVALID' };
  if (
    marks.some((m) => !Number.isInteger(m.minutesLate) || m.minutesLate < 0 || m.minutesLate > 240)
  )
    return { ok: false, error: 'INVALID' };

  if (new Set(marks.map((m) => m.studentId)).size !== marks.length)
    return { ok: false, error: 'INVALID' };
  const rules = await attendanceRules();
  const before = await hoursByStudent(
    marks.map((m) => m.studentId),
    rules,
  );
  const sessionDate = new Date(`${date}T00:00:00Z`);
  await prisma.$transaction(
    marks.map((m) =>
      prisma.attendance.upsert({
        where: {
          sessionDate_sessionTemplateId_studentId: {
            sessionDate,
            sessionTemplateId: sessionId,
            studentId: m.studentId,
          },
        },
        create: {
          sessionDate,
          sessionTemplateId: sessionId,
          studentId: m.studentId,
          status: m.status,
          minutesLate: m.status === 'L' ? m.minutesLate : 0,
          markedBy: user.id,
        },
        update: {
          status: m.status,
          minutesLate: m.status === 'L' ? m.minutesLate : 0,
          markedBy: user.id,
          markedAt: new Date(),
        },
      }),
    ),
  );
  await audit({
    actorId: user.id,
    action: 'attendance.mark',
    entity: 'SessionTemplate',
    entityId: sessionId,
    after: {
      date,
      P: marks.filter((m) => m.status === 'P').length,
      A: marks.filter((m) => m.status === 'A').length,
      L: marks.filter((m) => m.status === 'L').length,
    },
  });

  // A new threshold reached: the student and the scolarité are told.
  const after = await hoursByStudent(
    marks.map((m) => m.studentId),
    rules,
  );
  const scolarite = await prisma.roleAssignment.findMany({
    where: { role: 'SCOLARITE', status: 'GRANTED' },
    select: { userId: true },
    distinct: ['userId'],
  });
  for (const [studentId, hours] of after) {
    const reached = stage(hours, rules.thresholdsHours);
    if (reached > stage(before.get(studentId) ?? 0, rules.thresholdsHours)) {
      const threshold = [...rules.thresholdsHours].sort((a, b) => a - b)[reached - 1]!;
      const student = r.students.find((s) => s.id === studentId)!;
      await notify(studentId, 'absence.threshold', {
        hours: String(hours),
        threshold: String(threshold),
      });
      for (const s of scolarite)
        await notify(s.userId, 'absence.threshold_staff', {
          student: student.name,
          hours: String(hours),
          threshold: String(threshold),
        });
    }
  }
  return { ok: true, saved: marks.length };
}

/** Marks inside the current semester. */
async function semesterRange() {
  const semester = await currentSemester();
  return semester ? { gte: semester.start, lte: semester.end } : undefined;
}

async function hoursByStudent(studentIds: string[], rules: AttendanceRules) {
  const range = await semesterRange();
  const rows = await prisma.attendance.findMany({
    where: { studentId: { in: studentIds }, ...(range ? { sessionDate: range } : {}) },
    select: { studentId: true, status: true, minutesLate: true },
  });
  return new Map(
    studentIds.map((id) => [
      id,
      unjustifiedHours(
        rows
          .filter((r) => r.studentId === id)
          .map((r) => ({ status: r.status as Mark, minutesLate: r.minutesLate })),
        rules,
      ),
    ]),
  );
}

/** A student's own page: hours against the thresholds, and the absences behind them. */
export async function studentSummary(userId: string) {
  const [rules, range] = await Promise.all([attendanceRules(), semesterRange()]);
  const rows = await prisma.attendance.findMany({
    where: {
      studentId: userId,
      status: { in: ['A', 'L'] },
      ...(range ? { sessionDate: range } : {}),
    },
    orderBy: { sessionDate: 'desc' },
    select: {
      id: true,
      sessionDate: true,
      status: true,
      minutesLate: true,
      sessionTemplate: {
        select: {
          type: true,
          element: { select: { name: true } },
          slot: { select: { start: true } },
        },
      },
    },
  });
  const records = rows.map((r) => ({ status: r.status as Mark, minutesLate: r.minutesLate }));
  const hours = unjustifiedHours(records, rules);
  return { rules, hours, stage: stage(hours, rules.thresholdsHours), rows };
}

/** Scolarité: every student with unjustified hours this semester, most first. */
export async function schoolOverview() {
  const [rules, range] = await Promise.all([attendanceRules(), semesterRange()]);
  const rows = await prisma.attendance.findMany({
    where: { status: { in: ['A', 'L'] }, ...(range ? { sessionDate: range } : {}) },
    select: {
      studentId: true,
      status: true,
      minutesLate: true,
      student: { select: { name: true, email: true } },
    },
  });
  const by = new Map<
    string,
    { name: string; email: string; records: { status: Mark; minutesLate: number }[] }
  >();
  for (const r of rows) {
    const e = by.get(r.studentId) ?? { name: r.student.name, email: r.student.email, records: [] };
    e.records.push({ status: r.status as Mark, minutesLate: r.minutesLate });
    by.set(r.studentId, e);
  }
  return {
    rules,
    students: [...by.entries()]
      .map(([id, e]) => {
        const hours = unjustifiedHours(e.records, rules);
        return {
          id,
          name: e.name,
          email: e.email,
          hours,
          stage: stage(hours, rules.thresholdsHours),
        };
      })
      .filter((s) => s.hours > 0)
      .sort((a, b) => b.hours - a.hours),
  };
}
