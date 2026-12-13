// The v1.0 acceptance path, end to end in a production build (D4-M4-03):
// an administrator fills the structure through the screens → a coordinator signs up, asks for
// their filière and is approved → builds the week and submits it → every approver approves →
// version 1 is published and shows on the class timetable.
// Runs on the demo seed (CI) inside a filière of its own, and removes what it created.
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { prisma } from '../packages/db/src/index';
import { generateToken, hashToken } from '../packages/security/src/tokens';
import { confirmAndSignIn } from './sign-up-helpers';
import { enrolAtSignIn } from './two-factor-helpers';

const run = randomUUID().slice(0, 5).toUpperCase();
const F = `NS${run}`;
const CLS = `${F}-CI1`;
const ROOM = `Salle ${F}`;
const PROF = `Pr. Test ${run}`;
const COORD = `coord-${run.toLowerCase()}@e2e.example`;
const PASSWORD = process.env.DEMO_PASSWORD ?? '';

test.describe.configure({ mode: 'serial' });
test.setTimeout(240_000);

/**
 * Opens a session for an existing account straight in the database, as sign-in would. Used for
 * the approvers, so this path does not depend on their password or second factor (both have
 * their own tests); the Direction account has no demo password at all.
 */
async function sessionAs(page: Page, email: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  const token = generateToken();
  await prisma.session.create({
    data: {
      sessionToken: hashToken(token),
      userId: user.id,
      expires: new Date(Date.now() + 60 * 60 * 1000),
    },
  });
  await page.context().clearCookies();
  await page.context().addCookies([
    {
      name: '__Host-tl_session',
      value: token,
      // Secure + __Host-: set for the https origin; browsers send it to http://localhost too,
      // which counts as a secure context.
      url: test.info().project.use.baseURL!.replace('http:', 'https:'),
      httpOnly: true,
      secure: true,
      sameSite: 'Lax',
    },
  ]);
}

async function directionEmail() {
  const d = await prisma.roleAssignment.findFirstOrThrow({
    where: { role: 'DIRECTION', status: 'GRANTED' },
    select: { user: { select: { email: true } } },
  });
  return d.user.email;
}

/** Fills the open dialog by control id, then presses its create/save button. */
async function saveDialog(
  page: Page,
  fields: Record<string, string>,
  selects: Record<string, string> = {},
) {
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  for (const [id, value] of Object.entries(fields)) await dialog.locator(`#${id}`).fill(value);
  for (const [id, label] of Object.entries(selects))
    await dialog.locator(`#${id}`).selectOption({ label });
  await dialog.getByRole('button', { name: /^(créer|create|enregistrer|save)$/i }).click();
  await expect(dialog).toBeHidden();
}

test.afterAll(async () => {
  const f = await prisma.filiere.findUnique({
    where: { code: F },
    include: { years: { include: { classes: true } } },
  });
  const classIds = f?.years.flatMap((y) => y.classes.map((c) => c.id)) ?? [];
  const timetables = await prisma.timetable.findMany({ where: { classId: { in: classIds } } });
  const ttIds = timetables.map((t) => t.id);
  const requests = await prisma.changeRequest.findMany({ where: { timetableId: { in: ttIds } } });
  await prisma.vote.deleteMany({ where: { requestId: { in: requests.map((r) => r.id) } } });
  await prisma.sessionTemplate.deleteMany({ where: { version: { timetableId: { in: ttIds } } } });
  await prisma.changeRequest.updateMany({
    where: { id: { in: requests.map((r) => r.id) } },
    data: { baseVersionId: null },
  });
  await prisma.timetableVersion.deleteMany({ where: { timetableId: { in: ttIds } } });
  await prisma.changeRequest.deleteMany({ where: { id: { in: requests.map((r) => r.id) } } });
  await prisma.timetable.deleteMany({ where: { id: { in: ttIds } } });
  await prisma.teachingAssignment.deleteMany({ where: { group: { classId: { in: classIds } } } });
  await prisma.element.deleteMany({ where: { module: { classId: { in: classIds } } } });
  await prisma.module.deleteMany({ where: { classId: { in: classIds } } });
  await prisma.group.deleteMany({ where: { classId: { in: classIds } } });
  await prisma.class.deleteMany({ where: { id: { in: classIds } } });
  if (f) {
    await prisma.year.deleteMany({ where: { filiereId: f.id } });
    await prisma.roleAssignment.deleteMany({ where: { scopeType: 'FILIERE', scopeId: f.id } });
    await prisma.filiere.delete({ where: { id: f.id } });
  }
  await prisma.room.deleteMany({ where: { name: ROOM } });
  await prisma.professor.deleteMany({ where: { name: PROF } });
  await prisma.user.deleteMany({ where: { email: COORD } });
  await prisma.$disconnect();
});

