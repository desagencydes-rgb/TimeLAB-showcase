// Change-request workflow against the database (D2-M4-04, D3-M4-01, D3-M4-02). Owner: M4.
// Every status change goes through canTransition() and a conditional update on the current
// status, so two people acting at once can never both move the same request.
// No Next.js here: actions.ts checks the signed-in user, these functions check what they may do.
import 'server-only';
import { createHash } from 'node:crypto';
import { Prisma, prisma } from '@timelab/db';
import {
  Op,
  type AuditFn,
  type NotifyFn,
  type RequestStatus,
  type Session,
  type Violation,
  type VoteDecision,
} from '@timelab/contracts';
import { check } from '@timelab/rules';
import { scopeCovers, type ScopeRef } from '@/modules/accounts/rbac-core';
import { getSetting } from '../settings';
import { loadOpsContext } from './ops-context';
import { latestVersion, loadSnapshot } from './snapshot';
import { validateOps } from './validate-ops';
import {
  canTransition,
  isOpen,
  tally,
  voteNeedsComment,
  votersFor,
  type WorkflowEvent,
} from './workflow-core';

export type WorkflowDeps = { audit: AuditFn; notify: NotifyFn };

export type WorkflowError =
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'NOT_ALLOWED_NOW'
  | 'ALREADY_VOTED'
  | 'COMMENT_REQUIRED'
  | 'NO_DRAFT'
  | 'DRAFT_EXISTS'
  | 'CONFLICT';

export type WorkflowResult =
  { ok: true; status: RequestStatus } | { ok: false; error: WorkflowError };

const Ops = Op.array();

/** Moves a request only if it is still in `from`. Returns false if someone moved it first. */
async function move(
  tx: Prisma.TransactionClient,
  id: string,
  from: RequestStatus,
  event: WorkflowEvent,
  to: RequestStatus,
  data: Prisma.ChangeRequestUncheckedUpdateManyInput = {},
) {
  if (!canTransition(from, event, to)) throw new Error(`Illegal transition ${from} ${event} ${to}`);
  const r = await tx.changeRequest.updateMany({
    where: { id, status: from },
    data: { ...data, status: to },
  });
  return r.count === 1;
}

/** Where a class sits in the school, for scope checks. */
async function classAncestors(classId: string): Promise<ScopeRef[]> {
  const c = await prisma.class.findUniqueOrThrow({
    where: { id: classId },
    select: { id: true, yearId: true, year: { select: { filiereId: true } } },
  });
  return [
    { scopeType: 'CLASS', scopeId: c.id },
    { scopeType: 'YEAR', scopeId: c.yearId },
    { scopeType: 'FILIERE', scopeId: c.year.filiereId },
    { scopeType: 'SCHOOL', scopeId: null },
  ];
}

/** The policy for a timetable request: the first publication, or a change to a published one. */
export async function policyFor(timetableId: string) {
  const hasVersion = await prisma.timetableVersion.count({ where: { timetableId } });
  const changeType = hasVersion ? 'TIMETABLE_CHANGE' : 'TIMETABLE_PUBLISH';
  const policy = await prisma.approvalPolicy.findUnique({ where: { changeType } });
  return (
    policy ?? {
      changeType,
      rule: 'ALL' as const,
      n: null,
      roles: ['DIRECTION', 'ADMIN_ACTING'] as const,
    }
  );
}

/** Active users holding one of the policy's roles over this class. Read-only admins never vote. */
export async function eligibleApprovers(timetableId: string): Promise<string[]> {
  const t = await prisma.timetable.findUniqueOrThrow({ where: { id: timetableId } });
  const [policy, ancestors] = await Promise.all([
    policyFor(timetableId),
    classAncestors(t.classId),
  ]);
  const roles = policy.roles.filter((r) => r !== 'ADMIN_VIEWER');
  const grants = await prisma.roleAssignment.findMany({
    where: { status: 'GRANTED', role: { in: [...roles] }, user: { status: 'ACTIVE' } },
    select: { userId: true, scopeType: true, scopeId: true },
  });
  const target = ancestors[0]!;
  return [
    ...new Set(grants.filter((g) => scopeCovers(g, target, ancestors)).map((g) => g.userId)),
  ].sort();
}

