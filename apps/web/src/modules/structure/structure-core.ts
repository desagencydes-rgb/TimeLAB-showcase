// School structure API (D1-M3-02, S-05, FR-10, FR-11). Owner: M3.
// Create, update and delete-if-unused for every structure entity, with the permission checked
// on the server for the record's place in the school AND, on update, for where it moves to.
// No Next.js here (no cookies, no redirects), so the database tests can call it directly;
// actions.ts wires it to the signed-in user.
//
// Who may write what (FR-10):
//   - Filières, years, classes, groups, modules, elements, budgets, teaching assignments:
//     a coordinator inside their own filière; acting admins and the Direction everywhere.
//     Creating or deleting a filière itself is school-level (admins only); a coordinator may
//     rename their own filière.
//   - Rooms and professors are shared by the whole school. A coordinator may create them, and
//     change or delete one only while no other filière uses it (sessions, teaching assignments).
//   - Professor types carry the daily teaching limit (rule H1), so only admins change them.
import { Prisma, prisma } from '@timelab/db';
import {
  ClassInput,
  ElementBudgetInput,
  ElementInput,
  FiliereInput,
  GroupInput,
  ModuleInput,
  ProfessorInput,
  ProfessorTypeInput,
  RoomInput,
  SemesterInput,
  TeachingAssignmentInput,
  YearInput,
  type AuditFn,
  type CurrentUser,
} from '@timelab/contracts';
import type { z } from 'zod';
import { can, type ScopeRef } from '@/modules/accounts/rbac-core';

export type StructureEntity =
  | 'filiere'
  | 'year'
  | 'class'
  | 'group'
  | 'module'
  | 'element'
  | 'elementBudget'
  | 'room'
  | 'professorType'
  | 'professor'
  | 'teachingAssignment'
  | 'semester';

export type StructureError =
  'FORBIDDEN' | 'VALIDATION' | 'NOT_FOUND' | 'DUPLICATE' | 'IN_USE' | 'INVALID_REFERENCE';

export type StructureResult =
  | { ok: true; id: string }
  | { ok: false; error: StructureError; fieldErrors?: Record<string, string[]> };

export type StructureDeps = {
  resolveAncestors: (scope: ScopeRef) => Promise<ScopeRef[]>;
  audit: AuditFn;
};

const SCHOOL: ScopeRef = { scopeType: 'SCHOOL', scopeId: null };
const filiere = (id: string): ScopeRef => ({ scopeType: 'FILIERE', scopeId: id });

/** Thrown inside an operation to end it with a clean error. */
class Refused extends Error {
  constructor(readonly error: StructureError) {
    super(error);
  }
}

// ── Where a record lives ─────────────────────────────────────────────
// Every structure record belongs to exactly one filière (except school-level ones). These look
// it up from the parent ids in an input, so a parent that does not exist refuses the write.

async function filiereOfYear(yearId: string) {
  const y = await prisma.year.findUnique({ where: { id: yearId }, select: { filiereId: true } });
  if (!y) throw new Refused('INVALID_REFERENCE');
  return y.filiereId;
}
async function filiereOfClass(classId: string) {
  const c = await prisma.class.findUnique({
    where: { id: classId },
    select: { year: { select: { filiereId: true } } },
  });
  if (!c) throw new Refused('INVALID_REFERENCE');
  return c.year.filiereId;
}
async function classOfModule(moduleId: string) {
  const m = await prisma.module.findUnique({ where: { id: moduleId }, select: { classId: true } });
  if (!m) throw new Refused('INVALID_REFERENCE');
  return m.classId;
}
async function classOfElement(elementId: string) {
  const e = await prisma.element.findUnique({
    where: { id: elementId },
    select: { module: { select: { classId: true } } },
  });
  if (!e) throw new Refused('INVALID_REFERENCE');
  return e.module.classId;
}
async function classOfGroup(groupId: string) {
  const g = await prisma.group.findUnique({ where: { id: groupId }, select: { classId: true } });
  if (!g) throw new Refused('INVALID_REFERENCE');
  return g.classId;
}