test('a new filière goes from empty to a published timetable', async ({ page }) => {
  test.skip(!PASSWORD, 'DEMO_PASSWORD is not set');
  const main = page.locator('main');

  await test.step('the administrator sees the setup checklist and describes the filière', async () => {
    await sessionAs(page, 'admin1@demo.test');
    await page.goto('/');
    await expect(page.getByTestId('setup-checklist')).toBeVisible();

    await page.goto('/structure');
    await main
      .getByRole('button', { name: /nouvelle filière|new filière/i })
      .first()
      .click();
    await saveDialog(page, { 'sf-code': F, 'sf-name': `Filière ${run}` });
    const card = main.locator('div.rounded-card', { hasText: `Filière ${run}` });
    await card.getByRole('button', { name: /ajouter une année|add a year/i }).click();
    await saveDialog(page, { 'sf-code': 'CI1', 'sf-name': 'Cycle 1' });
    await card.getByRole('button', { name: /ajouter une classe|add a class/i }).click();
    await saveDialog(page, { 'sf-code': CLS, 'sf-name': `Classe ${run}` });
    const tile = main.locator('div.rounded-tile', { hasText: CLS });
    await tile.getByRole('button', { name: /ajouter un groupe|add a group/i }).click();
    await saveDialog(page, { 'sf-code': 'ALL', 'sf-size': '30' });
    await expect(tile.getByText('ALL', { exact: true })).toBeVisible();
  });

  await test.step('rooms, professors and what the class is taught', async () => {
    await page.goto('/structure/rooms');
    await page
      .getByTestId('rooms')
      .getByRole('button', { name: /ajouter|add/i })
      .click();
    await saveDialog(page, { 'ef-name': ROOM, 'ef-capacity': '40' });
    await expect(main.getByText(ROOM, { exact: true })).toBeVisible();

    await page.goto('/structure/professors');
    await page
      .getByTestId('professors')
      .getByRole('button', { name: /^\+ (ajouter|add)$/i })
      .click();
    await saveDialog(page, { 'ef-name': PROF, 'ef-staffNumber': `PPR-${run}` });
    await expect(main.getByText(PROF, { exact: true })).toBeVisible();

    const cls = await prisma.class.findFirstOrThrow({ where: { code: CLS } });
    await page.goto(`/structure/teaching?class=${cls.id}`);
    await page
      .getByTestId('modules')
      .getByRole('button', { name: /ajouter|add/i })
      .click();
    await saveDialog(page, { 'ef-code': 'M1', 'ef-name': 'Mathématiques' });
    await page
      .getByTestId('elements')
      .getByRole('button', { name: /ajouter|add/i })
      .click();
    await saveDialog(page, { 'ef-code': 'AN', 'ef-name': `Analyse ${run}` });
    await page
      .getByTestId('budgets')
      .getByRole('button', { name: /ajouter|add/i })
      .click();
    await saveDialog(page, { 'ef-hours': '28' });
    await page
      .getByTestId('assignments')
      .getByRole('button', { name: /ajouter|add/i })
      .click();
    await saveDialog(page, {}, { 'ef-professorId': PROF });
    await expect(page.getByTestId('assignments').getByText(PROF)).toBeVisible();
  });

  await test.step('a coordinator signs up for the filière and is approved', async () => {
    await page.context().clearCookies();
    await page.goto('/sign-up');
    await page.locator('#sign-up-name').fill(`Coordinator ${run}`);
    await page.locator('#sign-up-email').fill(COORD);
    await page.locator('#sign-up-password').fill(PASSWORD);
    await page.locator('#sign-up-password-confirm').fill(PASSWORD);
    await page.locator('form button[type=submit]').click();
    await confirmAndSignIn(page, COORD, PASSWORD);
    await page.goto('/sign-up/role');
    await page.locator('input[name=role][value=COORDINATOR]').check({ force: true });
    const f = await prisma.filiere.findUniqueOrThrow({ where: { code: F } });
    await page.locator('#scope-filiere').selectOption(f.id);
    await page.locator('#id-number').fill(`PPR-C${run}`);
    await page.locator('form button[type=submit]').click();
    await expect(page).toHaveURL(/\/pending/);

    // Only the Direction grants the coordinator role (accounts/policy.ts, DECIDERS).
    await sessionAs(page, await directionEmail());
    await page.goto('/admin/accounts');
    const form = page
      .getByText(COORD, { exact: true })
      .locator('xpath=ancestor::*[.//form][1]')
      .locator('form');
    await form.locator('input[name=identityChecked]').check();
    await form.locator('button[value=APPROVE]').click();
    await expect(page).toHaveURL(/result=OK/);
  });

  let requestId = '';
  await test.step('the coordinator places a session and submits the week', async () => {
    await page.context().clearCookies();
    await page.goto('/sign-in');
    await page.locator('#sign-in-email').fill(COORD);
    await page.locator('#sign-in-password').fill(PASSWORD);
    await page.getByRole('button', { name: /sign in|se connecter|connexion/i }).click();
    // A coordinator must use two-factor sign-in: the first sign-in sets it up.
    await enrolAtSignIn(page, COORD);
    await expect(page).toHaveURL(/\/builder/);

    const cls = await prisma.class.findFirstOrThrow({ where: { code: CLS } });
    await page.goto(`/builder?class=${cls.id}`);
    await main
      .getByRole('button', { name: /(ajouter un cours|add a class).*08:30/i })
      .first()
      .click();
    const dialog = page.getByRole('dialog');
    await dialog.locator('#sd-room').selectOption({ label: `${ROOM} · 40` });
    await dialog.getByRole('button', { name: /^(placer|place)$/i }).click();
    await expect(page.getByTestId('session-tile')).toHaveCount(1);
    await expect(page.getByTestId('draft-status')).toContainText(/enregistré|saved/i);

    await main
      .getByRole('button', { name: /soumettre pour validation|submit for approval/i })
      .click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /^(soumettre|submit)$/i })
      .click();
    await expect
      .poll(async () => {
        const r = await prisma.changeRequest.findFirst({
          where: { timetable: { classId: cls.id }, status: 'PENDING' },
        });
        requestId = r?.id ?? '';
        return requestId;
      })
      .not.toBe('');
  });

  await test.step('every approver approves, and version 1 is published', async () => {
    for (const email of ['admin1@demo.test', 'admin2@demo.test', await directionEmail()]) {
      await sessionAs(page, email);
      await page.goto(`/requests/${requestId}`);
      await main.getByRole('button', { name: /^(approuver|approve)$/i }).click();
      await expect(main.getByRole('button', { name: /^(approuver|approve)$/i })).toHaveCount(0);
    }
    await page.reload();
    await expect(page.getByTestId('request-status')).toContainText(/publiée|published/i);

    const cls = await prisma.class.findFirstOrThrow({ where: { code: CLS } });
    await page.goto(`/timetable?class=${cls.id}`);
    await expect(main.getByText(`Analyse ${run}`).first()).toBeVisible();
  });
});
