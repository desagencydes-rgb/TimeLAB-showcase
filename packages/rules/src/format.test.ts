// Violation messages (D2-M4-01): every key the engine emits has a FR and an EN message, and each
// renders with the formatted params, with no placeholder left over.
import { describe, expect, it } from 'vitest';
import type { Violation } from '@timelab/contracts';
import en from '../../i18n/messages/en/rules.json';
import fr from '../../i18n/messages/fr/rules.json';
import { duration, messageParams } from './format';

const samples: Violation[] = [
  {
    rule: 'H1',
    severity: 'error',
    sessionIds: ['a'],
    messageKey: 'H1.overLimit',
    params: { professor: 'Pr. Benali', day: 'TUE', minutes: 315, limit: 240 },
  },
  {
    rule: 'H2',
    severity: 'error',
    sessionIds: ['a'],
    messageKey: 'H2.clash',
    params: { professor: 'Pr. A', day: 'MON', start: '08:30', end: '10:15' },
  },
  {
    rule: 'H3',
    severity: 'error',
    sessionIds: ['a'],
    messageKey: 'H3.clash',
    params: { groups: 'TD1, TP1', day: 'MON', start: '08:30', end: '10:15' },
  },
  {
    rule: 'H4',
    severity: 'error',
    sessionIds: ['a'],
    messageKey: 'H4.noBudget',
    params: { element: 'Analyse', type: 'TP' },
  },
  {
    rule: 'H4',
    severity: 'error',
    sessionIds: ['a'],
    messageKey: 'H4.overBudget',
    params: { element: 'Analyse', type: 'TD', group: 'TD1', planned: 49, budget: 24.5 },
  },
  {
    rule: 'H5',
    severity: 'warning',
    sessionIds: ['a'],
    messageKey: 'H5.nearCap',
    params: { module: 'Analyse', percent: 28.6, cap: 30 },
  },
  {
    rule: 'H5',
    severity: 'error',
    sessionIds: ['a'],
    messageKey: 'H5.overCap',
    params: { module: 'Analyse', percent: 35, cap: 30 },
  },
  {
    rule: 'H6',
    severity: 'warning',
    sessionIds: ['a'],
    messageKey: 'H6.unavailable',
    params: { professor: 'Pr. A', day: 'WED', start: '14:30', end: '16:15' },
  },
  {
    rule: 'H7',
    severity: 'error',
    sessionIds: ['a'],
    messageKey: 'H7.roomClash',
    params: { room: 'Amphi A', day: 'MON', start: '08:30', end: '10:15' },
  },
  {
    rule: 'H7',
    severity: 'error',
    sessionIds: ['a'],
    messageKey: 'H7.notLab',
    params: { room: 'Salle 1' },
  },
  {
    rule: 'H7',
    severity: 'error',
    sessionIds: ['a'],
    messageKey: 'H7.capacity',
    params: { room: 'Salle 9', capacity: 30, group: 'CI1', size: 60 },
  },
  {
    rule: 'H8',
    severity: 'error',
    sessionIds: ['a'],
    messageKey: 'H8.notInMode',
    params: { day: 'SAT' },
  },
  { rule: 'H8', severity: 'error', sessionIds: ['a'], messageKey: 'H8.sunday', params: {} },
];

function render(messages: Record<string, unknown>, key: string, params: Record<string, string>) {
  const [ns, k] = key.split('.') as [string, string];
  const template = (messages[ns] as Record<string, string> | undefined)?.[k];
  expect(template, key).toBeTypeOf('string');
  return template!.replace(/\{(\w+)\}/g, (_, p: string) => params[p] ?? `{${p}}`);
}

describe('violation messages (D2-M4-01)', () => {
  for (const v of samples)
    it(`${v.messageKey} renders in FR and EN with nothing left unfilled`, () => {
      for (const [loc, msgs] of [
        ['fr', fr],
        ['en', en],
      ] as const) {
        const text = render(msgs, v.messageKey, messageParams(v, loc));
        expect(text, `${loc} ${v.messageKey}`).not.toMatch(/\{\w+\}/);
      }
    });

  it('H1 reads as hours and a day name: the example from the backlog', () => {
    expect(render(en, 'H1.overLimit', messageParams(samples[0]!, 'en'))).toBe(
      'Pr. Benali would teach 5 h 15 on Tuesday (limit 4 h)',
    );
    expect(render(fr, 'H1.overLimit', messageParams(samples[0]!, 'fr'))).toBe(
      'Pr. Benali enseignerait 5 h 15 le mardi (limite 4 h)',
    );
  });

  it('decimal hours use a comma in French', () => {
    expect(messageParams(samples[4]!, 'fr').budget).toBe('24,5');
    expect(messageParams(samples[4]!, 'en').budget).toBe('24.5');
  });

  it('durations', () => {
    expect([duration(315), duration(240), duration(45), duration(105)]).toEqual([
      '5 h 15',
      '4 h',
      '45 min',
      '1 h 45',
    ]);
  });
});
