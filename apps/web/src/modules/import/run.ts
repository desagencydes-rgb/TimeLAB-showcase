// The import's database side (D2-M2-03). Owner: M2.
// Dry run: plan against the current data. Commit: the same plan computed again inside one
// transaction, from the same uploaded file, and applied there: all rows or none.
// Inside the transaction only `tx` is used (never the global client: the local database has one
// connection, which the transaction holds).
import 'server-only';
import { prisma, type Prisma } from '@timelab/db';
import type { CsvTemplateName, CurrentUser } from '@timelab/contracts';
import { can, type ScopeRef } from '@/modules/accounts/rbac-core';
import { readTemplate, type RowError } from './csv';
import { planImport, type Access, type Counts, type Model, type Op, type Snapshot } from './plan';

export type ImportReport =
  | { ok: true; committed: boolean; rows: number; counts: Counts }
  | { ok: false; errors: RowError[] };

type Db = Prisma.TransactionClient;
const SCHOOL: ScopeRef = { scopeType: 'SCHOOL', scopeId: null };

export async function loadSnapshot(db: Db): Promise<Snapshot> {
  const [
    filieres,
    years,
    classes,
    groups,
    modules,
    elements,
    budgets,
    rooms,
    professors,
    types,
    assignments,
  ] = await Promise.all([
    db.filiere.findMany({ select: { id: true, code: true, name: true, language: true } }),
    db.year.findMany({ select: { id: true, filiereId: true, code: true, name: true } }),
    db.class.findMany({ select: { id: true, yearId: true, code: true, name: true } }),
    db.group.findMany({
      select: { id: true, classId: true, code: true, kind: true, parentGroupId: true, size: true },
    }),
    db.module.findMany({
      select: { id: true, classId: true, code: true, name: true, semesterIndex: true },
    }),
    db.element.findMany({ select: { id: true, moduleId: true, code: true, name: true } }),
    db.elementBudget.findMany({ select: { id: true, elementId: true, type: true, hours: true } }),
    db.room.findMany({
      select: { id: true, name: true, kind: true, capacity: true, equipment: true },
    }),
    db.professor.findMany({
      select: { id: true, name: true, email: true, staffNumber: true, typeId: true },
    }),
    db.professorType.findMany({ select: { id: true, code: true } }),
    db.teachingAssignment.findMany({
      select: { elementId: true, type: true, groupId: true, professorId: true },
    }),
  ]);
  return {
    filieres,
    years,
    classes,
    groups,
    modules,
    elements,
    budgets,
    rooms,
    professors,
    professorTypes: types,
    assignments,
  };
}

export function accessOf(user: CurrentUser, snap: Snapshot): Access {
  const school = can(user, 'write', { type: 'structure', scope: SCHOOL }, [SCHOOL]);
  const filieres = new Set(
    snap.filieres
      .filter((f) => {
        const scope: ScopeRef = { scopeType: 'FILIERE', scopeId: f.id };
        return can(user, 'write', { type: 'structure', scope }, [scope, SCHOOL]);
      })
      .map((f) => f.id),
  );
  return { school, filieres };
}

const ID_FIELDS = [
  'filiereId',
  'yearId',
  'classId',
  'parentGroupId',
  'moduleId',
  'elementId',
  'groupId',
  'professorId',
  'typeId',
] as const;

async function applyOps(tx: Db, ops: Op[]) {
  const real = new Map<string, string>();
  const resolve = (data: Record<string, unknown>) => {
    const out = { ...data };
    for (const f of ID_FIELDS) {
      const v = out[f];
      if (typeof v === 'string' && v.startsWith('new:')) out[f] = real.get(v);
    }
    return out;
  };
  for (const op of ops) {
    const model = tx[op.model as Model] as unknown as {
      create(a: { data: unknown; select: { id: true } }): Promise<{ id: string }>;
      update(a: { where: { id: string }; data: unknown }): Promise<unknown>;
    };
    if (op.create) {
      const created = await model.create({ data: resolve(op.data), select: { id: true } });
      real.set(op.id, created.id);
    } else {
      await model.update({ where: { id: op.id }, data: resolve(op.data) });
    }
  }
}

class PlanRefused extends Error {
  constructor(readonly errors: RowError[]) {
    super('IMPORT_REFUSED');
  }
}

export async function runImport(
  user: CurrentUser,
  template: CsvTemplateName,
  text: string,
  bytes: number,
  commit: boolean,
): Promise<ImportReport> {
  const read = readTemplate(template, text, bytes);
  if (!read.ok) return read;

  if (!commit) {
    const snap = await loadSnapshot(prisma);
    const plan = planImport(template, read.rows, snap, accessOf(user, snap));
    return plan.ok ? { ok: true, committed: false, rows: plan.rows, counts: plan.counts } : plan;
  }

  try {
    return await prisma.$transaction(
      async (tx) => {
        const snap = await loadSnapshot(tx);
        const plan = planImport(template, read.rows, snap, accessOf(user, snap));
        if (!plan.ok) throw new PlanRefused(plan.errors);
        await applyOps(tx, plan.ops);
        await tx.auditLog.create({
          data: {
            actorId: user.id,
            action: `import.${template}`,
            entity: 'Import',
            entityId: template,
            after: { rows: plan.rows, counts: plan.counts } as Prisma.InputJsonValue,
          },
        });
        return { ok: true as const, committed: true, rows: plan.rows, counts: plan.counts };
      },
      { timeout: 120_000, maxWait: 15_000 },
    );
  } catch (e) {
    if (e instanceof PlanRefused) return { ok: false, errors: e.errors };
    throw e;
  }
}
