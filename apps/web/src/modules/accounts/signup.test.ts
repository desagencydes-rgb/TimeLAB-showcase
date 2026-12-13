import { describe, expect, it, vi } from 'vitest';
import { COMMON_PASSWORDS, checkPasswordPolicy } from '@timelab/security';
import { SIGNUP_LIMIT } from './policy';
import { registerPendingUser, type SignUpDeps } from './signup-core';

const good = {
  name: 'Salma Benali',
  email: '  Salma.B@Example.TEST ',
  password: 'orange tram under the bridge',
  passwordConfirm: 'orange tram under the bridge',
};

function setup(taken: string[] = []) {
  const counts = new Map<string, number>();
  const hit = (k: string) => {
    counts.set(k, (counts.get(k) ?? 0) + 1);
    return Promise.resolve(counts.get(k)!);
  };
  const created: string[] = [];
  const hashPassword = vi.fn(async (p: string) => `hash(${p})`);
  const deps: SignUpDeps = {
    hitIp: () => hit('ip'),
    hitEmail: (e) => hit(`email:${e}`),
    checkPolicy: checkPasswordPolicy,
    hashPassword,
    createPendingUser: async (d) => {
      if (taken.includes(d.email) || created.includes(d.email)) return null;
      created.push(d.email);
      return { id: `u${created.length}` };
    },
    audit: vi.fn(async () => {}),
    sendConfirmation: vi.fn(async () => {}),
    later: (work) => {
      void work();
    },
  };
  return { deps, created, hashPassword };
}

describe('sign-up', () => {
  it('creates a PENDING user with a normalised email', async () => {
    const { deps, created } = setup();
    expect(await registerPendingUser(good, 'fr', deps)).toEqual({ ok: true });
    expect(created).toEqual(['salma.b@example.test']);
  });

  it('applies the password policy (length, common list, own name or email)', async () => {
    const { deps } = setup();
    const tryPw = (password: string) =>
      registerPendingUser({ ...good, password, passwordConfirm: password }, 'fr', deps);
    expect((await tryPw('too short')).ok).toBe(false);
    expect(await tryPw('salma benali 2026!')).toMatchObject({
      fieldErrors: { password: 'PERSONAL' },
    });
    const longCommon = COMMON_PASSWORDS.find((p) => p.length >= 12)!;
    expect(await tryPw(longCommon)).toMatchObject({ fieldErrors: { password: 'COMMON' } });
  });

  it('refuses a mismatched confirmation', async () => {
    const { deps } = setup();
    const r = await registerPendingUser(
      { ...good, passwordConfirm: 'something else entirely' },
      'fr',
      deps,
    );
    expect(r).toMatchObject({
      error: 'VALIDATION_ERROR',
      fieldErrors: { passwordConfirm: 'MISMATCH' },
    });
  });

  it('a taken email gets the same answer as a new one, and no email (D3-M2-01)', async () => {
    const taken = setup(['salma.b@example.test']);
    const fresh = setup();
    expect(await registerPendingUser(good, 'fr', taken.deps)).toEqual({ ok: true });
    expect(await registerPendingUser(good, 'fr', fresh.deps)).toEqual({ ok: true });
    // Same work on both paths: the password is hashed even when the email is taken.
    expect(taken.hashPassword).toHaveBeenCalledTimes(1);
    expect(taken.deps.sendConfirmation).not.toHaveBeenCalled();
    expect(fresh.deps.sendConfirmation).toHaveBeenCalledWith('u1');
  });

  it(`allows ${SIGNUP_LIMIT} attempts per IP and email per hour`, async () => {
    const { deps } = setup();
    for (let i = 0; i < SIGNUP_LIMIT; i++) {
      await registerPendingUser({ ...good, email: `user${i}@example.test` }, 'fr', deps);
    }
    expect(
      await registerPendingUser({ ...good, email: 'another@example.test' }, 'fr', deps),
    ).toEqual({
      ok: false,
      error: 'RATE_LIMITED',
    });
  });
});
