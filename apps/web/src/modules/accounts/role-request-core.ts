// Role request on /sign-up/role (D1-M2-03, S-02, u10). Pure. Owner: M2.
import {
  RoleRequestInput,
  SETTING_DEFAULTS,
  type AuditFn,
  type ScopeType,
} from '@timelab/contracts';
import { isRequestable, scopeShapeFor, type RequestableRole } from './policy';

export const DEFAULT_CNE_REGEX = SETTING_DEFAULTS['accounts.cneRegex'];

export type RoleRequestField = 'role' | 'scopeType' | 'scopeId' | 'idType' | 'idNumber';
export type RoleRequestFieldErrors = Partial<Record<RoleRequestField, string>>;

export type RoleRequestResult =
  | { ok: true; assignmentId: string; updated: boolean }
  | {
      ok: false;
      error: 'VALIDATION_ERROR' | 'INVALID_CNE' | 'INVALID_SCOPE' | 'NOT_EDITABLE';
      fieldErrors?: RoleRequestFieldErrors;
    };

export function validateIdFormat(
  idType: 'CNE' | 'STAFF',
  idNumber: string,
  cneRegexPattern: string = DEFAULT_CNE_REGEX,
): boolean {
  if (idType === 'STAFF') return /^[A-Za-z0-9-]{3,32}$/.test(idNumber);
  let re: RegExp;
  try {
    re = new RegExp(cneRegexPattern);
  } catch {
    re = new RegExp(DEFAULT_CNE_REGEX);
  }
  return re.test(idNumber);
}

export type SaveRequest = {
  role: RequestableRole;
  scopeType: ScopeType;
  scopeId: string | null;
  idType: 'CNE' | 'STAFF';
  idNumber: string;
};

export type RoleRequestDeps = {
  getCneRegex: () => Promise<string>;
  scopeExists: (scopeType: ScopeType, scopeId: string) => Promise<boolean>;
  /**
   * In one transaction: refuses (null) if the user is no longer PENDING or already holds a
   * role; otherwise stores the ID number and creates the REQUESTED assignment, or edits the
   * one still REQUESTED.
   */
  save: (
    userId: string,
    data: SaveRequest,
  ) => Promise<{
    assignmentId: string;
    before: Omit<SaveRequest, 'idType' | 'idNumber'> | null;
  } | null>;
  audit: AuditFn;
};

const FIELDS: readonly RoleRequestField[] = ['role', 'scopeType', 'scopeId', 'idType', 'idNumber'];

export async function upsertRoleRequest(
  userId: string,
  raw: unknown,
  deps: RoleRequestDeps,
): Promise<RoleRequestResult> {
  const parsed = RoleRequestInput.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: RoleRequestFieldErrors = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0];
      if (FIELDS.includes(key as RoleRequestField))
        fieldErrors[key as RoleRequestField] = 'INVALID';
    }
    return { ok: false, error: 'VALIDATION_ERROR', fieldErrors };
  }
  const { role, idType } = parsed.data;

  // DIRECTION is never requestable (D9); the form does not offer it and the server refuses it.
  if (!isRequestable(role)) {
    return { ok: false, error: 'VALIDATION_ERROR', fieldErrors: { role: 'INVALID' } };
  }
  // Students identify with their CNE, staff with their staff number.
  if ((role === 'STUDENT') !== (idType === 'CNE')) {
    return { ok: false, error: 'VALIDATION_ERROR', fieldErrors: { idType: 'INVALID' } };
  }

  const idNumber =
    idType === 'CNE' ? parsed.data.idNumber.trim().toUpperCase() : parsed.data.idNumber.trim();
  const cneRegex = (await deps.getCneRegex()) || DEFAULT_CNE_REGEX;
  if (!validateIdFormat(idType, idNumber, cneRegex)) {
    return { ok: false, error: 'INVALID_CNE', fieldErrors: { idNumber: 'INVALID_CNE' } };
  }

  const scope = scopeShapeFor(role, parsed.data.scopeType, parsed.data.scopeId);
  if (!scope || (scope.scopeId && !(await deps.scopeExists(scope.scopeType, scope.scopeId)))) {
    return { ok: false, error: 'INVALID_SCOPE', fieldErrors: { scopeId: 'INVALID_SCOPE' } };
  }

  const saved = await deps.save(userId, { role, ...scope, idType, idNumber });
  if (!saved) return { ok: false, error: 'NOT_EDITABLE' };

  // The ID number itself stays out of the audit log (personal data, docs/security).
  await deps.audit({
    actorId: userId,
    action: saved.before ? 'account.role_request_updated' : 'account.role_request_created',
    entity: 'RoleAssignment',
    entityId: saved.assignmentId,
    before: saved.before ?? undefined,
    after: { role, ...scope, idType },
  });
  return { ok: true, assignmentId: saved.assignmentId, updated: !!saved.before };
}
