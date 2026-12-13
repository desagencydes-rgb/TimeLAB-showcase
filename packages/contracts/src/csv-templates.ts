// The 7 CSV import templates (D0-M3-01): their columns, in order, with the French and English
// header of each. Owner: M3. Used by the import (M2, D2-M2-03) to accept either header row.
// The files themselves are in apps/web/public/templates/{en,fr}/<template>.csv.
//
// Rows refer to each other by codes, never by database ids:
//   - a class by its class_code (unique across the school, e.g. SDBDIA-CI1),
//   - a group by class_code + group_code, a module by class_code + module_code,
//   - an element by class_code + module_code + element_code,
//   - a professor by professor_email, a professor type by its code (PES, PH, PA, VAC).
// Lists inside a cell (room equipment) are separated by ";".

export type CsvColumn = {
  /** Stable key the importer maps to the contract field. Also the English header. */
  key: string;
  /** French header. */
  fr: string;
  /** Empty allowed (the field is optional). */
  optional?: boolean;
};

export const CSV_TEMPLATE_NAMES = [
  'classes',
  'groups',
  'modules',
  'element_budgets',
  'rooms',
  'professors',
  'teaching_assignments',
] as const;
export type CsvTemplateName = (typeof CSV_TEMPLATE_NAMES)[number];

const col = (key: string, fr: string, optional = false): CsvColumn =>
  optional ? { key, fr, optional } : { key, fr };

export const CSV_TEMPLATES: Record<CsvTemplateName, CsvColumn[]> = {
  // Filière, year and class in one row (FiliereInput, YearInput, ClassInput).
  classes: [
    col('filiere_code', 'code_filiere'),
    col('filiere_name', 'nom_filiere'),
    col('filiere_language', 'langue_filiere'),
    col('year_code', 'code_annee'),
    col('year_name', 'nom_annee'),
    col('class_code', 'code_classe'),
    col('class_name', 'nom_classe'),
  ],
  // GroupInput. kind: CLASS (whole class), TD or TP. parent_group_code empty for the whole class.
  groups: [
    col('class_code', 'code_classe'),
    col('group_code', 'code_groupe'),
    col('kind', 'type'),
    col('parent_group_code', 'code_groupe_parent', true),
    col('size', 'effectif'),
  ],
  // ModuleInput and ElementInput: one row per element of module.
  modules: [
    col('class_code', 'code_classe'),
    col('module_code', 'code_module'),
    col('module_name', 'nom_module'),
    col('semester_index', 'semestre'),
    col('element_code', 'code_element'),
    col('element_name', 'nom_element'),
  ],
  // ElementBudgetInput. type: CM, TD or TP. hours per semester.
  element_budgets: [
    col('class_code', 'code_classe'),
    col('module_code', 'code_module'),
    col('element_code', 'code_element'),
    col('type', 'type'),
    col('hours', 'heures'),
  ],
  // RoomInput. kind: AMPHI, CLASSROOM or LAB.
  rooms: [
    col('name', 'nom'),
    col('kind', 'type'),
    col('capacity', 'capacite'),
    col('equipment', 'equipements', true),
  ],
  // ProfessorInput.
  professors: [
    col('name', 'nom'),
    col('email', 'email', true),
    col('staff_number', 'matricule', true),
    col('type_code', 'code_type'),
  ],
  // TeachingAssignmentInput.
  teaching_assignments: [
    col('class_code', 'code_classe'),
    col('module_code', 'code_module'),
    col('element_code', 'code_element'),
    col('type', 'type'),
    col('group_code', 'code_groupe'),
    col('professor_email', 'email_professeur'),
  ],
};

/** Maps a header row (French or English) to column keys, or null if it matches neither. */
export function csvHeaderKeys(template: CsvTemplateName, header: string[]): string[] | null {
  const cols = CSV_TEMPLATES[template];
  const clean = header.map((h) => h.trim().replace(/^﻿/, '').toLowerCase());
  if (clean.length !== cols.length) return null;
  if (cols.every((c, i) => clean[i] === c.key)) return cols.map((c) => c.key);
  if (cols.every((c, i) => clean[i] === c.fr)) return cols.map((c) => c.key);
  return null;
}
