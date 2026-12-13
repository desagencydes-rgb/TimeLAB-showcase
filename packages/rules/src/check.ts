// H1–H8 rules engine (D1-M4-01, S-08). Owner: M4.
// Pure TypeScript, no I/O: the same function runs in the browser (live check while a coordinator
// edits) and on the server (submit, apply). The cases it must pass are numbered in CASES.md.
//
// Decisions (docs/RULES.md §3 and packages/rules/CASES.md):
// - Only violations that involve at least one of the class's own `sessions` are reported;
//   `otherSessions` (other classes' published sessions) are context for H1, H2, H3 and H7.
// - Time conflicts compare slot start and end times; touching slots (10:15 / 10:15) don't clash.
// - Hours are counted in whole minutes, per student: a student in TP1 receives what is planned
//   for TP1, TD1 and the whole class (H4, H5). TD1 and TD2 each get the full TD budget.
// - It never throws on a missing professor, group, room or slot: it skips what it can't judge.
import type { CheckFn, Session, Slot, Snapshot, Violation } from '@timelab/contracts';

type Placed = Session & { slot: Slot; start: number; end: number; own: boolean };

const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const hours = (minutes: number) => Math.round((minutes / 60) * 100) / 100;

/** Union-find over indexes, to turn overlapping pairs into clusters. */
function clusters(n: number, pairs: [number, number][]): number[][] {
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!;
    return i;
  };
  for (const [a, b] of pairs) parent[find(a)] = find(b);
  const out = new Map<number, number[]>();
  for (const [a, b] of pairs)
    for (const i of [a, b]) {
      const root = find(i);
      const list = out.get(root) ?? [];
      if (!list.includes(i)) list.push(i);
      out.set(root, list);
    }
  return [...out.values()];
}

const overlaps = (a: Placed, b: Placed) =>
  a.slot.day === b.slot.day && a.start < b.end && b.start < a.end;

