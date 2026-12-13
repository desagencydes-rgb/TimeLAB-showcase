// The 7 demo templates (D0-M3-01) must match their column lists, pass the contract schemas,
// agree with each other (every code they refer to exists) and say the same in French and English.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  CSV_TEMPLATES,
  CSV_TEMPLATE_NAMES,
  csvHeaderKeys,
  type CsvTemplateName,
} from './csv-templates';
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
} from './structure';

const dir = (lang: 'en' | 'fr') =>
  fileURLToPath(new URL(`../../../apps/web/public/templates/${lang}/`, import.meta.url));

/** Minimal RFC 4180 reader: quoted cells, doubled quotes, CRLF. Enough for our own files. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell.replace(/\r$/, ''));
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows;
}

function load(lang: 'en' | 'fr', name: CsvTemplateName): Record<string, string>[] {
  const [header, ...rows] = parseCsv(readFileSync(dir(lang) + `${name}.csv`, 'utf8'));
  const keys = csvHeaderKeys(name, header!);
  expect(keys, `${lang}/${name}.csv header`).not.toBeNull();
  return rows.map((r) => {
    expect(r).toHaveLength(keys!.length);
    return Object.fromEntries(keys!.map((k, i) => [k, r[i]!]));
  });
}

const data = Object.fromEntries(CSV_TEMPLATE_NAMES.map((n) => [n, load('en', n)])) as Record<
  CsvTemplateName,
  Record<string, string>[]
>;

describe('CSV templates (D0-M3-01)', () => {
  it('French and English files hold the same rows', () => {
    for (const name of CSV_TEMPLATE_NAMES) expect(load('fr', name)).toEqual(data[name]);
  });

  it('recognises either header row and refuses anything else', () => {
    const cols = CSV_TEMPLATES.rooms;
    expect(
      csvHeaderKeys(
        'rooms',
        cols.map((c) => c.key),
      ),
    ).toEqual(cols.map((c) => c.key));
    expect(
      csvHeaderKeys(
        'rooms',
        cols.map((c) => c.fr.toUpperCase()),
      ),
    ).toEqual(cols.map((c) => c.key));
    expect(csvHeaderKeys('rooms', ['name', 'kind', 'capacity'])).toBeNull();
    expect(csvHeaderKeys('rooms', ['nom', 'kind', 'capacite', 'equipements'])).toBeNull();
  });

  it('every row passes the contract schemas', () => {
    const id = 'x';
    for (const r of data.classes) {
      FiliereInput.parse({
        code: r.filiere_code,
        name: r.filiere_name,
        language: r.filiere_language,
      });
      YearInput.parse({ filiereId: id, code: r.year_code, name: r.year_name });
      ClassInput.parse({ yearId: id, code: r.class_code, name: r.class_name });
    }
    for (const r of data.groups)
      GroupInput.parse({
        classId: id,
        code: r.group_code,
        kind: r.kind,
        parentGroupId: r.parent_group_code ? id : null,
        size: Number(r.size),
      });
    for (const r of data.modules) {
      ModuleInput.parse({
        classId: id,
        code: r.module_code,
        name: r.module_name,
        semesterIndex: Number(r.semester_index),
      });
      ElementInput.parse({ moduleId: id, code: r.element_code, name: r.element_name });
    }
    for (const r of data.element_budgets)
      ElementBudgetInput.parse({ elementId: id, type: r.type, hours: Number(r.hours) });
    for (const r of data.rooms)
      RoomInput.parse({
        name: r.name,
        kind: r.kind,
        capacity: Number(r.capacity),
        equipment: r.equipment ? r.equipment.split(';').map((s) => s.trim()) : [],
      });
    for (const r of data.professors)
      ProfessorInput.parse({
        name: r.name,
        email: r.email || null,
        staffNumber: r.staff_number || null,
        typeId: id,
      });
    for (const r of data.teaching_assignments)
      TeachingAssignmentInput.parse({ elementId: id, type: r.type, groupId: id, professorId: id });
  });

  it('every code refers to a row that exists, and keys are unique', () => {
    const unique = (keys: string[]) => expect(new Set(keys).size).toBe(keys.length);
    const classes = new Set(data.classes.map((r) => r.class_code));
    unique(data.classes.map((r) => r.class_code!));

    const groups = new Map(data.groups.map((r) => [`${r.class_code}/${r.group_code}`, r]));
    unique(data.groups.map((r) => `${r.class_code}/${r.group_code}`));
    for (const r of data.groups) {
      expect(classes.has(r.class_code!)).toBe(true);
      if (r.kind === 'CLASS') expect(r.parent_group_code).toBe('');
      else expect(groups.has(`${r.class_code}/${r.parent_group_code}`)).toBe(true);
    }

    const elements = new Set(
      data.modules.map((r) => `${r.class_code}/${r.module_code}/${r.element_code}`),
    );
    unique(data.modules.map((r) => `${r.class_code}/${r.module_code}/${r.element_code}`));
    for (const r of data.modules) expect(classes.has(r.class_code!)).toBe(true);

    unique(
      data.element_budgets.map(
        (r) => `${r.class_code}/${r.module_code}/${r.element_code}/${r.type}`,
      ),
    );
    for (const r of data.element_budgets)
      expect(elements.has(`${r.class_code}/${r.module_code}/${r.element_code}`)).toBe(true);

    unique(data.rooms.map((r) => r.name!));
    const professors = new Set(data.professors.map((r) => r.email));
    unique(data.professors.map((r) => r.email!));

    for (const r of data.teaching_assignments) {
      expect(elements.has(`${r.class_code}/${r.module_code}/${r.element_code}`)).toBe(true);
      expect(groups.has(`${r.class_code}/${r.group_code}`)).toBe(true);
      expect(professors.has(r.professor_email)).toBe(true);
      // The element has a budget for that session type.
      expect(
        data.element_budgets.some(
          (b) =>
            b.class_code === r.class_code &&
            b.module_code === r.module_code &&
            b.element_code === r.element_code &&
            b.type === r.type,
        ),
      ).toBe(true);
    }
  });
});
