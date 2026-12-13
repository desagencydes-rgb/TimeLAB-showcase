import { describe, expect, it } from 'vitest';
import type { Op, Session } from '@timelab/contracts';
import { validateOps, type OpsContext } from './validate-ops';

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

const ctx: OpsContext = {
  baseSessions: [s('a')],
  groupIds: new Set(['all', 'td1']),
  elementModule: new Map([['e1', 'm1']]),
  professorIds: new Set(['p1', 'p2']),
  roomIds: new Set(['r1']),
  slotDay: new Map([
    ['MON1', 'MON'],
    ['MON2', 'MON'],
    ['TUE1', 'TUE'],
  ]),
  assignments: new Set(['e1|CM|all|p1', 'e1|TD|td1|p2']),
};
const v = (ops: Op[]) => validateOps(ops, ctx)?.error ?? null;

describe('validateOps (D2-M4-04)', () => {
  it('VAL-01 accepts a correct add, move, change and remove', () => {
    expect(
      v([
        {
          kind: 'add',
          session: s('b', { type: 'TD', groupId: 'td1', professorId: 'p2', slotId: 'MON2' }),
        },
        { kind: 'move', sessionId: 'b', day: 'TUE', slotId: 'TUE1' },
        { kind: 'change', sessionId: 'a', roomId: null, remote: true },
        { kind: 'remove', sessionId: 'b' },
      ]),
    ).toBeNull();
  });
  it('VAL-02 refuses a group, element, room or slot from elsewhere', () => {
    expect(v([{ kind: 'add', session: s('b', { groupId: 'other' }) }])).toBe('FOREIGN_GROUP');
    expect(v([{ kind: 'add', session: s('b', { elementId: 'e9' }) }])).toBe('FOREIGN_ELEMENT');
    expect(v([{ kind: 'add', session: s('b', { moduleId: 'm9' }) }])).toBe('FOREIGN_ELEMENT');
    expect(v([{ kind: 'add', session: s('b', { roomId: 'r9' }) }])).toBe('UNKNOWN_ROOM');
    expect(v([{ kind: 'add', session: s('b', { slotId: 'TUE1' }) }])).toBe('UNKNOWN_SLOT');
    expect(v([{ kind: 'move', sessionId: 'a', day: 'MON', slotId: 'TUE1' }])).toBe('UNKNOWN_SLOT');
  });
  it('VAL-03 refuses a professor without the teaching assignment, also through a change', () => {
    expect(v([{ kind: 'add', session: s('b', { professorId: 'p2' }) }])).toBe('NOT_ASSIGNED');
    expect(v([{ kind: 'change', sessionId: 'a', professorId: 'p2' }])).toBe('NOT_ASSIGNED');
    expect(v([{ kind: 'change', sessionId: 'a', professorId: 'p9' }])).toBe('UNKNOWN_PROFESSOR');
  });
  it('VAL-04 refuses unknown or duplicate session ids, and a remote session with a room', () => {
    expect(v([{ kind: 'remove', sessionId: 'zz' }])).toBe('UNKNOWN_SESSION');
    expect(v([{ kind: 'add', session: s('a') }])).toBe('DUPLICATE_SESSION');
    expect(
      v([
        { kind: 'remove', sessionId: 'a' },
        { kind: 'move', sessionId: 'a', day: 'MON', slotId: 'MON2' },
      ]),
    ).toBe('UNKNOWN_SESSION');
    expect(v([{ kind: 'change', sessionId: 'a', remote: true }])).toBe('REMOTE_WITH_ROOM');
  });
});
