// School structure (D1-M3-03, S-05). Owner: M3.
import type { ScopeRef } from '@/modules/accounts/rbac-core';
import { can, requireRole } from '@/modules/accounts';
import { getFiliereTree } from '@/modules/structure';
import { StructureView } from '@/modules/structure/ui/StructureView';

const SCHOOL: ScopeRef = { scopeType: 'SCHOOL', scopeId: null };

export default async function StructurePage() {
  const user = await requireRole(['COORDINATOR', 'DIRECTION', 'ADMIN_ACTING', 'ADMIN_VIEWER']);
  const tree = await getFiliereTree(user);
  const canCreateFiliere = can(user, 'write', { type: 'structure', scope: SCHOOL });
  const writable = Object.fromEntries(
    tree.map((f) => {
      const scope: ScopeRef = { scopeType: 'FILIERE', scopeId: f.id };
      return [f.id, can(user, 'write', { type: 'structure', scope }, [scope, SCHOOL])];
    }),
  );
  return <StructureView tree={tree} canCreateFiliere={canCreateFiliere} writable={writable} />;
}
