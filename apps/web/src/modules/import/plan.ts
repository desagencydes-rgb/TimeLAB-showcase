// Import planning (D2-M2-03). Pure: works on a snapshot of the existing structure and returns
// either the row errors or the list of writes. The dry run shows the plan; the commit computes
// it again inside the transaction from the uploaded file, never from what the browser kept.
//
// Rules are the ones the structure screens apply (structure-core.ts): class codes unique across
// the school, a TD/TP group hangs under a group of the same class and the whole class has no
// parent, an assignment teaches an element to a group of its own class, a professor is never
// linked to an account by email. Records are matched by their codes and updated when they
// changed; nothing is ever deleted.
import {
  ClassInput,
  ElementBudgetInput,
  ElementInput,
  FiliereInput,
  GroupInput,
  ModuleInput,
  ProfessorInput,
  RoomInput,
  TeachingAssignmentInput,
  YearInput,
  type CsvTemplateName,
} from '@timelab/contracts';
import type { z } from 'zod';
import type { ImportErrorCode, RowError } from './csv';

export type Model =
  | 'filiere'
  | 'year'
  | 'class'
  | 'group'
  | 'module'
  | 'element'
  | 'elementBudget'
  | 'room'
  | 'professor'
  | 'teachingAssignment';

/** A write. Ids starting with "new:" are records created earlier in the same import. */
export type Op = { model: Model; id: string; create: boolean; data: Record<string, unknown> };

export type Snapshot = {
  filieres: { id: string; code: string; name: string; language: string }[];
  years: { id: string; filiereId: string; code: string; name: string }[];
  classes: { id: string; yearId: string; code: string; name: string }[];
  groups: {
    id: string;
    classId: string;
    code: string;
    kind: string;
    parentGroupId: string | null;
    size: number;
  }[];
  modules: { id: string; classId: string; code: string; name: string; semesterIndex: number }[];
  elements: { id: string; moduleId: string; code: string; name: string }[];
  budgets: { id: string; elementId: string; type: string; hours: number }[];
  rooms: { id: string; name: string; kind: string; capacity: number; equipment: string[] }[];
  professors: {
    id: string;
    name: string;
    email: string | null;
    staffNumber: string | null;
    typeId: string;
  }[];
  professorTypes: { id: string; code: string }[];
  assignments: { elementId: string; type: string; groupId: string; professorId: string }[];
};

/** What this account may write, worked out before the import. */
export type Access = {
  /** Structure anywhere in the school (Direction, acting administrator). */
  school: boolean;
  /** Existing filières this account writes structure in. */
  filieres: ReadonlySet<string>;
};

export type Counts = Partial<Record<Model, { created: number; updated: number }>>;
export type Plan =
  { ok: true; ops: Op[]; counts: Counts; rows: number } | { ok: false; errors: RowError[] };

type Row = { line: number; values: Record<string, string> };

class RowFailure extends Error {
  constructor(
    readonly code: ImportErrorCode,
    readonly column?: string,
  ) {
    super(code);
  }
}

const up = (s: string) => s.toUpperCase();
const num = (s: string) => (s.trim() === '' ? Number.NaN : Number(s.replace(',', '.')));

function valid<S extends z.ZodTypeAny>(
  schema: S,
  value: unknown,
  columns: Record<string, string>,
): z.infer<S> {
  const r = schema.safeParse(value);
  if (r.success) return r.data;
  const field = String(r.error.issues[0]?.path[0] ?? '');
  throw new RowFailure('BAD_FORMAT', columns[field] ?? field);
}

const changed = (before: Record<string, unknown>, after: Record<string, unknown>) =>
  Object.keys(after).some((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]));

