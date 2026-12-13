// Reads of the approvals inbox (D3-M4-03, u03). Owner: M4.
// A user sees a request if they wrote it, or may read requests over its class. Drafts stay private.
import 'server-only';
import { prisma } from '@timelab/db';
import {
  Op,
  type CurrentUser,
  type RequestStatus,
  type Session,
  type Violation,
} from '@timelab/contracts';
import { can, type ScopeRef } from '@/modules/accounts/rbac-core';
import { audit } from '../audit/audit';
import { toSession } from './snapshot';
import { expireOld, votersOf } from './workflow';

export type InboxTab = 'mine' | 'open' | 'decided';
const OPEN: RequestStatus[] = ['SUBMITTED', 'PENDING', 'APPROVED', 'CHANGES_REQUESTED'];
const DECIDED: RequestStatus[] = ['APPLIED', 'REJECTED', 'WITHDRAWN', 'EXPIRED'];

const ancestorsOf = (c: {
  id: string;
  yearId: string;
  year: { filiereId: string };
}): ScopeRef[] => [
  { scopeType: 'CLASS', scopeId: c.id },
  { scopeType: 'YEAR', scopeId: c.yearId },
  { scopeType: 'FILIERE', scopeId: c.year.filiereId },
  { scopeType: 'SCHOOL', scopeId: null },
];
const classSelect = {
  id: true,
  code: true,
  name: true,
  yearId: true,
  year: { select: { filiereId: true } },
} as const;

function mayRead(
  user: CurrentUser,
  r: { createdBy: string; timetable: { class: Parameters<typeof ancestorsOf>[0] } | null },
) {
  if (r.createdBy === user.id) return true;
  if (!r.timetable)
    return can(user, 'read', { type: 'requests', scope: { scopeType: 'SCHOOL', scopeId: null } });
  const a = ancestorsOf(r.timetable.class);
  return can(user, 'read', { type: 'requests', scope: a[0]! }, a);
}

export async function listRequests(user: CurrentUser, tab: InboxTab) {
  await expireOld({ audit });
  const rows = await prisma.changeRequest.findMany({
    where: { status: { in: tab === 'decided' ? DECIDED : OPEN } },
    orderBy: [{ submittedAt: 'desc' }, { updatedAt: 'desc' }],
    take: 200,
    include: {
      author: { select: { name: true } },
      votes: { select: { adminId: true, decision: true } },
      timetable: {
        include: { class: { select: classSelect }, semester: { select: { code: true } } },
      },
    },
  });
  const visible = rows.filter((r) => mayRead(user, r));
  const out = [];
  for (const r of visible) {
    const { voters, policy } = await votersOf(r);
    const waitingForMe =
      (r.status === 'PENDING' || r.status === 'SUBMITTED') &&
      voters.includes(user.id) &&
      !r.votes.some((v) => v.adminId === user.id);
    if (tab === 'mine' && !waitingForMe) continue;
    out.push({
      id: r.id,
      status: r.status,
      classCode: r.timetable?.class.code ?? '',
      semester: r.timetable?.semester.code ?? '',
      author: r.author.name,
      comment: r.comment,
      submittedAt: r.submittedAt?.toISOString() ?? null,
      changes: Op.array().parse(r.ops).length,
      approvals: r.votes.filter((v) => v.decision === 'APPROVE').length,
      voters: voters.length,
      rule: policy?.rule ?? null,
      waitingForMe,
    });
  }
  return out;
}

export async function countWaitingForMe(user: CurrentUser) {
  return (await listRequests(user, 'mine')).length;
}

export type ChangeLine =
  | { kind: 'add'; after: SessionLabel }
  | { kind: 'remove'; before: SessionLabel }
  | { kind: 'move'; before: SessionLabel; after: SessionLabel }
  | { kind: 'change'; before: SessionLabel; after: SessionLabel };
export type SessionLabel = {
  type: string;
  element: string;
  group: string;
  professor: string;
  room: string | null;
  remote: boolean;
  day: Session['day'];
  time: string;
};

