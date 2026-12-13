// Published timetables per role (D3-M3-04, S-13, u04, u07). Owner: M3. Published data only.
//   Professor: their week across every class.
//   Student: their class, the sessions of their groups (and the groups above them).
//   Administration and coordinators: any class in scope, any published version.
import 'server-only';
import { prisma } from '@timelab/db';
import type { CurrentUser, Day } from '@timelab/contracts';
import { can, type ScopeRef } from '@/modules/accounts/rbac-core';

export type WeekItem = {
  id: string;
  type: 'CM' | 'TD' | 'TP';
  element: string;
  module: string;
  group: string;
  groupKind: 'CLASS' | 'TD' | 'TP';
  classCode: string;
  professor: string;
  room: string | null;
  remote: boolean;
  day: Day;
  slotId: string;
  start: string;
  end: string;
};
export type WeekSlot = { id: string; day: Day; start: string; end: string };

const include = {
  element: { select: { name: true, module: { select: { name: true } } } },
  group: { select: { code: true, kind: true, class: { select: { code: true } } } },
  professor: { select: { name: true } },
  room: { select: { name: true } },
  slot: { select: { start: true, end: true } },
} as const;

type Row = {
  id: string;
  type: 'CM' | 'TD' | 'TP';
  remote: boolean;
  day: Day;
  slotId: string;
  element: { name: string; module: { name: string } };
  group: { code: string; kind: 'CLASS' | 'TD' | 'TP'; class: { code: string } };
  professor: { name: string };
  room: { name: string } | null;
  slot: { start: string; end: string };
};
const toItem = (s: Row): WeekItem => ({
  id: s.id,
  type: s.type,
  element: s.element.name,
  module: s.element.module.name,
  group: s.group.code,
  groupKind: s.group.kind,
  classCode: s.group.class.code,
  professor: s.professor.name,
  room: s.room?.name ?? null,
  remote: s.remote,
  day: s.day,
  slotId: s.slotId,
  start: s.slot.start,
  end: s.slot.end,
});

export async function activeSlots(): Promise<WeekSlot[]> {
  return prisma.timeSlot.findMany({
    where: { mode: { isActive: true } },
    orderBy: [{ day: 'asc' }, { order: 'asc' }],
    select: { id: true, day: true, start: true, end: true },
  });
}

/** The current published version of each timetable this semester. */
async function currentVersionIds(semesterId: string, classIds?: string[]) {
  const timetables = await prisma.timetable.findMany({
    where: { semesterId, ...(classIds ? { classId: { in: classIds } } : {}) },
    select: { versions: { orderBy: { number: 'desc' }, take: 1, select: { id: true } } },
  });
  return timetables.flatMap((t) => t.versions.map((v) => v.id));
}

export async function professorWeek(userId: string, semesterId: string) {
  const prof = await prisma.professor.findUnique({ where: { userId } });
  if (!prof) return null;
  const versions = await currentVersionIds(semesterId);
  const rows = await prisma.sessionTemplate.findMany({
    where: { versionId: { in: versions }, professorId: prof.id },
    include,
  });
  return { name: prof.name, items: rows.map(toItem) };
}

export async function studentWeek(userId: string, semesterId: string) {
  const memberships = await prisma.studentGroup.findMany({
    where: { userId },
    select: {
      group: { select: { id: true, classId: true, class: { select: { code: true, name: true } } } },
    },
  });
  if (memberships.length === 0) return null;
  const classId = memberships[0]!.group.classId;
  const groups = await prisma.group.findMany({
    where: { classId },
    select: { id: true, parentGroupId: true },
  });
  const byId = new Map(groups.map((g) => [g.id, g]));
  const attended = new Set<string>();
  for (const m of memberships) {
    let g = byId.get(m.group.id);
    while (g && !attended.has(g.id)) {
      attended.add(g.id);
      g = g.parentGroupId ? byId.get(g.parentGroupId) : undefined;
    }
  }
  const versions = await currentVersionIds(semesterId, [classId]);
  const rows = await prisma.sessionTemplate.findMany({
    where: { versionId: { in: versions }, groupId: { in: [...attended] } },
    include,
  });
  return { classCode: memberships[0]!.group.class.code, items: rows.map(toItem) };
}

const ancestors = (c: { id: string; yearId: string; year: { filiereId: string } }): ScopeRef[] => [
  { scopeType: 'CLASS', scopeId: c.id },
  { scopeType: 'YEAR', scopeId: c.yearId },
  { scopeType: 'FILIERE', scopeId: c.year.filiereId },
  { scopeType: 'SCHOOL', scopeId: null },
];

/** Classes whose timetables this user may read as staff (not through their own groups). */
export async function readableClasses(user: CurrentUser) {
  const staff = user.roles.some((r) =>
    ['DIRECTION', 'ADMIN_ACTING', 'ADMIN_VIEWER', 'SCOLARITE', 'COORDINATOR'].includes(r.role),
  );
  if (!staff) return [];
  const classes = await prisma.class.findMany({
    orderBy: [{ year: { filiere: { code: 'asc' } } }, { code: 'asc' }],
    select: {
      id: true,
      code: true,
      name: true,
      yearId: true,
      year: { select: { filiereId: true } },
    },
  });
  return classes
    .filter((c) => {
      const a = ancestors(c);
      return can(user, 'read', { type: 'timetable', scope: a[0]! }, a);
    })
    .map((c) => ({ id: c.id, code: c.code, name: c.name, filiere: '' }));
}

export async function classWeek(classId: string, semesterId: string, number?: number) {
  const timetable = await prisma.timetable.findUnique({
    where: { classId_semesterId: { classId, semesterId } },
    select: {
      id: true,
      versions: {
        orderBy: { number: 'desc' },
        select: {
          id: true,
          number: true,
          publishedAt: true,
          publisher: { select: { name: true } },
        },
      },
    },
  });
  const versions = timetable?.versions ?? [];
  const version = versions.find((v) => v.number === number) ?? versions[0];
  const rows = version
    ? await prisma.sessionTemplate.findMany({ where: { versionId: version.id }, include })
    : [];
  return {
    versions: versions.map((v) => ({
      number: v.number,
      publishedAt: v.publishedAt.toISOString(),
      publisher: v.publisher.name,
    })),
    current: version?.number ?? null,
    items: rows.map(toItem),
  };
}
