// Loads what validateOps needs for one timetable (D2-M4-04). Owner: M4.
import 'server-only';
import { prisma } from '@timelab/db';
import { latestVersion, toSession } from './snapshot';
import { assignmentKey, type OpsContext } from './validate-ops';

export async function loadOpsContext(timetableId: string): Promise<OpsContext> {
  const timetable = await prisma.timetable.findUniqueOrThrow({ where: { id: timetableId } });
  const classId = timetable.classId;
  const version = await latestVersion(timetableId);
  const [base, groups, elements, assignments, professors, rooms, slots] = await Promise.all([
    version
      ? prisma.sessionTemplate.findMany({
          where: { versionId: version.id },
          include: { element: { select: { moduleId: true } } },
        })
      : Promise.resolve([]),
    prisma.group.findMany({ where: { classId }, select: { id: true } }),
    prisma.element.findMany({
      where: { module: { classId } },
      select: { id: true, moduleId: true },
    }),
    prisma.teachingAssignment.findMany({ where: { group: { classId } } }),
    prisma.professor.findMany({ select: { id: true } }),
    prisma.room.findMany({ select: { id: true } }),
    prisma.timeSlot.findMany({
      where: { mode: { isActive: true } },
      select: { id: true, day: true },
    }),
  ]);
  return {
    baseSessions: base.map(toSession),
    groupIds: new Set(groups.map((g) => g.id)),
    elementModule: new Map(elements.map((e) => [e.id, e.moduleId])),
    professorIds: new Set(professors.map((p) => p.id)),
    roomIds: new Set(rooms.map((r) => r.id)),
    slotDay: new Map(slots.map((s) => [s.id, s.day])),
    assignments: new Set(assignments.map(assignmentKey)),
  };
}