export async function getRequestDetail(user: CurrentUser, id: string) {
  const r = await prisma.changeRequest.findUnique({
    where: { id },
    include: {
      author: { select: { id: true, name: true } },
      votes: { include: { admin: { select: { name: true } } }, orderBy: { createdAt: 'asc' } },
      timetable: {
        include: { class: { select: classSelect }, semester: { select: { code: true } } },
      },
      appliedAs: { select: { number: true } },
    },
  });
  if (!r || r.status === 'DRAFT' || !mayRead(user, r)) return null;
  const { voters, policy } = await votersOf(r);
  const voterUsers = await prisma.user.findMany({
    where: { id: { in: voters } },
    select: { id: true, name: true },
  });

  // Describe the ops against the version they were written on.
  const ops = Op.array().parse(r.ops);
  const base = r.baseVersionId
    ? (
        await prisma.sessionTemplate.findMany({
          where: { versionId: r.baseVersionId },
          include: { element: { select: { moduleId: true } } },
        })
      ).map(toSession)
    : [];
  const classId = r.timetable?.class.id;
  const [elements, groups, profs, rooms, slots] = await Promise.all([
    prisma.element.findMany({ where: { module: { classId } }, select: { id: true, name: true } }),
    prisma.group.findMany({ where: { classId }, select: { id: true, code: true } }),
    prisma.professor.findMany({ select: { id: true, name: true } }),
    prisma.room.findMany({ select: { id: true, name: true } }),
    prisma.timeSlot.findMany({ select: { id: true, start: true, end: true } }),
  ]);
  const name = <T extends { id: string }>(list: T[], key: keyof T) => {
    const m = new Map(list.map((x) => [x.id, String(x[key])]));
    return (id: string | null) => (id ? (m.get(id) ?? '?') : null);
  };
  const el = name(elements, 'name');
  const gr = name(groups, 'code');
  const pr = name(profs, 'name');
  const ro = name(rooms, 'name');
  const slotTime = new Map(slots.map((s) => [s.id, `${s.start}–${s.end}`]));
  const label = (s: Session): SessionLabel => ({
    type: s.type,
    element: el(s.elementId) ?? '?',
    group: gr(s.groupId) ?? '?',
    professor: pr(s.professorId) ?? '?',
    room: ro(s.roomId),
    remote: s.remote,
    day: s.day,
    time: slotTime.get(s.slotId) ?? '?',
  });
  const live = new Map(base.map((s) => [s.id, s]));
  const lines: ChangeLine[] = [];
  for (const op of ops) {
    if (op.kind === 'add') {
      live.set(op.session.id, op.session);
      lines.push({ kind: 'add', after: label(op.session) });
      continue;
    }
    const before = live.get(op.sessionId);
    if (!before) continue;
    if (op.kind === 'remove') {
      live.delete(op.sessionId);
      lines.push({ kind: 'remove', before: label(before) });
    } else if (op.kind === 'move') {
      const after = { ...before, day: op.day, slotId: op.slotId };
      live.set(op.sessionId, after);
      lines.push({ kind: 'move', before: label(before), after: label(after) });
    } else {
      const after = {
        ...before,
        roomId: op.roomId !== undefined ? op.roomId : before.roomId,
        professorId: op.professorId ?? before.professorId,
        remote: op.remote ?? before.remote,
      };
      live.set(op.sessionId, after);
      lines.push({ kind: 'change', before: label(before), after: label(after) });
    }
  }

  const open = r.status === 'PENDING' || r.status === 'SUBMITTED';
  const outcome = r.outcome as { reason: string; violations?: Violation[] } | null;
  return {
    id: r.id,
    status: r.status,
    classId,
    classCode: r.timetable?.class.code ?? '',
    className: r.timetable?.class.name ?? '',
    semester: r.timetable?.semester.code ?? '',
    author: r.author,
    isAuthor: r.author.id === user.id,
    comment: r.comment,
    submittedAt: r.submittedAt?.toISOString() ?? null,
    expiresAt: r.expiresAt?.toISOString() ?? null,
    decidedAt: r.decidedAt?.toISOString() ?? null,
    publishedVersion: r.appliedAs?.number ?? null,
    rule: policy?.rule ?? null,
    voters: voterUsers.map((u) => ({
      ...u,
      vote: r.votes.find((v) => v.adminId === u.id)?.decision ?? null,
    })),
    votes: r.votes.map((v) => ({
      name: v.admin.name,
      decision: v.decision,
      comment: v.comment,
      at: v.createdAt.toISOString(),
    })),
    canVote: open && voters.includes(user.id) && !r.votes.some((v) => v.adminId === user.id),
    lines,
    outcome,
  };
}
export type RequestDetail = NonNullable<Awaited<ReturnType<typeof getRequestDetail>>>;
