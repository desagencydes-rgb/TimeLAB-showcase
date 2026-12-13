import 'server-only';
import { prisma } from '@timelab/db';
import { setupSteps } from './checklist';

export async function loadSetup() {
  const [
    activeSemester,
    semesters,
    professorTypes,
    classesWithGroups,
    rooms,
    professors,
    assignments,
    coordinators,
    publishedVersions,
  ] = await Promise.all([
    prisma.semester.count({ where: { active: true } }),
    prisma.semester.count(),
    prisma.professorType.count(),
    prisma.class.count({ where: { groups: { some: {} } } }),
    prisma.room.count(),
    prisma.professor.count(),
    prisma.teachingAssignment.count(),
    prisma.roleAssignment.count({ where: { role: 'COORDINATOR', status: 'GRANTED' } }),
    prisma.timetableVersion.count(),
  ]);
  return setupSteps({
    activeSemester,
    semesters,
    professorTypes,
    classesWithGroups,
    rooms,
    professors,
    assignments,
    coordinators,
    publishedVersions,
  });
}

/** Counters for the home page: work waiting for this administrator. */
export async function adminCounters() {
  const [accountRequests, openRequests] = await Promise.all([
    prisma.roleAssignment.count({ where: { status: 'REQUESTED' } }),
    prisma.changeRequest.count({ where: { status: { in: ['PENDING', 'SUBMITTED'] } } }),
  ]);
  return { accountRequests, openRequests };
}
