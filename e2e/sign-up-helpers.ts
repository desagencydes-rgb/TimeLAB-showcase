// Email confirmation steps for the e2e tests (D3-M2-01). The emailed token is stored only as a
// hash, so the test issues its own link for the new account, as the email would carry one.
import { expect, type Page } from '@playwright/test';
import { prisma } from '../packages/db/src/index';
import { generateToken, hashToken } from '../packages/security/src/index';

/** After sign-up: "check your email" → confirm with a link → sign in → /pending. */
export async function confirmAndSignIn(page: Page, email: string, password: string) {
  await expect(page).toHaveURL(/\/sign-up\/check-email/);
  await expect(page.getByTestId('check-email')).toBeVisible();
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  expect(user.emailVerifiedAt).toBeNull();

  // The app sends its own link just after answering, and sending one ends the earlier links:
  // wait for it, so the link issued here is the newest.
  await expect
    .poll(() => prisma.emailToken.count({ where: { userId: user.id, purpose: 'CONFIRM' } }))
    .toBeGreaterThan(0);
  const token = generateToken();
  await prisma.emailToken.create({
    data: {
      userId: user.id,
      purpose: 'CONFIRM',
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + 3_600_000),
    },
  });
  await page.goto(`/confirm-email?token=${token}`);
  await page.getByRole('button', { name: /confirm my email|confirmer mon e-mail/i }).click();
  await expect(page).toHaveURL(/\/sign-in\?email=confirmed/);

  // The link works once.
  await page.goto(`/confirm-email?token=${token}`);
  await expect(page.locator('main [role=alert]')).toBeVisible();

  await page.goto('/sign-in');
  await page.locator('#sign-in-email').fill(email);
  await page.locator('#sign-in-password').fill(password);
  await page.getByRole('button', { name: /sign in|se connecter|connexion/i }).click();
  await expect(page).toHaveURL(/\/pending/);
}
