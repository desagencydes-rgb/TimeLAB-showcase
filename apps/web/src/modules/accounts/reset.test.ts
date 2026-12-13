import { describe, expect, it, vi } from 'vitest';
import { RESET_LIMIT, requestPasswordReset, type ResetDeps } from './reset-core';

function deps(over: Partial<ResetDeps> = {}) {
  const jobs: (() => Promise<void>)[] = [];
  const d: ResetDeps = {
    hitIp: async () => 1,
    hitEmail: async () => 1,
    findAccount: async (email) =>
      email === 'known@school.test' ? { id: 'u1', email, name: 'Known', locale: 'fr' } : null,
    issueToken: vi.fn(async () => 'tok'),
    send: vi.fn(async () => true),
    audit: vi.fn(async () => {}),
    later: (work) => {
      jobs.push(work);
    },
    now: () => new Date('2026-12-11T10:00:00Z'),
    ...over,
  };
  return { d, run: () => Promise.all(jobs.map((j) => j())) };
}

describe('password reset request (D3-M2-02)', () => {
  it('RST-01 same answer, before any lookup, for a known and an unknown email', async () => {
    const known = deps();
    const unknown = deps();
    const find = vi.spyOn(known.d, 'findAccount');
    expect(await requestPasswordReset(' Known@School.test ', known.d)).toEqual({ ok: true });
    expect(await requestPasswordReset('nobody@school.test', unknown.d)).toEqual({ ok: true });
    expect(find).not.toHaveBeenCalled(); // the answer did not wait for the lookup
    await known.run();
    await unknown.run();
    expect(known.d.send).toHaveBeenCalledWith(expect.objectContaining({ id: 'u1' }), 'tok');
    expect(unknown.d.send).not.toHaveBeenCalled();
    expect(unknown.d.issueToken).not.toHaveBeenCalled();
  });

  it('RST-02 rate limits and validation', async () => {
    const limited = deps({ hitEmail: async () => RESET_LIMIT + 1 });
    expect(await requestPasswordReset('known@school.test', limited.d)).toEqual({
      ok: false,
      error: 'RATE_LIMITED',
    });
    await limited.run();
    expect(limited.d.send).not.toHaveBeenCalled();
    expect(await requestPasswordReset('not-an-email', deps().d)).toEqual({
      ok: false,
      error: 'VALIDATION_ERROR',
    });
  });
});
