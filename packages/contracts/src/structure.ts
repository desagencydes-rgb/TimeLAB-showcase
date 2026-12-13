// Input schemas for school structure. Used by the structure API (M3) and the CSV import (M2).
import { z } from 'zod';
import { GroupKind, RoomKind, SessionType } from './enums';

const id = z.string().min(1);
const code = z.string().trim().min(1).max(32);
const name = z.string().trim().min(1).max(160);

export const FiliereInput = z.object({ code, name, language: z.enum(['FR', 'EN']) });
export const YearInput = z.object({ filiereId: id, code, name });
export const ClassInput = z.object({ yearId: id, code, name });
export const GroupInput = z.object({
  classId: id,
  code,
  kind: GroupKind,
  parentGroupId: id.nullish(),
  size: z.number().int().min(1).max(500),
});
export const ModuleInput = z.object({
  classId: id,
  code,
  name,
  semesterIndex: z.number().int().min(1).max(10),
});
export const ElementInput = z.object({ moduleId: id, code, name });
export const ElementBudgetInput = z.object({
  elementId: id,
  type: SessionType,
  hours: z.number().min(0).max(500),
});
export const RoomInput = z.object({
  name,
  kind: RoomKind,
  capacity: z.number().int().min(1).max(1000),
  equipment: z.array(z.string()).default([]),
});
export const ProfessorTypeInput = z.object({
  code,
  name,
  dailyLimitMinutes: z
    .number()
    .int()
    .min(0)
    .max(24 * 60),
});
export const ProfessorInput = z.object({
  name,
  email: z.email().nullish(),
  staffNumber: z.string().trim().max(32).nullish(),
  typeId: id,
});
export const TeachingAssignmentInput = z.object({
  elementId: id,
  type: SessionType,
  groupId: id,
  professorId: id,
});

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const SEMESTER_HALVES = ['AUTUMN', 'SPRING'] as const;
export type SemesterHalf = (typeof SEMESTER_HALVES)[number];
/** The module semesters (1–10) taught in a half of the year: odd in autumn, even in spring. */
export const semesterIndexesOf = (half: SemesterHalf): number[] =>
  Array.from({ length: 10 }, (_, i) => i + 1).filter((n) => (n % 2 === 1) === (half === 'AUTUMN'));

/**
 * A half of the academic year (autumn or spring), shared by every filière and year: S1, S3 and S5
 * modules all run in the autumn one. Only one is active: the builder and the views open on it.
 */
export const SemesterInput = z
  .object({
    code,
    name,
    half: z.enum(SEMESTER_HALVES),
    start: isoDate,
    end: isoDate,
    weeks: z.number().int().min(1).max(30),
    active: z.boolean().default(false),
  })
  .refine((s) => s.start < s.end, { path: ['end'], message: 'END_BEFORE_START' });

export type SemesterInput = z.infer<typeof SemesterInput>;
export type FiliereInput = z.infer<typeof FiliereInput>;
export type YearInput = z.infer<typeof YearInput>;
export type ClassInput = z.infer<typeof ClassInput>;
export type GroupInput = z.infer<typeof GroupInput>;
export type ModuleInput = z.infer<typeof ModuleInput>;
export type ElementInput = z.infer<typeof ElementInput>;
export type ElementBudgetInput = z.infer<typeof ElementBudgetInput>;
export type RoomInput = z.infer<typeof RoomInput>;
export type ProfessorTypeInput = z.infer<typeof ProfessorTypeInput>;
export type ProfessorInput = z.infer<typeof ProfessorInput>;
export type TeachingAssignmentInput = z.infer<typeof TeachingAssignmentInput>;