/**
 * Groups, modules and elements stay in their class: their children (TP groups, elements,
 * teaching assignments) are tied to that class. To move one, create it in the other class.
 */
async function sameClassAsBefore(
  kind: 'group' | 'module' | 'element',
  id: string,
  classId: string,
) {
  const before =
    kind === 'group'
      ? (await prisma.group.findUnique({ where: { id }, select: { classId: true } }))?.classId
      : kind === 'module'
        ? (await prisma.module.findUnique({ where: { id }, select: { classId: true } }))?.classId
        : (
            await prisma.element.findUnique({
              where: { id },
              select: { module: { select: { classId: true } } },
            })
          )?.module.classId;
  if (before && before !== classId) throw new Refused('INVALID_REFERENCE');
}

/** Filières that use a room or a professor (through sessions or teaching assignments). */
async function filieresUsing(kind: 'room' | 'professor', id: string): Promise<Set<string>> {
  const sessionWhere = kind === 'room' ? { roomId: id } : { professorId: id };
  const sessions = await prisma.sessionTemplate.findMany({
    where: sessionWhere,
    select: { group: { select: { class: { select: { year: { select: { filiereId: true } } } } } } },
    distinct: ['groupId'],
  });
  const out = new Set(sessions.map((s) => s.group.class.year.filiereId));
  if (kind === 'professor') {
    const tas = await prisma.teachingAssignment.findMany({
      where: { professorId: id },
      select: {
        group: { select: { class: { select: { year: { select: { filiereId: true } } } } } },
      },
      distinct: ['groupId'],
    });
    for (const t of tas) out.add(t.group.class.year.filiereId);
  }
  return out;
}

// ── Entity table ─────────────────────────────────────────────────────

type Def<S extends z.ZodTypeAny> = {
  schema: S;
  /** Prisma model name, for the delegate and the audit entry. */
  model: Prisma.ModelName;
  /** Where a record with this input lives (create, and the target of an update). */
  scopeOf: (input: z.infer<S>) => Promise<ScopeRef>;
  /** Where an existing record lives, or null if it does not exist. */
  scopeOfExisting: (id: string) => Promise<ScopeRef | null>;
  /** Cross-reference checks that the database cannot express (same class, no cycles). */
  check?: (input: z.infer<S>, id?: string) => Promise<void>;
  /** Records that would be lost or broken by a delete. Zero means unused. */
  usage: (id: string) => Promise<number>;
  /** Maps the validated input to the Prisma data. */
  data?: (input: z.infer<S>) => Record<string, unknown>;
  /** School-level records: who may create, and who may change an existing one. */
  shared?: 'coordinator-create' | 'admin-only';
  /** The filière entity itself: creating and deleting need the school scope. */
  isFiliere?: true;
  /** Runs after a create or update, in the same request (keeps one active semester). */
  afterWrite?: (id: string, input: z.infer<S>) => Promise<void>;
};

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