/** Voters of a request, with its policy. */
export async function votersOf(request: {
  timetableId: string | null;
  createdBy: string;
}): Promise<{ voters: string[]; policy: Awaited<ReturnType<typeof policyFor>> | null }> {
  if (!request.timetableId) return { voters: [], policy: null };
  const [eligible, policy] = await Promise.all([
    eligibleApprovers(request.timetableId),
    policyFor(request.timetableId),
  ]);
  return { voters: votersFor(eligible, request.createdBy), policy };
}

const errorsOf = (v: Violation[]) => v.filter((x) => x.severity === 'error');

/** D3-M4-01: validate, re-run the rules on the server, then submit and tell the approvers. */
export async function submitDraftCore(
  timetableId: string,
  actorId: string,
  comment: string | undefined,
  deps: WorkflowDeps,
): Promise<
  { ok: true; requestId: string } | { ok: false; violations: Violation[]; error?: string }
> {
  const draft = await prisma.changeRequest.findFirst({
    where: { timetableId, createdBy: actorId, status: 'DRAFT' },
    orderBy: { updatedAt: 'desc' },
  });
  if (!draft) return { ok: false, violations: [], error: 'NO_DRAFT' };
  const ops = Ops.parse(draft.ops);
  if (ops.length === 0) return { ok: false, violations: [], error: 'NO_DRAFT' };
  const invalid = validateOps(ops, await loadOpsContext(timetableId));
  if (invalid) return { ok: false, violations: [], error: invalid.error };

  const t = await prisma.timetable.findUniqueOrThrow({ where: { id: timetableId } });
  const errors = errorsOf(check(await loadSnapshot(t.classId, t.semesterId, ops)));
  if (errors.length) return { ok: false, violations: errors };

  const [base, expiryDays] = await Promise.all([
    latestVersion(timetableId),
    getSetting<number>('requests.expiryDays'),
  ]);
  const now = new Date();
  const moved = await prisma.$transaction((tx) =>
    move(tx, draft.id, 'DRAFT', 'submit', 'PENDING', {
      comment: comment ?? null,
      submittedAt: now,
      expiresAt: new Date(now.getTime() + expiryDays * 24 * 3600 * 1000),
      baseVersionId: base?.id ?? null,
      baseHash: base?.hash ?? null,
    }),
  );
  if (!moved) return { ok: false, violations: [], error: 'CONFLICT' };
  await deps.audit({
    actorId,
    action: 'request.submit',
    entity: 'ChangeRequest',
    entityId: draft.id,
    after: { ops: ops.length, baseVersion: base?.number ?? null },
  });
  const { voters } = await votersOf(draft);
  await Promise.all(
    voters.map((id) => deps.notify(id, 'request.submitted', { requestId: draft.id, timetableId })),
  );
  return { ok: true, requestId: draft.id };
}

/** One approver's vote. Resolves the request as soon as the policy is met or can't be. */
export async function castVote(
  requestId: string,
  actorId: string,
  decision: VoteDecision,
  comment: string | undefined,
  deps: WorkflowDeps,
): Promise<WorkflowResult> {
  const request = await prisma.changeRequest.findUnique({
    where: { id: requestId },
    include: { votes: true },
  });
  if (!request || !request.timetableId) return { ok: false, error: 'NOT_FOUND' };
  if (!isOpen(request.status)) return { ok: false, error: 'NOT_ALLOWED_NOW' };
  const { voters, policy } = await votersOf(request);
  if (!policy || !voters.includes(actorId)) return { ok: false, error: 'FORBIDDEN' };
  if (voteNeedsComment(decision) && !comment?.trim())
    return { ok: false, error: 'COMMENT_REQUIRED' };
  if (request.votes.some((v) => v.adminId === actorId))
    return { ok: false, error: 'ALREADY_VOTED' };

  const ballots = [...request.votes, { adminId: actorId, decision }];
  const outcome = tally(policy, voters, ballots);
  try {
    const moved = await prisma.$transaction(async (tx) => {
      await tx.vote.create({
        data: { requestId, adminId: actorId, decision, comment: comment?.trim() || null },
      });
      return move(tx, requestId, request.status, 'vote', outcome, {
        decidedAt: outcome === 'PENDING' ? null : new Date(),
      });
    });
    if (!moved) return { ok: false, error: 'CONFLICT' };
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
      return { ok: false, error: 'ALREADY_VOTED' };
    throw e;
  }
  await deps.audit({
    actorId,
    action: `request.vote.${decision.toLowerCase()}`,
    entity: 'ChangeRequest',
    entityId: requestId,
    before: { status: request.status },
    after: { status: outcome, votes: ballots.length, voters: voters.length, rule: policy.rule },
  });
  if (outcome !== 'PENDING')
    await deps.notify(request.createdBy, `request.${outcome.toLowerCase()}`, {
      requestId,
      timetableId: request.timetableId,
    });
  if (outcome === 'APPROVED') {
    const applied = await applyRequest(requestId, actorId, deps);
    return { ok: true, status: applied.status };
  }
  return { ok: true, status: outcome };
}

