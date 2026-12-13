// Attendance (D3-M2-06), end to end in a production build, on a phone-sized screen: the demo
// professor marks the demo student absent, and the student's counter goes up by one session.
// Any weekday works: the test uses a published session of the professor for the demo student
// inside the 48 h window, or adds one for the run and removes it afterwards.
import { expect, test, type Page } from '@playwright/test';
import { prisma } from '../packages/db/src/index';

const PASSWORD = process.env.DEMO_PASSWORD ?? '';
const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] as const;
const schoolDay = (offset: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca' }).format(
    new Date(Date.now() - offset * 86_400_000),
  );
const dayOf = (date: string) => DAYS[new Date(`${date}T12:00:00Z`).getUTCDay()]!;

let sessionId = '';
let date = '';
let temporary = false;
let studentId = '';

test.use({ viewport: { width: 375, height: 812 } });

test.beforeAll(async () => {
  const prof = await prisma.professor.findFirstOrThrow({
    where: { user: { email: 'professor@demo.test' } },
  });
  const student = await prisma.user.findUniqueOrThrow({
    where: { email: 'student@demo.test' },
    include: { studentGroups: { include: { group: true } } },
  });
  studentId = student.id;
  const classId = student.studentGroups[0]!.group.classId;
  const classGroup = await prisma.group.findFirstOrThrow({ where: { classId, kind: 'CLASS' } });
  const version = await prisma.timetableVersion.findFirstOrThrow({
    where: { timetable: { classId, semester: { active: true } } },
    orderBy: { number: 'desc' },
  });
  const theirs = student.studentGroups.map((g) => g.groupId);
  for (const offset of [0, 1]) {
    const d = schoolDay(offset);
    const existing = await prisma.sessionTemplate.findFirst({
      where: {
        versionId: version.id,
        professorId: prof.id,
        day: dayOf(d),
        groupId: { in: theirs },
      },
    });
    if (existing) {
      sessionId = existing.id;
      date = d;
      return;
    }
  }
  // None today or yesterday: a temporary session in a slot of today (or yesterday on Sunday).
  for (const offset of [0, 1, 2]) {
    const d = schoolDay(offset);
    const slot = await prisma.timeSlot.findFirst({
      where: { day: dayOf(d), mode: { isActive: true } },
      orderBy: { order: 'desc' },
    });
    if (!slot) continue;
    const element = await prisma.element.findFirstOrThrow({ where: { module: { classId } } });
    const s = await prisma.sessionTemplate.create({
      data: {
        versionId: version.id,
        elementId: element.id,
        type: 'CM',
        groupId: classGroup.id,
        professorId: prof.id,
        day: dayOf(d),
        slotId: slot.id,
      },
    });
    sessionId = s.id;
    date = d;
    temporary = true;
    return;
  }
  throw new Error('No active slot in the last three days');
});

test.afterAll(async () => {
  if (sessionId) {
    await prisma.attendance.deleteMany({
      where: { sessionTemplateId: sessionId, sessionDate: new Date(`${date}T00:00:00Z`) },
    });
    if (temporary) await prisma.sessionTemplate.delete({ where: { id: sessionId } });
  }
  await prisma.$disconnect();
});

async function signIn(page: Page, email: string) {
  await page.context().clearCookies();
  await page.goto('/sign-in');
  await page.locator('#sign-in-email').fill(email);
  await page.locator('#sign-in-password').fill(PASSWORD);
  await page.getByRole('button', { name: /sign in|se connecter|connexion/i }).click();
  await expect(page).toHaveURL(/\/(timetable)?$/);
}

async function studentHours(page: Page) {
  await signIn(page, 'student@demo.test');
  await page.goto('/attendance');
  const text = await page.getByTestId('absence-hours').textContent();
  return Number((text ?? '').replace(',', '.').replace(/[^\d.]/g, ''));
}

test('a professor marks a student absent on a phone and the student counter goes up', async ({
  page,
}) => {
  const before = await studentHours(page);

  await signIn(page, 'professor@demo.test');
  await page.goto(`/attendance?date=${date}`);
  await page.getByTestId('prof-sessions').locator(`a[href*="session=${sessionId}"]`).click();
  const form = page.getByTestId('mark-form');
  await expect(form).toBeVisible();
  await form.locator(`input[name="mark:${studentId}"][value=A]`).check({ force: true });
  await form.getByRole('button', { name: /save attendance|enregistrer l'appel/i }).click();
  await expect(form.getByRole('status')).toContainText(/saved|enregistr/i);
  // The marks stay as chosen after saving.
  await expect(form.locator(`input[name="mark:${studentId}"][value=A]`)).toBeChecked();

  // Another professor's session id in the address is refused.
  await page.goto(`/attendance?date=${date}&session=not-a-session`);
  await expect(page.locator('main [role=alert]')).toBeVisible();

  const after = await studentHours(page);
  expect(after).toBeCloseTo(before + 1.75, 2);
});
