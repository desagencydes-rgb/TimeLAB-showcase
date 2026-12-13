// Reads for the structure screens (D1-M3-03, D2-M3-01). Owner: M3.
// Only what the user may read: everything for school-wide roles, their filière otherwise.
import 'server-only';
import { prisma } from '@timelab/db';
import type { CurrentUser } from '@timelab/contracts';
import { can } from '@/modules/accounts/rbac-core';

/** null = every filière; otherwise the ids this user may read. */
export function readableFiliereIds(user: CurrentUser): string[] | null {
  if (can(user, 'read', { type: 'structure', scope: { scopeType: 'SCHOOL', scopeId: null } }))
    return null;
  return user.roles
    .filter((r) => r.scopeType === 'FILIERE' && r.scopeId)
    .map((r) => r.scopeId!)
    .filter((id) =>
      can(user, 'read', { type: 'structure', scope: { scopeType: 'FILIERE', scopeId: id } }, [
        { scopeType: 'FILIERE', scopeId: id },
        { scopeType: 'SCHOOL', scopeId: null },
      ]),
    );
}

/** Filières → years → classes → groups, ordered by code. */
export async function getFiliereTree(user: CurrentUser) {
  const ids = readableFiliereIds(user);
  if (ids && ids.length === 0) return [];
  return prisma.filiere.findMany({
    where: ids ? { id: { in: ids } } : undefined,
    orderBy: { code: 'asc' },
    select: {
      id: true,
      code: true,
      name: true,
      language: true,
      years: {
        orderBy: { code: 'asc' },
        select: {
          id: true,
          code: true,
          name: true,
          classes: {
            orderBy: { code: 'asc' },
            select: {
              id: true,
              code: true,
              name: true,
              groups: {
                orderBy: { code: 'asc' },
                select: { id: true, code: true, kind: true, size: true, parentGroupId: true },
              },
            },
          },
        },
      },
    },
  });
}

export type FiliereTree = Awaited<ReturnType<typeof getFiliereTree>>;
