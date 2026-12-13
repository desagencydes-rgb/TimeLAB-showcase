import 'server-only';
import { prisma } from '@timelab/db';
import type { ScopeType } from '@timelab/contracts';
import { audit } from '@/modules/audit';
import { appUrl, deliverMail } from '@/modules/notify/mail';
import { processAccountDecision, type DecisionDeps, type DecisionResult } from './decisions-core';
import { REVIEWER_ROLES, decidableRoles } from './policy';
import { resolveScopeLabel, scopeExistsInDb } from './role-request';
import { requireRole, resolveScopeAncestors } from './session';

/** The database side of decisions (exported for the database tests). */
export const decisionDeps: DecisionDeps = {
  findAssignment: (id) =>
    prisma.roleAssignment.findUnique({
      where: { id },
      select: {
        id: true,
        userId: true,
        role: true,
        scopeType: true,
        scopeId: true,
        status: true,
        user: { select: { status: true, idType: true, idNumber: true } },
      },
    }),
  resolveAncestors: resolveScopeAncestors,
  scopeExists: scopeExistsInDb,
  apply: (d) =>
    prisma.$transaction(async (tx) => {
      const nextStatus =
        d.decision === 'APPROVE' ? 'GRANTED' : d.decision === 'REJECT' ? 'REJECTED' : 'REQUESTED';
      const moved = await tx.roleAssignment.updateMany({
        where: { id: d.assignmentId, status: 'REQUESTED' },
        data:
          d.decision === 'MORE_INFO'
            ? { status: 'REQUESTED' } // locks the row so a parallel decision waits, changes nothing
            : { status: nextStatus, decidedAt: d.now, ...(d.scope ?? {}) },
      });
      if (moved.count !== 1) return 'ALREADY_DECIDED' as const;

      await tx.accountDecision.create({
        data: {
          assignmentId: d.assignmentId,
          adminId: d.deciderId,
          decision: d.decision,
          note: d.note,
          identityChecked: d.identityChecked,
        },
      });
      if (d.decision === 'MORE_INFO') return { linkedProfessorId: null };

      if (d.decision === 'APPROVE') {
        await tx.user.update({ where: { id: d.userId }, data: { status: 'ACTIVE' } });
      } else {
        const others = await tx.roleAssignment.count({
          where: { userId: d.userId, status: 'GRANTED' },
        });
        if (others === 0)
          await tx.user.update({ where: { id: d.userId }, data: { status: 'REJECTED' } });
      }
      // Rights changed: every session of that user ends (docs/security, Sessions).
      await tx.session.deleteMany({ where: { userId: d.userId } });

      let linkedProfessorId: string | null = null;
      if (d.linkStaffNumber) {
        // Only by the staff number the approver checked against a document; never by email,
        // which nobody has confirmed yet (D3-M2-01).
        const prof = await tx.professor.updateMany({
          where: { staffNumber: d.linkStaffNumber, userId: null },
          data: { userId: d.userId },
        });
        if (prof.count === 1) {
          linkedProfessorId =
            (
              await tx.professor.findUnique({
                where: { staffNumber: d.linkStaffNumber },
                select: { id: true },
              })
            )?.id ?? null;
        }
      }
      if (d.linkGroupId) {
        await tx.studentGroup.upsert({
          where: { userId_groupId: { userId: d.userId, groupId: d.linkGroupId } },
          create: { userId: d.userId, groupId: d.linkGroupId },
          update: {},
        });
      }
      return { linkedProfessorId };
    }),
  audit,
};

export async function decideAccount(input: {
  assignmentId: string;
  decision: 'APPROVE' | 'REJECT' | 'MORE_INFO';
  note?: string;
  identityChecked?: boolean;
  narrowedScope?: { scopeType: ScopeType; scopeId: string | null };
}): Promise<DecisionResult> {
  const decider = await requireRole([...REVIEWER_ROLES]);
  const result = await processAccountDecision(decider, input, decisionDeps);
  if (result.ok) await emailDecision(input.assignmentId, result.decision, input.note);
  return result;
}

const DECISION_MAIL = {
  APPROVE: 'account-approved',
  REJECT: 'account-rejected',
  MORE_INFO: 'account-more-info',
} as const;

/** Tells the person about the decision (D2-M2-01). The decision stands even if mail is down. */
async function emailDecision(
  assignmentId: string,
  decision: keyof typeof DECISION_MAIL,
  note: string | undefined,
) {
  const row = await prisma.roleAssignment.findUnique({
    where: { id: assignmentId },
    select: { role: true, user: { select: { email: true, name: true, locale: true } } },
  });
  if (!row) return;
  await deliverMail(
    row.user.email,
    DECISION_MAIL[decision],
    {
      name: row.user.name,
      role: row.role,
      note: note?.trim() ?? '',
      link: `${appUrl()}${decision === 'APPROVE' ? '/sign-in' : '/pending'}`,
    },
    row.user.locale,
  );
}

/** The review queue: only requests this reviewer may decide, never their own. */
export async function listAccountRequests() {
  const reviewer = await requireRole([...REVIEWER_ROLES]);
  const roles = decidableRoles(reviewer.roles);
  const rows = await prisma.roleAssignment.findMany({
    where: {
      status: { in: ['REQUESTED', 'GRANTED', 'REJECTED'] },
      role: { in: roles },
      userId: { not: reviewer.id },
    },
    orderBy: [{ status: 'asc' }, { requestedAt: 'desc' }],
    take: 50,
    include: {
      user: {
        select: { id: true, name: true, email: true, status: true, idType: true, idNumber: true },
      },
      decisions: {
        orderBy: { createdAt: 'desc' },
        take: 3,
        include: { admin: { select: { name: true } } },
      },
    },
  });
  const enriched = await Promise.all(
    rows.map(async (row) => ({
      ...row,
      scopeLabel: await resolveScopeLabel(row.scopeType, row.scopeId),
    })),
  );
  return {
    pending: enriched.filter((r) => r.status === 'REQUESTED'),
    decided: enriched.filter((r) => r.status !== 'REQUESTED'),
  };
}
