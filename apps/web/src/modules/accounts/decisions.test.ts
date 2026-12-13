import { describe, expect, it, vi } from 'vitest';
import type { CurrentUser, Role } from '@timelab/contracts';
import { processAccountDecision, type DecisionDeps, type DecisionTarget } from './decisions-core';
import type { ScopeRef } from './rbac-core';

const ANCESTORS: Record<string, ScopeRef[]> = {
  'GROUP:g1': [
    { scopeType: 'GROUP', scopeId: 'g1' },
    { scopeType: 'CLASS', scopeId: 'c1' },
    { scopeType: 'YEAR', scopeId: 'y1' },
    { scopeType: 'FILIERE', scopeId: 'f1' },
    { scopeType: 'SCHOOL', scopeId: null },
  ],
  'FILIERE:f1': [
    { scopeType: 'FILIERE', scopeId: 'f1' },
    { scopeType: 'SCHOOL', scopeId: null },
  ],
  'FILIERE:f2': [
    { scopeType: 'FILIERE', scopeId: 'f2' },
    { scopeType: 'SCHOOL', scopeId: null },
  ],
};

const reviewer = (role: Role, id = 'rev'): CurrentUser => ({
  id,
  name: 'Reviewer',
  email: 'r@example.test',
  locale: 'fr',
  status: 'ACTIVE',
  roles: [{ role, scopeType: 'SCHOOL', scopeId: null }],
});

function setup(target: Partial<DecisionTarget> = {}) {
  const row: DecisionTarget = {
    id: 'a1',
    userId: 'applicant',
    role: 'STUDENT',
    scopeType: 'FILIERE',
    scopeId: 'f1',
    status: 'REQUESTED',
    user: { status: 'PENDING', idType: 'CNE', idNumber: 'D135792468' },
    ...target,
  };
  const applied: Parameters<DecisionDeps['apply']>[0][] = [];
  const audit = vi.fn(async () => {});
  const deps: DecisionDeps = {
    findAssignment: async (id) => (id === row.id ? row : null),
    resolveAncestors: async (s) =>
      s.scopeType === 'SCHOOL'
        ? [s]
        : (ANCESTORS[`${s.scopeType}:${s.scopeId}`] ?? [s, { scopeType: 'SCHOOL', scopeId: null }]),
    scopeExists: async () => true,
    // Behaves like the conditional UPDATE … WHERE status = 'REQUESTED' in decisions.ts.
    apply: async (d) => {
      if (row.status !== 'REQUESTED') return 'ALREADY_DECIDED';
      if (d.decision !== 'MORE_INFO')
        row.status = d.decision === 'APPROVE' ? 'GRANTED' : 'REJECTED';
      applied.push(d);
      return { linkedProfessorId: d.linkStaffNumber ? 'prof1' : null };
    },
    audit,
  };
  return { deps, row, applied, audit };
}

const approve = (extra: object = {}) => ({
  assignmentId: 'a1',
  decision: 'APPROVE',
  identityChecked: true,
  ...extra,
});

