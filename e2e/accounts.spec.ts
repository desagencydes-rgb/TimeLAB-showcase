// The account chain of v1.0 (D1-M2-01…04 "done when"), end to end in a production build:
// invitation link → set password → sign in → a newcomer signs up and asks for a role →
// a reviewer approves → the newcomer signs in and reaches the app.
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { prisma } from '../packages/db/src/index';
import { generateToken, hashToken } from '../packages/security/src/index';
import { confirmAndSignIn } from './sign-up-helpers';
import { passCode } from './two-factor-helpers';

const run = randomUUID().slice(0, 8);
const invited = `invited-${run}@e2e.example`;
const newcomer = `newcomer-${run}@e2e.example`;
const PASSWORD = 'violet kites over the harbour';
const NEW_PASSWORD = 'amber lanterns along the quay';

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  // Earlier local runs may have used up this machine's sign-up allowance.
  await prisma.rateLimit.deleteMany({ where: { key: { startsWith: 'signup:' } } });
});

test.afterAll(async () => {
  const ids = (await prisma.user.findMany({ where: { email: { in: [invited, newcomer] } } })).map(
    (u) => u.id,
  );
  await prisma.auditLog.deleteMany({
    where: { OR: [{ actorId: { in: ids } }, { entityId: { in: ids } }] },
  });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  await prisma.$disconnect();
});

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/sign-in');
  await page.locator('#sign-in-email').fill(email);
  await page.locator('#sign-in-password').fill(password);
  await page.getByRole('button', { name: /sign in|se connecter|connexion/i }).click();
}

async function signOut(page: Page) {
  await page.context().clearCookies();
}

test('an invitation link sets the password once, then the account signs in', async ({ page }) => {
  const user = await prisma.user.create({
    data: { email: invited, name: 'Invited Person', status: 'ACTIVE' },
  });
  const token = generateToken();
  await prisma.emailToken.create({
    data: {
      userId: user.id,
      purpose: 'INVITE',
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + 3_600_000),
    },
  });

  await page.goto(`/set-password?token=${token}`);
  await page.locator('#new-password').fill(PASSWORD);
  await page.locator('#new-password-confirm').fill(PASSWORD);
  await page.locator('form button[type=submit]').click();
  await expect(page).toHaveURL(/\/sign-in\?password=set/);

  // The link is used up.
  await page.goto(`/set-password?token=${token}`);
  await expect(page.locator('main [role=alert]')).toBeVisible();
  await expect(page.locator('#new-password')).toHaveCount(0);

  await signIn(page, invited, PASSWORD);
  await expect(page).toHaveURL(/\/(timetable|builder)?$/);
});

test('a wrong password and an unknown email get the same answer', async ({ page }) => {
  await signIn(page, invited, 'not the right password at all');
  const wrong = await page.locator('main [role=alert]').textContent();
  await signIn(page, `nobody-${run}@e2e.example`, 'not the right password at all');
  expect(await page.locator('main [role=alert]').textContent()).toBe(wrong);
});

test('a forgotten password: same answer for any email, the reset ends old sessions', async ({
  page,
  browser,
}) => {
  await prisma.rateLimit.deleteMany({ where: { key: { startsWith: 'reset:' } } });
  // A session open elsewhere before the reset.
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await signIn(otherPage, invited, PASSWORD);
  await expect(otherPage).toHaveURL(/\/(timetable|builder)?$/);

  for (const email of [invited, `nobody-${run}@e2e.example`]) {
    await page.goto('/forgot-password');
    await page.locator('#forgot-email').fill(email);
    await page.locator('form button[type=submit]').click();
    await expect(page.getByTestId('reset-sent')).toBeVisible();
  }
  const user = await prisma.user.findUniqueOrThrow({ where: { email: invited } });
  await expect
    .poll(() =>
      prisma.emailToken.count({ where: { userId: user.id, purpose: 'RESET', usedAt: null } }),
    )
    .toBe(1);

  // The emailed token is only stored hashed: the test issues its own to follow the link.
  const token = generateToken();
  await prisma.emailToken.create({
    data: {
      userId: user.id,
      purpose: 'RESET',
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + 3_600_000),
    },
  });
  await page.goto(`/set-password?token=${token}`);
  await page.locator('#new-password').fill(NEW_PASSWORD);
  await page.locator('#new-password-confirm').fill(NEW_PASSWORD);
  await page.locator('form button[type=submit]').click();
  await expect(page).toHaveURL(/\/sign-in\?password=set/);

  await otherPage.goto('/');
  await expect(otherPage).toHaveURL(/\/sign-in/);
  await other.close();

  await signIn(page, invited, NEW_PASSWORD);
  await expect(page).toHaveURL(/\/(timetable|builder)?$/);
  await signOut(page);
});

