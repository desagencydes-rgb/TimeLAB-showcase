import { describe, expect, it } from 'vitest';
import { codeKind, isLocked, requiredRoles, secondFactorState } from './core';

describe('two-factor rules (D2-M1-01)', () => {
  it('MFA-10 the privileged roles always need a second factor; the setting can only add', () => {
    expect(requiredRoles()).toEqual(['DIRECTION', 'ADMIN_ACTING', 'SCOLARITE', 'COORDINATOR']);
    expect(requiredRoles(['ADMIN_VIEWER'])).toContain('ADMIN_VIEWER');
    // Nothing in the setting can take a role off the floor.
    expect(requiredRoles([])).toContain('DIRECTION');
  });

  it('MFA-11 enrol, verify or nothing, from the roles and the factor', () => {
    const on = { enabledAt: new Date() };
    const pending = { enabledAt: null };
    expect(secondFactorState([{ role: 'DIRECTION' }], null)).toBe('enroll');
    expect(secondFactorState([{ role: 'COORDINATOR' }], pending)).toBe('enroll');
    expect(secondFactorState([{ role: 'COORDINATOR' }], on)).toBe('verify');
    expect(secondFactorState([{ role: 'STUDENT' }], null)).toBe('not-required');
    // Turned on by choice: asked for, even when the role does not require it.
    expect(secondFactorState([{ role: 'PROFESSOR' }], on)).toBe('verify');
    expect(secondFactorState([{ role: 'ADMIN_VIEWER' }], null)).toBe('not-required');
    expect(secondFactorState([{ role: 'ADMIN_VIEWER' }], null, ['ADMIN_VIEWER'])).toBe('enroll');
  });

  it('MFA-12 tells a 6-digit code from a recovery code', () => {
    expect(codeKind('123456')).toBe('totp');
    expect(codeKind(' 123 456 ')).toBe('totp');
    expect(codeKind('K7QF-M2XA-9TZR')).toBe(null); // 9 is not base32
    expect(codeKind('K7QF-M2XA-QTZR')).toBe('recovery');
    expect(codeKind('k7qfm2xaqtzr')).toBe('recovery');
    expect(codeKind('12345')).toBe(null);
    expect(codeKind('')).toBe(null);
  });

  it('MFA-13 a lock holds until its time', () => {
    const now = new Date('2026-12-11T10:00:00Z');
    expect(isLocked(null, now)).toBe(false);
    expect(isLocked(new Date('2026-12-11T10:00:01Z'), now)).toBe(true);
    expect(isLocked(now, now)).toBe(false);
  });
});
