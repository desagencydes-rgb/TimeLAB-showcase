// Demo data loader (D4-M2). Owner: M2.
// "Load demo data" replaces the school's structure and timetables with the ENSIASD 2026-2027
// dataset (dataset.ts); "Revert to new" empties them again, as on a clean install. Both leave
// every account, the Direction, the settings and the time grid alone, and run in one transaction:
// all or nothing. Only the Direction may run them (the actions check), only where the loader is
// switched on (never by default in production), and both write an audit row.
import 'server-only';
import { createHash } from 'node:crypto';
import { prisma, type Prisma } from '@timelab/db';
import { PROFESSOR_DAILY_LIMIT_MINUTES, WEEKS, demoPlan } from './plan';

/** On in development, off in a production build unless DEMO_LOADER=on; DEMO_LOADER=off forces it off. */
export function demoLoaderEnabled(): boolean {
  const v = process.env.DEMO_LOADER;
  if (v === 'on') return true;
  if (v === 'off') return false;
  return process.env.NODE_ENV !== 'production';
}

type Db = Prisma.TransactionClient;

export type DemoCounts = {
  filieres: number;
  classes: number;
  professors: number;
  rooms: number;
  timetables: number;
  sessions: number;
};

/** Empties everything the setup guide asks for, in the order the foreign keys allow. */
async function wipe(db: Db) {
  await db.attendance.deleteMany();
  await db.changeRequest.deleteMany({ where: { type: 'TIMETABLE' } });
  await db.timetable.deleteMany(); // its versions and sessions go with it
  await db.teachingAssignment.deleteMany();
  await db.elementBudget.deleteMany();
  await db.element.deleteMany();
  await db.module.deleteMany();
  await db.studentGroup.deleteMany();
  await db.group.deleteMany({ where: { parentGroupId: { not: null } } });
  await db.group.deleteMany();
  await db.class.deleteMany();
  await db.year.deleteMany();
  await db.filiere.deleteMany();
  await db.availability.deleteMany();
  await db.professor.deleteMany();
  await db.professorType.deleteMany();
  await db.room.deleteMany();
  await db.semester.deleteMany();
  // Coordinators, delegates and students were scoped to a filière, year, class or group.
  await db.roleAssignment.deleteMany({ where: { scopeType: { not: 'SCHOOL' } } });
}

export async function revertToNew(actorId: string): Promise<void> {
  await prisma.$transaction(wipe, { timeout: 120_000, maxWait: 20_000 });
  await prisma.auditLog.create({
    data: { actorId, action: 'demo.revert', entity: 'Demo', entityId: 'new' },
  });
}

export async function loadDemoData(actorId: string): Promise<DemoCounts> {
  const slots = await prisma.timeSlot.findMany({ where: { mode: { code: 'NORMAL' } } });
  if (slots.length === 0) throw new Error('DEMO_NO_TIME_GRID');
  const slotId = (day: string, order: number) => {
    const s = slots.find((x) => x.day === day && x.order === order);
    if (!s) throw new Error(`DEMO_NO_SLOT ${day} ${order}`);
    return s.id;
  };
  const plan = demoPlan();

  const counts = await prisma.$transaction(
    async (db) => {
      await wipe(db);
      // Sessions of the year: autumn (active) and spring (its dates are estimates).
      const autumn = await db.semester.create({
        data: {
          code: 'AUT-2026',
          name: "Session d'automne 2026-2027",
          half: 'AUTUMN',
          start: new Date('2026-09-07'),
          end: new Date('2027-01-23'),
          weeks: WEEKS,
          active: true,
        },
      });
      await db.semester.create({
        data: {
          code: 'SPR-2027',
          name: 'Session de printemps 2026-2027',
          half: 'SPRING',
          start: new Date('2027-02-01'),
          end: new Date('2027-06-12'),
          weeks: WEEKS,
          active: false,
        },
      });
      const type = await db.professorType.create({
        data: {
          code: 'PA',
          name: 'Professeur assistant (PA)',
          dailyLimitMinutes: PROFESSOR_DAILY_LIMIT_MINUTES,
        },
      });

      await db.filiere.createMany({ data: plan.filieres });
      await db.year.createMany({ data: plan.years });
      await db.class.createMany({ data: plan.classes });
      // Parents first: the class group, then its TP groups.
      await db.group.createMany({ data: plan.groups.filter((g) => g.parentGroupId === null) });
      await db.group.createMany({ data: plan.groups.filter((g) => g.parentGroupId !== null) });
      await db.professor.createMany({
        data: plan.professors.map((p) => ({ ...p, typeId: type.id })),
      });
      await db.room.createMany({ data: plan.rooms });
      await db.module.createMany({ data: plan.modules });
      await db.element.createMany({ data: plan.elements });
      await db.elementBudget.createMany({ data: plan.budgets });
      await db.teachingAssignment.createMany({ data: plan.assignments });

      let sessions = 0;
      for (const t of plan.timetables) {
        const rows = t.sessions.map(({ order, ...s }) => ({ ...s, slotId: slotId(s.day, order) }));
        const timetable = await db.timetable.create({
          data: { classId: t.classId, semesterId: autumn.id },
        });
        const version = await db.timetableVersion.create({
          data: {
            timetableId: timetable.id,
            number: 1,
            publishedBy: actorId,
            hash: createHash('sha256').update(JSON.stringify(rows)).digest('hex'),
          },
        });
        await db.sessionTemplate.createMany({
          data: rows.map((r) => ({ ...r, versionId: version.id })),
        });
        sessions += rows.length;
      }
      return {
        filieres: plan.filieres.length,
        classes: plan.classes.length,
        professors: plan.professors.length,
        rooms: plan.rooms.length,
        timetables: plan.timetables.length,
        sessions,
      } satisfies DemoCounts;
    },
    { timeout: 120_000, maxWait: 20_000 },
  );

  await prisma.auditLog.create({
    data: {
      actorId,
      action: 'demo.load',
      entity: 'Demo',
      entityId: 'ensiasd-2026-2027',
      after: counts,
    },
  });
  return counts;
}
