// Current user and permission guards. Owner: M2.
// D1-M2-01: real database session first, dev-login cookie fallback in development only
// (isDevLoginEnabled: ALLOW_DEV_LOGIN=true and not a production build).
// D1-M2-05: real scope hierarchy (SCHOOL ⊃ FILIERE ⊃ YEAR ⊃ CLASS ⊃ GROUP), can(), and audited 403s.
import 'server-only';
import { cookies } from 'next/headers';
import { forbidden, redirect } from 'next/navigation';
import { prisma } from '@timelab/db';
import type { CurrentUser, GetCurrentUserFn, RequireRoleFn } from '@timelab/contracts';
import { isDevLoginEnabled } from '@/lib/dev-login';
import { audit } from '@/modules/audit';
import { getSessionUser } from './auth';
import {
  ForbiddenError,
  can,
  enforceRole,
  type RbacAction,
  type RbacResource,
  type ScopeRef,
} from './rbac-core';

export const DEV_USER_COOKIE = 'tl_dev_user';
export { ForbiddenError, can };

export async function resolveScopeAncestors(scope: ScopeRef): Promise<ScopeRef[]> {
  if (scope.scopeType === 'SCHOOL' || !scope.scopeId) {
    return [{ scopeType: 'SCHOOL', scopeId: null }];
  }

  if (scope.scopeType === 'FILIERE') {
    return [scope, { scopeType: 'SCHOOL', scopeId: null }];
  }

  if (scope.scopeType === 'YEAR') {
    const year = await prisma.year.findUnique({
      where: { id: scope.scopeId },
      select: { id: true, filiereId: true },
    });
    if (!year) return [scope, { scopeType: 'SCHOOL', scopeId: null }];
    return [
      { scopeType: 'YEAR', scopeId: year.id },
      { scopeType: 'FILIERE', scopeId: year.filiereId },
      { scopeType: 'SCHOOL', scopeId: null },
    ];
  }

  if (scope.scopeType === 'CLASS') {
    const cls = await prisma.class.findUnique({
      where: { id: scope.scopeId },
      select: { id: true, yearId: true, year: { select: { filiereId: true } } },
    });
    if (!cls) return [scope, { scopeType: 'SCHOOL', scopeId: null }];
    return [
      { scopeType: 'CLASS', scopeId: cls.id },
      { scopeType: 'YEAR', scopeId: cls.yearId },
      { scopeType: 'FILIERE', scopeId: cls.year.filiereId },
      { scopeType: 'SCHOOL', scopeId: null },
    ];
  }

  const group = await prisma.group.findUnique({
    where: { id: scope.scopeId },
    select: {
      id: true,
      classId: true,
      class: { select: { yearId: true, year: { select: { filiereId: true } } } },
    },
  });
  if (!group) return [scope, { scopeType: 'SCHOOL', scopeId: null }];
  return [
    { scopeType: 'GROUP', scopeId: group.id },
    { scopeType: 'CLASS', scopeId: group.classId },
    { scopeType: 'YEAR', scopeId: group.class.yearId },
    { scopeType: 'FILIERE', scopeId: group.class.year.filiereId },
    { scopeType: 'SCHOOL', scopeId: null },
  ];
}

export const getCurrentUser: GetCurrentUserFn = async () => {
  const sessionUser = await getSessionUser();
  if (sessionUser) return sessionUser;

  if (!isDevLoginEnabled()) return null;
  const id = (await cookies()).get(DEV_USER_COOKIE)?.value;
  if (!id) return null;
  const u = await prisma.user.findUnique({
    where: { id },
    include: { roles: { where: { status: 'GRANTED' } } },
  });
  // Development only, and only as a demo persona: never a real account, even with a forged id.
  if (!u || !u.email.endsWith('@demo.test')) return null;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    locale: u.locale === 'en' ? 'en' : 'fr',
    status: u.status,
    roles: u.roles.map((r) => ({ role: r.role, scopeType: r.scopeType, scopeId: r.scopeId })),
  } satisfies CurrentUser;
};

export async function requireUser(options?: { allowPending?: boolean }): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect('/sign-in');
  if (user.status === 'PENDING' && !options?.allowPending) {
    redirect('/pending');
  }
  if (user.status === 'REJECTED' || user.status === 'SUSPENDED') {
    redirect('/sign-in');
  }
  return user;
}

/**
 * The signed-in user, if they hold one of the roles (over the scope, when given). Otherwise the
 * refusal is audited and the request ends with 403 (app/forbidden.tsx), in pages, server
 * actions and route handlers alike. Deny by default.
 */
export const requireRole: RequireRoleFn = async (role, scope) => {
  const user = await requireUser();
  try {
    return await enforceRole(user, role, scope, {
      resolveAncestors: resolveScopeAncestors,
      audit,
    });
  } catch (e) {
    if (e instanceof ForbiddenError) forbidden();
    throw e;
  }
};

export async function canInScope(
  user: CurrentUser | null,
  action: RbacAction,
  resource: RbacResource,
): Promise<boolean> {
  if (!user || user.status !== 'ACTIVE') return false;
  const ancestors = resource.scope ? await resolveScopeAncestors(resource.scope) : undefined;
  return can(user, action, resource, ancestors);
}
