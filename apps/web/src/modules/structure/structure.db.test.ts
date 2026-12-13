// Database tests for the structure API (D1-M3-02). The rule under test is FR-10: a coordinator
// writes only inside their filière; acting admins write everywhere. They run against the real
// Postgres (CI's service, or yours with DATABASE_URL set) and clean up after themselves.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '@timelab/db';
import type { CurrentUser } from '@timelab/contracts';
import { structureDeps as deps } from './structure';
import { createStructure, deleteStructure, updateStructure } from './structure-core';

const run = randomUUID().slice(0, 8);
const users: string[] = [];
const ids = {} as Record<
  | 'fA'
  | 'fB'
  | 'yA'
  | 'yB'
  | 'cA'
  | 'cB'
  | 'gA'
  | 'gB'
  | 'tdA'
  | 'mA'
  | 'eA'
  | 'eB'
  | 'type'
  | 'prof',
  string
>;
let coordA: CurrentUser;
let admin: CurrentUser;

async function actor(
  name: string,
  role: CurrentUser['roles'][number]['role'],
  scope: { scopeType: 'SCHOOL' | 'FILIERE'; scopeId: string | null },
): Promise<CurrentUser> {
  const u = await prisma.user.create({
    data: { name: `Test ${name}`, email: `${name}-${run}@db-test.example`, status: 'ACTIVE' },
  });
  users.push(u.id);
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    locale: 'fr',
    status: 'ACTIVE',
    roles: [{ role, ...scope }],
  };
}

const ok = (r: { ok: boolean }) => expect(r).toMatchObject({ ok: true });
const refused = (r: unknown, error: string) => expect(r).toMatchObject({ ok: false, error });

beforeAll(async () => {
  if (!process.env.DATABASE_URL) return;
  const fA = await prisma.filiere.create({ data: { code: `TA${run}`, name: 'Test A' } });
  const fB = await prisma.filiere.create({ data: { code: `TB${run}`, name: 'Test B' } });
  const yA = await prisma.year.create({ data: { filiereId: fA.id, code: 'Y1', name: 'Y1' } });
  const yB = await prisma.year.create({ data: { filiereId: fB.id, code: 'Y1', name: 'Y1' } });
  const cA = await prisma.class.create({ data: { yearId: yA.id, code: `CA${run}`, name: 'C' } });
  const cB = await prisma.class.create({
    data: { yearId: yB.id, code: `CB${run}`, name: 'C' },
  });
  const gA = await prisma.group.create({
    data: { classId: cA.id, code: 'ALL', kind: 'CLASS', size: 30 },
  });
  const gB = await prisma.group.create({
    data: { classId: cB.id, code: 'ALL', kind: 'CLASS', size: 30 },
  });
  const tdA = await prisma.group.create({
    data: { classId: cA.id, code: 'TD1', kind: 'TD', size: 15, parentGroupId: gA.id },
  });
  const mA = await prisma.module.create({
    data: { classId: cA.id, code: 'M1', name: 'M1', semesterIndex: 1 },
  });
  const mB = await prisma.module.create({
    data: { classId: cB.id, code: 'M1', name: 'M1', semesterIndex: 1 },
  });
  const eA = await prisma.element.create({ data: { moduleId: mA.id, code: 'E1', name: 'E1' } });
  const eB = await prisma.element.create({ data: { moduleId: mB.id, code: 'E1', name: 'E1' } });
  const type = await prisma.professorType.create({
    data: { code: `T${run}`, name: 'Test type', dailyLimitMinutes: 240 },
  });
  const prof = await prisma.professor.create({
    data: { name: 'Pr. Test', email: `prof-${run}@db-test.example`, typeId: type.id },
  });
  Object.assign(ids, {
    fA: fA.id,
    fB: fB.id,
    yA: yA.id,
    yB: yB.id,
    cA: cA.id,
    cB: cB.id,
    gA: gA.id,
    gB: gB.id,
    tdA: tdA.id,
    mA: mA.id,
    eA: eA.id,
    eB: eB.id,
    type: type.id,
    prof: prof.id,
  });
  coordA = await actor('coord-a', 'COORDINATOR', { scopeType: 'FILIERE', scopeId: fA.id });
  admin = await actor('admin', 'ADMIN_ACTING', { scopeType: 'SCHOOL', scopeId: null });
});

