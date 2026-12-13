// Two-factor sign-in (D2-M1-01 "done when"), end to end in a production build: a privileged
// account cannot reach the app with its password alone, a wrong or reused code is refused, and
// a staff account without a second factor sets one up at sign-in. Uses the demo seed.
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { prisma } from '../packages/db/src/index';
import { hashPassword } from '../packages/security/src/index';
import { DEMO_TOTP_SECRET } from '../packages/db/prisma/demo-totp';
import { enrolAtSignIn, freshCode } from './two-factor-helpers';

const run = randomUUID().slice(0, 8);
// Not the demo coordinator or scolarité: other spec files sign them in at the same time.
const ADMIN = 'admin2@demo.test';
const DEMO_PASSWORD = process.env.DEMO_PASSWORD ?? '';
const NEW_STAFF = `scolarite-${run}@e2e.example`;
const NEW_PASSWORD = 'amber lanterns along the quay';

test.describe.configure({ mode: 'serial' });

test.afterAll(async () => {
  const ids = (await prisma.user.findMany({ where: { email: NEW_STAFF } })).map((u) => u.id);
  await prisma.auditLog.deleteMany({
    where: { OR: [{ actorId: { in: ids } }, { entityId: { in: ids } }] },
  });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  await prisma.$disconnect();
});

async function password(page: Page, email: string, pw: string) {
  await page.context().clearCookies();
  await page.goto('/sign-in');
  await page.locator('#sign-in-email').fill(email);
  await page.locator('#sign-in-password').fill(pw);
  await page.getByRole('button', { name: /sign in|se connecter|connexion/i }).click();
  await expect(page).toHaveURL(/\/sign-in\/two-factor/);
}

async function submitCode(page: Page, code: string) {
  await page.locator('#mfa-code').fill(code);
  await page.getByRole('button', { name: /^(continuer|continue)$/i }).click();
}

test('the password alone does not open the app; the right code does, once', async ({ page }) => {
  await password(page, ADMIN, DEMO_PASSWORD);

  // No session yet: the app sends the browser back to sign-in.
  await page.goto('/builder');
  await expect(page).toHaveURL(/\/sign-in(\?|$)/);
  await page.goto('/sign-in/two-factor');

  await submitCode(page, '000000');
  await expect(page.locator('form [role=alert]')).toContainText(/faux|wrong/i);

  const code = await freshCode(ADMIN);
  await submitCode(page, code);
  await expect(page).toHaveURL(/\/(builder|timetable)?$/);

  // Signed out, the same code cannot be used again.
  await password(page, ADMIN, DEMO_PASSWORD);
  await submitCode(page, code);
  await expect(page.locator('form [role=alert]')).toContainText(/déjà servi|already used/i);
  await page.goto('/builder');
  await expect(page).toHaveURL(/\/sign-in(\?|$)/);
});

test('a staff account without a second factor sets it up at its first sign-in', async ({
  page,
}) => {
  await prisma.user.create({
    data: {
      email: NEW_STAFF,
      name: 'Scolarité E2E',
      status: 'ACTIVE',
      passwordHash: await hashPassword(NEW_PASSWORD),
      emailVerifiedAt: new Date(),
      roles: { create: { role: 'SCOLARITE', scopeType: 'SCHOOL', status: 'GRANTED' } },
    },
  });
  await password(page, NEW_STAFF, NEW_PASSWORD);
  const secret = await enrolAtSignIn(page, NEW_STAFF);
  expect(secret).not.toBe(DEMO_TOTP_SECRET);
  await expect(page).toHaveURL(/\/(timetable|builder|admin.*)?$/);

  await page.goto('/account/two-factor');
  await expect(page.getByTestId('mfa-state')).toContainText(/activée|on since/i);

  // Next sign-in: a code from the app now, and a recovery code would work too.
  await password(page, NEW_STAFF, NEW_PASSWORD);
  await submitCode(page, await freshCode(NEW_STAFF, secret));
  await expect(page).not.toHaveURL(/\/sign-in/);
});
