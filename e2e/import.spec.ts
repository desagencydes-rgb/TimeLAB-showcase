// CSV import (D2-M2-03), end to end in a production build: a coordinator downloads a template,
// a file with one bad row is refused with a report and changes nothing, the fixed file imports.
// Uses the demo seed (pnpm db:seed --demo).
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { prisma } from '../packages/db/src/index';
import { passCode } from './two-factor-helpers';

const run = randomUUID().slice(0, 6).toUpperCase();
const group = `TDE${run}`;

test.afterAll(async () => {
  await prisma.group.deleteMany({ where: { code: group } });
  await prisma.$disconnect();
});

test('a coordinator checks a groups file, sees the bad row, then imports the fixed file', async ({
  page,
}) => {
  const email = 'coordinator@demo.test';
  await page.goto('/sign-in');
  await page.locator('#sign-in-email').fill(email);
  await page.locator('#sign-in-password').fill(process.env.DEMO_PASSWORD ?? '');
  await page.getByRole('button', { name: /sign in|se connecter|connexion/i }).click();
  await passCode(page, email);
  await expect(page).toHaveURL(/\/(timetable|builder)?$/);

  await page.goto('/import');
  const template = await page.request.get('/templates/en/groups.csv');
  expect(template.ok()).toBe(true);
  expect(await template.text()).toContain('class_code,group_code');

  await page.locator('input[name=template][value=groups]').check();
  const upload = (rows: string) =>
    page.locator('#import-file').setInputFiles({
      name: 'groups.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(`class_code,group_code,kind,parent_group_code,size\n${rows}`),
    });

  // One row outside the coordinator's filière: nothing is imported.
  await upload(`SDBDIA-CI1,${group},TD,CI1,20\nDEIS-CI1,${group},TD,CI1,20\n`);
  await page.getByRole('button', { name: /check the file|vérifier le fichier/i }).click();
  const report = page.getByTestId('import-report');
  await expect(report).toContainText(/OUT_OF_SCOPE|outside|hors/i);
  await expect(report.getByRole('cell', { name: '3', exact: true })).toBeVisible();
  expect(await prisma.group.count({ where: { code: group } })).toBe(0);

  await upload(`SDBDIA-CI1,${group},TD,CI1,20\n`);
  await page.getByRole('button', { name: /check the file|vérifier le fichier/i }).click();
  await page.getByRole('button', { name: /^(import|importer)$/i }).click();
  await expect(report.getByRole('status')).toBeVisible();
  expect(await prisma.group.count({ where: { code: group } })).toBe(1);
});
