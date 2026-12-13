import { describe, expect, it } from 'vitest';
import { changes, parseFilters } from './query';

describe('audit page helpers (D3-M2-04)', () => {
  it('AUD-01 shows only the fields that changed, before → after', () => {
    expect(changes({ status: 'PENDING', n: 1 }, { status: 'APPROVED', n: 1 })).toEqual([
      { key: 'status', before: 'PENDING', after: 'APPROVED' },
    ]);
    expect(changes(undefined, { email: 'a@b.c' })).toEqual([{ key: 'email', after: 'a@b.c' }]);
    expect(changes(null, null)).toEqual([]);
    expect(changes(undefined, undefined)).toEqual([]);
    expect(changes(undefined, ['x'])).toEqual([{ key: '', after: '["x"]' }]);
  });

  it('AUD-02 filters from the URL are validated', () => {
    const f = parseFilters({ from: '2026-12-01', to: 'yesterday', page: '-3', who: '  ' });
    expect(f).toMatchObject({ from: '2026-12-01', to: undefined, page: 1, who: undefined });
    expect(parseFilters({ page: '999999' }).page).toBe(10_000);
    expect(parseFilters({ entity: ['a', 'b'] }).entity).toBeUndefined();
  });
});
