// Two-factor steps for the e2e tests (D2-M1-01). Codes are computed from the secret, like an
// authenticator app would; a step the account already used is skipped, since a code works once.
import { expect, type Page } from '@playwright/test';
import { prisma } from '../packages/db/src/index';
import { DEMO_TOTP_SECRET } from '../packages/db/prisma/demo-totp';
import { totp, totpStep } from '../packages/security/src/totp';

const STEP_MS = 30_000;

/** A code the server will accept now: the current step, or the next one if it was used. */
export async function freshCode(email: string, secret = DEMO_TOTP_SECRET): Promise<string> {
  const tf = await prisma.twoFactor.findFirst({
    where: { user: { email } },
    select: { lastStep: true },
  });
  const now = totpStep(Date.now());
  const step = tf?.lastStep != null && tf.lastStep >= now ? tf.lastStep + 1 : now;
  // The server accepts one step ahead; further than that, wait for the clock.
  while (step > totpStep(Date.now()) + 1) await new Promise((r) => setTimeout(r, 1000));
  return totp(secret, step * STEP_MS);
}

/** On /sign-in/two-factor of an enrolled account: enter a valid code. */
export async function passCode(page: Page, email: string, secret = DEMO_TOTP_SECRET) {
  await expect(page).toHaveURL(/\/sign-in\/two-factor/);
  // Test files run in parallel and may sign in as the same demo account: if another one used
  // this code first (a code works once), take the next one.
  const onCodeStep = () => new URL(page.url()).pathname.startsWith('/sign-in/two-factor');
  for (let attempt = 0; attempt < 3 && onCodeStep(); attempt++) {
    await page.locator('#mfa-code').fill(await freshCode(email, secret));
    await page.getByRole('button', { name: /^(continuer|continue)$/i }).click();
    // Accepted: the page leaves the code step. Refused: it stays, and the next code is tried.
    await page
      .waitForURL((url) => !url.pathname.startsWith('/sign-in/two-factor'), { timeout: 8_000 })
      .catch(() => {});
  }
}

/** On /sign-in/two-factor of an account that must enrol: scan (read) the key, confirm, go on. */
export async function enrolAtSignIn(page: Page, email: string): Promise<string> {
  await expect(page).toHaveURL(/\/sign-in\/two-factor/);
  const secret = (await page.getByTestId('totp-secret').innerText()).replace(/\s/g, '');
  await page.locator('#mfa-code').fill(await freshCode(email, secret));
  await page.getByRole('button', { name: /^(continuer|continue)$/i }).click();
  await expect(page.getByTestId('recovery-codes')).toBeVisible();
  await page.getByRole('button', { name: /continue|continuer/i }).click();
  return secret;
}
