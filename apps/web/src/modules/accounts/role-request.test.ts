import { describe, expect, it, vi } from 'vitest';
import { upsertRoleRequest, validateIdFormat, type RoleRequestDeps } from './role-request-core';

function setup(state: { editable?: boolean } = {}) {
  const saved: unknown[] = [];
  const audit = vi.fn(async () => {});
  const deps: RoleRequestDeps = {
    getCneRegex: async () => '^[A-Za-z][0-9]{9}$',
    scopeExists: async (_t, id) => id.startsWith('ok-'),
    save: async (_uid, data) => {
      if (state.editable === false) return null;
      saved.push(data);
      return { assignmentId: 'a1', before: null };
    },
    audit,
  };
  return { deps, saved, audit };
}

const student = {
  role: 'STUDENT',
  scopeType: 'GROUP',
  scopeId: 'ok-g1',
  idType: 'CNE',
  idNumber: 'd135792468',
};

describe('role request', () => {
  it('stores a student request with an upper-cased CNE, and keeps the CNE out of the audit log', async () => {
    const { deps, saved, audit } = setup();
    expect(await upsertRoleRequest('u1', student, deps)).toEqual({
      ok: true,
      assignmentId: 'a1',
      updated: false,
    });
    expect(saved[0]).toMatchObject({
      idNumber: 'D135792468',
      scopeType: 'GROUP',
      scopeId: 'ok-g1',
    });
    expect(JSON.stringify(audit.mock.calls)).not.toContain('D135792468');
  });

  it('never accepts DIRECTION, even sent by hand (D9)', async () => {
    const { deps, saved } = setup();
    const r = await upsertRoleRequest(
      'u1',
      { ...student, role: 'DIRECTION', idType: 'STAFF', idNumber: 'PPR-1' },
      deps,
    );
    expect(r).toMatchObject({ ok: false, fieldErrors: { role: 'INVALID' } });
    expect(saved).toHaveLength(0);
  });

  it('students use a CNE, staff a staff number', async () => {
    const { deps } = setup();
    expect(
      await upsertRoleRequest('u1', { ...student, idType: 'STAFF', idNumber: 'PPR-1042' }, deps),
    ).toMatchObject({
      fieldErrors: { idType: 'INVALID' },
    });
    expect(
      await upsertRoleRequest(
        'u1',
        { role: 'PROFESSOR', scopeType: 'SCHOOL', idType: 'CNE', idNumber: 'D135792468' },
        deps,
      ),
    ).toMatchObject({ fieldErrors: { idType: 'INVALID' } });
  });

  it('checks the CNE format and the scope', async () => {
    const { deps } = setup();
    expect(await upsertRoleRequest('u1', { ...student, idNumber: '12345' }, deps)).toMatchObject({
      error: 'INVALID_CNE',
    });
    expect(await upsertRoleRequest('u1', { ...student, scopeId: 'missing' }, deps)).toMatchObject({
      error: 'INVALID_SCOPE',
    });
    expect(
      await upsertRoleRequest('u1', { ...student, scopeType: 'SCHOOL', scopeId: null }, deps),
    ).toMatchObject({
      error: 'INVALID_SCOPE',
    });
    const coord = {
      role: 'COORDINATOR',
      scopeType: 'GROUP',
      scopeId: 'ok-g1',
      idType: 'STAFF',
      idNumber: 'PPR-7',
    };
    expect(await upsertRoleRequest('u1', coord, deps)).toMatchObject({ error: 'INVALID_SCOPE' });
  });

  it('staff roles other than coordinator are school-wide whatever the form says', async () => {
    const { deps, saved } = setup();
    await upsertRoleRequest(
      'u1',
      {
        role: 'SCOLARITE',
        scopeType: 'GROUP',
        scopeId: 'ok-g1',
        idType: 'STAFF',
        idNumber: 'PPR-9',
      },
      deps,
    );
    expect(saved[0]).toMatchObject({ scopeType: 'SCHOOL', scopeId: null });
  });

  it('refuses once the request is decided or the account is active', async () => {
    const { deps } = setup({ editable: false });
    expect(await upsertRoleRequest('u1', student, deps)).toEqual({
      ok: false,
      error: 'NOT_EDITABLE',
    });
  });

  it('validates staff numbers', () => {
    expect(validateIdFormat('STAFF', 'PPR-1042')).toBe(true);
    expect(validateIdFormat('STAFF', 'a b')).toBe(false);
  });
});
