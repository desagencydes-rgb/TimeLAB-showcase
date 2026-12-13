// The request workflow against the database (D2-M4-04, D3-M4-01, D3-M4-02), on a mini school of
// its own. Approvers are whoever holds the policy's roles (the demo Direction and acting admins
// in CI), so the tests ask votersOf() instead of assuming how many there are.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AuditFn, NotifyFn, Op } from '@timelab/contracts';
import { prisma, type Prisma } from '@timelab/db';
import { miniSchool } from '@/test/mini-school';
import { castVote, reopen, submitDraftCore, votersOf, withdraw } from './workflow';

const audits: string[] = [];
const notes: { userId: string; type: string }[] = [];
const audit: AuditFn = async (e) => void audits.push(e.action);
const notify: NotifyFn = async (userId, type) => void notes.push({ userId, type });
const deps = { audit, notify };

type School = Awaited<ReturnType<typeof miniSchool>>;
let school: School;

beforeAll(async () => {
  if (!process.env.DATABASE_URL) return;
  school = await miniSchool();
});
afterAll(async () => {
  if (school) await school.remove();
});

async function draft(timetableId: string, ops: Op[]) {
  return prisma.changeRequest.create({
    data: {
      type: 'TIMETABLE',
      status: 'DRAFT',
      timetableId,
      createdBy: school.author.id,
      ops: ops as unknown as Prisma.InputJsonValue,
    },
  });
}

/** Every voter approves in turn until the request is decided. */
async function approveAll(requestId: string) {
  const r = await prisma.changeRequest.findUniqueOrThrow({ where: { id: requestId } });
  const { voters } = await votersOf(r);
  expect(voters.length).toBeGreaterThan(0);
  let status: string = r.status;
  for (const id of voters) {
    const res = await castVote(requestId, id, 'APPROVE', undefined, deps);
    expect(res.ok).toBe(true);
    if (res.ok) status = res.status;
    if (status !== 'PENDING') break;
  }
  return status;
}