const DEFS = {
  filiere: {
    schema: FiliereInput,
    model: 'Filiere',
    isFiliere: true,
    scopeOf: async () => SCHOOL,
    scopeOfExisting: async (id) =>
      (await prisma.filiere.findUnique({ where: { id }, select: { id: true } }))
        ? filiere(id)
        : null,
    usage: async (id) => prisma.year.count({ where: { filiereId: id } }),
  } satisfies Def<typeof FiliereInput>,

  year: {
    schema: YearInput,
    model: 'Year',
    scopeOf: async (i) => {
      if (!(await prisma.filiere.findUnique({ where: { id: i.filiereId }, select: { id: true } })))
        throw new Refused('INVALID_REFERENCE');
      return filiere(i.filiereId);
    },
    scopeOfExisting: async (id) => {
      const y = await prisma.year.findUnique({ where: { id }, select: { filiereId: true } });
      return y ? filiere(y.filiereId) : null;
    },
    usage: async (id) => prisma.class.count({ where: { yearId: id } }),
  } satisfies Def<typeof YearInput>,

  class: {
    schema: ClassInput,
    model: 'Class',
    scopeOf: async (i) => filiere(await filiereOfYear(i.yearId)),
    check: async (i, id) => {
      // Class codes are unique across the school, not only within a year: CSV files and
      // other screens refer to a class by its code alone (e.g. SDBDIA-CI1).
      const same = await prisma.class.findFirst({
        where: { code: { equals: i.code, mode: 'insensitive' }, NOT: id ? { id } : undefined },
        select: { id: true },
      });
      if (same) throw new Refused('DUPLICATE');
    },
    scopeOfExisting: async (id) => {
      const c = await prisma.class.findUnique({
        where: { id },
        select: { year: { select: { filiereId: true } } },
      });
      return c ? filiere(c.year.filiereId) : null;
    },
    usage: async (id) =>
      sum(
        await Promise.all([
          prisma.group.count({ where: { classId: id } }),
          prisma.module.count({ where: { classId: id } }),
          prisma.timetable.count({ where: { classId: id } }),
        ]),
      ),
  } satisfies Def<typeof ClassInput>,

  group: {
    schema: GroupInput,
    model: 'Group',
    scopeOf: async (i) => filiere(await filiereOfClass(i.classId)),
    scopeOfExisting: async (id) => {
      const g = await prisma.group.findUnique({ where: { id }, select: { classId: true } });
      return g ? filiere(await filiereOfClass(g.classId)) : null;
    },
    check: async (i, id) => {
      if (id) await sameClassAsBefore('group', id, i.classId);
      // The whole class has no parent; a TD or TP group hangs under a group of the same class.
      if (i.kind === 'CLASS') {
        if (i.parentGroupId) throw new Refused('INVALID_REFERENCE');
        return;
      }
      if (!i.parentGroupId) throw new Refused('INVALID_REFERENCE');
      // Walk up from the new parent: same class all the way, and never back to this group.
      let cursor: string | null = i.parentGroupId;
      for (let depth = 0; cursor; depth++) {
        if (cursor === id || depth > 10) throw new Refused('INVALID_REFERENCE');
        const p: { classId: string; parentGroupId: string | null } | null =
          await prisma.group.findUnique({
            where: { id: cursor },
            select: { classId: true, parentGroupId: true },
          });
        if (!p || p.classId !== i.classId) throw new Refused('INVALID_REFERENCE');
        cursor = p.parentGroupId;
      }
    },
    usage: async (id) =>
      sum(
        await Promise.all([
          prisma.group.count({ where: { parentGroupId: id } }),
          prisma.studentGroup.count({ where: { groupId: id } }),
          prisma.teachingAssignment.count({ where: { groupId: id } }),
          prisma.sessionTemplate.count({ where: { groupId: id } }),
        ]),
      ),
    data: (i) => ({ ...i, parentGroupId: i.parentGroupId ?? null }),
  } satisfies Def<typeof GroupInput>,

  module: {
    schema: ModuleInput,
    model: 'Module',
    scopeOf: async (i) => filiere(await filiereOfClass(i.classId)),
    scopeOfExisting: async (id) => {
      const m = await prisma.module.findUnique({ where: { id }, select: { classId: true } });
      return m ? filiere(await filiereOfClass(m.classId)) : null;
    },
    check: async (i, id) => {
      if (id) await sameClassAsBefore('module', id, i.classId);
    },
    usage: async (id) => prisma.element.count({ where: { moduleId: id } }),
  } satisfies Def<typeof ModuleInput>,

  element: {
    schema: ElementInput,
    model: 'Element',
    scopeOf: async (i) => filiere(await filiereOfClass(await classOfModule(i.moduleId))),
    scopeOfExisting: async (id) => {
      const e = await prisma.element.findUnique({ where: { id }, select: { moduleId: true } });
      return e ? filiere(await filiereOfClass(await classOfModule(e.moduleId))) : null;
    },
    check: async (i, id) => {
      if (id) await sameClassAsBefore('element', id, await classOfModule(i.moduleId));
    },
    // Budgets belong to the element and go with it; assignments and sessions keep it.
    usage: async (id) =>
      sum(
        await Promise.all([
          prisma.teachingAssignment.count({ where: { elementId: id } }),
          prisma.sessionTemplate.count({ where: { elementId: id } }),
        ]),
      ),
  } satisfies Def<typeof ElementInput>,

  elementBudget: {
    schema: ElementBudgetInput,
    model: 'ElementBudget',
    scopeOf: async (i) => filiere(await filiereOfClass(await classOfElement(i.elementId))),
    scopeOfExisting: async (id) => {
      const b = await prisma.elementBudget.findUnique({
        where: { id },
        select: { elementId: true },
      });
      return b ? filiere(await filiereOfClass(await classOfElement(b.elementId))) : null;
    },
    check: async (i, id) => {
      if (!id) return;
      const b = await prisma.elementBudget.findUnique({
        where: { id },
        select: { elementId: true },
      });
      if (b && b.elementId !== i.elementId) throw new Refused('INVALID_REFERENCE');
    },
    usage: async () => 0,
  } satisfies Def<typeof ElementBudgetInput>,

  teachingAssignment: {
    schema: TeachingAssignmentInput,
    model: 'TeachingAssignment',
    scopeOf: async (i) => filiere(await filiereOfClass(await classOfGroup(i.groupId))),
    scopeOfExisting: async (id) => {
      const t = await prisma.teachingAssignment.findUnique({
        where: { id },
        select: { groupId: true },
      });
      return t ? filiere(await filiereOfClass(await classOfGroup(t.groupId))) : null;
    },
    check: async (i) => {
      // The element is taught to a group of its own class, by a professor who exists.
      const [elementClass, groupClass, prof] = await Promise.all([
        classOfElement(i.elementId),
        classOfGroup(i.groupId),
        prisma.professor.findUnique({ where: { id: i.professorId }, select: { id: true } }),
      ]);
      if (elementClass !== groupClass || !prof) throw new Refused('INVALID_REFERENCE');
    },
    usage: async () => 0,
  } satisfies Def<typeof TeachingAssignmentInput>,

  room: {
    schema: RoomInput,
    model: 'Room',
    shared: 'coordinator-create',
    scopeOf: async () => SCHOOL,
    scopeOfExisting: async (id) =>
      (await prisma.room.findUnique({ where: { id }, select: { id: true } })) ? SCHOOL : null,
    // Sessions would silently lose their room (SetNull), so any session counts as use.
    usage: async (id) => prisma.sessionTemplate.count({ where: { roomId: id } }),
  } satisfies Def<typeof RoomInput>,

  professor: {
    schema: ProfessorInput,
    model: 'Professor',
    shared: 'coordinator-create',
    scopeOf: async () => SCHOOL,
    scopeOfExisting: async (id) =>
      (await prisma.professor.findUnique({ where: { id }, select: { id: true } })) ? SCHOOL : null,
    check: async (i) => {
      if (
        !(await prisma.professorType.findUnique({ where: { id: i.typeId }, select: { id: true } }))
      )
        throw new Refused('INVALID_REFERENCE');
    },
    usage: async (id) =>
      sum(
        await Promise.all([
          prisma.teachingAssignment.count({ where: { professorId: id } }),
          prisma.sessionTemplate.count({ where: { professorId: id } }),
          prisma.availability.count({ where: { professorId: id } }),
        ]),
      ),
    data: (i) => ({ ...i, email: i.email ?? null, staffNumber: i.staffNumber ?? null }),
  } satisfies Def<typeof ProfessorInput>,

  professorType: {
    schema: ProfessorTypeInput,
    model: 'ProfessorType',
    shared: 'admin-only',
    scopeOf: async () => SCHOOL,
    scopeOfExisting: async (id) =>
      (await prisma.professorType.findUnique({ where: { id }, select: { id: true } }))
        ? SCHOOL
        : null,
    usage: async (id) => prisma.professor.count({ where: { typeId: id } }),
  } satisfies Def<typeof ProfessorTypeInput>,

  semester: {
    schema: SemesterInput,
    model: 'Semester',
    shared: 'admin-only',
    scopeOf: async () => SCHOOL,
    scopeOfExisting: async (id) =>
      (await prisma.semester.findUnique({ where: { id }, select: { id: true } })) ? SCHOOL : null,
    usage: async (id) => prisma.timetable.count({ where: { semesterId: id } }),
    data: (i) => ({ ...i, start: new Date(i.start), end: new Date(i.end) }),
    afterWrite: async (id, i) => {
      if (i.active)
        await prisma.semester.updateMany({ where: { id: { not: id } }, data: { active: false } });
      // The builder and every timetable open on the active semester, so the school always has
      // one: a semester saved while none is active becomes the active one.
      else if ((await prisma.semester.count({ where: { active: true } })) === 0)
        await prisma.semester.update({ where: { id }, data: { active: true } });
    },
  } satisfies Def<typeof SemesterInput>,
} as const;

