// Server-side validation of draft ops (D2-M4-04). Owner: M4. Pure: the caller loads the context.
// The browser builds ops, so nothing in them is trusted: every id must belong to this class (or
// to the school, for professors and rooms), every slot to the active grid, and every session to
// a teaching assignment. Rule checks (H1–H8) come after this, on the resulting snapshot.
import type { Op, Session } from '@timelab/contracts';

export type OpsContext = {
  /** The sessions of the class's latest published version. */
  baseSessions: Session[];
  groupIds: Set<string>;
  /** elementId → moduleId, for the class's elements only. */
  elementModule: Map<string, string>;
  professorIds: Set<string>;
  roomIds: Set<string>;
  /** slotId → day, for the active grid. */
  slotDay: Map<string, Session['day']>;
  /** "elementId|type|groupId|professorId" for every teaching assignment of the class. */
  assignments: Set<string>;
};

export type OpsError =
  | 'UNKNOWN_SESSION'
  | 'DUPLICATE_SESSION'
  | 'FOREIGN_GROUP'
  | 'FOREIGN_ELEMENT'
  | 'UNKNOWN_PROFESSOR'
  | 'UNKNOWN_ROOM'
  | 'UNKNOWN_SLOT'
  | 'NOT_ASSIGNED'
  | 'REMOTE_WITH_ROOM';

export const assignmentKey = (s: Pick<Session, 'elementId' | 'type' | 'groupId' | 'professorId'>) =>
  `${s.elementId}|${s.type}|${s.groupId}|${s.professorId}`;

/** null when every op is acceptable; otherwise the first problem and the op's index. */
export function validateOps(ops: Op[], ctx: OpsContext): { error: OpsError; index: number } | null {
  // Sessions as they evolve through the ops, to check moves and changes on added sessions too.
  const live = new Map<string, Session>(ctx.baseSessions.map((s) => [s.id, s]));
  const fail = (error: OpsError, index: number) => ({ error, index });

  const checkSession = (s: Session, i: number) => {
    if (!ctx.groupIds.has(s.groupId)) return fail('FOREIGN_GROUP', i);
    if (ctx.elementModule.get(s.elementId) !== s.moduleId) return fail('FOREIGN_ELEMENT', i);
    if (!ctx.professorIds.has(s.professorId)) return fail('UNKNOWN_PROFESSOR', i);
    if (s.roomId !== null && !ctx.roomIds.has(s.roomId)) return fail('UNKNOWN_ROOM', i);
    if (s.remote && s.roomId !== null) return fail('REMOTE_WITH_ROOM', i);
    if (ctx.slotDay.get(s.slotId) !== s.day) return fail('UNKNOWN_SLOT', i);
    if (!ctx.assignments.has(assignmentKey(s))) return fail('NOT_ASSIGNED', i);
    return null;
  };

  for (const [i, op] of ops.entries()) {
    if (op.kind === 'add') {
      if (live.has(op.session.id)) return fail('DUPLICATE_SESSION', i);
      const bad = checkSession(op.session, i);
      if (bad) return bad;
      live.set(op.session.id, op.session);
      continue;
    }
    if (!live.has(op.sessionId)) return fail('UNKNOWN_SESSION', i);
    if (op.kind === 'remove') {
      live.delete(op.sessionId);
      continue;
    }
    if (op.kind === 'move') {
      if (ctx.slotDay.get(op.slotId) !== op.day) return fail('UNKNOWN_SLOT', i);
      const s = live.get(op.sessionId)!;
      live.set(op.sessionId, { ...s, day: op.day, slotId: op.slotId });
      continue;
    }
    // change
    if (op.professorId !== undefined && !ctx.professorIds.has(op.professorId))
      return fail('UNKNOWN_PROFESSOR', i);
    if (op.roomId != null && !ctx.roomIds.has(op.roomId)) return fail('UNKNOWN_ROOM', i);
    const s = live.get(op.sessionId)!;
    const next = {
      ...s,
      roomId: op.roomId !== undefined ? op.roomId : s.roomId,
      professorId: op.professorId ?? s.professorId,
      remote: op.remote ?? s.remote,
    };
    const bad = checkSession(next, i);
    if (bad) return bad;
    live.set(op.sessionId, next);
  }
  return null;
}
