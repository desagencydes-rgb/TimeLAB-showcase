import { describe, expect, it } from 'vitest';
import type { Session } from '@timelab/contracts';
import { applyOps } from './apply-ops';

const s: Session = {
  id: 'a',
  elementId: 'e',
  moduleId: 'm',
  type: 'CM',
  groupId: 'g',
  professorId: 'p',
  roomId: 'r',
  remote: false,
  day: 'MON',
  slotId: 's1',
};

describe('applyOps', () => {
  it('adds, moves, changes and removes', () => {
    const out = applyOps(
      [s],
      [
        { kind: 'add', session: { ...s, id: 'b' } },
        { kind: 'move', sessionId: 'a', day: 'TUE', slotId: 's2' },
        { kind: 'change', sessionId: 'b', remote: true, roomId: null },
        { kind: 'remove', sessionId: 'a' },
      ],
    );
    expect(out).toEqual([{ ...s, id: 'b', remote: true, roomId: null }]);
  });
});
