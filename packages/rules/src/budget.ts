// Hour budgets (D2-M4-02, S-09). Owner: M4.
// Pure, like check(): runs in the builder's budget panel and on the server.
//
// Counted the way H4 and H5 count them (packages/rules/CASES.md): hours are what ONE student
// receives. A student in TP1 attends TP1's sessions, TD1's and the whole class's, so the planned
// hours of an element and type are the largest total over the class's student paths
// (leaf group → … → whole class), times the semester's weeks. TD1 and TD2 each get the full TD
// budget, so two TD groups taught the same hours plan the budget once, not twice.
import type { BudgetReportFn, Session, Snapshot } from '@timelab/contracts';

const round2 = (n: number) => Math.round(n * 100) / 100;

/** The leaf groups of the snapshot and, for each, the group ids its students attend. */
export function studentPaths(groups: Snapshot['groups']): Set<string>[] {
  const byId = new Map(groups.map((g) => [g.id, g]));
  const hasChild = new Set(groups.flatMap((g) => (g.parentGroupId ? [g.parentGroupId] : [])));
  return groups
    .filter((g) => !hasChild.has(g.id))
    .map((leaf) => {
      const path = new Set<string>([leaf.id]);
      let g = byId.get(leaf.id);
      while (g?.parentGroupId && !path.has(g.parentGroupId)) {
        path.add(g.parentGroupId);
        g = byId.get(g.parentGroupId);
      }
      return path;
    });
}

/** Weekly minutes of the sessions one student receives, for the student path that gets the most. */
function maxWeeklyMinutes(
  sessions: Session[],
  paths: Set<string>[],
  minutesOf: (s: Session) => number,
): number {
  const total = (list: Session[]) => list.reduce((sum, s) => sum + minutesOf(s), 0);
  // Sessions of groups the snapshot doesn't know (or a class without groups): count them all.
  const known = new Set(paths.flatMap((p) => [...p]));
  const unknown = sessions.filter((s) => !known.has(s.groupId));
  if (paths.length === 0) return total(sessions);
  let best = 0;
  for (const path of paths) {
    const got = total(sessions.filter((s) => path.has(s.groupId))) + total(unknown);
    if (got > best) best = got;
  }
  return best;
}

export const budgetReport: BudgetReportFn = (snapshot) => {
  const slotMinutes = new Map(snapshot.slots.map((s) => [s.id, s.minutes]));
  const minutesOf = (s: Session) => slotMinutes.get(s.slotId) ?? 0;
  const paths = studentPaths(snapshot.groups);
  const weeks = snapshot.semesterWeeks;

  const byKey = new Map<string, Session[]>();
  for (const s of snapshot.sessions) {
    const key = `${s.elementId}|${s.type}`;
    byKey.set(key, [...(byKey.get(key) ?? []), s]);
  }

  const lines = snapshot.budgets.map((b) => {
    const planned =
      (maxWeeklyMinutes(byKey.get(`${b.elementId}|${b.type}`) ?? [], paths, minutesOf) * weeks) /
      60;
    return {
      elementId: b.elementId,
      moduleId: b.moduleId,
      type: b.type,
      budgetHours: b.hours,
      plannedHours: round2(planned),
      remainingHours: round2(b.hours - planned),
    };
  });

  // Planned sessions with no budget line still show, with a budget of 0 (H4 reports them).
  const budgeted = new Set(snapshot.budgets.map((b) => `${b.elementId}|${b.type}`));
  for (const [key, list] of byKey) {
    if (budgeted.has(key)) continue;
    const planned = (maxWeeklyMinutes(list, paths, minutesOf) * weeks) / 60;
    lines.push({
      elementId: list[0]!.elementId,
      moduleId: list[0]!.moduleId,
      type: list[0]!.type,
      budgetHours: 0,
      plannedHours: round2(planned),
      remainingHours: round2(-planned),
    });
  }

  const moduleTotal = new Map<string, number>();
  for (const b of snapshot.budgets)
    moduleTotal.set(b.moduleId, (moduleTotal.get(b.moduleId) ?? 0) + b.hours);
  const remoteShare = [...moduleTotal.entries()]
    .filter(([, total]) => total > 0)
    .map(([moduleId, totalHours]) => {
      const remote = snapshot.sessions.filter((s) => s.remote && s.moduleId === moduleId);
      const remoteHours = round2((maxWeeklyMinutes(remote, paths, minutesOf) * weeks) / 60);
      return {
        moduleId,
        remoteHours,
        totalHours,
        percent: Math.round((remoteHours * 1000) / totalHours) / 10,
      };
    });

  return { lines, remoteShare };
};
