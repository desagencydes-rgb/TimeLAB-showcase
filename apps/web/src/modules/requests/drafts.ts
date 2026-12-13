// Drafts and submission. Owner: M4.
// Drafts belong to their author; ops are validated on every save:
//   saveDraftOps / getDraft keep the ops on the DRAFT change request (D2-M4-04 adds the base-version hash checks).
//   submitDraft validates the ops, re-runs the rules on the server and notifies the approvers (D3-M4-01).
import 'server-only';
import { prisma, type Prisma } from '@timelab/db';
import { Op, type GetDraftFn, type SaveDraftOpsFn, type SubmitDraftFn } from '@timelab/contracts';
import { z } from 'zod';
import { audit } from '../audit/audit';
import { notify } from '../notify/notify';
import { loadOpsContext } from './ops-context';
import { submitDraftCore } from './workflow';
import { validateOps, type OpsError } from './validate-ops';

/** The ops refer to something outside the class, or to a session that doesn't exist. */
export class InvalidOpsError extends Error {
  constructor(
    readonly error: OpsError,
    readonly index: number,
  ) {
    super(`Invalid op ${index}: ${error}`);
    this.name = 'InvalidOpsError';
  }
}

const Ops = z.array(Op);

async function findDraft(timetableId: string, actorId: string) {
  return prisma.changeRequest.findFirst({
    where: { timetableId, createdBy: actorId, status: 'DRAFT' },
    orderBy: { updatedAt: 'desc' },
  });
}

export const getDraft: GetDraftFn = async (timetableId, actorId) => {
  const draft = await findDraft(timetableId, actorId);
  return { requestId: draft?.id ?? null, timetableId, ops: draft ? Ops.parse(draft.ops) : [] };
};

export const saveDraftOps: SaveDraftOpsFn = async (timetableId, ops, actorId) => {
  const parsed = Ops.parse(ops);
  const invalid = validateOps(parsed, await loadOpsContext(timetableId));
  if (invalid) throw new InvalidOpsError(invalid.error, invalid.index);
  const existing = await findDraft(timetableId, actorId);
  const data = { ops: parsed as unknown as Prisma.InputJsonValue };
  const saved = existing
    ? await prisma.changeRequest.update({ where: { id: existing.id }, data })
    : await prisma.changeRequest.create({
        data: { ...data, type: 'TIMETABLE', status: 'DRAFT', timetableId, createdBy: actorId },
      });
  return { requestId: saved.id, timetableId, ops: parsed };
};

export const submitDraft: SubmitDraftFn = async (timetableId, actorId, comment) => {
  const r = await submitDraftCore(timetableId, actorId, comment, { audit, notify });
  if (r.ok) return r;
  if (r.error === 'NO_DRAFT') throw new Error('No draft to submit');
  if (r.error && r.error !== 'CONFLICT') throw new InvalidOpsError(r.error as OpsError, -1);
  if (r.error) throw new Error(r.error);
  return { ok: false, violations: r.violations };
};
