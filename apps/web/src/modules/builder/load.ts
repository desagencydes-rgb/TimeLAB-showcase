// Reads of the weekly builder (D2-M3-02). Owner: M3.
// Only classes the user may write timetables for; the permission is checked again by every action.
import 'server-only';
import { semesterIndexesOf, type SemesterHalf } from '@timelab/contracts';
import { prisma } from '@timelab/db';
import type { CurrentUser, Op, Snapshot } from '@timelab/contracts';
import { can, type ScopeRef } from '@/modules/accounts/rbac-core';
import { audit } from '@/modules/audit';
import { getDraft, loadSnapshot } from '@/modules/requests';
import { latestVersion } from '@/modules/requests/snapshot';

export const classScope = (c: { id: string; yearId: string; year: { filiereId: string } }) => {
  const scope: ScopeRef = { scopeType: 'CLASS', scopeId: c.id };
  const ancestors: ScopeRef[] = [
    scope,
    { scopeType: 'YEAR', scopeId: c.yearId },
    { scopeType: 'FILIERE', scopeId: c.year.filiereId },
    { scopeType: 'SCHOOL', scopeId: null },
  ];
  return { scope, ancestors };
};

/** Classes whose timetable this user may edit, by filière then code. */
export async function writableClasses(user: CurrentUser) {
  const classes = await prisma.class.findMany({
    orderBy: [{ year: { filiere: { code: 'asc' } } }, { code: 'asc' }],
    select: {
      id: true,
      code: true,
      name: true,
      yearId: true,
      year: { select: { filiereId: true, filiere: { select: { code: true } } } },
    },
  });
  return classes
    .filter((c) => {
      const { scope, ancestors } = classScope(c);
      return can(user, 'write', { type: 'timetable', scope }, ancestors);
    })
    .map((c) => ({ id: c.id, code: c.code, name: c.name, filiere: c.year.filiere.code }));
}

export async function canWriteClass(user: CurrentUser, classId: string) {
  const c = await prisma.class.findUnique({
    where: { id: classId },
    select: { id: true, yearId: true, year: { select: { filiereId: true } } },
  });
  if (!c) return false;
  const { scope, ancestors } = classScope(c);
  return can(user, 'write', { type: 'timetable', scope }, ancestors);
}

/** The semester timetables are built for: the active one, else the latest. */
export async function currentSemester() {
  return (
    (await prisma.semester.findFirst({ where: { active: true }, orderBy: { start: 'desc' } })) ??
    (await prisma.semester.findFirst({ orderBy: { start: 'desc' } }))
  );
}

export type BuilderData = {
  timetableId: string;
  classId: string;
  classCode: string;
  className: string;
  semester: { id: string; code: string; name: string; weeks: number; half: SemesterHalf };
  versionNumber: number | null;
  base: Snapshot;
  ops: Op[];
  elements: { id: string; code: string; name: string; moduleId: string; moduleName: string }[];
  assignments: {
    elementId: string;
    type: 'CM' | 'TD' | 'TP';
    groupId: string;
    professorId: string;
  }[];
  open: { id: string; status: string; submittedAt: string | null }[];
};

/** Everything the builder shows for one class. Creates the empty timetable on first open. */
export async function loadBuilder(
  user: CurrentUser,
  classId: string,
  semesterId: string,
): Promise<BuilderData | null> {
  if (!(await canWriteClass(user, classId))) return null;
  const [cls, semester] = await Promise.all([
    prisma.class.findUniqueOrThrow({ where: { id: classId } }),
    prisma.semester.findUniqueOrThrow({ where: { id: semesterId } }),
  ]);
  let timetable = await prisma.timetable.findUnique({
    where: { classId_semesterId: { classId, semesterId } },
  });
  if (!timetable) {
    timetable = await prisma.timetable.upsert({
      where: { classId_semesterId: { classId, semesterId } },
      update: {},
      create: { classId, semesterId },
    });
    await audit({
      actorId: user.id,
      action: 'timetable.create',
      entity: 'Timetable',
      entityId: timetable.id,
      after: { classId, semesterId },
    });
  }
  const halfIndexes = semesterIndexesOf(semester.half);
  const [base, draft, version, modules, assignments, open] = await Promise.all([
    loadSnapshot(classId, semesterId),
    getDraft(timetable.id, user.id),
    latestVersion(timetable.id),
    prisma.module.findMany({
      // The palette offers this half's modules only: S1, S3, S5… in autumn, S2, S4, S6… in spring.
      where: { classId, semesterIndex: { in: halfIndexes } },
      orderBy: { code: 'asc' },
      include: { elements: { orderBy: { code: 'asc' } } },
    }),
    prisma.teachingAssignment.findMany({
      where: { group: { classId }, element: { module: { semesterIndex: { in: halfIndexes } } } },
    }),
    prisma.changeRequest.findMany({
      where: {
        timetableId: timetable.id,
        status: { in: ['SUBMITTED', 'PENDING', 'APPROVED', 'CHANGES_REQUESTED'] },
      },
      orderBy: { createdAt: 'desc' },
      select: { id: true, status: true, submittedAt: true },
    }),
  ]);
  return {
    timetableId: timetable.id,
    classId,
    classCode: cls.code,
    className: cls.name,
    semester: {
      id: semester.id,
      code: semester.code,
      name: semester.name,
      weeks: semester.weeks,
      half: semester.half,
    },
    versionNumber: version?.number ?? null,
    base,
    ops: draft.ops,
    elements: modules.flatMap((m) =>
      m.elements.map((e) => ({
        id: e.id,
        code: e.code,
        name: e.name,
        moduleId: m.id,
        moduleName: m.name,
      })),
    ),
    assignments: assignments.map((a) => ({
      elementId: a.elementId,
      type: a.type,
      groupId: a.groupId,
      professorId: a.professorId,
    })),
    open: open.map((r) => ({
      id: r.id,
      status: r.status,
      submittedAt: r.submittedAt?.toISOString() ?? null,
    })),
  };
}