afterAll(async () => {
  if (!process.env.DATABASE_URL) return;
  await prisma.auditLog.deleteMany({ where: { actorId: { in: users } } });
  const filiereIds = [ids.fA, ids.fB].filter(Boolean);
  const classes = await prisma.class.findMany({
    where: { year: { filiereId: { in: filiereIds } } },
    select: { id: true },
  });
  const classIds = classes.map((c) => c.id);
  await prisma.teachingAssignment.deleteMany({ where: { group: { classId: { in: classIds } } } });
  await prisma.elementBudget.deleteMany({
    where: { element: { module: { classId: { in: classIds } } } },
  });
  await prisma.element.deleteMany({ where: { module: { classId: { in: classIds } } } });
  await prisma.module.deleteMany({ where: { classId: { in: classIds } } });
  // Children first: TP under TD under CLASS.
  for (const kind of ['TP', 'TD', 'CLASS'] as const)
    await prisma.group.deleteMany({ where: { classId: { in: classIds }, kind } });
  await prisma.class.deleteMany({ where: { id: { in: classIds } } });
  await prisma.year.deleteMany({ where: { filiereId: { in: filiereIds } } });
  await prisma.filiere.deleteMany({
    where: { OR: [{ id: { in: filiereIds } }, { code: { startsWith: `N${run}` } }] },
  });
  await prisma.room.deleteMany({ where: { name: { contains: run } } });
  await prisma.professor.deleteMany({ where: { email: { contains: run } } });
  await prisma.professorType.deleteMany({ where: { code: { contains: run } } });
  await prisma.user.deleteMany({ where: { id: { in: users } } });
  await prisma.$disconnect();
});