/** The author takes back a request that is not decided yet (or a draft). */
export async function withdraw(
  requestId: string,
  actorId: string,
  deps: WorkflowDeps,
): Promise<WorkflowResult> {
  const r = await prisma.changeRequest.findUnique({ where: { id: requestId } });
  if (!r) return { ok: false, error: 'NOT_FOUND' };
  if (r.createdBy !== actorId) return { ok: false, error: 'FORBIDDEN' };
  if (!canTransition(r.status, 'withdraw', 'WITHDRAWN'))
    return { ok: false, error: 'NOT_ALLOWED_NOW' };
  const moved = await prisma.$transaction((tx) =>
    move(tx, requestId, r.status, 'withdraw', 'WITHDRAWN', { decidedAt: new Date() }),
  );
  if (!moved) return { ok: false, error: 'CONFLICT' };
  await deps.audit({
    actorId,
    action: 'request.withdraw',
    entity: 'ChangeRequest',
    entityId: requestId,
    before: { status: r.status },
  });
  return { ok: true, status: 'WITHDRAWN' };
}

/** Changes were requested: the author takes the request back as their draft to fix it. */
export async function reopen(
  requestId: string,
  actorId: string,
  deps: WorkflowDeps,
): Promise<WorkflowResult> {
  const r = await prisma.changeRequest.findUnique({ where: { id: requestId } });
  if (!r) return { ok: false, error: 'NOT_FOUND' };
  if (r.createdBy !== actorId) return { ok: false, error: 'FORBIDDEN' };
  if (!canTransition(r.status, 'reopen', 'DRAFT')) return { ok: false, error: 'NOT_ALLOWED_NOW' };
  const other = await prisma.changeRequest.findFirst({
    where: {
      timetableId: r.timetableId,
      createdBy: actorId,
      status: 'DRAFT',
      NOT: { id: requestId },
    },
  });
  if (other) return { ok: false, error: 'DRAFT_EXISTS' };
  const moved = await prisma.$transaction(async (tx) => {
    await tx.vote.deleteMany({ where: { requestId } });
    return move(tx, requestId, 'CHANGES_REQUESTED', 'reopen', 'DRAFT', {
      submittedAt: null,
      expiresAt: null,
      decidedAt: null,
      outcome: Prisma.DbNull,
    });
  });
  if (!moved) return { ok: false, error: 'CONFLICT' };
  await deps.audit({
    actorId,
    action: 'request.reopen',
    entity: 'ChangeRequest',
    entityId: requestId,
  });
  return { ok: true, status: 'DRAFT' };
}

/** Open requests past their deadline expire (daily job, and lazily when the inbox is read). */
export async function expireOld(deps: Pick<WorkflowDeps, 'audit'>, now = new Date()) {
  const due = await prisma.changeRequest.findMany({
    where: { status: { in: ['PENDING', 'SUBMITTED'] }, expiresAt: { lt: now } },
    select: { id: true, status: true },
  });
  let n = 0;
  for (const r of due) {
    const moved = await prisma.$transaction((tx) =>
      move(tx, r.id, r.status, 'expire', 'EXPIRED', { decidedAt: now }),
    );
    if (moved) {
      n++;
      await deps.audit({
        actorId: null,
        action: 'request.expire',
        entity: 'ChangeRequest',
        entityId: r.id,
      });
    }
  }
  return n;
}

/** A stable fingerprint of a week, whatever the session ids. */
export function weekHash(sessions: Session[]) {
  const rows = sessions
    .map((s) =>
      [
        s.elementId,
        s.type,
        s.groupId,
        s.professorId,
        s.roomId ?? '',
        s.remote ? 1 : 0,
        s.day,
        s.slotId,
      ].join('|'),
    )
    .sort();
  return createHash('sha256').update(rows.join('\n')).digest('hex');
}

/**
 * D3-M4-02: apply an approved request as a new published version. The rules run again on the
 * CURRENT state of the school (another request may have been published since the vote). If the
 * ops no longer fit, or a rule now fails, the request goes back to its author as
 * CHANGES_REQUESTED with the reasons. Two applies racing on one timetable: the version number is
 * unique, so the loser retries on the new state.
 */