type Defs = typeof DEFS;
export type StructureInput<E extends StructureEntity> = z.input<Defs[E]['schema']>;

// ── Permission ───────────────────────────────────────────────────────

/** The filières this user writes structure in, from their granted roles. */
function writableFilieres(user: CurrentUser): Set<string> {
  return new Set(
    user.roles
      .filter((r) => r.role === 'COORDINATOR' && r.scopeType === 'FILIERE' && r.scopeId)
      .map((r) => r.scopeId!),
  );
}

async function allowed(user: CurrentUser, scope: ScopeRef, deps: StructureDeps): Promise<boolean> {
  const ancestors = await deps.resolveAncestors(scope);
  return can(user, 'write', { type: 'structure', scope }, ancestors);
}

/** May this user change or delete an existing school-level record (room, professor)? */
async function mayChangeShared(
  user: CurrentUser,
  entity: StructureEntity,
  id: string,
  deps: StructureDeps,
): Promise<boolean> {
  if (await allowed(user, SCHOOL, deps)) return true;
  const def = DEFS[entity] as Def<z.ZodTypeAny>;
  if (def.shared !== 'coordinator-create') return false;
  const mine = writableFilieres(user);
  if (mine.size === 0 || !can(user, 'write', { type: 'structure' })) return false;
  const users = await filieresUsing(entity as 'room' | 'professor', id);
  return [...users].every((f) => mine.has(f));
}

