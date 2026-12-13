// Who may write which part of the structure, for the screens (the API re-checks). Owner: M3.
import 'server-only';
import { prisma } from '@timelab/db';
import type { CurrentUser } from '@timelab/contracts';
import { can, type ScopeRef } from '@/modules/accounts/rbac-core';
import { readableFiliereIds } from './queries';

const SCHOOL: ScopeRef = { scopeType: 'SCHOOL', scopeId: null };

export const writesSchool = (user: CurrentUser) =>
  can(user, 'write', { type: 'structure', scope: SCHOOL });

export const writesFiliere = (user: CurrentUser, filiereId: string) => {
  const scope: ScopeRef = { scopeType: 'FILIERE', scopeId: filiereId };
  return can(user, 'write', { type: 'structure', scope }, [scope, SCHOOL]);
};

/** Coordinators create rooms and professors; changing a shared one is checked per record. */
export const writesShared = (user: CurrentUser) =>
  writesSchool(user) ||
  user.roles.some((r) => r.role === 'COORDINATOR' && r.scopeType === 'FILIERE');

/** Classes this user may read, with whether they may change them. */
export async function structureClasses(user: CurrentUser) {
  const ids = readableFiliereIds(user);
  const classes = await prisma.class.findMany({
    where: ids ? { year: { filiereId: { in: ids } } } : undefined,
    orderBy: [{ year: { filiere: { code: 'asc' } } }, { code: 'asc' }],
    select: {
      id: true,
      code: true,
      name: true,
      year: { select: { filiereId: true, filiere: { select: { code: true } } } },
    },
  });
  return classes.map((c) => ({
    id: c.id,
    code: c.code,
    name: c.name,
    filiere: c.year.filiere.code,
    writable: writesFiliere(user, c.year.filiereId),
  }));
}
