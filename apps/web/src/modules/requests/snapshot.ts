// Snapshot loader (D2-M4-03). Owner: M4.
// Everything check() and budgetReport() need for one class and semester, school-wide:
//   - the class's sessions: its latest published version, plus the draft ops if given;
//   - every published session of OTHER classes in the same semester that shares a professor or
//     a room the class can use, so H1, H2 and H7 see the whole school;
//   - budgets, availability, the active time grid and the rule settings.
// "Can use" means the professors of the class's teaching assignments plus any professor already
// placed, and every room: the builder runs check() in the browser on this same snapshot after
// each edit, so whatever the placement dialog offers must already be in it.
import 'server-only';
import { semesterIndexesOf } from '@timelab/contracts';
import { prisma } from '@timelab/db';
import type { LoadSnapshotFn, Session, Snapshot } from '@timelab/contracts';
import { getSetting } from '../settings';
import { applyOps } from './apply-ops';

const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

type StoredSession = {
  id: string;
  elementId: string;
  type: Session['type'];
  groupId: string;
  professorId: string;
  roomId: string | null;
  remote: boolean;
  day: Session['day'];
  slotId: string;
  element: { moduleId: string };
};

export const toSession = (s: StoredSession): Session => ({
  id: s.id,
  elementId: s.elementId,
  moduleId: s.element.moduleId,
  type: s.type,
  groupId: s.groupId,
  professorId: s.professorId,
  roomId: s.roomId,
  remote: s.remote,
  day: s.day,
  slotId: s.slotId,
});

/** The latest published version of a timetable, or null before the first publish. */
export async function latestVersion(timetableId: string) {
  return prisma.timetableVersion.findFirst({
    where: { timetableId },
    orderBy: { number: 'desc' },
    select: { id: true, number: true, hash: true },
  });
}

export const loadSnapshot: LoadSnapshotFn = async (classId, semesterId, ops = []) => {
  const { half: semesterHalf } = await prisma.semester.findUniqueOrThrow({
    where: { id: semesterId },
    select: { half: true },
  });
  const [timetable, semester, groups, modules, assignments, rooms, slots, remoteCap, warnMargin] =
    await Promise.all([
      prisma.timetable.findUnique({ where: { classId_semesterId: { classId, semesterId } } }),
      prisma.semester.findUniqueOrThrow({ where: { id: semesterId } }),
      prisma.group.findMany({ where: { classId } }),
      prisma.module.findMany({
        // Only the modules taught in this half of the year (odd module semesters in autumn).
        where: { classId, semesterIndex: { in: semesterIndexesOf(semesterHalf) } },
        include: { elements: { include: { budgets: true } } },
      }),
      prisma.teachingAssignment.findMany({
        where: { group: { classId } },
        select: { professorId: true },
      }),
      prisma.room.findMany(),
      prisma.timeSlot.findMany({
        where: { mode: { isActive: true } },
        orderBy: [{ day: 'asc' }, { order: 'asc' }],
      }),
      getSetting<number>('rules.remoteCapPercent'),
      getSetting<number>('rules.remoteWarnMarginPoints'),
    ]);

  const version = timetable ? await latestVersion(timetable.id) : null;
  const published = version
    ? (
        await prisma.sessionTemplate.findMany({
          where: { versionId: version.id },
          include: { element: { select: { moduleId: true } } },
        })
      ).map(toSession)
    : [];
  const sessions = applyOps(published, ops);

  const profIds = [
    ...new Set([...assignments.map((a) => a.professorId), ...sessions.map((s) => s.professorId)]),
  ];

  // The current published version of every other class's timetable this semester.
  const others = await prisma.timetable.findMany({
    where: { semesterId, NOT: { classId } },
    select: { versions: { orderBy: { number: 'desc' }, take: 1, select: { id: true } } },
  });
  const otherVersionIds = others.flatMap((t) => t.versions.map((v) => v.id));
  const roomIds = rooms.map((r) => r.id);
  const [otherSessions, professors, availability] = await Promise.all([
    otherVersionIds.length
      ? prisma.sessionTemplate.findMany({
          where: {
            versionId: { in: otherVersionIds },
            OR: [{ professorId: { in: profIds } }, { roomId: { in: roomIds } }],
          },
          include: { element: { select: { moduleId: true } } },
        })
      : Promise.resolve([]),
    prisma.professor.findMany({ where: { id: { in: profIds } }, include: { type: true } }),
    prisma.availability.findMany({ where: { professorId: { in: profIds } } }),
  ]);

  // Other classes' groups never share students with this class: only their own ids matter, and
  // check() reads them for H3 only within the class. Their professors may be outside profIds
  // when only a room is shared; H1/H2 ignore a professor they don't know, which is right here.
  const snapshot: Snapshot = {
    classId,
    semesterWeeks: semester.weeks,
    sessions,
    otherSessions: otherSessions.map(toSession),
    professors: professors.map((p) => ({
      id: p.id,
      name: p.name,
      dailyLimitMinutes: p.type.dailyLimitMinutes,
    })),
    groups: groups.map((g) => ({
      id: g.id,
      code: g.code,
      kind: g.kind,
      parentGroupId: g.parentGroupId,
      size: g.size,
    })),
    rooms: rooms.map((r) => ({ id: r.id, name: r.name, kind: r.kind, capacity: r.capacity })),
    modules: modules.map((m) => ({ id: m.id, name: m.name })),
    elements: modules.flatMap((m) => m.elements.map((e) => ({ id: e.id, name: e.name }))),
    budgets: modules.flatMap((m) =>
      m.elements.flatMap((e) =>
        e.budgets.map((b) => ({ elementId: e.id, moduleId: m.id, type: b.type, hours: b.hours })),
      ),
    ),
    availability: availability.map((a) => ({
      professorId: a.professorId,
      day: a.day,
      slotId: a.slotId,
      level: a.level,
    })),
    slots: slots.map((s) => ({
      id: s.id,
      day: s.day,
      start: s.start,
      end: s.end,
      minutes: toMinutes(s.end) - toMinutes(s.start),
    })),
    settings: { remoteCapPercent: remoteCap, remoteWarnMarginPoints: warnMargin },
  };
  return snapshot;
};
