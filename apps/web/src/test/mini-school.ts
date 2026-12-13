// A small, separate school for database tests that change state (requests, publishing).
// Its own filière, classes, professors and rooms, with a random suffix, so the tests neither
// depend on nor disturb the demo data. remove() deletes everything it created.
import { randomBytes } from 'node:crypto';
import { prisma } from '@timelab/db';
import type { Session } from '@timelab/contracts';

export async function miniSchool() {
  const k = randomBytes(3).toString('hex').toUpperCase();
  const semester =
    (await prisma.semester.findFirst({ where: { active: true } })) ??
    (await prisma.semester.create({
      data: {
        code: `T-${k}`,
        name: 'Test',
        start: new Date('2026-09-01'),
        end: new Date('2027-01-31'),
        weeks: 14,
        active: true,
      },
    }));
  const type =
    (await prisma.professorType.findFirst()) ??
    (await prisma.professorType.create({
      data: { code: `T${k}`, name: 'Test', dailyLimitMinutes: 240 },
    }));
  const slots = await prisma.timeSlot.findMany({
    where: { mode: { isActive: true } },
    orderBy: [{ day: 'asc' }, { order: 'asc' }],
  });
  const slot = (day: Session['day'], order: number) =>
    slots.find((s) => s.day === day && s.order === order)!;

  const filiere = await prisma.filiere.create({ data: { code: `T${k}`, name: `Test ${k}` } });
  const year = await prisma.year.create({
    data: { filiereId: filiere.id, code: 'Y1', name: 'Y1' },
  });
  const room = await prisma.room.create({
    data: { name: `Salle T${k}`, kind: 'CLASSROOM', capacity: 40 },
  });
  const author = await prisma.user.findFirstOrThrow({
    where: { roles: { some: { role: 'COORDINATOR', status: 'GRANTED' } } },
  });

  const makeClass = async (code: string) => {
    const cls = await prisma.class.create({
      data: { yearId: year.id, code: `T${k}-${code}`, name: code },
    });
    const all = await prisma.group.create({
      data: { classId: cls.id, code: 'ALL', kind: 'CLASS', size: 30 },
    });
    const mod = await prisma.module.create({
      data: { classId: cls.id, code: 'M1', name: 'Module 1', semesterIndex: 1 },
    });
    const el = await prisma.element.create({
      data: { moduleId: mod.id, code: 'E1', name: 'Element 1' },
    });
    await prisma.elementBudget.create({ data: { elementId: el.id, type: 'CM', hours: 49 } });
    const prof = await prisma.professor.create({
      data: { name: `Pr. ${code} ${k}`, typeId: type.id },
    });
    await prisma.teachingAssignment.create({
      data: { elementId: el.id, type: 'CM', groupId: all.id, professorId: prof.id },
    });
    const timetable = await prisma.timetable.create({
      data: { classId: cls.id, semesterId: semester.id },
    });
    let n = 0;
    const session = (day: Session['day'], order: number, over: Partial<Session> = {}): Session => ({
      id: `new-${code}-${++n}`,
      elementId: el.id,
      moduleId: mod.id,
      type: 'CM',
      groupId: all.id,
      professorId: prof.id,
      roomId: room.id,
      remote: false,
      day,
      slotId: slot(day, order).id,
      ...over,
    });
    return { cls, all, mod, el, prof, timetable, session };
  };

  const remove = async () => {
    const classes = await prisma.class.findMany({
      where: { year: { filiereId: filiere.id } },
      select: { id: true },
    });
    const ids = classes.map((c) => c.id);
    await prisma.changeRequest.deleteMany({ where: { timetable: { classId: { in: ids } } } });
    await prisma.timetable.deleteMany({ where: { classId: { in: ids } } });
    await prisma.teachingAssignment.deleteMany({ where: { group: { classId: { in: ids } } } });
    await prisma.element.deleteMany({ where: { module: { classId: { in: ids } } } });
    await prisma.module.deleteMany({ where: { classId: { in: ids } } });
    await prisma.group.deleteMany({
      where: { classId: { in: ids }, parentGroupId: { not: null } },
    });
    await prisma.group.deleteMany({ where: { classId: { in: ids } } });
    await prisma.class.deleteMany({ where: { id: { in: ids } } });
    await prisma.year.deleteMany({ where: { filiereId: filiere.id } });
    await prisma.filiere.delete({ where: { id: filiere.id } });
    await prisma.professor.deleteMany({ where: { name: { endsWith: ` ${k}` } } });
    await prisma.room.delete({ where: { id: room.id } });
  };

  return { k, semester, room, author, makeClass, remove };
}