describe('account decisions', () => {
  it('scolarité approves a student; the decision is applied once', async () => {
    const { deps, applied } = setup();
    expect(await processAccountDecision(reviewer('SCOLARITE'), approve(), deps)).toMatchObject({
      ok: true,
    });
    expect(applied).toHaveLength(1);
    expect(applied[0]?.scope).toEqual({ scopeType: 'FILIERE', scopeId: 'f1' });
  });

  it('two approvals of the same request: the second gets ALREADY_DECIDED', async () => {
    const { deps } = setup();
    const results = await Promise.all([
      processAccountDecision(reviewer('SCOLARITE', 'r1'), approve(), deps),
      processAccountDecision(reviewer('DIRECTION', 'r2'), approve(), deps),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toEqual({ ok: false, error: 'ALREADY_DECIDED' });
  });

  it('scolarité cannot grant staff roles; Direction can', async () => {
    for (const role of ['COORDINATOR', 'SCOLARITE', 'ADMIN_ACTING', 'ADMIN_VIEWER'] as const) {
      const scope =
        role === 'COORDINATOR'
          ? { scopeType: 'FILIERE' as const, scopeId: 'f1' }
          : { scopeType: 'SCHOOL' as const, scopeId: null };
      const a = setup({
        role,
        ...scope,
        user: { status: 'PENDING', idType: 'STAFF', idNumber: 'PPR-1' },
      });
      expect(await processAccountDecision(reviewer('SCOLARITE'), approve(), a.deps)).toEqual({
        ok: false,
        error: 'FORBIDDEN',
      });
      expect(await processAccountDecision(reviewer('ADMIN_ACTING'), approve(), a.deps)).toEqual({
        ok: false,
        error: 'FORBIDDEN',
      });
      expect(await processAccountDecision(reviewer('DIRECTION'), approve(), a.deps)).toMatchObject({
        ok: true,
      });
    }
  });

  it('nobody can grant DIRECTION from the app (D9), and the refusal is audited', async () => {
    const { deps, applied, audit } = setup({
      role: 'DIRECTION',
      scopeType: 'SCHOOL',
      scopeId: null,
    });
    expect(await processAccountDecision(reviewer('DIRECTION'), approve(), deps)).toEqual({
      ok: false,
      error: 'FORBIDDEN',
    });
    expect(applied).toHaveLength(0);
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({ action: 'rbac.forbidden' }));
  });

  it('nobody decides their own request', async () => {
    const { deps } = setup({ userId: 'rev' });
    expect(await processAccountDecision(reviewer('DIRECTION'), approve(), deps)).toEqual({
      ok: false,
      error: 'FORBIDDEN',
    });
  });

  it('a reviewer who is not ACTIVE, or not a reviewer, is refused', async () => {
    const { deps } = setup();
    expect(
      await processAccountDecision(
        { ...reviewer('DIRECTION'), status: 'SUSPENDED' },
        approve(),
        deps,
      ),
    ).toMatchObject({ error: 'FORBIDDEN' });
    expect(await processAccountDecision(reviewer('PROFESSOR'), approve(), deps)).toMatchObject({
      error: 'FORBIDDEN',
    });
  });

  it('may narrow the scope, never widen or move it', async () => {
    const narrow = setup();
    expect(
      await processAccountDecision(
        reviewer('DIRECTION'),
        approve({ narrowedScope: { scopeType: 'GROUP', scopeId: 'g1' } }),
        narrow.deps,
      ),
    ).toMatchObject({ ok: true });
    expect(narrow.applied[0]?.scope).toEqual({ scopeType: 'GROUP', scopeId: 'g1' });
    expect(narrow.applied[0]?.linkGroupId).toBe('g1');

    const widen = setup({ scopeType: 'GROUP', scopeId: 'g1' });
    expect(
      await processAccountDecision(
        reviewer('DIRECTION'),
        approve({ narrowedScope: { scopeType: 'FILIERE', scopeId: 'f1' } }),
        widen.deps,
      ),
    ).toEqual({ ok: false, error: 'INVALID_SCOPE' });
    const school = setup();
    expect(
      await processAccountDecision(
        reviewer('DIRECTION'),
        approve({ narrowedScope: { scopeType: 'SCHOOL', scopeId: null } }),
        school.deps,
      ),
    ).toEqual({ ok: false, error: 'INVALID_SCOPE' });
    const other = setup();
    expect(
      await processAccountDecision(
        reviewer('DIRECTION'),
        approve({ narrowedScope: { scopeType: 'FILIERE', scopeId: 'f2' } }),
        other.deps,
      ),
    ).toEqual({ ok: false, error: 'INVALID_SCOPE' });
  });

  it('approving needs the identity check; rejecting needs a note', async () => {
    const { deps, applied } = setup();
    expect(
      await processAccountDecision(
        reviewer('DIRECTION'),
        approve({ identityChecked: false }),
        deps,
      ),
    ).toEqual({ ok: false, error: 'IDENTITY_NOT_CHECKED' });
    expect(
      await processAccountDecision(
        reviewer('DIRECTION'),
        { assignmentId: 'a1', decision: 'REJECT' },
        deps,
      ),
    ).toEqual({ ok: false, error: 'NOTE_REQUIRED' });
    expect(applied).toHaveLength(0);
  });

  it('asking for more information keeps the request open', async () => {
    const { deps, row } = setup();
    expect(
      await processAccountDecision(
        reviewer('SCOLARITE'),
        { assignmentId: 'a1', decision: 'MORE_INFO', note: 'Photo of your student card?' },
        deps,
      ),
    ).toMatchObject({ ok: true });
    expect(row.status).toBe('REQUESTED');
  });

  it('links a professor by the checked staff number only', async () => {
    const prof = setup({
      role: 'PROFESSOR',
      scopeType: 'SCHOOL',
      scopeId: null,
      user: { status: 'PENDING', idType: 'STAFF', idNumber: 'PPR-1042' },
    });
    await processAccountDecision(reviewer('SCOLARITE'), approve(), prof.deps);
    expect(prof.applied[0]?.linkStaffNumber).toBe('PPR-1042');
    const studentRow = setup();
    await processAccountDecision(reviewer('SCOLARITE'), approve(), studentRow.deps);
    expect(studentRow.applied[0]?.linkStaffNumber).toBeNull();
  });
});
