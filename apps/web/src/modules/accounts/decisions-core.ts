// Account decisions: approve, reject, ask for more information (D1-M2-04, S-03). Pure.
// Owner: M2.
//
// Who may decide what is in policy.ts (DECIDERS). On top of it:
//   - DIRECTION is never granted here (D9);
//   - nobody decides their own request;
//   - an approver may narrow the requested scope, never widen it;
//   - approving needs "identity checked" (the approver compared the ID number with a document);
//   - the decision is atomic: two approvers clicking at once give one decision, not two.
import {
  AccountDecisionInput,
  type AuditFn,
  type CurrentUser,
  type Role,
  type ScopeType,
} from '@timelab/contracts';
import { DECIDERS, isRequestable, scopeShapeFor } from './policy';
import { scopeCovers, type ScopeRef } from './rbac-core';

export type DecisionTarget = {
  id: string;
  userId: string;
  role: Role;
  scopeType: ScopeType;
  scopeId: string | null;
  status: 'REQUESTED' | 'GRANTED' | 'REVOKED' | 'REJECTED';
  user: {
    status: 'PENDING' | 'ACTIVE' | 'REJECTED' | 'SUSPENDED';
    idType: 'CNE' | 'STAFF' | null;
    idNumber: string | null;
  };
};

export type DecisionError =
  | 'VALIDATION_ERROR'
  | 'NOTE_REQUIRED'
  | 'IDENTITY_NOT_CHECKED'
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'INVALID_SCOPE'
  | 'ALREADY_DECIDED';

export type DecisionResult =
  | { ok: true; decision: 'APPROVE' | 'REJECT' | 'MORE_INFO'; linkedProfessorId?: string | null }
  | { ok: false; error: DecisionError };

export type ApplyDecision = {
  assignmentId: string;
  userId: string;
  deciderId: string;
  decision: 'APPROVE' | 'REJECT' | 'MORE_INFO';
  note: string | null;
  identityChecked: boolean;
  /** APPROVE only: the scope granted. */
  scope?: ScopeRef;
  /** APPROVE of a professor only: the staff number to link the Professor record by. */
  linkStaffNumber?: string | null;
  /** APPROVE of a student with a group scope only. */
  linkGroupId?: string | null;
  now: Date;
};

export type DecisionDeps = {
  findAssignment: (assignmentId: string) => Promise<DecisionTarget | null>;
  resolveAncestors: (scope: ScopeRef) => Promise<ScopeRef[]>;
  scopeExists: (scopeType: ScopeType, scopeId: string) => Promise<boolean>;
  /**
   * One transaction: moves the assignment out of REQUESTED only if it is still REQUESTED
   * (returns 'ALREADY_DECIDED' otherwise), records the AccountDecision, updates the user's status,
   * closes the user's sessions on APPROVE and REJECT (their rights changed), and links the
   * Professor or the student group.
   */
  apply: (d: ApplyDecision) => Promise<{ linkedProfessorId: string | null } | 'ALREADY_DECIDED'>;
  audit: AuditFn;
  now?: () => Date;
};

export async function processAccountDecision(
  decider: CurrentUser,
  raw: unknown,
  deps: DecisionDeps,
): Promise<DecisionResult> {
  const parsed = AccountDecisionInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: 'VALIDATION_ERROR' };
  const { assignmentId, decision, identityChecked, narrowedScope } = parsed.data;
  const note = parsed.data.note?.trim() || null;
  const now = deps.now?.() ?? new Date();

  if (decision !== 'APPROVE' && (!note || note.length < 3))
    return { ok: false, error: 'NOTE_REQUIRED' };
  if (decision === 'APPROVE' && !identityChecked)
    return { ok: false, error: 'IDENTITY_NOT_CHECKED' };

  const target = await deps.findAssignment(assignmentId);
  if (!target) return { ok: false, error: 'NOT_FOUND' };

  const requested: ScopeRef = { scopeType: target.scopeType, scopeId: target.scopeId };
  const forbidden = async (reason: string) => {
    await deps.audit({
      actorId: decider.id,
      action: 'rbac.forbidden',
      entity: 'RoleAssignment',
      entityId: target.id,
      after: { reason, decision, role: target.role },
    });
    return { ok: false as const, error: 'FORBIDDEN' as const };
  };

  if (decider.status !== 'ACTIVE') return forbidden('DECIDER_NOT_ACTIVE');
  if (!isRequestable(target.role)) return forbidden('ROLE_NOT_GRANTABLE'); // DIRECTION (D9)
  if (target.userId === decider.id) return forbidden('OWN_REQUEST');

  const ancestors = await deps.resolveAncestors(requested);
  const allowed = decider.roles.some(
    (r) =>
      DECIDERS[target.role as keyof typeof DECIDERS].includes(r.role) &&
      scopeCovers({ scopeType: r.scopeType, scopeId: r.scopeId }, requested, ancestors),
  );
  if (!allowed) return forbidden('NOT_A_DECIDER_FOR_ROLE');

  if (target.status !== 'REQUESTED') return { ok: false, error: 'ALREADY_DECIDED' };

  let scope: ScopeRef = requested;
  if (decision === 'APPROVE' && narrowedScope) {
    const shaped = scopeShapeFor(target.role, narrowedScope.scopeType, narrowedScope.scopeId);
    if (!shaped) return { ok: false, error: 'INVALID_SCOPE' };
    if (shaped.scopeId && !(await deps.scopeExists(shaped.scopeType, shaped.scopeId))) {
      return { ok: false, error: 'INVALID_SCOPE' };
    }
    // Narrowing only: the requested scope must contain the new one.
    if (!scopeCovers(requested, shaped, await deps.resolveAncestors(shaped))) {
      return { ok: false, error: 'INVALID_SCOPE' };
    }
    scope = shaped;
  }

  const applied = await deps.apply({
    assignmentId: target.id,
    userId: target.userId,
    deciderId: decider.id,
    decision,
    note,
    identityChecked,
    scope: decision === 'APPROVE' ? scope : undefined,
    linkStaffNumber:
      decision === 'APPROVE' && target.role === 'PROFESSOR' && target.user.idType === 'STAFF'
        ? target.user.idNumber
        : null,
    linkGroupId:
      decision === 'APPROVE' && target.role === 'STUDENT' && scope.scopeType === 'GROUP'
        ? scope.scopeId
        : null,
    now,
  });
  if (applied === 'ALREADY_DECIDED') return { ok: false, error: 'ALREADY_DECIDED' };

  await deps.audit({
    actorId: decider.id,
    action:
      decision === 'APPROVE'
        ? 'account.approved'
        : decision === 'REJECT'
          ? 'account.rejected'
          : 'account.more_info_requested',
    entity: 'RoleAssignment',
    entityId: target.id,
    before: { status: 'REQUESTED', ...requested },
    after: {
      status: decision === 'APPROVE' ? 'GRANTED' : decision === 'REJECT' ? 'REJECTED' : 'REQUESTED',
      ...(decision === 'APPROVE' ? scope : {}),
      identityChecked,
      note,
      linkedProfessorId: applied.linkedProfessorId,
    },
  });
  return { ok: true, decision, linkedProfessorId: applied.linkedProfessorId };
}
