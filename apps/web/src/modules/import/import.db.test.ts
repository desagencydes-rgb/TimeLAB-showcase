// Database tests for the CSV import (D2-M2-03). Run against the real Postgres with the demo
// seed (CI seeds it before the tests). They clean up after themselves.
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '@timelab/db';
import { CSV_TEMPLATE_NAMES, type CurrentUser } from '@timelab/contracts';
import { runImport } from './run';

const has = !!process.env.DATABASE_URL;
const run = randomUUID().slice(0, 6).toUpperCase();
const code = `IMP${run}`;
const users: string[] = [];
let direction: CurrentUser;
let coordinator: CurrentUser;

const file = (lang: 'en' | 'fr', name: string) =>
  readFileSync(new URL(`../../../public/templates/${lang}/${name}.csv`, import.meta.url), 'utf8');
const go = (
  user: CurrentUser,
  template: Parameters<typeof runImport>[1],
  text: string,
  commit = false,
) => runImport(user, template, text, Buffer.byteLength(text), commit);

async function actor(name: string, role: 'DIRECTION' | 'COORDINATOR', scopeId: string | null) {
  const u = await prisma.user.create({
    data: {
      name: `Import ${name}`,
      email: `import-${name}-${run}@db-test.example`,
      status: 'ACTIVE',
    },
  });
  users.push(u.id);
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    locale: 'fr',
    status: 'ACTIVE',
    roles: [{ role, scopeType: scopeId ? 'FILIERE' : 'SCHOOL', scopeId }],
  } as CurrentUser;
}

beforeAll(async () => {
  if (!has) return;
  direction = await actor('direction', 'DIRECTION', null);
  const sdbdia = await prisma.filiere.findUniqueOrThrow({ where: { code: 'SDBDIA' } });
  coordinator = await actor('coordinator', 'COORDINATOR', sdbdia.id);
});

afterAll(async () => {
  if (!has) return;
  const f = await prisma.filiere.findUnique({
    where: { code },
    include: { years: { include: { classes: true } } },
  });
  if (f) {
    const classIds = f.years.flatMap((y) => y.classes.map((c) => c.id));
    await prisma.teachingAssignment.deleteMany({ where: { group: { classId: { in: classIds } } } });
    await prisma.elementBudget.deleteMany({
      where: { element: { module: { classId: { in: classIds } } } },
    });
    await prisma.element.deleteMany({ where: { module: { classId: { in: classIds } } } });
    await prisma.module.deleteMany({ where: { classId: { in: classIds } } });
    await prisma.group.updateMany({
      where: { classId: { in: classIds } },
      data: { parentGroupId: null },
    });
    await prisma.group.deleteMany({ where: { classId: { in: classIds } } });
    await prisma.class.deleteMany({ where: { id: { in: classIds } } });
    await prisma.year.deleteMany({ where: { filiereId: f.id } });
    await prisma.filiere.delete({ where: { id: f.id } });
  }
  await prisma.room.deleteMany({ where: { name: { startsWith: `Room ${run}` } } });
  await prisma.auditLog.deleteMany({ where: { actorId: { in: users } } });
  await prisma.user.deleteMany({ where: { id: { in: users } } });
});

describe.skipIf(!has)('CSV import (D2-M2-03)', { timeout: 60_000 }, () => {
  it('IMPDB-01 the demo templates describe exactly the seeded data, in both languages', async () => {
    for (const lang of ['en', 'fr'] as const)
      for (const name of CSV_TEMPLATE_NAMES) {
        const report = await go(direction, name, file(lang, name));
        expect(report, `${lang}/${name}`).toMatchObject({ ok: true, committed: false, counts: {} });
      }
  });

  it('IMPDB-02 a new class imports in order; running it again changes nothing', async () => {
    const classes = `filiere_code,filiere_name,filiere_language,year_code,year_name,class_code,class_name\n${code},Import test,FR,CI1,Year 1,${code}-CI1,${code} CI1\n`;
    const groups = `class_code,group_code,kind,parent_group_code,size\n${code}-CI1,CI1,CLASS,,40\n${code}-CI1,TD1,TD,CI1,20\n${code}-CI1,TP1,TP,TD1,10\n`;
    const modules = `class_code,module_code,module_name,semester_index,element_code,element_name\n${code}-CI1,M1,Maths,1,M1A,Analysis\n${code}-CI1,M1,Maths,1,M1B,Algebra\n`;
    const budgets = `class_code,module_code,element_code,type,hours\n${code}-CI1,M1,M1A,CM,21\n${code}-CI1,M1,M1A,TD,10.5\n`;
    const assignments = `class_code,module_code,element_code,type,group_code,professor_email\n${code}-CI1,M1,M1A,CM,CI1,professor@demo.test\n`;
    const steps = [
      ['classes', classes, { filiere: 1, year: 1, class: 1 }],
      ['groups', groups, { group: 3 }],
      ['modules', modules, { module: 1, element: 2 }],
      ['element_budgets', budgets, { elementBudget: 2 }],
      ['teaching_assignments', assignments, { teachingAssignment: 1 }],
    ] as const;
    for (const [template, text, created] of steps) {
      const report = await go(direction, template, text, true);
      expect(report, template).toMatchObject({ ok: true, committed: true });
      if (report.ok)
        for (const [model, n] of Object.entries(created))
          expect(
            report.counts[model as keyof typeof report.counts]?.created,
            `${template} ${model}`,
          ).toBe(n);
    }
    for (const [template, text] of steps)
      expect(await go(direction, template, text)).toMatchObject({ ok: true, counts: {} });
    const tp = await prisma.group.findFirstOrThrow({
      where: { code: 'TP1', class: { code: `${code}-CI1` } },
      include: { parent: true },
    });
    expect(tp.parent?.code).toBe('TD1');
  });

  it('IMPDB-03 one bad row blocks the whole file, and the report names it', async () => {
    const before = await prisma.room.count();
    const text = `name,kind,capacity,equipment\nRoom ${run} A,CLASSROOM,30,projector;board\nRoom ${run} B,KITCHEN,30,\nRoom ${run} C,LAB,=1+1,\n`;
    const report = await go(direction, 'rooms', text, true);
    expect(report).toEqual({
      ok: false,
      errors: [{ row: 4, column: 'capacity', code: 'FORMULA' }],
    });
    const second = await go(direction, 'rooms', text.replace('=1+1', '25'), true);
    expect(second).toEqual({ ok: false, errors: [{ row: 3, column: 'kind', code: 'BAD_FORMAT' }] });
    expect(await prisma.room.count()).toBe(before);
  });

  it('IMPDB-04 a coordinator imports only inside their filière', async () => {
    const deis = `class_code,group_code,kind,parent_group_code,size\nDEIS-CI1,TDX${run},TD,CI1,10\n`;
    expect(await go(coordinator, 'groups', deis)).toEqual({
      ok: false,
      errors: [{ row: 2, code: 'OUT_OF_SCOPE' }],
    });
    const newFiliere = `filiere_code,filiere_name,filiere_language,year_code,year_name,class_code,class_name\nX${run},X,FR,CI1,Y,X${run}-CI1,X\n`;
    expect(await go(coordinator, 'classes', newFiliere)).toMatchObject({
      ok: false,
      errors: [{ row: 2, code: 'OUT_OF_SCOPE', column: 'filiere_code' }],
    });
  });
});