describe.skipIf(!process.env.DATABASE_URL)('structure API against the database', () => {
  it('a coordinator creates and edits inside their filière, and it is audited', async () => {
    const r = await createStructure(
      coordA,
      'class',
      { yearId: ids.yA, code: 'C2', name: 'Class 2' },
      deps,
    );
    ok(r);
    if (!r.ok) return;
    ok(
      await updateStructure(
        coordA,
        'class',
        r.id,
        { yearId: ids.yA, code: 'C2', name: 'Renamed' },
        deps,
      ),
    );
    const log = await prisma.auditLog.findMany({
      where: { entityId: r.id },
      orderBy: { at: 'asc' },
    });
    expect(log.map((l) => l.action)).toEqual(['structure.class.create', 'structure.class.update']);
    ok(await deleteStructure(coordA, 'class', r.id, deps));
  });

  it('a coordinator cannot create, edit or delete in another filière (403, audited)', async () => {
    refused(
      await createStructure(coordA, 'class', { yearId: ids.yB, code: 'X', name: 'X' }, deps),
      'FORBIDDEN',
    );
    refused(
      await updateStructure(
        coordA,
        'class',
        ids.cB,
        { yearId: ids.yB, code: `CB${run}`, name: 'Hacked' },
        deps,
      ),
      'FORBIDDEN',
    );
    refused(await deleteStructure(coordA, 'group', ids.gB, deps), 'FORBIDDEN');
    refused(
      await updateStructure(
        coordA,
        'filiere',
        ids.fB,
        { code: `TB${run}`, name: 'Hacked', language: 'FR' },
        deps,
      ),
      'FORBIDDEN',
    );
    const denied = await prisma.auditLog.count({
      where: { actorId: coordA.id, action: 'rbac.forbidden' },
    });
    expect(denied).toBeGreaterThanOrEqual(4);
    expect((await prisma.class.findUniqueOrThrow({ where: { id: ids.cB } })).name).toBe('C');
  });

  it('a coordinator cannot move their class into another filière', async () => {
    refused(
      await updateStructure(
        coordA,
        'class',
        ids.cA,
        { yearId: ids.yB, code: `CA${run}`, name: 'C' },
        deps,
      ),
      'FORBIDDEN',
    );
    expect((await prisma.class.findUniqueOrThrow({ where: { id: ids.cA } })).yearId).toBe(ids.yA);
  });

  it('records cannot point at another class (group parent, teaching assignment)', async () => {
    refused(
      await createStructure(
        coordA,
        'group',
        { classId: ids.cA, code: 'TDX', kind: 'TD', parentGroupId: ids.gB, size: 10 },
        deps,
      ),
      'INVALID_REFERENCE',
    );
    // Even an admin: the element of class A taught to a group of class B makes no sense.
    refused(
      await createStructure(
        admin,
        'teachingAssignment',
        { elementId: ids.eA, type: 'CM', groupId: ids.gB, professorId: ids.prof },
        deps,
      ),
      'INVALID_REFERENCE',
    );
    // A group cannot become its own ancestor.
    refused(
      await updateStructure(
        coordA,
        'group',
        ids.gA,
        { classId: ids.cA, code: 'ALL', kind: 'TD', parentGroupId: ids.tdA, size: 30 },
        deps,
      ),
      'INVALID_REFERENCE',
    );
  });

  it('acting admins write everywhere; creating a filière is theirs only', async () => {
    refused(
      await createStructure(
        coordA,
        'filiere',
        { code: `N${run}A`, name: 'New', language: 'FR' },
        deps,
      ),
      'FORBIDDEN',
    );
    ok(
      await createStructure(
        admin,
        'filiere',
        { code: `N${run}B`, name: 'New', language: 'EN' },
        deps,
      ),
    );
    ok(
      await updateStructure(
        admin,
        'class',
        ids.cB,
        { yearId: ids.yB, code: `CB${run}`, name: 'C' },
        deps,
      ),
    );
  });

  it('delete refuses anything still in use, with a clean error', async () => {
    const ta = await createStructure(
      coordA,
      'teachingAssignment',
      { elementId: ids.eA, type: 'TD', groupId: ids.tdA, professorId: ids.prof },
      deps,
    );
    ok(ta);
    refused(await deleteStructure(coordA, 'group', ids.tdA, deps), 'IN_USE'); // has an assignment
    refused(await deleteStructure(coordA, 'group', ids.gA, deps), 'IN_USE'); // has TD1
    refused(await deleteStructure(coordA, 'module', ids.mA, deps), 'IN_USE'); // has E1
    refused(await deleteStructure(admin, 'professor', ids.prof, deps), 'IN_USE');
    refused(await deleteStructure(admin, 'professorType', ids.type, deps), 'IN_USE');
    if (ta.ok) ok(await deleteStructure(coordA, 'teachingAssignment', ta.id, deps));
  });

  it('a duplicate code is refused cleanly', async () => {
    refused(
      await createStructure(
        coordA,
        'group',
        { classId: ids.cA, code: 'TD1', kind: 'TD', parentGroupId: ids.gA, size: 5 },
        deps,
      ),
      'DUPLICATE',
    );
  });

  it('rooms and professors: coordinators create, change only what no other filière uses', async () => {
    const room = await createStructure(
      coordA,
      'room',
      { name: `Salle ${run}`, kind: 'CLASSROOM', capacity: 30 },
      deps,
    );
    ok(room);
    if (room.ok)
      ok(
        await updateStructure(
          coordA,
          'room',
          room.id,
          { name: `Salle ${run}`, kind: 'LAB', capacity: 24 },
          deps,
        ),
      );
    // The shared professor teaches in filière B: coordinator A may not change them.
    await prisma.teachingAssignment.create({
      data: { elementId: ids.eB, type: 'CM', groupId: ids.gB, professorId: ids.prof },
    });
    refused(
      await updateStructure(
        coordA,
        'professor',
        ids.prof,
        { name: 'Renamed', email: `prof-${run}@db-test.example`, typeId: ids.type },
        deps,
      ),
      'FORBIDDEN',
    );
    // Professor types hold the daily limit (rule H1): admins only.
    refused(
      await createStructure(
        coordA,
        'professorType',
        { code: `X${run}`, name: 'X', dailyLimitMinutes: 600 },
        deps,
      ),
      'FORBIDDEN',
    );
  });

  it('invalid input never reaches the database', async () => {
    const r = await createStructure(
      coordA,
      'group',
      { classId: ids.cA, code: '', kind: 'XX', size: -1 },
      deps,
    );
    expect(r).toMatchObject({ ok: false, error: 'VALIDATION' });
    if (!r.ok)
      expect(Object.keys(r.fieldErrors ?? {})).toEqual(
        expect.arrayContaining(['code', 'kind', 'size']),
      );
  });
  it('class codes are unique across the whole school, ignoring case', async () => {
    // Class B's code, in filière A's year: refused, because CSV files find a class by code.
    refused(
      await createStructure(
        coordA,
        'class',
        { yearId: ids.yA, code: `cb${run}`, name: 'Copy' },
        deps,
      ),
      'DUPLICATE',
    );
    // The database refuses it too, for writers that skip the API (or race it).
    await expect(
      prisma.class.create({ data: { yearId: ids.yA, code: `cb${run}`, name: 'Copy' } }),
    ).rejects.toMatchObject({ code: 'P2002' });
    // Saving a class under its own code is fine.
    ok(
      await updateStructure(
        coordA,
        'class',
        ids.cA,
        { yearId: ids.yA, code: `CA${run}`, name: 'C' },
        deps,
      ),
    );
  });
});