describe.skipIf(!process.env.DATABASE_URL)('request workflow against the database', () => {
  it('WFDB-01 a draft with an H1 error cannot be submitted (D3-M4-01)', async () => {
    const a = await school.makeClass('H1');
    // Three 1 h 45 lectures on Monday for one professor: 5 h 15 > 4 h.
    const ops: Op[] = [1, 2, 3].map((o) => ({ kind: 'add', session: a.session('MON', o) }));
    const d = await draft(a.timetable.id, ops);
    const r = await submitDraftCore(a.timetable.id, school.author.id, undefined, deps);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.violations.map((v) => v.rule)).toContain('H1');
    expect((await prisma.changeRequest.findUniqueOrThrow({ where: { id: d.id } })).status).toBe(
      'DRAFT',
    );
  });

  it('WFDB-02 submit → every approver approves → published as version 1, people notified', async () => {
    const a = await school.makeClass('LOOP');
    await draft(a.timetable.id, [{ kind: 'add', session: a.session('MON', 1) }]);
    const r = await submitDraftCore(a.timetable.id, school.author.id, 'First week', deps);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const submitted = await prisma.changeRequest.findUniqueOrThrow({ where: { id: r.requestId } });
    expect(submitted.status).toBe('PENDING');
    expect(submitted.expiresAt).not.toBeNull();
    const { voters } = await votersOf(submitted);
    expect(voters).not.toContain(school.author.id);
    for (const v of voters) expect(notes).toContainEqual({ userId: v, type: 'request.submitted' });

    expect(await approveAll(r.requestId)).toBe('APPLIED');
    const version = await prisma.timetableVersion.findFirstOrThrow({
      where: { timetableId: a.timetable.id },
      include: { sessions: true },
    });
    expect(version.number).toBe(1);
    expect(version.requestId).toBe(r.requestId);
    expect(version.sessions).toHaveLength(1);
    expect(audits).toContain('timetable.publish');
    expect(notes).toContainEqual({ userId: school.author.id, type: 'timetable.published' });

    // Decided: nobody can vote on it any more.
    const late = await castVote(r.requestId, voters[0]!, 'REJECT', 'too late', deps);
    expect(late).toEqual({ ok: false, error: 'NOT_ALLOWED_NOW' });
  });

  it('WFDB-03 two requests on the same room: the second apply fails H7 and returns for changes (D3-M4-02)', async () => {
    const a = await school.makeClass('RA');
    const b = await school.makeClass('RB');
    await draft(a.timetable.id, [{ kind: 'add', session: a.session('TUE', 1) }]);
    await draft(b.timetable.id, [{ kind: 'add', session: b.session('TUE', 1) }]);
    const ra = await submitDraftCore(a.timetable.id, school.author.id, undefined, deps);
    const rb = await submitDraftCore(b.timetable.id, school.author.id, undefined, deps);
    expect(ra.ok && rb.ok).toBe(true);
    if (!ra.ok || !rb.ok) return;
    expect(await approveAll(ra.requestId)).toBe('APPLIED');
    expect(await approveAll(rb.requestId)).toBe('CHANGES_REQUESTED');
    const back = await prisma.changeRequest.findUniqueOrThrow({ where: { id: rb.requestId } });
    const outcome = back.outcome as { reason: string; violations: { rule: string }[] };
    expect(outcome.reason).toBe('RULES');
    expect(outcome.violations.map((v) => v.rule)).toContain('H7');
    expect(await prisma.timetableVersion.count({ where: { timetableId: b.timetable.id } })).toBe(0);

    // The author takes it back as a draft, moves it, and it can go again.
    expect(await reopen(rb.requestId, school.author.id, deps)).toEqual({
      ok: true,
      status: 'DRAFT',
    });
    expect(await prisma.vote.count({ where: { requestId: rb.requestId } })).toBe(0);
  });

  it('WFDB-04 reject needs a comment; one reject under ALL rejects; only voters vote', async () => {
    const a = await school.makeClass('REJ');
    await draft(a.timetable.id, [{ kind: 'add', session: a.session('WED', 1) }]);
    const r = await submitDraftCore(a.timetable.id, school.author.id, undefined, deps);
    if (!r.ok) throw new Error('submit failed');
    const req = await prisma.changeRequest.findUniqueOrThrow({ where: { id: r.requestId } });
    const { voters, policy } = await votersOf(req);
    expect(policy?.rule).toBe('ALL'); // first publication: TIMETABLE_PUBLISH
    expect(await castVote(r.requestId, school.author.id, 'APPROVE', undefined, deps)).toEqual({
      ok: false,
      error: 'FORBIDDEN',
    });
    expect(await castVote(r.requestId, voters[0]!, 'REJECT', '  ', deps)).toEqual({
      ok: false,
      error: 'COMMENT_REQUIRED',
    });
    expect(await castVote(r.requestId, voters[0]!, 'REJECT', 'Wrong room', deps)).toEqual({
      ok: true,
      status: 'REJECTED',
    });
  });

  it('WFDB-05 only the author withdraws, and only while it is undecided', async () => {
    const a = await school.makeClass('WD');
    await draft(a.timetable.id, [{ kind: 'add', session: a.session('THU', 1) }]);
    const r = await submitDraftCore(a.timetable.id, school.author.id, undefined, deps);
    if (!r.ok) throw new Error('submit failed');
    const req = await prisma.changeRequest.findUniqueOrThrow({ where: { id: r.requestId } });
    const { voters } = await votersOf(req);
    expect(await withdraw(r.requestId, voters[0]!, deps)).toEqual({
      ok: false,
      error: 'FORBIDDEN',
    });
    expect(await withdraw(r.requestId, school.author.id, deps)).toEqual({
      ok: true,
      status: 'WITHDRAWN',
    });
    expect(await withdraw(r.requestId, school.author.id, deps)).toEqual({
      ok: false,
      error: 'NOT_ALLOWED_NOW',
    });
  });

  it('WFDB-06 a draft pointing at another class is refused on submit', async () => {
    const a = await school.makeClass('X1');
    const b = await school.makeClass('X2');
    await draft(a.timetable.id, [{ kind: 'add', session: b.session('FRI', 1) }]);
    const r = await submitDraftCore(a.timetable.id, school.author.id, undefined, deps);
    expect(r).toMatchObject({ ok: false, error: 'FOREIGN_GROUP' });
  });
});