export const check: CheckFn = (snapshot: Snapshot) => {
  const out: Violation[] = [];
  const slots = new Map(snapshot.slots.map((s) => [s.id, s]));
  const professors = new Map(snapshot.professors.map((p) => [p.id, p]));
  const rooms = new Map(snapshot.rooms.map((r) => [r.id, r]));
  const groups = new Map(snapshot.groups.map((g) => [g.id, g]));
  const moduleNames = new Map(snapshot.modules.map((m) => [m.id, m.name]));
  const elementNames = new Map(snapshot.elements.map((e) => [e.id, e.name]));

  // ── H8: every own session is on a slot of the active mode, on that slot's day, never Sunday.
  const placed: Placed[] = [];
  for (const s of snapshot.sessions) {
    const slot = slots.get(s.slotId);
    if (s.day === 'SUN' || slot?.day === 'SUN') {
      out.push({
        rule: 'H8',
        severity: 'error',
        sessionIds: [s.id],
        messageKey: 'H8.sunday',
        params: {},
      });
      continue;
    }
    if (!slot || slot.day !== s.day) {
      out.push({
        rule: 'H8',
        severity: 'error',
        sessionIds: [s.id],
        messageKey: 'H8.notInMode',
        params: { day: s.day },
      });
      continue;
    }
    placed.push({ ...s, slot, start: toMinutes(slot.start), end: toMinutes(slot.end), own: true });
  }
  // Other classes' sessions: same id as an own session means the draft replaces it.
  const ownIds = new Set(snapshot.sessions.map((s) => s.id));
  for (const s of snapshot.otherSessions) {
    const slot = slots.get(s.slotId);
    if (ownIds.has(s.id) || !slot || slot.day !== s.day) continue;
    placed.push({ ...s, slot, start: toMinutes(slot.start), end: toMinutes(slot.end), own: false });
  }

  const slotParams = (list: Placed[]) => {
    const first = list.reduce((a, b) => (b.start < a.start ? b : a));
    const last = list.reduce((a, b) => (b.end > a.end ? b : a));
    return { day: first.slot.day, start: first.slot.start, end: last.slot.end };
  };
  const ids = (list: Placed[]) => list.map((s) => s.id).sort();

  // ── H1: a professor's teaching minutes per day stay within their limit (all types count).
  const byProfDay = new Map<string, Placed[]>();
  for (const s of placed) {
    const key = `${s.professorId}|${s.slot.day}`;
    byProfDay.set(key, [...(byProfDay.get(key) ?? []), s]);
  }
  for (const list of byProfDay.values()) {
    const prof = professors.get(list[0]!.professorId);
    if (!prof || !list.some((s) => s.own)) continue;
    // A joint session (same professor, room and slot for several classes or modules) is taught once.
    const minutes = [...new Map(list.map((s) => [s.slotId, s.slot.minutes])).values()].reduce(
      (sum, m) => sum + m,
      0,
    );
    if (minutes > prof.dailyLimitMinutes)
      out.push({
        rule: 'H1',
        severity: 'error',
        sessionIds: ids(list),
        messageKey: 'H1.overLimit',
        params: {
          professor: prof.name,
          day: list[0]!.slot.day,
          minutes,
          limit: prof.dailyLimitMinutes,
        },
      });
  }

  // ── H2, H3, H7 (clash): sessions that overlap in time and share a professor, a related group
  // or a room. One violation per cluster of overlapping sessions that includes an own session.
  const ancestors = (groupId: string) => {
    const seen = new Set<string>([groupId]);
    let g = groups.get(groupId);
    while (g?.parentGroupId && !seen.has(g.parentGroupId)) {
      seen.add(g.parentGroupId);
      g = groups.get(g.parentGroupId);
    }
    return seen;
  };
  const lineage = new Map<string, Set<string>>();
  const lineageOf = (id: string) => {
    let l = lineage.get(id);
    if (!l) lineage.set(id, (l = ancestors(id)));
    return l;
  };
  const related = (a: string, b: string) => a === b || lineageOf(a).has(b) || lineageOf(b).has(a);

  // Joint sessions. The school's real timetables show three things that are one session, not a
  // clash: one professor teaching several classes or modules together (same room, or all remote);
  // one professor running a module's whole-class part and a sub-group's part in parallel; and
  // several professors co-teaching one module in the same room. Never a clash for H2, H3 or H7.
  const sameRoom = (a: Placed, b: Placed) =>
    a.roomId !== null && !a.remote && !b.remote && a.roomId === b.roomId;
  const sameModule = (a: Placed, b: Placed) =>
    a.moduleId === b.moduleId && related(a.groupId, b.groupId);
  const profJoint = (a: Placed, b: Placed) =>
    a.professorId === b.professorId &&
    (sameRoom(a, b) || (a.remote && b.remote) || sameModule(a, b));
  const joint = (a: Placed, b: Placed) => profJoint(a, b) || (sameRoom(a, b) && sameModule(a, b));
  const clashes = (
    same: (a: Placed, b: Placed) => boolean,
    report: (list: Placed[]) => Violation,
    exempt: (a: Placed, b: Placed) => boolean = joint,
  ) => {
    const pairs: [number, number][] = [];
    for (let i = 0; i < placed.length; i++)
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i]!;
        const b = placed[j]!;
        if ((a.own || b.own) && overlaps(a, b) && same(a, b) && !exempt(a, b)) pairs.push([i, j]);
      }
    for (const c of clusters(placed.length, pairs)) out.push(report(c.map((i) => placed[i]!)));
  };

  clashes(
    (a, b) => a.professorId === b.professorId,
    (list) => ({
      rule: 'H2',
      severity: 'error',
      sessionIds: ids(list),
      messageKey: 'H2.clash',
      params: {
        professor: professors.get(list[0]!.professorId)?.name ?? '',
        ...slotParams(list),
      },
    }),
  );
  clashes(
    (a, b) => related(a.groupId, b.groupId),
    (list) => ({
      rule: 'H3',
      severity: 'error',
      sessionIds: ids(list),
      messageKey: 'H3.clash',
      params: {
        groups: [...new Set(list.map((s) => groups.get(s.groupId)?.code ?? '?'))].sort().join(', '),
        ...slotParams(list),
      },
    }),
  );
  const inRoom = (s: Placed) => !s.remote && s.roomId !== null;
  clashes(
    (a, b) => inRoom(a) && inRoom(b) && a.roomId === b.roomId,
    (list) => ({
      rule: 'H7',
      severity: 'error',
      sessionIds: ids(list),
      messageKey: 'H7.roomClash',
      params: { room: rooms.get(list[0]!.roomId!)?.name ?? '', ...slotParams(list) },
    }),
  );

  // ── H7 (room fit): a TP needs a lab; the room holds the whole group. Rooms are optional.
  for (const s of placed) {
    if (!s.own || !inRoom(s)) continue;
    const room = rooms.get(s.roomId!);
    if (!room) continue;
    if (s.type === 'TP' && room.kind !== 'LAB')
      out.push({
        rule: 'H7',
        severity: 'error',
        sessionIds: [s.id],
        messageKey: 'H7.notLab',
        params: { room: room.name },
      });
    const group = groups.get(s.groupId);
    const jointGroups = new Set(
      placed
        .filter(
          (o) => o === s || (overlaps(o, s) && joint(o, s) && !o.remote && o.roomId === s.roomId),
        )
        .map((o) => o.groupId),
    );
    const size = [...jointGroups].reduce((sum, id) => sum + (groups.get(id)?.size ?? 0), 0);
    if (group && size > room.capacity)
      out.push({
        rule: 'H7',
        severity: 'error',
        sessionIds: [s.id],
        messageKey: 'H7.capacity',
        params: { room: room.name, capacity: room.capacity, group: group.code, size },
      });
  }

  // ── H6: never on a slot the professor declared UNAVAILABLE (no declaration = no limit).
  const unavailable = new Set(
    snapshot.availability
      .filter((a) => a.level === 'UNAVAILABLE')
      .map((a) => `${a.professorId}|${a.slotId}`),
  );
  for (const s of placed)
    if (s.own && unavailable.has(`${s.professorId}|${s.slotId}`))
      out.push({
        rule: 'H6',
        severity: 'error',
        sessionIds: [s.id],
        messageKey: 'H6.unavailable',
        params: {
          professor: professors.get(s.professorId)?.name ?? '',
          day: s.slot.day,
          start: s.slot.start,
          end: s.slot.end,
        },
      });

  // A student follows a leaf group and every group above it (TP1 → TD1 → whole class).
  // H4 and H5 add up what one student receives along such a path.
  const hasChild = new Set(
    snapshot.groups.flatMap((g) => (g.parentGroupId ? [g.parentGroupId] : [])),
  );
  /** The leaf groups whose students attend sessions of any of these groups. */
  const leavesUnder = (groupIds: Iterable<string>) => {
    const leaves = new Set<string>();
    for (const id of groupIds) {
      if (!groups.has(id) || !hasChild.has(id)) leaves.add(id);
      for (const g of snapshot.groups)
        if (!hasChild.has(g.id) && lineageOf(g.id).has(id)) leaves.add(g.id);
    }
    return leaves;
  };
  /** For each student path, the sessions it receives, once per distinct set of sessions. */
  const perStudent = (sessions: Placed[]) => {
    const seen = new Map<string, Placed[]>();
    for (const leaf of leavesUnder(new Set(sessions.map((s) => s.groupId)))) {
      const path = lineageOf(leaf);
      const got = sessions.filter((s) => path.has(s.groupId));
      if (got.length) seen.set(ids(got).join(), got);
    }
    return [...seen.values()];
  };
  const weeklyMinutes = (list: Placed[]) => list.reduce((sum, s) => sum + s.slot.minutes, 0);

  // ── H4: the hours a student receives per element and type ≤ the budget (weekly × semester
  // weeks). TD1 and TD2 each get the full TD budget; a whole-class TD adds to TD1's own.
  const own = placed.filter((s) => s.own);
  const weeks = snapshot.semesterWeeks;
  const budgetMinutes = new Map(
    snapshot.budgets.map((b) => [`${b.elementId}|${b.type}`, Math.round(b.hours * 60)]),
  );
  const byElementType = new Map<string, Placed[]>();
  for (const s of own) {
    const key = `${s.elementId}|${s.type}`;
    byElementType.set(key, [...(byElementType.get(key) ?? []), s]);
  }
  for (const [key, list] of byElementType) {
    const { elementId, type } = list[0]!;
    const budget = budgetMinutes.get(key);
    const element = elementNames.get(elementId) ?? '';
    if (budget === undefined) {
      out.push({
        rule: 'H4',
        severity: 'error',
        sessionIds: ids(list),
        messageKey: 'H4.noBudget',
        params: { element, type },
      });
      continue;
    }
    for (const got of perStudent(list)) {
      const planned = weeklyMinutes(got) * weeks;
      if (planned <= budget) continue;
      // Name the most specific group on the path (TD1 rather than the whole class).
      const deepest = got.reduce((a, b) =>
        lineageOf(b.groupId).size > lineageOf(a.groupId).size ? b : a,
      );
      out.push({
        rule: 'H4',
        severity: 'error',
        sessionIds: ids(got),
        messageKey: 'H4.overBudget',
        params: {
          element,
          type,
          group: groups.get(deepest.groupId)?.code ?? '',
          planned: hours(planned),
          budget: hours(budget),
        },
      });
    }
  }

  // ── H5: remote hours a student receives in a module ≤ cap % of the module's total budget
  // (all its elements and types). The worst student path is reported. Warning from
  // cap − margin points up to the cap.
  const { remoteCapPercent: cap, remoteWarnMarginPoints: margin } = snapshot.settings;
  const moduleTotal = new Map<string, number>();
  for (const b of snapshot.budgets)
    moduleTotal.set(b.moduleId, (moduleTotal.get(b.moduleId) ?? 0) + Math.round(b.hours * 60));
  const remoteByModule = new Map<string, Placed[]>();
  for (const s of own)
    if (s.remote) remoteByModule.set(s.moduleId, [...(remoteByModule.get(s.moduleId) ?? []), s]);
  for (const [moduleId, remote] of remoteByModule) {
    const total = moduleTotal.get(moduleId);
    if (!total) continue; // no budget: H4 already reports it
    let worst: { minutes: number; sessions: Placed[] } = { minutes: 0, sessions: [] };
    for (const got of perStudent(remote)) {
      const minutes = weeklyMinutes(got) * weeks;
      if (minutes > worst.minutes) worst = { minutes, sessions: got };
    }
    const percent = Math.round((worst.minutes * 1000) / total) / 10;
    const params = { module: moduleNames.get(moduleId) ?? '', percent, cap };
    if (worst.minutes * 100 > cap * total)
      out.push({
        rule: 'H5',
        severity: 'error',
        sessionIds: ids(worst.sessions),
        messageKey: 'H5.overCap',
        params,
      });
    else if (worst.minutes * 100 >= (cap - margin) * total)
      out.push({
        rule: 'H5',
        severity: 'warning',
        sessionIds: ids(worst.sessions),
        messageKey: 'H5.nearCap',
        params,
      });
  }

  // Stable order for the screens and the tests: plain code-unit comparison, so the browser
  // and the server sort the same way whatever their locale.
  const cmp = (x: string, y: string) => (x < y ? -1 : x > y ? 1 : 0);
  return out.sort(
    (a, b) =>
      cmp(a.rule, b.rule) ||
      cmp(a.messageKey, b.messageKey) ||
      cmp(a.sessionIds.join(), b.sessionIds.join()),
  );
};