describe.runIf(process.env.DATABASE_URL)('semesters (D2-M3-01)', () => {
  it('only admins write them, dates are checked, and one semester is active at a time', async () => {
    const before = await prisma.semester.findMany({
      where: { active: true },
      select: { id: true },
    });
    const input = {
      code: `S${run}`,
      name: 'Test semester',
      start: '2027-02-01',
      end: '2027-06-15',
      half: 'SPRING' as const,
      weeks: 14,
      active: true,
    };
    try {
      refused(await createStructure(coordA, 'semester', input, deps), 'FORBIDDEN');
      refused(
        await createStructure(admin, 'semester', { ...input, end: '2027-01-01' }, deps),
        'VALIDATION',
      );
      const r = await createStructure(admin, 'semester', input, deps);
      ok(r);
      const active = await prisma.semester.findMany({ where: { active: true } });
      expect(active.map((s) => s.code)).toEqual([`S${run}`]);
      expect(active[0]!.start.toISOString().slice(0, 10)).toBe('2027-02-01');
      // Another one saved unticked stays inactive while one is active…
      const second = await createStructure(
        admin,
        'semester',
        { ...input, code: `S${run}b`, active: false },
        deps,
      );
      ok(second);
      const state = async () =>
        (await prisma.semester.findMany({ where: { active: true } })).map((s) => s.code);
      expect(await state()).toEqual([`S${run}`]);
      // …and the school never ends up with none: unticking the only active one keeps it active.
      if (r.ok)
        ok(await updateStructure(admin, 'semester', r.id, { ...input, active: false }, deps));
      expect(await state()).toEqual([`S${run}`]);
      // With none active (as before this rule), the next save makes that semester the active one.
      await prisma.semester.updateMany({ data: { active: false } });
      if (second.ok)
        ok(
          await updateStructure(
            admin,
            'semester',
            second.id,
            { ...input, code: `S${run}b`, active: false },
            deps,
          ),
        );
      expect(await state()).toEqual([`S${run}b`]);
      if (second.ok) ok(await deleteStructure(admin, 'semester', second.id, deps));
      if (r.ok) ok(await deleteStructure(admin, 'semester', r.id, deps));
    } finally {
      await prisma.semester.deleteMany({ where: { code: { in: [`S${run}`, `S${run}b`] } } });
      await prisma.semester.updateMany({ data: { active: false } });
      await prisma.semester.updateMany({
        where: { id: { in: before.map((s) => s.id) } },
        data: { active: true },
      });
    }
  });
});
