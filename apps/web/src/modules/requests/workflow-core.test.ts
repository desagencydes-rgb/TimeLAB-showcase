// D2-M4-04 done-when: every legal and illegal transition, and ALL / MAJORITY (even and odd) / N.
import { describe, expect, it } from 'vitest';
import { RequestStatus } from '@timelab/contracts';
import {
  canTransition,
  needed,
  tally,
  votersFor,
  type Ballot,
  type WorkflowEvent,
} from './workflow-core';

const legal: [RequestStatus, WorkflowEvent, RequestStatus][] = [
  ['DRAFT', 'submit', 'PENDING'],
  ['DRAFT', 'withdraw', 'WITHDRAWN'],
  ['PENDING', 'vote', 'PENDING'],
  ['PENDING', 'vote', 'APPROVED'],
  ['PENDING', 'vote', 'REJECTED'],
  ['PENDING', 'vote', 'CHANGES_REQUESTED'],
  ['PENDING', 'withdraw', 'WITHDRAWN'],
  ['PENDING', 'expire', 'EXPIRED'],
  ['SUBMITTED', 'vote', 'PENDING'],
  ['SUBMITTED', 'vote', 'APPROVED'],
  ['SUBMITTED', 'vote', 'REJECTED'],
  ['SUBMITTED', 'vote', 'CHANGES_REQUESTED'],
  ['SUBMITTED', 'withdraw', 'WITHDRAWN'],
  ['SUBMITTED', 'expire', 'EXPIRED'],
  ['APPROVED', 'apply', 'APPLIED'],
  ['APPROVED', 'applyFailed', 'CHANGES_REQUESTED'],
  ['CHANGES_REQUESTED', 'reopen', 'DRAFT'],
  ['CHANGES_REQUESTED', 'withdraw', 'WITHDRAWN'],
];
const EVENTS: WorkflowEvent[] = [
  'submit',
  'vote',
  'withdraw',
  'expire',
  'apply',
  'applyFailed',
  'reopen',
];

describe('request transitions', () => {
  it('WF-01 every legal transition is allowed', () => {
    for (const [from, ev, to] of legal)
      expect(canTransition(from, ev, to), `${from} ${ev} ${to}`).toBe(true);
  });
  it('WF-02 every other (state, event, state) triple is refused', () => {
    const ok = new Set(legal.map((l) => l.join()));
    let refused = 0;
    for (const from of RequestStatus.options)
      for (const ev of EVENTS)
        for (const to of RequestStatus.options) {
          if (ok.has([from, ev, to].join())) continue;
          expect(canTransition(from, ev, to), `${from} ${ev} ${to}`).toBe(false);
          refused++;
        }
    expect(refused).toBe(9 * 7 * 9 - legal.length);
  });
  it('WF-03 terminal states accept nothing', () => {
    for (const from of ['APPLIED', 'REJECTED', 'WITHDRAWN', 'EXPIRED'] as const)
      for (const ev of EVENTS)
        for (const to of RequestStatus.options) expect(canTransition(from, ev, to)).toBe(false);
  });
});

const v = (adminId: string, decision: Ballot['decision']): Ballot => ({ adminId, decision });

describe('approval policies', () => {
  it('POL-01 ALL: every voter must approve; one reject rejects at once', () => {
    const p = { rule: 'ALL' as const, n: null };
    const voters = ['a', 'b', 'c'];
    expect(tally(p, voters, [v('a', 'APPROVE'), v('b', 'APPROVE')])).toBe('PENDING');
    expect(tally(p, voters, [v('a', 'APPROVE'), v('b', 'APPROVE'), v('c', 'APPROVE')])).toBe(
      'APPROVED',
    );
    expect(tally(p, voters, [v('a', 'REJECT')])).toBe('REJECTED');
    expect(tally(p, voters, [v('a', 'APPROVE'), v('b', 'REQUEST_CHANGES')])).toBe(
      'CHANGES_REQUESTED',
    );
  });
  it('POL-02 MAJORITY, odd (3): 2 approvals pass; 2 against fail', () => {
    const p = { rule: 'MAJORITY' as const, n: null };
    const voters = ['a', 'b', 'c'];
    expect(needed(p, 3)).toBe(2);
    expect(tally(p, voters, [v('a', 'APPROVE')])).toBe('PENDING');
    expect(tally(p, voters, [v('a', 'APPROVE'), v('b', 'APPROVE')])).toBe('APPROVED');
    expect(tally(p, voters, [v('a', 'REJECT')])).toBe('PENDING');
    expect(tally(p, voters, [v('a', 'REJECT'), v('b', 'REJECT')])).toBe('REJECTED');
  });
  it('POL-03 MAJORITY, even (4): 3 approvals needed; 2 against already fail', () => {
    const p = { rule: 'MAJORITY' as const, n: null };
    const voters = ['a', 'b', 'c', 'd'];
    expect(needed(p, 4)).toBe(3);
    expect(tally(p, voters, [v('a', 'APPROVE'), v('b', 'APPROVE')])).toBe('PENDING');
    expect(tally(p, voters, [v('a', 'APPROVE'), v('b', 'APPROVE'), v('c', 'APPROVE')])).toBe(
      'APPROVED',
    );
    expect(tally(p, voters, [v('a', 'REJECT'), v('b', 'REQUEST_CHANGES')])).toBe(
      'CHANGES_REQUESTED',
    );
  });
  it('POL-04 N: n approvals, capped at the number of voters', () => {
    const p = { rule: 'N' as const, n: 2 };
    expect(tally(p, ['a', 'b', 'c'], [v('a', 'APPROVE'), v('c', 'APPROVE')])).toBe('APPROVED');
    expect(tally(p, ['a', 'b', 'c'], [v('a', 'REJECT'), v('b', 'REJECT')])).toBe('REJECTED');
    expect(needed({ rule: 'N', n: 5 }, 2)).toBe(2);
    expect(tally({ rule: 'N', n: 5 }, ['a', 'b'], [v('a', 'APPROVE'), v('b', 'APPROVE')])).toBe(
      'APPROVED',
    );
  });
  it('POL-05 votes from people who are not voters do not count', () => {
    expect(tally({ rule: 'ALL', n: null }, ['a'], [v('x', 'APPROVE')])).toBe('PENDING');
    expect(tally({ rule: 'ALL', n: null }, ['a'], [v('x', 'REJECT')])).toBe('PENDING');
  });
  it('POL-06 nobody can approve: the request stays open', () => {
    expect(tally({ rule: 'ALL', n: null }, [], [])).toBe('PENDING');
  });
  it('POL-07 the author never votes, unless they are the only possible approver', () => {
    expect(votersFor(['dir', 'a1', 'a2'], 'a1')).toEqual(['dir', 'a2']);
    expect(votersFor(['dir'], 'dir')).toEqual(['dir']);
    expect(votersFor(['dir'], 'coord')).toEqual(['dir']);
    expect(votersFor([], 'coord')).toEqual([]);
  });
});
