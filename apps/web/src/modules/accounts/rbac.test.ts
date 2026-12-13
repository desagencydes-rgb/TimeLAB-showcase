import { describe, expect, it } from 'vitest';
import type { CurrentUser } from '@timelab/contracts';
import { ForbiddenError, can, enforceRole, scopeCovers, type ScopeRef } from './rbac-core';

const ANCESTOR_MAP: Record<string, ScopeRef[]> = {
  'GROUP:grp_sdbdia_td1': [
    { scopeType: 'GROUP', scopeId: 'grp_sdbdia_td1' },
    { scopeType: 'CLASS', scopeId: 'cls_sdbdia_1' },
    { scopeType: 'YEAR', scopeId: 'yr_sdbdia_1' },
    { scopeType: 'FILIERE', scopeId: 'fil_sdbdia' },
    { scopeType: 'SCHOOL', scopeId: null },
  ],
  'CLASS:cls_sdbdia_1': [
    { scopeType: 'CLASS', scopeId: 'cls_sdbdia_1' },
    { scopeType: 'YEAR', scopeId: 'yr_sdbdia_1' },
    { scopeType: 'FILIERE', scopeId: 'fil_sdbdia' },
    { scopeType: 'SCHOOL', scopeId: null },
  ],
  'CLASS:cls_deis_1': [
    { scopeType: 'CLASS', scopeId: 'cls_deis_1' },
    { scopeType: 'YEAR', scopeId: 'yr_deis_1' },
    { scopeType: 'FILIERE', scopeId: 'fil_deis' },
    { scopeType: 'SCHOOL', scopeId: null },
  ],
};

async function resolveAncestors(scope: ScopeRef): Promise<ScopeRef[]> {
  if (scope.scopeType === 'SCHOOL') return [{ scopeType: 'SCHOOL', scopeId: null }];
  return (
    ANCESTOR_MAP[`${scope.scopeType}:${scope.scopeId}`] ?? [
      scope,
      { scopeType: 'SCHOOL', scopeId: null },
    ]
  );
}

function makeUser(overrides: Partial<CurrentUser>): CurrentUser {
  return {
    id: 'u_test',
    name: 'Test User',
    email: 'test@ensiasd.ac.ma',
    locale: 'fr',
    status: 'ACTIVE',
    roles: [],
    ...overrides,
  };
}

