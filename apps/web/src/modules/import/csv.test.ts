import { describe, expect, it } from 'vitest';
import { MAX_BYTES, MAX_ROWS, isFormula, parseCsv, readTemplate } from './csv';

const rooms = (body: string) => `﻿name,kind,capacity,equipment\r\n${body}`;

describe('CSV reading (D2-M2-03)', () => {
  it('IMP-01 RFC 4180: BOM, CRLF, quotes, doubled quotes, commas and newlines inside quotes', () => {
    expect(parseCsv('﻿a,b\r\n"x, ""y""","line\nbreak"\r\n\r\n')).toEqual([
      ['a', 'b'],
      ['x, "y"', 'line\nbreak'],
    ]);
  });

  it('IMP-02 French or English headers; anything else is a missing column', () => {
    expect(readTemplate('rooms', rooms('Amphi,AMPHI,100,'), 40)).toMatchObject({ ok: true });
    expect(
      readTemplate('rooms', 'nom,type,capacite,equipements\nAmphi,AMPHI,100,', 40),
    ).toMatchObject({ ok: true });
    expect(readTemplate('rooms', 'name,kind\nAmphi,AMPHI', 20)).toEqual({
      ok: false,
      errors: [{ row: 1, code: 'MISSING_COLUMN' }],
    });
  });

  it('IMP-03 limits: empty, too big, too many rows', () => {
    expect(readTemplate('rooms', rooms(''), 40)).toEqual({
      ok: false,
      errors: [{ row: 0, code: 'EMPTY' }],
    });
    expect(readTemplate('rooms', rooms('A,AMPHI,1,'), MAX_BYTES + 1)).toEqual({
      ok: false,
      errors: [{ row: 0, code: 'TOO_LONG' }],
    });
    const many = rooms(Array.from({ length: MAX_ROWS + 1 }, (_, i) => `R${i},LAB,1,`).join('\n'));
    expect(readTemplate('rooms', many, 1000)).toEqual({
      ok: false,
      errors: [{ row: 0, code: 'TOO_LONG' }],
    });
  });

  it('IMP-04 formula cells and missing required values are refused, with row and column', () => {
    for (const c of ['=1+1', '+1', '-1', '@SUM(A1)', '\tx', '\rx']) expect(isFormula(c)).toBe(true);
    expect(isFormula('Amphi A')).toBe(false);
    expect(readTemplate('rooms', rooms('A,AMPHI,"=HYPERLINK(""x"")",\n,LAB,2,'), 80)).toEqual({
      ok: false,
      errors: [
        { row: 2, column: 'capacity', code: 'FORMULA' },
        { row: 3, column: 'name', code: 'BAD_FORMAT' },
      ],
    });
  });
});
