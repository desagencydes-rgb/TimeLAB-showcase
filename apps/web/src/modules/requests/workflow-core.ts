// Change-request workflow, pure part (D2-M4-04, S-10, S-11, FR-40…42). Owner: M4.
//
// States (RequestStatus). SUBMITTED is never written: a submitted request is PENDING until the
// approvers decide. Old rows that say SUBMITTED behave exactly like PENDING.
//
//   DRAFT ──submit──▶ PENDING ──vote…──▶ APPROVED ──apply──▶ APPLIED
//     │                 │  ╲                  ╲
//     │                 │   ╲─▶ REJECTED        ╲─applyFailed─▶ CHANGES_REQUESTED
//     │                 │    ╲─▶ CHANGES_REQUESTED ──reopen──▶ DRAFT
//     └──withdraw──▶ WITHDRAWN ◀──withdraw── PENDING, CHANGES_REQUESTED
//                       PENDING ──expire──▶ EXPIRED
//
// Approvers: the users holding one of the policy's roles (granted, active, in scope), except the
// author. When the author is the only one who could approve (a school with one administrator,
// such as a fresh install), the author approves alone; that vote is recorded and audited.
import type { PolicyRule, RequestStatus, VoteDecision } from '@timelab/contracts';

export type WorkflowEvent =
  'submit' | 'vote' | 'withdraw' | 'expire' | 'apply' | 'applyFailed' | 'reopen';

const NEXT: Partial<Record<RequestStatus, Partial<Record<WorkflowEvent, RequestStatus[]>>>> = {
  DRAFT: { submit: ['PENDING'], withdraw: ['WITHDRAWN'] },
  SUBMITTED: {
    vote: ['PENDING', 'APPROVED', 'REJECTED', 'CHANGES_REQUESTED'],
    withdraw: ['WITHDRAWN'],
    expire: ['EXPIRED'],
  },
  PENDING: {
    vote: ['PENDING', 'APPROVED', 'REJECTED', 'CHANGES_REQUESTED'],
    withdraw: ['WITHDRAWN'],
    expire: ['EXPIRED'],
  },
  APPROVED: { apply: ['APPLIED'], applyFailed: ['CHANGES_REQUESTED'] },
  CHANGES_REQUESTED: { reopen: ['DRAFT'], withdraw: ['WITHDRAWN'] },
};

/** Whether `event` may move a request from `from` to `to`. Every write goes through this. */
export function canTransition(from: RequestStatus, event: WorkflowEvent, to: RequestStatus) {
  return NEXT[from]?.[event]?.includes(to) ?? false;
}

export const OPEN_STATUSES: RequestStatus[] = ['SUBMITTED', 'PENDING'];
export const isOpen = (s: RequestStatus) => OPEN_STATUSES.includes(s);

export type Policy = { rule: PolicyRule; n: number | null };
export type Ballot = { adminId: string; decision: VoteDecision };

/** The approvers whose votes count: everyone eligible but the author, unless nobody else is. */
export function votersFor(eligible: string[], authorId: string): string[] {
  const others = eligible.filter((id) => id !== authorId);
  return others.length ? others : eligible.filter((id) => id === authorId);
}

/** How many approvals the policy needs out of `voters` approvers. */
export function needed(policy: Policy, voters: number): number {
  if (voters === 0) return 1; // nobody can approve: the request stays open (and expires)
  if (policy.rule === 'ALL') return voters;
  if (policy.rule === 'MAJORITY') return Math.floor(voters / 2) + 1;
  return Math.min(Math.max(policy.n ?? 1, 1), voters);
}

/**
 * The outcome as soon as it is known: approved once enough approvals are in; rejected or sent
 * back for changes once enough approvals can no longer come. A "request changes" among the
 * blocking votes sends it back for changes; otherwise it is rejected.
 */
export function tally(
  policy: Policy,
  voters: string[],
  ballots: Ballot[],
): 'APPROVED' | 'REJECTED' | 'CHANGES_REQUESTED' | 'PENDING' {
  const counted = ballots.filter((b) => voters.includes(b.adminId));
  const approvals = counted.filter((b) => b.decision === 'APPROVE').length;
  const against = counted.filter((b) => b.decision !== 'APPROVE');
  const need = needed(policy, voters.length);
  if (voters.length > 0 && approvals >= need) return 'APPROVED';
  const stillPossible = voters.length - against.length;
  if (voters.length > 0 && stillPossible < need)
    return against.some((b) => b.decision === 'REQUEST_CHANGES') ? 'CHANGES_REQUESTED' : 'REJECTED';
  return 'PENDING';
}

/** Rejecting or requesting changes needs a reason the author can act on. */
export function voteNeedsComment(decision: VoteDecision) {
  return decision !== 'APPROVE';
}
