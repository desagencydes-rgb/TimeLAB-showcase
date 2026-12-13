import type { AuditFn, CurrentUser, Role, ScopeType } from '@timelab/contracts';

export type ScopeRef = {
  scopeType: ScopeType;
  scopeId: string | null;
};

export type RbacAction = 'read' | 'write' | 'review' | 'approve' | 'publish' | 'mark';

export type RbacResourceType =
  | 'accounts'
  | 'structure'
  | 'timetable'
  | 'requests'
  | 'settings'
  | 'audit'
  | 'attendance'
  | 'import'
  | 'notifications';

export type RbacResource = {
  type: RbacResourceType;
  scope?: ScopeRef;
};

export class ForbiddenError extends Error {
  readonly status = 403;

  constructor(message = 'Forbidden') {
    super(message);
    this.name = 'ForbiddenError';
  }
}

const ROLE_PERMISSIONS: Record<Role, Partial<Record<RbacResourceType, RbacAction[]>>> = {
  DIRECTION: {
    accounts: ['read', 'write', 'review', 'approve'],
    structure: ['read', 'write'],
    timetable: ['read', 'write', 'publish'],
    requests: ['read', 'write', 'approve'],
    settings: ['read', 'write', 'approve'],
    audit: ['read'],
    attendance: ['read', 'mark'],
    import: ['read', 'write'],
    notifications: ['read', 'write'],
  },
  ADMIN_ACTING: {
    accounts: ['read', 'write', 'review', 'approve'],
    structure: ['read', 'write'],
    timetable: ['read', 'write', 'publish'],
    requests: ['read', 'write', 'approve'],
    settings: ['read', 'write', 'approve'],
    audit: ['read'],
    attendance: ['read'],
    import: ['read', 'write'],
    notifications: ['read', 'write'],
  },
  ADMIN_VIEWER: {
    accounts: ['read'],
    structure: ['read'],
    timetable: ['read'],
    requests: ['read'],
    settings: ['read'],
    audit: ['read'],
    attendance: ['read'],
    notifications: ['read'],
  },
  SCOLARITE: {
    // 'approve' here means "may open the queue"; which roles each reviewer may actually
    // approve is narrower and lives in policy.ts (DECIDERS): scolarité decides students and
    // professors only.
    accounts: ['read', 'review', 'approve'],
    structure: ['read'],
    timetable: ['read'],
    attendance: ['read'],
    notifications: ['read'],
  },
  COORDINATOR: {
    structure: ['read', 'write'],
    timetable: ['read', 'write'],
    requests: ['read', 'write'],
    import: ['read', 'write'],
    attendance: ['read'],
    notifications: ['read'],
  },
  PROFESSOR: {
    timetable: ['read'],
    attendance: ['read', 'mark'],
    notifications: ['read'],
  },
  STUDENT: {
    timetable: ['read'],
    attendance: ['read'],
    notifications: ['read'],
  },
};

/**
 * Scope hierarchy: SCHOOL ⊃ FILIERE ⊃ YEAR ⊃ CLASS ⊃ GROUP.
 * `targetAncestors` should include `target` itself and every enclosing scope up to SCHOOL.
 */
export function scopeCovers(
  granted: ScopeRef,
  target: ScopeRef,
  targetAncestors: ScopeRef[] = [target],
): boolean {
  if (granted.scopeType === 'SCHOOL') return true;
  if (target.scopeType === 'SCHOOL') return false;

  const candidates = targetAncestors.length > 0 ? targetAncestors : [target];
  return candidates.some(
    (c) => c.scopeType === granted.scopeType && c.scopeId !== null && c.scopeId === granted.scopeId,
  );
}

export function can(
  user: CurrentUser | null,
  action: RbacAction,
  resource: RbacResource,
  targetAncestors?: ScopeRef[],
): boolean {
  if (!user || user.status !== 'ACTIVE') return false;

  return user.roles.some((assignment) => {
    const allowedActions = ROLE_PERMISSIONS[assignment.role]?.[resource.type];
    if (!allowedActions || !allowedActions.includes(action)) return false;
    if (!resource.scope) return true;
    return scopeCovers(
      { scopeType: assignment.scopeType, scopeId: assignment.scopeId },
      resource.scope,
      targetAncestors,
    );
  });
}

export async function enforceRole(
  user: CurrentUser,
  role: Role | Role[],
  scope: ScopeRef | undefined,
  deps: {
    resolveAncestors: (scope: ScopeRef) => Promise<ScopeRef[]>;
    audit: AuditFn;
  },
): Promise<CurrentUser> {
  const wanted = Array.isArray(role) ? role : [role];

  if (user.status !== 'ACTIVE') {
    await deps.audit({
      actorId: user.id,
      action: 'rbac.forbidden',
      entity: scope?.scopeType ?? 'Route',
      entityId: scope?.scopeId ?? 'school',
      after: { reason: 'USER_NOT_ACTIVE', status: user.status, requiredRoles: wanted },
    });
    throw new ForbiddenError();
  }

  const matchingRoles = user.roles.filter((r) => wanted.includes(r.role));
  if (matchingRoles.length === 0) {
    await deps.audit({
      actorId: user.id,
      action: 'rbac.forbidden',
      entity: scope?.scopeType ?? 'Route',
      entityId: scope?.scopeId ?? 'school',
      after: {
        reason: 'MISSING_ROLE',
        requiredRoles: wanted,
        userRoles: user.roles.map((r) => r.role),
      },
    });
    throw new ForbiddenError();
  }

  if (!scope) return user;

  const ancestors = await deps.resolveAncestors(scope);
  const covered = matchingRoles.some((r) =>
    scopeCovers({ scopeType: r.scopeType, scopeId: r.scopeId }, scope, ancestors),
  );

  if (!covered) {
    await deps.audit({
      actorId: user.id,
      action: 'rbac.forbidden',
      entity: scope.scopeType,
      entityId: scope.scopeId ?? 'school',
      after: {
        reason: 'OUT_OF_SCOPE',
        requiredRoles: wanted,
        requiredScope: scope,
        userRoles: matchingRoles,
      },
    });
    throw new ForbiddenError();
  }

  return user;
}