export function planImport(
  template: CsvTemplateName,
  rows: Row[],
  snap: Snapshot,
  access: Access,
): Plan {
  // Working copies: what exists, plus what this import creates (with "new:" ids).
  let seq = 0;
  const newId = () => `new:${++seq}`;
  const filieres = new Map(snap.filieres.map((f) => [up(f.code), { ...f }]));
  const years = new Map(snap.years.map((y) => [`${y.filiereId}|${y.code}`, { ...y }]));
  const classes = new Map(snap.classes.map((c) => [up(c.code), { ...c }]));
  const yearFiliere = new Map(snap.years.map((y) => [y.id, y.filiereId]));
  const groups = new Map(snap.groups.map((g) => [`${g.classId}|${g.code}`, { ...g }]));
  const groupById = new Map(snap.groups.map((g) => [g.id, { ...g }]));
  const modules = new Map(snap.modules.map((m) => [`${m.classId}|${m.code}`, { ...m }]));
  const elements = new Map(snap.elements.map((e) => [`${e.moduleId}|${e.code}`, { ...e }]));
  const budgets = new Map(snap.budgets.map((b) => [`${b.elementId}|${b.type}`, { ...b }]));
  const rooms = new Map(snap.rooms.map((r) => [r.name.toLowerCase(), { ...r }]));
  const profByEmail = new Map(
    snap.professors.filter((p) => p.email).map((p) => [p.email!.toLowerCase(), { ...p }]),
  );
  const profByStaff = new Map(
    snap.professors.filter((p) => p.staffNumber).map((p) => [p.staffNumber!, { ...p }]),
  );
  const types = new Map(snap.professorTypes.map((t) => [up(t.code), t.id]));
  const assignments = new Set(
    snap.assignments.map((a) => `${a.elementId}|${a.type}|${a.groupId}|${a.professorId}`),
  );
  const newFilieres = new Set<string>();

  const ops: Op[] = [];
  const counts: Counts = {};
  const count = (model: Model, create: boolean) => {
    const c = (counts[model] ??= { created: 0, updated: 0 });
    if (create) c.created++;
    else c.updated++;
  };
  const write = (model: Model, id: string, create: boolean, data: Record<string, unknown>) => {
    ops.push({ model, id, create, data });
    count(model, create);
  };

  /** Structure inside a filière: its coordinator, or the school level. */
  const mayWriteIn = (filiereId: string) =>
    access.school || (!newFilieres.has(filiereId) && access.filieres.has(filiereId));
  const needFiliere = (filiereId: string) => {
    if (!mayWriteIn(filiereId)) throw new RowFailure('OUT_OF_SCOPE');
  };
  /** Rooms and professors: coordinators may add them; changing one is for the school level. */
  const mayAddShared = access.school || access.filieres.size > 0;

  const classByCode = (code: string, column = 'class_code') => {
    const c = classes.get(up(code));
    if (!c) throw new RowFailure('UNKNOWN_REFERENCE', column);
    return c;
  };
  const filiereOfClass = (c: { yearId: string }) => yearFiliere.get(c.yearId)!;

  const seen = new Set<string>();
  const once = (key: string) => {
    if (seen.has(key)) throw new RowFailure('DUPLICATE');
    seen.add(key);
  };

  const handlers: Record<CsvTemplateName, (v: Record<string, string>) => void> = {
    classes: (v) => {
      once(up(v.class_code!));
      const f = valid(
        FiliereInput,
        { code: v.filiere_code, name: v.filiere_name, language: v.filiere_language },
        {
          code: 'filiere_code',
          name: 'filiere_name',
          language: 'filiere_language',
        },
      );
      let fil = filieres.get(up(f.code));
      if (!fil) {
        if (!access.school) throw new RowFailure('OUT_OF_SCOPE', 'filiere_code');
        fil = { id: newId(), ...f };
        filieres.set(up(f.code), fil);
        newFilieres.add(fil.id);
        write('filiere', fil.id, true, f);
      } else if (changed(fil, { name: f.name, language: f.language })) {
        needFiliere(fil.id);
        Object.assign(fil, { name: f.name, language: f.language });
        write('filiere', fil.id, false, { name: f.name, language: f.language });
      }

      const y = valid(
        YearInput,
        { filiereId: fil.id, code: v.year_code, name: v.year_name },
        {
          code: 'year_code',
          name: 'year_name',
        },
      );
      let year = years.get(`${fil.id}|${y.code}`);
      if (!year) {
        needFiliere(fil.id);
        year = { id: newId(), ...y };
        years.set(`${fil.id}|${y.code}`, year);
        yearFiliere.set(year.id, fil.id);
        write('year', year.id, true, y);
      } else if (changed(year, { name: y.name })) {
        needFiliere(fil.id);
        year.name = y.name;
        write('year', year.id, false, { name: y.name });
      }

      const c = valid(
        ClassInput,
        { yearId: year.id, code: v.class_code, name: v.class_name },
        {
          code: 'class_code',
          name: 'class_name',
        },
      );
      const cls = classes.get(up(c.code));
      if (!cls) {
        needFiliere(fil.id);
        const created = { id: newId(), ...c };
        classes.set(up(c.code), created);
        write('class', created.id, true, c);
      } else {
        // Class codes are unique across the school: the same code in another year is a clash.
        if (cls.yearId !== year.id) throw new RowFailure('DUPLICATE', 'class_code');
        if (changed(cls, { name: c.name })) {
          needFiliere(fil.id);
          cls.name = c.name;
          write('class', cls.id, false, { name: c.name });
        }
      }
    },

    groups: (v) => {
      const cls = classByCode(v.class_code!);
      once(`${cls.id}|${v.group_code}`);
      needFiliere(filiereOfClass(cls));
      let parentGroupId: string | null = null;
      if (v.parent_group_code) {
        const parent = groups.get(`${cls.id}|${v.parent_group_code}`);
        if (!parent) throw new RowFailure('UNKNOWN_REFERENCE', 'parent_group_code');
        parentGroupId = parent.id;
      }
      const g = valid(
        GroupInput,
        {
          classId: cls.id,
          code: v.group_code,
          kind: up(v.kind ?? ''),
          parentGroupId,
          size: num(v.size!),
        },
        { code: 'group_code', kind: 'kind', parentGroupId: 'parent_group_code', size: 'size' },
      );
      // The whole class has no parent; a TD or TP group always has one.
      if ((g.kind === 'CLASS') !== !g.parentGroupId)
        throw new RowFailure('BAD_FORMAT', 'parent_group_code');
      const existing = groups.get(`${cls.id}|${g.code}`);
      if (existing) {
        // Never under itself, directly or further up.
        for (let p = g.parentGroupId, d = 0; p; p = groupById.get(p)?.parentGroupId ?? null, d++)
          if (p === existing.id || d > 10) throw new RowFailure('BAD_FORMAT', 'parent_group_code');
        const data = { kind: g.kind, parentGroupId: g.parentGroupId ?? null, size: g.size };
        if (changed(existing, data)) {
          Object.assign(existing, data);
          groupById.set(existing.id, existing);
          write('group', existing.id, false, data);
        }
      } else {
        const created = { id: newId(), ...g, parentGroupId: g.parentGroupId ?? null };
        groups.set(`${cls.id}|${g.code}`, created);
        groupById.set(created.id, created);
        write('group', created.id, true, { ...g, parentGroupId: g.parentGroupId ?? null });
      }
    },

    modules: (v) => {
      const cls = classByCode(v.class_code!);
      needFiliere(filiereOfClass(cls));
      const m = valid(
        ModuleInput,
        {
          classId: cls.id,
          code: v.module_code,
          name: v.module_name,
          semesterIndex: num(v.semester_index!),
        },
        { code: 'module_code', name: 'module_name', semesterIndex: 'semester_index' },
      );
      const key = `${cls.id}|${m.code}`;
      let mod = modules.get(key);
      const data = { name: m.name, semesterIndex: m.semesterIndex };
      if (!mod) {
        mod = { id: newId(), ...m };
        modules.set(key, mod);
        seen.add(`module|${key}`);
        write('module', mod.id, true, m);
      } else if (changed(mod, data)) {
        // One module on several rows (one per element) must say the same each time.
        if (seen.has(`module|${key}`)) throw new RowFailure('BAD_FORMAT', 'module_name');
        Object.assign(mod, data);
        write('module', mod.id, false, data);
      }
      seen.add(`module|${key}`);

      once(`${mod.id}|${v.element_code}`);
      const e = valid(
        ElementInput,
        { moduleId: mod.id, code: v.element_code, name: v.element_name },
        {
          code: 'element_code',
          name: 'element_name',
        },
      );
      const el = elements.get(`${mod.id}|${e.code}`);
      if (!el) {
        const created = { id: newId(), ...e };
        elements.set(`${mod.id}|${e.code}`, created);
        write('element', created.id, true, e);
      } else if (changed(el, { name: e.name })) {
        el.name = e.name;
        write('element', el.id, false, { name: e.name });
      }
    },

    element_budgets: (v) => {
      const cls = classByCode(v.class_code!);
      needFiliere(filiereOfClass(cls));
      const mod = modules.get(`${cls.id}|${v.module_code}`);
      if (!mod) throw new RowFailure('UNKNOWN_REFERENCE', 'module_code');
      const el = elements.get(`${mod.id}|${v.element_code}`);
      if (!el) throw new RowFailure('UNKNOWN_REFERENCE', 'element_code');
      const b = valid(
        ElementBudgetInput,
        { elementId: el.id, type: up(v.type ?? ''), hours: num(v.hours!) },
        {
          type: 'type',
          hours: 'hours',
        },
      );
      once(`${el.id}|${b.type}`);
      const existing = budgets.get(`${el.id}|${b.type}`);
      if (!existing) {
        const id = newId();
        budgets.set(`${el.id}|${b.type}`, { id, ...b });
        write('elementBudget', id, true, b);
      } else if (changed(existing, { hours: b.hours })) {
        existing.hours = b.hours;
        write('elementBudget', existing.id, false, { hours: b.hours });
      }
    },

    rooms: (v) => {
      once(v.name!.toLowerCase());
      const r = valid(
        RoomInput,
        {
          name: v.name,
          kind: up(v.kind ?? ''),
          capacity: num(v.capacity!),
          equipment: v.equipment
            ? v.equipment
                .split(';')
                .map((s) => s.trim())
                .filter(Boolean)
            : [],
        },
        { name: 'name', kind: 'kind', capacity: 'capacity', equipment: 'equipment' },
      );
      const existing = rooms.get(r.name.toLowerCase());
      if (!existing) {
        if (!mayAddShared) throw new RowFailure('OUT_OF_SCOPE');
        const id = newId();
        rooms.set(r.name.toLowerCase(), { id, ...r });
        write('room', id, true, r);
      } else {
        const data = { kind: r.kind, capacity: r.capacity, equipment: r.equipment };
        if (changed(existing, data)) {
          if (!access.school) throw new RowFailure('OUT_OF_SCOPE');
          Object.assign(existing, data);
          write('room', existing.id, false, data);
        }
      }
    },

    professors: (v) => {
      const typeId = types.get(up(v.type_code ?? ''));
      if (!typeId) throw new RowFailure('UNKNOWN_REFERENCE', 'type_code');
      const p = valid(
        ProfessorInput,
        {
          name: v.name,
          email: v.email ? v.email.toLowerCase() : null,
          staffNumber: v.staff_number || null,
          typeId,
        },
        { name: 'name', email: 'email', staffNumber: 'staff_number' },
      );
      if (p.email) once(`email|${p.email}`);
      if (p.staffNumber) once(`staff|${p.staffNumber}`);
      const byEmail = p.email ? profByEmail.get(p.email) : undefined;
      const byStaff = p.staffNumber ? profByStaff.get(p.staffNumber) : undefined;
      if (byEmail && byStaff && byEmail.id !== byStaff.id)
        throw new RowFailure('DUPLICATE', 'staff_number');
      const existing = byEmail ?? byStaff;
      const data = {
        name: p.name,
        email: p.email ?? null,
        staffNumber: p.staffNumber ?? null,
        typeId,
      };
      if (!existing) {
        if (!mayAddShared) throw new RowFailure('OUT_OF_SCOPE');
        const created = { id: newId(), ...data };
        if (p.email) profByEmail.set(p.email, created);
        if (p.staffNumber) profByStaff.set(p.staffNumber, created);
        write('professor', created.id, true, data);
      } else if (changed(existing, data)) {
        if (!access.school) throw new RowFailure('OUT_OF_SCOPE');
        Object.assign(existing, data);
        write('professor', existing.id, false, data);
      }
    },

    teaching_assignments: (v) => {
      const cls = classByCode(v.class_code!);
      needFiliere(filiereOfClass(cls));
      const mod = modules.get(`${cls.id}|${v.module_code}`);
      if (!mod) throw new RowFailure('UNKNOWN_REFERENCE', 'module_code');
      const el = elements.get(`${mod.id}|${v.element_code}`);
      if (!el) throw new RowFailure('UNKNOWN_REFERENCE', 'element_code');
      const group = groups.get(`${cls.id}|${v.group_code}`);
      if (!group) throw new RowFailure('UNKNOWN_REFERENCE', 'group_code');
      const prof = profByEmail.get((v.professor_email ?? '').toLowerCase());
      if (!prof) throw new RowFailure('UNKNOWN_REFERENCE', 'professor_email');
      const a = valid(
        TeachingAssignmentInput,
        { elementId: el.id, type: up(v.type ?? ''), groupId: group.id, professorId: prof.id },
        { type: 'type' },
      );
      const key = `${a.elementId}|${a.type}|${a.groupId}|${a.professorId}`;
      once(key);
      if (assignments.has(key)) return;
      assignments.add(key);
      write('teachingAssignment', newId(), true, a);
    },
  };

  const errors: RowError[] = [];
  for (const row of rows) {
    try {
      handlers[template](row.values);
    } catch (e) {
      if (!(e instanceof RowFailure)) throw e;
      errors.push({ row: row.line, column: e.column, code: e.code });
    }
  }
  return errors.length ? { ok: false, errors } : { ok: true, ops, counts, rows: rows.length };
}