async function mayCreate(
  user: CurrentUser,
  def: Def<z.ZodTypeAny>,
  scope: ScopeRef,
  deps: StructureDeps,
): Promise<boolean> {
  if (def.shared === 'coordinator-create')
    return writableFilieres(user).size > 0 || allowed(user, SCHOOL, deps);
  return allowed(user, scope, deps);
}

// ── Operations ───────────────────────────────────────────────────────

function delegate(model: Prisma.ModelName) {
  const key = (model[0]!.toLowerCase() + model.slice(1)) as Uncapitalize<Prisma.ModelName>;
  return prisma[key] as unknown as {
    create(args: { data: unknown }): Promise<{ id: string }>;
    update(args: { where: { id: string }; data: unknown }): Promise<{ id: string }>;
    delete(args: { where: { id: string } }): Promise<{ id: string }>;
    findUnique(args: { where: { id: string } }): Promise<Record<string, unknown> | null>;
  };
}

function prismaError(e: unknown): StructureError | null {
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    if (e.code === 'P2002') return 'DUPLICATE';
    if (e.code === 'P2003') return 'IN_USE';
    if (e.code === 'P2025') return 'NOT_FOUND';
  }
  return null;
}

async function run(
  user: CurrentUser,
  action: string,
  entity: StructureEntity,
  id: string | null,
  deps: StructureDeps,
  body: () => Promise<StructureResult>,
): Promise<StructureResult> {
  try {
    const result = await body();
    if (!result.ok && result.error === 'FORBIDDEN') {
      await deps.audit({
        actorId: user.id,
        action: 'rbac.forbidden',
        entity: DEFS[entity].model,
        entityId: id ?? 'new',
        after: { reason: 'OUT_OF_SCOPE', operation: action },
      });
    }
    return result;
  } catch (e) {
    if (e instanceof Refused) return { ok: false, error: e.error };
    const known = prismaError(e);
    if (known) return { ok: false, error: known };
    throw e;
  }
}

function parse<E extends StructureEntity>(entity: E, raw: unknown) {
  const def = DEFS[entity] as unknown as Def<z.ZodTypeAny>;
  const parsed = def.schema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? '_');
      (fieldErrors[key] ??= []).push(issue.code);
    }
    return { ok: false as const, fieldErrors };
  }
  return { ok: true as const, data: parsed.data, def };
}

