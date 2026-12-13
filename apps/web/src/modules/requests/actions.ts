'use server';
// Server actions of the approvals inbox (D3-M4-03). Owner: M4.
// The user is read from the session; whether they may vote, withdraw or reopen is decided by the
// workflow functions, which check it against the database.
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { VoteDecision } from '@timelab/contracts';
import { getCurrentUser } from '@/modules/accounts';
import { audit } from '../audit/audit';
import { notify } from '../notify/notify';
import { castVote, reopen, withdraw, type WorkflowResult } from './workflow';

const deps = { audit, notify };
const Id = z.string().min(1).max(64);

async function active() {
  const user = await getCurrentUser();
  return user && user.status === 'ACTIVE' ? user : null;
}
function done(r: WorkflowResult, id: string) {
  revalidatePath('/requests');
  revalidatePath(`/requests/${id}`);
  revalidatePath('/builder');
  revalidatePath('/timetable');
  return r;
}

export async function voteAction(
  requestId: unknown,
  decision: unknown,
  comment: unknown,
): Promise<WorkflowResult> {
  const id = Id.safeParse(requestId);
  const d = VoteDecision.safeParse(decision);
  const c = z
    .string()
    .max(2000)
    .optional()
    .safeParse(comment ?? undefined);
  if (!id.success || !d.success || !c.success) return { ok: false, error: 'NOT_FOUND' };
  const user = await active();
  if (!user) return { ok: false, error: 'FORBIDDEN' };
  return done(await castVote(id.data, user.id, d.data, c.data, deps), id.data);
}

export async function withdrawAction(requestId: unknown): Promise<WorkflowResult> {
  const id = Id.safeParse(requestId);
  if (!id.success) return { ok: false, error: 'NOT_FOUND' };
  const user = await active();
  if (!user) return { ok: false, error: 'FORBIDDEN' };
  return done(await withdraw(id.data, user.id, deps), id.data);
}

export async function reopenAction(requestId: unknown): Promise<WorkflowResult> {
  const id = Id.safeParse(requestId);
  if (!id.success) return { ok: false, error: 'NOT_FOUND' };
  const user = await active();
  if (!user) return { ok: false, error: 'FORBIDDEN' };
  return done(await reopen(id.data, user.id, deps), id.data);
}
