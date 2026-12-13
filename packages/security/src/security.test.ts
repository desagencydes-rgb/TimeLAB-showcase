import { describe, expect, it } from 'vitest';
import {
  checkPasswordPolicy,
  generateToken,
  hashPassword,
  hashToken,
  needsRehash,
  safeEqual,
  smtpTransportOptions,
  verifyPassword,
} from './index';
import { COMMON_PASSWORDS } from './common-passwords';

describe('passwords', () => {
  it('hashes with argon2id and verifies', async () => {
    const h = await hashPassword('correct horse battery');
    expect(h.startsWith('$argon2id$')).toBe(true);
    expect(await verifyPassword(h, 'correct horse battery')).toBe(true);
    expect(await verifyPassword(h, 'wrong horse battery')).toBe(false);
    expect(needsRehash(h)).toBe(false);
  });
  it('refuses passwords outside the policy', async () => {
    await expect(hashPassword('short')).rejects.toThrow();
  });
  it('never throws on missing or foreign hashes', async () => {
    expect(await verifyPassword(null, 'x')).toBe(false);
    expect(await verifyPassword('$2b$12$bcrypt-style', 'x')).toBe(false);
  });

  it('spends real hashing time even when there is no hash (no account enumeration)', async () => {
    // Compared with a real check on the same machine, not a fixed number of milliseconds:
    // CI runners vary in speed. Without the dummy hash, a missing hash would return in
    // microseconds, far below half of an Argon2 check.
    const real = await hashPassword('correct horse battery');
    await verifyPassword(real, 'warm-up');
    await verifyPassword(null, 'warm-up');
    const fastest = async (fn: () => Promise<boolean>) => {
      let best = Infinity;
      for (let i = 0; i < 3; i++) {
        const t = performance.now();
        expect(await fn()).toBe(false);
        best = Math.min(best, performance.now() - t);
      }
      return best;
    };
    const withHash = await fastest(() => verifyPassword(real, 'wrong horse battery'));
    const withoutHash = await fastest(() => verifyPassword(undefined, 'wrong horse battery'));
    expect(withoutHash).toBeGreaterThan(withHash * 0.5);
  });
});

describe('tokens', () => {
  it('generates unguessable tokens and stores only hashes', () => {
    const t = generateToken();
    expect(t.length).toBeGreaterThanOrEqual(43);
    expect(hashToken(t)).toHaveLength(64);
    expect(hashToken(t)).not.toContain(t);
    expect(safeEqual(hashToken(t), hashToken(t))).toBe(true);
    expect(safeEqual('a', 'b')).toBe(false);
  });
});

describe('smtpTransportOptions', () => {
  it('requires STARTTLS on 587 and verifies certificates', () => {
    const o = smtpTransportOptions({ SMTP_HOST: 'smtp.example.org', SMTP_PORT: '587' });
    expect(o).toMatchObject({ secure: false, requireTLS: true, ignoreTLS: false });
    expect(o.tls).toEqual({ minVersion: 'TLSv1.2', rejectUnauthorized: true });
  });
  it('uses implicit TLS on 465', () => {
    const o = smtpTransportOptions({ SMTP_HOST: 'smtp.example.org', SMTP_PORT: '465' });
    expect(o).toMatchObject({ secure: true, requireTLS: false });
  });
  it('allows plain SMTP only to a local mail catcher', () => {
    expect(smtpTransportOptions({ SMTP_HOST: 'localhost' })).toMatchObject({
      port: 1025,
      ignoreTLS: true,
    });
    expect(smtpTransportOptions({ SMTP_HOST: 'mail.school.ma' })).toMatchObject({
      port: 587,
      requireTLS: true,
    });
  });
});

describe('password policy', () => {
  const person = { email: 'Salma.Benali@edu.uiz.ac.ma', name: 'Salma Ben Ali' };
  it('accepts a long unrelated passphrase', () => {
    expect(checkPasswordPolicy('orange tram under the bridge', person)).toBeNull();
  });
  it('checks length in characters, not bytes', () => {
    expect(checkPasswordPolicy('short pass', person)).toBe('TOO_SHORT');
    expect(checkPasswordPolicy('é'.repeat(12), person)).toBeNull();
    expect(checkPasswordPolicy('😀'.repeat(128), person)).toBeNull();
    expect(checkPasswordPolicy('😀'.repeat(129), person)).toBe('TOO_LONG');
  });
  it('refuses the common list, ignoring case', () => {
    expect(COMMON_PASSWORDS.length).toBeGreaterThanOrEqual(10_000);
    const longCommon = COMMON_PASSWORDS.find((p) => p.length >= 12)!;
    expect(checkPasswordPolicy(longCommon.toUpperCase(), person)).toBe('COMMON');
  });
  it('refuses passwords built on the email or the name, ignoring accents', () => {
    expect(checkPasswordPolicy('my salma.benali secret', person)).toBe('PERSONAL');
    expect(checkPasswordPolicy('BENALI-is-the-best-2026', person)).toBe('PERSONAL');
    expect(checkPasswordPolicy('I am Sálma forever and ever', person)).toBe('PERSONAL');
    // Words shorter than 3 letters ("Ben" is 3, so it counts; a 2-letter word would not)
    expect(checkPasswordPolicy('benevolent tram rides', person)).toBe('PERSONAL');
  });
});