export async function createStructure<E extends StructureEntity>(
  user: CurrentUser,
  entity: E,
  raw: StructureInput<E> | unknown,
  deps: StructureDeps,
): Promise<StructureResult> {
  return run(user, 'create', entity, null, deps, async () => {
    if (user.status !== 'ACTIVE') return { ok: false, error: 'FORBIDDEN' };
    const p = parse(entity, raw);
    if (!p.ok) return { ok: false, error: 'VALIDATION', fieldErrors: p.fieldErrors };
    const scope = await p.def.scopeOf(p.data);
    if (!(await mayCreate(user, p.def, scope, deps))) return { ok: false, error: 'FORBIDDEN' };
    await p.def.check?.(p.data);
    const data = p.def.data ? p.def.data(p.data) : p.data;
    const created = await delegate(p.def.model).create({ data });
    await p.def.afterWrite?.(created.id, p.data);
    await deps.audit({
      actorId: user.id,
      action: `structure.${entity}.create`,
      entity: p.def.model,
      entityId: created.id,
      after: data,
    });
    return { ok: true, id: created.id };
  });
}

export async function updateStructure<E extends StructureEntity>(
  user: CurrentUser,
  entity: E,
  id: string,
  raw: StructureInput<E> | unknown,
  deps: StructureDeps,
): Promise<StructureResult> {
  return run(user, 'update', entity, id, deps, async () => {
    if (user.status !== 'ACTIVE') return { ok: false, error: 'FORBIDDEN' };
    const p = parse(entity, raw);
    if (!p.ok) return { ok: false, error: 'VALIDATION', fieldErrors: p.fieldErrors };
    const current = await p.def.scopeOfExisting(id);
    if (!current) return { ok: false, error: 'NOT_FOUND' };
    if (p.def.shared) {
      if (!(await mayChangeShared(user, entity, id, deps)))
        return { ok: false, error: 'FORBIDDEN' };
    } else {
      // Both where it is now and where it would go (moving a class to another filière's
      // year). A filière does not move: renaming it needs rights on that filière only.
      const target = p.def.isFiliere ? current : await p.def.scopeOf(p.data);
      if (!(await allowed(user, current, deps)) || !(await allowed(user, target, deps)))
        return { ok: false, error: 'FORBIDDEN' };
    }
    await p.def.check?.(p.data, id);
    const model = delegate(p.def.model);
    const before = await model.findUnique({ where: { id } });
    const data = p.def.data ? p.def.data(p.data) : p.data;
    await model.update({ where: { id }, data });
    await p.def.afterWrite?.(id, p.data);
    await deps.audit({
      actorId: user.id,
      action: `structure.${entity}.update`,
      entity: p.def.model,
      entityId: id,
      before,
      after: data,
    });
    return { ok: true, id };
  });
}

export async function deleteStructure(
  user: CurrentUser,
  entity: StructureEntity,
  id: string,
  deps: StructureDeps,
): Promise<StructureResult> {
  return run(user, 'delete', entity, id, deps, async () => {
    if (user.status !== 'ACTIVE') return { ok: false, error: 'FORBIDDEN' };
    const def = DEFS[entity] as unknown as Def<z.ZodTypeAny>;
    const current = await def.scopeOfExisting(id);
    if (!current) return { ok: false, error: 'NOT_FOUND' };
    const permitted = def.shared
      ? await mayChangeShared(user, entity, id, deps)
      : await allowed(user, def.isFiliere ? SCHOOL : current, deps);
    if (!permitted) return { ok: false, error: 'FORBIDDEN' };
    if ((await def.usage(id)) > 0) return { ok: false, error: 'IN_USE' };
    const model = delegate(def.model);
    const before = await model.findUnique({ where: { id } });
    await model.delete({ where: { id } });
    await deps.audit({
      actorId: user.id,
      action: `structure.${entity}.delete`,
      entity: def.model,
      entityId: id,
      before,
    });
    return { ok: true, id };
  });
}
