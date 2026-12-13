import { describe, expect, it } from 'vitest';
import { escapeHtml, renderMail, safeLink } from './render';

const APP = 'https://timelab.example.test';
const TEMPLATES = [
  'confirm-email',
  'password-reset',
  'account-approved',
  'account-rejected',
  'account-more-info',
] as const;

describe('emails (D2-M2-01)', () => {
  it('MAIL-01 every template renders in FR and EN, HTML and text', () => {
    for (const template of TEMPLATES)
      for (const locale of ['fr', 'en'] as const) {
        const m = renderMail(
          template,
          { name: 'Salma', role: 'PROFESSOR', note: 'Pièce manquante', link: `${APP}/x?token=abc` },
          locale,
          APP,
        );
        expect(m.subject).toMatch(/^TimeLAB · /);
        expect(m.html).toContain(`lang="${locale}"`);
        expect(m.text).toContain('Salma');
        expect(m.html).not.toMatch(/\{(name|role|note)\}/);
        expect(m.text).not.toMatch(/\{(name|role|note)\}/);
      }
  });

  it('MAIL-02 values are escaped and links stay inside TimeLAB', () => {
    const m = renderMail(
      'account-rejected',
      { name: '<script>alert(1)</script>', role: 'STUDENT', note: '"><img src=x>' },
      'en',
      APP,
    );
    expect(m.html).not.toContain('<script>');
    expect(m.html).not.toContain('<img');
    expect(m.html).toContain('&lt;script&gt;');
    expect(() =>
      renderMail('password-reset', { name: 'A', link: 'https://evil.example/reset' }, 'en', APP),
    ).toThrow('MAIL_LINK_OUTSIDE_APP');
    expect(safeLink(`${APP}/set-password?token=t`, APP)).toBe(`${APP}/set-password?token=t`);
    expect(escapeHtml(`a&b'`)).toBe('a&amp;b&#39;');
  });

  it('MAIL-03 the reset email carries its link, the rejection none', () => {
    const reset = renderMail(
      'password-reset',
      { name: 'A', link: `${APP}/set-password?token=t` },
      'fr',
      APP,
    );
    expect(reset.text).toContain(`${APP}/set-password?token=t`);
    expect(reset.subject).toContain('mot de passe');
    const rejected = renderMail(
      'account-rejected',
      { name: 'A', role: 'STUDENT', link: `${APP}/x` },
      'en',
      APP,
    );
    expect(rejected.html).not.toContain('href=');
    expect(rejected.text).toContain('student');
  });
});