describe('D1-M2-05 RBAC permissions and scope hierarchy', () => {
  it('enforces SCHOOL ⊃ FILIERE ⊃ YEAR ⊃ CLASS ⊃ GROUP hierarchy', () => {
    const groupTarget: ScopeRef = { scopeType: 'GROUP', scopeId: 'grp_sdbdia_td1' };
    const ancestors = ANCESTOR_MAP['GROUP:grp_sdbdia_td1']!;

    expect(scopeCovers({ scopeType: 'SCHOOL', scopeId: null }, groupTarget, ancestors)).toBe(true);
    expect(
      scopeCovers({ scopeType: 'FILIERE', scopeId: 'fil_sdbdia' }, groupTarget, ancestors),
    ).toBe(true);
    expect(scopeCovers({ scopeType: 'YEAR', scopeId: 'yr_sdbdia_1' }, groupTarget, ancestors)).toBe(
      true,
    );
    expect(
      scopeCovers({ scopeType: 'CLASS', scopeId: 'cls_sdbdia_1' }, groupTarget, ancestors),
    ).toBe(true);
    expect(
      scopeCovers({ scopeType: 'GROUP', scopeId: 'grp_sdbdia_td1' }, groupTarget, ancestors),
    ).toBe(true);

    // Other filière or group does NOT cover
    expect(scopeCovers({ scopeType: 'FILIERE', scopeId: 'fil_deis' }, groupTarget, ancestors)).toBe(
      false,
    );
    expect(scopeCovers({ scopeType: 'GROUP', scopeId: 'grp_other' }, groupTarget, ancestors)).toBe(
      false,
    );
  });

  it('allows coordinator to write inside their filière and denies another filière', () => {
    const coordinator = makeUser({
      id: 'u_coord',
      roles: [{ role: 'COORDINATOR', scopeType: 'FILIERE', scopeId: 'fil_sdbdia' }],
    });

    expect(
      can(
        coordinator,
        'write',
        { type: 'timetable', scope: { scopeType: 'CLASS', scopeId: 'cls_sdbdia_1' } },
        ANCESTOR_MAP['CLASS:cls_sdbdia_1'],
      ),
    ).toBe(true);

    expect(
      can(
        coordinator,
        'write',
        { type: 'timetable', scope: { scopeType: 'CLASS', scopeId: 'cls_deis_1' } },
        ANCESTOR_MAP['CLASS:cls_deis_1'],
      ),
    ).toBe(false);

    // Coordinator cannot approve accounts
    expect(can(coordinator, 'approve', { type: 'accounts' })).toBe(false);
  });

  it('allows ADMIN_VIEWER read-only access and denies write/approve', () => {
    const viewer = makeUser({
      id: 'u_viewer',
      roles: [{ role: 'ADMIN_VIEWER', scopeType: 'SCHOOL', scopeId: null }],
    });

    expect(can(viewer, 'read', { type: 'audit' })).toBe(true);
    expect(can(viewer, 'read', { type: 'accounts' })).toBe(true);
    expect(can(viewer, 'approve', { type: 'accounts' })).toBe(false);
    expect(can(viewer, 'write', { type: 'structure' })).toBe(false);
  });

  it('denies PENDING users even if they have roles', () => {
    const pendingUser = makeUser({
      status: 'PENDING',
      roles: [{ role: 'DIRECTION', scopeType: 'SCHOOL', scopeId: null }],
    });
    expect(can(pendingUser, 'read', { type: 'timetable' })).toBe(false);
  });

  it('throws ForbiddenError (403) and writes an audit entry when a student calls an admin action', async () => {
    const student = makeUser({
      id: 'u_student',
      roles: [{ role: 'STUDENT', scopeType: 'GROUP', scopeId: 'grp_sdbdia_td1' }],
    });
    const auditEntries: Array<{ actorId: string | null; action: string }> = [];

    let caught: unknown;
    try {
      await enforceRole(student, ['DIRECTION', 'ADMIN_ACTING'], undefined, {
        resolveAncestors,
        audit: async (entry) => {
          auditEntries.push({ actorId: entry.actorId, action: entry.action });
        },
      });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(ForbiddenError);
    expect((caught as ForbiddenError).status).toBe(403);
    expect(auditEntries).toEqual([{ actorId: 'u_student', action: 'rbac.forbidden' }]);
  });

  it('throws ForbiddenError (403) and audits when coordinator accesses another filière scope', async () => {
    const coordinator = makeUser({
      id: 'u_coord',
      roles: [{ role: 'COORDINATOR', scopeType: 'FILIERE', scopeId: 'fil_sdbdia' }],
    });
    const auditEntries: Array<{ actorId: string | null; action: string }> = [];

    // Allowed in own filière
    const ok = await enforceRole(
      coordinator,
      ['COORDINATOR', 'ADMIN_ACTING'],
      { scopeType: 'CLASS', scopeId: 'cls_sdbdia_1' },
      {
        resolveAncestors,
        audit: async (entry) => {
          auditEntries.push({ actorId: entry.actorId, action: entry.action });
        },
      },
    );
    expect(ok.id).toBe('u_coord');
    expect(auditEntries).toHaveLength(0);

    // Denied in another filière
    await expect(
      enforceRole(
        coordinator,
        ['COORDINATOR', 'ADMIN_ACTING'],
        { scopeType: 'CLASS', scopeId: 'cls_deis_1' },
        {
          resolveAncestors,
          audit: async (entry) => {
            auditEntries.push({ actorId: entry.actorId, action: entry.action });
          },
        },
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);
    expect(auditEntries).toEqual([{ actorId: 'u_coord', action: 'rbac.forbidden' }]);
  });
});
