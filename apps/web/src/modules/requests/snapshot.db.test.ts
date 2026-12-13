// The demo seed's timetables pass every rule (D1-M4-01): its published SDBDIA CI1 version, the
// same version with the seed's draft ops applied, and DEIS CI1. If the seed or the engine changes
// so that the demo breaks a rule, submit (D3-M4-01) would refuse every demo request: this catches
// it first. Needs `pnpm db:seed --demo` (CI runs it before the tests); skipped without demo data.
import { describe, expect, it } from 'vitest';
import { Op } from '@timelab/contracts';
import { prisma } from '@timelab/db';
import { check } from '@timelab/rules';
import { loadSnapshot } from './snapshot';
import { loadOpsContext } from './ops-context';
import { validateOps } from './validate-ops';

async function demo(classCode: string) {
  const timetable = await prisma.timetable.findFirst({
    where: { class: { code: classCode }, semester: { code: 'AUT-2026' } },
    include: { requests: { where: { status: { in: ['DRAFT', 'PENDING'] } } } },
  });
  return (
    timetable && { timetable, ops: timetable.requests.flatMap((r) => Op.array().parse(r.ops)) }
  );
}

describe.skipIf(!process.env.DATABASE_URL)('demo seed against the rules engine', () => {
  it('SEED-01 SDBDIA CI1: the published version, then with its draft ops', async (ctx) => {
    const d = await demo('SDBDIA-CI1');
    if (!d) return ctx.skip();
    const { classId, semesterId } = d.timetable;
    const published = await loadSnapshot(classId, semesterId);
    expect(published.sessions.length).toBeGreaterThan(5);
    expect(check(published)).toEqual([]);
    expect(d.ops.length).toBeGreaterThan(0);
    expect(check(await loadSnapshot(classId, semesterId, d.ops))).toEqual([]);
  });

  it('SEED-02 DEIS CI1: the published version, then with its pending ops', async (ctx) => {
    const d = await demo('DEIS-CI1');
    if (!d) return ctx.skip();
    const { classId, semesterId } = d.timetable;
    expect(check(await loadSnapshot(classId, semesterId))).toEqual([]);
    expect(check(await loadSnapshot(classId, semesterId, d.ops))).toEqual([]);
  });

  it('SNAP-01 school-wide: SDBDIA sees the DEIS sessions sharing its professors or rooms, fast', async (ctx) => {
    const sd = await demo('SDBDIA-CI1');
    const de = await demo('DEIS-CI1');
    if (!sd || !de) return ctx.skip();
    // Best of three warm runs, so other test files running in parallel don't make it flaky.
    const timings: number[] = [];
    let snap = await loadSnapshot(sd.timetable.classId, sd.timetable.semesterId);
    for (let i = 0; i < 3; i++) {
      const t0 = performance.now();
      snap = await loadSnapshot(sd.timetable.classId, sd.timetable.semesterId);
      timings.push(performance.now() - t0);
    }
    // 200 ms is the target (D2-M4-03), checked in CI on a real Postgres. A laptop on `prisma dev`
    // has one connection (connection_limit=1) shared with every test file running in parallel.
    const limit = process.env.DATABASE_URL?.includes('connection_limit=1') ? 1000 : 200;
    expect(Math.min(...timings)).toBeLessThan(limit);
    expect(snap.otherSessions.length).toBeGreaterThan(0);
    const ownProfs = new Set(snap.professors.map((p) => p.id));
    const roomIds = new Set(snap.rooms.map((r) => r.id));
    for (const o of snap.otherSessions) {
      expect(ownProfs.has(o.professorId) || (o.roomId !== null && roomIds.has(o.roomId))).toBe(
        true,
      );
      expect(snap.sessions.some((s) => s.id === o.id)).toBe(false);
    }
  });

  it("SNAP-02 a DEIS move onto an SDBDIA professor's slot is caught by H2 school-wide", async (ctx) => {
    const sd = await demo('SDBDIA-CI1');
    const de = await demo('DEIS-CI1');
    if (!sd || !de) return ctx.skip();
    const deSnap = await loadSnapshot(de.timetable.classId, de.timetable.semesterId);
    // A DEIS session whose professor also teaches in SDBDIA, moved onto that SDBDIA session's slot.
    const shared = deSnap.sessions.find((s) =>
      deSnap.otherSessions.some((o) => o.professorId === s.professorId),
    );
    if (!shared) return ctx.skip();
    const target = deSnap.otherSessions.find((o) => o.professorId === shared.professorId)!;
    // In a different room: the same professor in the same room would be a joint session (no clash).
    const otherRoom = deSnap.rooms.find((r) => r.id !== target.roomId)!;
    const moved = await loadSnapshot(de.timetable.classId, de.timetable.semesterId, [
      { kind: 'move', sessionId: shared.id, day: target.day, slotId: target.slotId },
      { kind: 'change', sessionId: shared.id, roomId: otherRoom.id },
    ]);
    expect(check(moved).map((v) => v.rule)).toContain('H2');
  });

  it('SEED-03 the demo drafts and pending requests pass the server-side op validation', async (ctx) => {
    for (const code of ['SDBDIA-CI1', 'DEIS-CI1']) {
      const d = await demo(code);
      if (!d) return ctx.skip();
      expect(validateOps(d.ops, await loadOpsContext(d.timetable.id)), code).toBeNull();
    }
  });
});

describe.skipIf(!process.env.DATABASE_URL)('semester halves', () => {
  it('SEM-01 an autumn semester leaves out the class spring modules, a spring one keeps only them', async (ctx) => {
    const d = await demo('SDBDIA-CI1');
    if (!d) return ctx.skip();
    const { classId, semesterId } = d.timetable;
    const code = `SPRTEST${Date.now().toString(36).toUpperCase()}`;
    const spring = await prisma.module.create({
      data: { classId, code, name: 'Spring-only module', semesterIndex: 2 },
    });
    const springSemester = await prisma.semester.create({
      data: {
        code,
        name: 'Spring test',
        half: 'SPRING',
        start: new Date('2027-02-01'),
        end: new Date('2027-06-15'),
        weeks: 14,
      },
    });
    try {
      const autumn = await loadSnapshot(classId, semesterId);
      expect(autumn.modules.length).toBeGreaterThan(0);
      expect(autumn.modules.map((m) => m.id)).not.toContain(spring.id);
      const springSnap = await loadSnapshot(classId, springSemester.id);
      expect(springSnap.modules.map((m) => m.id)).toEqual([spring.id]);
    } finally {
      await prisma.semester.delete({ where: { id: springSemester.id } });
      await prisma.module.delete({ where: { id: spring.id } });
    }
  });
});