export async function applyRequest(
  requestId: string,
  actorId: string,
  deps: WorkflowDeps,
): Promise<{ status: RequestStatus; violations?: Violation[] }> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await prisma.changeRequest.findUniqueOrThrow({ where: { id: requestId } });
    if (r.status !== 'APPROVED' || !r.timetableId) return { status: r.status };
    const t = await prisma.timetable.findUniqueOrThrow({ where: { id: r.timetableId } });
    const ops = Ops.parse(r.ops);

    const fail = async (outcome: { reason: string; violations?: Violation[] }) => {
      const moved = await prisma.$transaction((tx) =>
        move(tx, requestId, 'APPROVED', 'applyFailed', 'CHANGES_REQUESTED', {
          outcome: outcome as unknown as Prisma.InputJsonValue,
        }),
      );
      if (moved) {
        await deps.audit({
          actorId,
          action: 'request.applyFailed',
          entity: 'ChangeRequest',
          entityId: requestId,
          after: outcome,
        });
        await deps.notify(r.createdBy, 'request.changes_requested', {
          requestId,
          timetableId: t.id,
          reason: outcome.reason,
        });
      }
      return { status: 'CHANGES_REQUESTED' as const, violations: outcome.violations };
    };

    const ctx = await loadOpsContext(t.id);
    const invalid = validateOps(ops, ctx);
    if (invalid) return fail({ reason: 'STALE' });
    const snapshot = await loadSnapshot(t.classId, t.semesterId, ops);
    const errors = errorsOf(check(snapshot));
    if (errors.length) return fail({ reason: 'RULES', violations: errors });

    const base = await latestVersion(t.id);
    const sessions = snapshot.sessions;
    try {
      const version = await prisma.$transaction(async (tx) => {
        const v = await tx.timetableVersion.create({
          data: {
            timetableId: t.id,
            number: (base?.number ?? 0) + 1,
            publishedBy: actorId,
            hash: weekHash(sessions),
            requestId,
            sessions: {
              create: sessions.map((s) => ({
                elementId: s.elementId,
                type: s.type,
                groupId: s.groupId,
                professorId: s.professorId,
                roomId: s.roomId,
                remote: s.remote,
                day: s.day,
                slotId: s.slotId,
              })),
            },
          },
        });
        const moved = await move(tx, requestId, 'APPROVED', 'apply', 'APPLIED');
        if (!moved) throw new Error('CONFLICT');
        // The current version moved under us between the reads and this write: start again.
        const latest = await tx.timetableVersion.findFirst({
          where: { timetableId: t.id, NOT: { id: v.id } },
          orderBy: { number: 'desc' },
          select: { id: true },
        });
        if ((latest?.id ?? null) !== (base?.id ?? null)) throw new Error('RETRY');
        return v;
      });
      await deps.audit({
        actorId,
        action: 'timetable.publish',
        entity: 'TimetableVersion',
        entityId: version.id,
        after: { number: version.number, requestId, sessions: sessions.length },
      });
      await notifyPublished(t.id, t.classId, version.number, r.createdBy, deps);
      return { status: 'APPLIED' };
    } catch (e) {
      const retry =
        (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') ||
        (e instanceof Error && e.message === 'RETRY');
      if (!retry) throw e;
    }
  }
  return { status: 'APPROVED' };
}

/** Tell everyone whose week changed: the author, the class's professors and students. */
async function notifyPublished(
  timetableId: string,
  classId: string,
  number: number,
  authorId: string,
  deps: WorkflowDeps,
) {
  const [cls, profs, students] = await Promise.all([
    prisma.class.findUniqueOrThrow({ where: { id: classId }, select: { code: true } }),
    prisma.professor.findMany({
      where: { userId: { not: null }, sessions: { some: { version: { timetableId, number } } } },
      select: { userId: true },
    }),
    prisma.studentGroup.findMany({ where: { group: { classId } }, select: { userId: true } }),
  ]);
  const ids = new Set<string>([authorId]);
  for (const p of profs) if (p.userId) ids.add(p.userId);
  for (const s of students) ids.add(s.userId);
  await Promise.all(
    [...ids].map((id) =>
      deps.notify(id, 'timetable.published', { classCode: cls.code, version: number, timetableId }),
    ),
  );
}