test('a newcomer signs up, asks for a role, is approved and reaches the app', async ({ page }) => {
  await page.goto('/sign-up');
  await page.locator('#sign-up-name').fill('New Comer');
  await page.locator('#sign-up-email').fill(newcomer);
  await page.locator('#sign-up-password').fill(PASSWORD);
  await page.locator('#sign-up-password-confirm').fill(PASSWORD);
  await page.locator('form button[type=submit]').click();
  // Wait for the answer: leaving the page earlier can abort the sign-up itself.
  await expect(page).toHaveURL(/\/sign-up\/check-email/);

  // Unconfirmed: no role request yet.
  await page.goto('/sign-in');
  await page.locator('#sign-in-email').fill(newcomer);
  await page.locator('#sign-in-password').fill(PASSWORD);
  await page.getByRole('button', { name: /sign in|se connecter|connexion/i }).click();
  await expect(page).toHaveURL(/\/pending/);
  await expect(page.getByTestId('confirm-first')).toBeVisible();
  await page.goto('/sign-up/role');
  await expect(page).toHaveURL(/\/pending/);
  await signOut(page);

  await page.goto('/sign-up');
  await page.locator('#sign-up-name').fill('New Comer');
  await page.locator('#sign-up-email').fill(newcomer);
  await page.locator('#sign-up-password').fill(PASSWORD);
  await page.locator('#sign-up-password-confirm').fill(PASSWORD);
  await page.locator('form button[type=submit]').click();
  // A taken email gets the same answer as a new one.
  await confirmAndSignIn(page, newcomer, PASSWORD);

  // A pending account cannot reach the app yet.
  await page.goto('/');
  await expect(page).toHaveURL(/\/pending/);

  await page.goto('/sign-up/role');
  await page.locator('input[name=role][value=PROFESSOR]').check({ force: true });
  await page.locator('#id-number').fill(`PPR-${run}`);
  await page.locator('form button[type=submit]').click();
  await expect(page).toHaveURL(/\/pending/);

  // Scolarité may approve professors.
  await signOut(page);
  await signIn(page, 'scolarite@demo.test', process.env.DEMO_PASSWORD ?? '');
  await passCode(page, 'scolarite@demo.test');
  await expect(page).toHaveURL(/\/(timetable|builder)?$/);
  await page.goto('/admin/accounts');
  // The request's card: the nearest block around the newcomer's email that holds a form.
  const form = page
    .getByText(newcomer, { exact: true })
    .locator('xpath=ancestor::*[.//form][1]')
    .locator('form');
  await form.locator('input[name=identityChecked]').check();
  await form.locator('button[value=APPROVE]').click();
  await expect(page).toHaveURL(/result=OK/);

  await signOut(page);
  await signIn(page, newcomer, PASSWORD);
  await expect(page).toHaveURL(/\/(timetable|builder)?$/);
});

test('a student is refused the review queue with a 403', async ({ page }) => {
  await signIn(page, 'student@demo.test', process.env.DEMO_PASSWORD ?? '');
  await expect(page).toHaveURL(/\/(timetable|builder)?$/);
  const res = await page.goto('/admin/accounts');
  expect(res?.status()).toBe(403);
});
