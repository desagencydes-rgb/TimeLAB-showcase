// Signatures of every function one module calls in another.
// Each is implemented in its owner's module, starting as a stub (see docs/execution/v1.0-mvp.md, D0-M1-05).
import type { CurrentUser } from './accounts';
import type { Role, ScopeType } from './enums';
import type { BudgetReport, Op, Snapshot, Violation } from './timetable';

// packages/rules — M4
export type CheckFn = (snapshot: Snapshot) => Violation[];
export type BudgetReportFn = (snapshot: Snapshot) => BudgetReport;

// modules/requests — M4
export type LoadSnapshotFn = (classId: string, semesterId: string, ops?: Op[]) => Promise<Snapshot>;
export type DraftView = { requestId: string | null; timetableId: string; ops: Op[] };
export type SaveDraftOpsFn = (
  timetableId: string,
  ops: Op[],
  actorId: string,
) => Promise<DraftView>;
export type GetDraftFn = (timetableId: string, actorId: string) => Promise<DraftView>;
export type SubmitDraftFn = (
  timetableId: string,
  actorId: string,
  comment?: string,
) => Promise<{ ok: true; requestId: string } | { ok: false; violations: Violation[] }>;

// modules/settings — M4
export type GetSettingFn = <T = unknown>(key: string) => Promise<T>;

// modules/accounts — M2
export type GetCurrentUserFn = () => Promise<CurrentUser | null>;
export type RequireRoleFn = (
  role: Role | Role[],
  scope?: { scopeType: ScopeType; scopeId: string | null },
) => Promise<CurrentUser>;

// modules/mfa — M1 (two-factor sign-in, TOTP, for privileged roles)
// After a correct password, sign-in (M2) asks what the second factor needs:
//   'not-required' → finish sign-in
//   'enroll'       → send the user to /account/two-factor (M1's page) before anything else
//   'verify'       → ask for the 6-digit code, then call verifySecondFactor
export type SecondFactorState = 'not-required' | 'enroll' | 'verify';
export type SecondFactorStatusFn = (userId: string) => Promise<SecondFactorState>;
export type VerifySecondFactorFn = (userId: string, code: string) => Promise<boolean>;

// modules/notify — M2
export type MailTemplate =
  | 'confirm-email'
  | 'password-reset'
  | 'account-approved'
  | 'account-rejected'
  | 'account-more-info';
export type SendMailFn = (
  to: string,
  template: MailTemplate,
  data: Record<string, string>,
  locale: 'fr' | 'en',
) => Promise<void>;
export type NotifyFn = (
  userId: string,
  type: string,
  payload: Record<string, unknown>,
) => Promise<void>;

// modules/audit — M2
export type AuditFn = (entry: {
  actorId: string | null;
  action: string;
  entity: string;
  entityId: string;
  before?: unknown;
  after?: unknown;
}) => Promise<void>;
