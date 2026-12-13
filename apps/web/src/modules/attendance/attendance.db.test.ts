// Database tests for attendance (D3-M2-06). Run against Postgres with the demo seed: the demo
// professor teaches TD1 on Monday and the demo student is in TD1. They clean up their marks
// (audit rows stay: the log is append-only).
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '@timelab/db';
import type { CurrentUser } from '@timelab/contracts';
import { saveMarks, studentSummary } from './data';

const has = !!process.env.DATABASE_URL;
// Not 2026-11-30: the demo seed already marks the student absent that day.
const MONDAY = '2026-11-23';
const sessionDate = new Date(`${MONDAY}T00:00:00Z`);
let prof: CurrentUser;
let other: CurrentUser;
let studentId: string;
let sessionId: string;
const created: string[] = [];

const asUser = (u: { id: string; name: string; email: string }): CurrentUser => ({
  id: u.id,
  name: u.name,
  email: u.email,
  locale: 'fr',
  status: 'ACTIVE',
  roles: [{ role: 'PROFESSOR', scopeType: 'SCHOOL', scopeId: null }],
});

describe.skipIf(!has)('attendance in the database (D3-M2-06)', { timeout: 60_000 }, () => {
  beforeAll(async () => {
    const p = await prisma.user.findUniqueOrThrow({ where: { email: 'professor@demo.test' } });
    prof = asUser(p);
    studentId = (await prisma.user.findUniqueOrThrow({ where: { email: 'student@demo.test' } })).id;
    const s = await prisma.sessionTemplate.findFirstOrThrow({
      where: { professor: { userId: p.id }, day: 'MON', type: 'TD' },
      orderBy: { version: { number: 'desc' } },
    });
    sessionId = s.id;
    const o = await prisma.user.create({
      data: {
        name: 'Other prof',
        email: `att-${randomUUID().slice(0, 6)}@db-test.example`,
        status: 'ACTIVE',
      },
    });
    created.push(o.id);
    other = asUser(o);
  });

  afterAll(async () => {
    await prisma.attendance.deleteMany({ where: { sessionDate, sessionTemplateId: sessionId } });
    await prisma.notification.deleteMany({ where: { userId: { in: created } } });
    await prisma.user.deleteMany({ where: { id: { in: created } } });
  });

  it('ATTDB-01 the professor marks their student absent; the counter adds one session', async () => {
    const before = (await studentSummary(studentId)).hours;
    const r = await saveMarks(
      prof,
      sessionId,
      MONDAY,
      [{ studentId, status: 'A', minutesLate: 0 }],
      '2026-11-24',
    );
    expect(r).toEqual({ ok: true, saved: 1 });
    expect((await studentSummary(studentId)).hours).toBeCloseTo(before + 1.75, 2);

    // Changed to late by 10 min within the window: no longer counted.
    await saveMarks(
      prof,
      sessionId,
      MONDAY,
      [{ studentId, status: 'L', minutesLate: 10 }],
      '2026-11-25',
    );
    expect((await studentSummary(studentId)).hours).toBeCloseTo(before, 2);
    expect(
      await prisma.auditLog.count({
        where: { action: 'attendance.mark', entityId: sessionId, actorId: prof.id },
      }),
    ).toBeGreaterThanOrEqual(2);
  });

  it('ATTDB-02 refused: another professor, a student outside the group, a closed day, the wrong weekday', async () => {
    const mark = [{ studentId, status: 'A' as const, minutesLate: 0 }];
    expect(await saveMarks(other, sessionId, MONDAY, mark, '2026-11-24')).toEqual({
      ok: false,
      error: 'NOT_FOUND',
    });
    expect(
      await saveMarks(
        prof,
        sessionId,
        MONDAY,
        [{ studentId: other.id, status: 'A', minutesLate: 0 }],
        '2026-11-24',
      ),
    ).toEqual({ ok: false, error: 'INVALID' });
    expect(await saveMarks(prof, sessionId, MONDAY, mark, '2026-11-26')).toEqual({
      ok: false,
      error: 'CLOSED',
    });
    expect(await saveMarks(prof, sessionId, '2026-11-24', mark, '2026-11-24')).toEqual({
      ok: false,
      error: 'NOT_FOUND',
    });
    expect(await saveMarks(prof, sessionId, '2026-11-30', mark, '2026-11-24')).toEqual({
      ok: false,
      error: 'CLOSED',
    });
  });
});
