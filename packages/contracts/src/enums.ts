// Mirrors the Prisma enums in packages/db/prisma/schema.prisma. Keep both in sync.
import { z } from 'zod';

export const Role = z.enum([
  'DIRECTION',
  'ADMIN_ACTING',
  'ADMIN_VIEWER',
  'SCOLARITE',
  'COORDINATOR',
  'PROFESSOR',
  'STUDENT',
]);
export type Role = z.infer<typeof Role>;

export const ScopeType = z.enum(['SCHOOL', 'FILIERE', 'YEAR', 'CLASS', 'GROUP']);
export type ScopeType = z.infer<typeof ScopeType>;

export const UserStatus = z.enum(['PENDING', 'ACTIVE', 'REJECTED', 'SUSPENDED']);
export type UserStatus = z.infer<typeof UserStatus>;

export const SessionType = z.enum(['CM', 'TD', 'TP']);
export type SessionType = z.infer<typeof SessionType>;

export const GroupKind = z.enum(['CLASS', 'TD', 'TP']);
export type GroupKind = z.infer<typeof GroupKind>;

export const RoomKind = z.enum(['AMPHI', 'CLASSROOM', 'LAB']);
export type RoomKind = z.infer<typeof RoomKind>;

export const Day = z.enum(['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']);
export type Day = z.infer<typeof Day>;

export const RequestStatus = z.enum([
  'DRAFT',
  'SUBMITTED',
  'PENDING',
  'APPROVED',
  'APPLIED',
  'REJECTED',
  'CHANGES_REQUESTED',
  'WITHDRAWN',
  'EXPIRED',
]);
export type RequestStatus = z.infer<typeof RequestStatus>;

export const ChangeType = z.enum(['TIMETABLE', 'SETTINGS']);
export type ChangeType = z.infer<typeof ChangeType>;

export const AvailabilityLevel = z.enum(['PREFERRED', 'AVAILABLE', 'UNAVAILABLE']);
export type AvailabilityLevel = z.infer<typeof AvailabilityLevel>;

export const PolicyRule = z.enum(['ALL', 'MAJORITY', 'N']);
export type PolicyRule = z.infer<typeof PolicyRule>;

export const VoteDecision = z.enum(['APPROVE', 'REJECT', 'REQUEST_CHANGES']);
export type VoteDecision = z.infer<typeof VoteDecision>;
