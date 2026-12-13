// Pure: applies draft ops to a list of sessions. Used by the snapshot loader and the builder.
import type { Op, Session } from '@timelab/contracts';

export function applyOps(sessions: Session[], ops: Op[]): Session[] {
  let out = [...sessions];
  for (const op of ops) {
    if (op.kind === 'add') out.push(op.session);
    if (op.kind === 'remove') out = out.filter((s) => s.id !== op.sessionId);
    if (op.kind === 'move')
      out = out.map((s) => (s.id === op.sessionId ? { ...s, day: op.day, slotId: op.slotId } : s));
    if (op.kind === 'change')
      out = out.map((s) =>
        s.id === op.sessionId
          ? {
              ...s,
              roomId: op.roomId !== undefined ? op.roomId : s.roomId,
              professorId: op.professorId ?? s.professorId,
              remote: op.remote ?? s.remote,
            }
          : s,
      );
  }
  return out;
}
