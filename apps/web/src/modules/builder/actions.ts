'use server';
// Server actions of the weekly builder (D2-M3-03, D3-M3-03). Owner: M3.
// The user and their permission on the class are checked here on every call; the ops are
// validated by saveDraftOps (modules/requests) and the rules re-run by submitDraft.
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { prisma } from '@timelab/db';
import { Op, type Violation } from '@timelab/contracts';
import { getCurrentUser } from '@/modules/accounts';
import { audit } from '@/modules/audit';
import { InvalidOpsError, saveDraftOps, submitDraft } from '@/modules/requests';
import { canWriteClass } from './load';

const Id = z.string().min(1).max(64);

async function writer(timetableId: string) {
  const user = await getCurrentUser();
  if (!user || user.status !== 'ACTIVE') return null;
  const t = await prisma.timetable.findUnique({ where: { id: timetableId } });
  if (!t || !(await canWriteClass(user, t.classId))) return null;
  return user;
}

export type SaveDraftResult = { ok: true; count: number } | { ok: false; error: string };

export async function saveDraftAction(
  timetableId: unknown,
  ops: unknown,
): Promise<SaveDraftResult> {
  const id = Id.safeParse(timetableId);
  const parsed = z.array(Op).max(2000).safeParse(ops);
  if (!id.success || !parsed.success) return { ok: false, error: 'VALIDATION' };
  const user = await writer(id.data);
  if (!user) return { ok: false, error: 'FORBIDDEN' };
  try {
    const draft = await saveDraftOps(id.data, parsed.data, user.id);
    await audit({
      actorId: user.id,
      action: 'draft.save',
      entity: 'ChangeRequest',
      entityId: draft.requestId ?? id.data,
      after: { ops: parsed.data.length },
    });
    return { ok: true, count: draft.ops.length };
  } catch (e) {
    if (e instanceof InvalidOpsError) return { ok: false, error: e.error };
    throw e;
  }
}

export type SubmitResult =
  { ok: true; requestId: string } | { ok: false; error: string; violations?: Violation[] };

export async function submitDraftAction(
  timetableId: unknown,
  comment: unknown,
): Promise<SubmitResult> {
  const id = Id.safeParse(timetableId);
  const text = z
    .string()
    .trim()
    .max(2000)
    .optional()
    .safeParse(comment ?? undefined);
  if (!id.success || !text.success) return { ok: false, error: 'VALIDATION' };
  const user = await writer(id.data);
  if (!user) return { ok: false, error: 'FORBIDDEN' };
  try {
    const r = await submitDraft(id.data, user.id, text.data || undefined);
    if (!r.ok) return { ok: false, error: 'RULES', violations: r.violations };
    revalidatePath('/builder');
    revalidatePath('/requests');
    return { ok: true, requestId: r.requestId };
  } catch (e) {
    if (e instanceof InvalidOpsError) return { ok: false, error: e.error };
    if (e instanceof Error && e.message === 'No draft to submit')
      return { ok: false, error: 'NO_DRAFT' };
    throw e;
  }
}
