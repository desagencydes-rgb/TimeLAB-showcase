// School structure screens (D1-M3-03, "done when"), end to end in a production build:
// a coordinator sees only their filière, creates a class with its whole-class and TD groups,
// and cannot delete the class while it still has groups. A read-only admin sees every
// filière and no edit button. Uses the demo seed (pnpm db:seed --demo).
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { prisma } from '../packages/db/src/index';
import { passCode } from './two-factor-helpers';

const run = randomUUID().slice(0, 6).toUpperCase();
const classCode = `E2E-${run}`;
const PASSWORD = process.env.DEMO_PASSWORD ?? '';

test.describe.configure({ mode: 'serial' });

test.afterAll(async () => {
  const cls = await prisma.class.findFirst({ where: { code: classCode } });
  if (cls) {
    const groups = await prisma.group.findMany({ where: { classId: cls.id } });
    await prisma.auditLog.deleteMany({
      where: { entityId: { in: [cls.id, ...groups.map((g) => g.id)] } },
    });
    for (const kind of ['TP', 'TD', 'CLASS'] as const)
      await prisma.group.deleteMany({ where: { classId: cls.id, kind } });
    await prisma.class.delete({ where: { id: cls.id } });
  }
  await prisma.$disconnect();
});

async function signIn(page: Page, email: string) {
  await page.context().clearCookies();
  await page.goto('/sign-in');
  await page.locator('#sign-in-email').fill(email);
  await page.locator('#sign-in-password').fill(PASSWORD);
  await page.getByRole('button', { name: /sign in|se connecter|connexion/i }).click();
  // Demo staff have two-factor sign-in on (D2-M1-01); the read-only admin does not need it.
  if (email !== 'viewer@demo.test') await passCode(page, email);
  await expect(page).toHaveURL(/\/(timetable|builder)?$/);
}

async function saveDialog(page: Page, fields: Record<string, string>) {
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  for (const [id, value] of Object.entries(fields)) await dialog.locator(`#${id}`).fill(value);
  await dialog.getByRole('button', { name: /^(créer|create|enregistrer|save)$/i }).click();
  await expect(dialog).toBeHidden();
}

test('a coordinator builds a class with its groups, inside their filière only', async ({
  page,
}) => {
  test.skip(!PASSWORD, 'DEMO_PASSWORD is not set');
  await signIn(page, 'coordinator@demo.test');
  await page.goto('/structure');

  const main = page.locator('main');
  await expect(main.getByRole('heading', { name: /SDBDIA|science des données/i })).toBeVisible();
  await expect(main.getByText('DEIS', { exact: false })).toHaveCount(0);

  // New class in the SDBDIA year.
  await main
    .getByRole('button', { name: /ajouter une classe|add a class/i })
    .first()
    .click();
  await saveDialog(page, { 'sf-code': classCode, 'sf-name': `Classe ${run}` });
  const tile = main.locator('div.rounded-tile', { hasText: classCode });
  await expect(tile).toBeVisible();

  // First group: the whole class (the default when the class has none).
  await tile.getByRole('button', { name: /ajouter un groupe|add a group/i }).click();
  await expect(page.getByRole('dialog').locator('#sf-kind')).toHaveValue('CLASS');
  await saveDialog(page, { 'sf-code': 'ALL', 'sf-size': '30' });
  await expect(tile.getByText('ALL', { exact: true })).toBeVisible();

  // Second group: a TD group, under the whole class by default.
  await tile.getByRole('button', { name: /ajouter un groupe|add a group/i }).click();
  await expect(page.getByRole('dialog').locator('#sf-kind')).toHaveValue('TD');
  await saveDialog(page, { 'sf-code': 'TD1', 'sf-size': '15' });
  await expect(tile.getByText('TD1', { exact: true })).toBeVisible();

  // The class still has groups: deleting it is refused with an explanation.
  await tile
    .getByRole('button', { name: new RegExp(`(supprimer|delete) ${classCode}`, 'i') })
    .click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /^(supprimer|delete)$/i }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  expect(await prisma.class.count({ where: { code: classCode } })).toBe(1);
});

test('a read-only admin sees every filière and no edit button', async ({ page }) => {
  test.skip(!PASSWORD, 'DEMO_PASSWORD is not set');
  await signIn(page, 'viewer@demo.test');
  await page.goto('/structure');
  const main = page.locator('main');
  await expect(main.getByRole('heading', { name: /SDBDIA|science des données/i })).toBeVisible();
  await expect(main.getByRole('heading', { name: /DEIS/i })).toBeVisible();
  await expect(
    main.getByRole('button', { name: /^(modifier|edit|supprimer|delete) /i }),
  ).toHaveCount(0);
  await expect(main.getByRole('button', { name: /ajouter|add|nouvelle|new/i })).toHaveCount(0);
});
