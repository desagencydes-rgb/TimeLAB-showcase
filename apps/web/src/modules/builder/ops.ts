// Pure helpers of the weekly builder (D2-M3-03). Owner: M3.
// The builder edits a list of sessions; what it saves is the smallest list of ops that turns the
// published week into the edited one. Undoing an edit by hand therefore leaves no op behind,
// and the submit dialog can count real changes.
import type { Op, Session } from '@timelab/contracts';

const same = (a: Session, b: Session) =>
  a.elementId === b.elementId &&
  a.type === b.type &&
  a.groupId === b.groupId &&
  a.moduleId === b.moduleId;

/** The ops that turn `base` into `edited`. Sessions are matched by id. */
export function diffOps(base: Session[], edited: Session[]): Op[] {
  const before = new Map(base.map((s) => [s.id, s]));
  const after = new Map(edited.map((s) => [s.id, s]));
  const ops: Op[] = [];
  for (const s of base) if (!after.has(s.id)) ops.push({ kind: 'remove', sessionId: s.id });
  for (const s of edited) {
    const b = before.get(s.id);
    if (!b) {
      ops.push({ kind: 'add', session: s });
      continue;
    }
    if (!same(b, s)) {
      // What a session teaches never changes in place: replace it.
      ops.push({ kind: 'remove', sessionId: b.id }, { kind: 'add', session: s });
      continue;
    }
    if (b.day !== s.day || b.slotId !== s.slotId)
      ops.push({ kind: 'move', sessionId: s.id, day: s.day, slotId: s.slotId });
    const change: Extract<Op, { kind: 'change' }> = { kind: 'change', sessionId: s.id };
    if (b.roomId !== s.roomId) change.roomId = s.roomId;
    if (b.professorId !== s.professorId) change.professorId = s.professorId;
    if (b.remote !== s.remote) change.remote = s.remote;
    if (Object.keys(change).length > 2) ops.push(change);
  }
  return ops;
}

export type OpSummary = { added: number; moved: number; changed: number; removed: number };

export function summarize(ops: Op[]): OpSummary {
  const out: OpSummary = { added: 0, moved: 0, changed: 0, removed: 0 };
  for (const op of ops) {
    if (op.kind === 'add') out.added++;
    if (op.kind === 'move') out.moved++;
    if (op.kind === 'change') out.changed++;
    if (op.kind === 'remove') out.removed++;
  }
  return out;
}

/** The group ids a student of `groupId` attends: the group and every group above it. */
export function pathOf(
  groupId: string,
  groups: { id: string; parentGroupId: string | null }[],
): Set<string> {
  const byId = new Map(groups.map((g) => [g.id, g]));
  const out = new Set<string>([groupId]);
  let g = byId.get(groupId);
  while (g?.parentGroupId && !out.has(g.parentGroupId)) {
    out.add(g.parentGroupId);
    g = byId.get(g.parentGroupId);
  }
  return out;
}

/** The groups under `groupId` (itself included): selecting TD1 shows TD1, TP1 and TP2 too. */
export function subtreeOf(
  groupId: string,
  groups: { id: string; parentGroupId: string | null }[],
): Set<string> {
  const out = new Set<string>([groupId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const g of groups)
      if (g.parentGroupId && out.has(g.parentGroupId) && !out.has(g.id)) {
        out.add(g.id);
        grew = true;
      }
  }
  return out;
}
