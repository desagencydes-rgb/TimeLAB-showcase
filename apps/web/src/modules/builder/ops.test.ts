import { describe, expect, it } from 'vitest';
import { applyOps } from '@/modules/requests/apply-ops';
import type { Session } from '@timelab/contracts';
import { diffOps, pathOf, subtreeOf, summarize } from './ops';

const s = (id: string, over: Partial<Session> = {}): Session => ({
  id,
  elementId: 'e1',
  moduleId: 'm1',
  type: 'CM',
  groupId: 'all',
  professorId: 'p1',
  roomId: 'r1',
  remote: false,
  day: 'MON',
  slotId: 'MON1',
  ...over,
});

describe('builder ops (D2-M3-03)', () => {
  const base = [s('a'), s('b', { slotId: 'MON2' })];

  it('OPS-01 no edit, no op', () => {
    expect(diffOps(base, base)).toEqual([]);
  });

  it('OPS-02 add, move, change and remove each give one op, and replay to the edited week', () => {
    const edited = [s('a', { day: 'TUE', slotId: 'TUE1' }), s('c', { slotId: 'MON3' })].concat([]);
    edited[0] = { ...edited[0]!, roomId: null, remote: true };
    const ops = diffOps(base, edited);
    expect(summarize(ops)).toEqual({ added: 1, moved: 1, changed: 1, removed: 1 });
    expect(applyOps(base, ops).sort((x, y) => x.id.localeCompare(y.id))).toEqual(edited);
  });

  it('OPS-03 moving a session back where it was leaves no op', () => {
    const moved = diffOps(base, [s('a', { slotId: 'MON3' }), base[1]!]);
    expect(moved).toHaveLength(1);
    expect(
      diffOps(
        base,
        base.map((x) => ({ ...x })),
      ),
    ).toEqual([]);
  });

  it('OPS-04 changing what a session teaches replaces it', () => {
    const ops = diffOps(base, [s('a', { type: 'TD' }), base[1]!]);
    expect(ops.map((o) => o.kind)).toEqual(['remove', 'add']);
  });

  it('OPS-05 group paths and subtrees', () => {
    const groups = [
      { id: 'all', parentGroupId: null },
      { id: 'td1', parentGroupId: 'all' },
      { id: 'tp1', parentGroupId: 'td1' },
      { id: 'td2', parentGroupId: 'all' },
    ];
    expect([...pathOf('tp1', groups)].sort()).toEqual(['all', 'td1', 'tp1']);
    expect([...subtreeOf('td1', groups)].sort()).toEqual(['td1', 'tp1']);
  });
});
