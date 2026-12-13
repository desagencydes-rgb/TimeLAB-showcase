// CSV reading for the import (D2-M2-03). Pure. Owner: M2.
// RFC 4180: quoted cells, doubled quotes, CRLF or LF, an optional UTF-8 BOM. No dependency.
import { CSV_TEMPLATES, csvHeaderKeys, type CsvTemplateName } from '@timelab/contracts';

export const MAX_BYTES = 2 * 1024 * 1024;
export const MAX_ROWS = 5000;

export type ImportErrorCode =
  | 'MISSING_COLUMN' // the header row matches neither the French nor the English template
  | 'BAD_FORMAT' // a value is not what the column expects
  | 'UNKNOWN_REFERENCE' // a code that exists neither in TimeLAB nor earlier in the file
  | 'DUPLICATE' // the same record twice in the file
  | 'OUT_OF_SCOPE' // a record outside what this account may change
  | 'TOO_LONG' // over 2 MB or 5 000 rows
  | 'EMPTY' // no data row
  | 'FORMULA'; // a cell a spreadsheet would run as a formula

export type RowError = { row: number; column?: string; code: ImportErrorCode };

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  // Blank lines (often at the end of a file) are not rows.
  return rows.filter((r) => !(r.length === 1 && r[0]!.trim() === ''));
}

/** OWASP CSV injection: a cell a spreadsheet would evaluate. */
export const isFormula = (cell: string) => /^[=+\-@\t\r]/.test(cell);

export type ReadResult =
  | { ok: true; rows: { line: number; values: Record<string, string> }[] }
  | { ok: false; errors: RowError[] };

/**
 * Reads one uploaded template: size and row limits, header (French or English), formula cells.
 * Row numbers are the file's line numbers as a spreadsheet shows them (header = 1).
 */
export function readTemplate(template: CsvTemplateName, text: string, bytes: number): ReadResult {
  if (bytes > MAX_BYTES) return { ok: false, errors: [{ row: 0, code: 'TOO_LONG' }] };
  const table = parseCsv(text);
  if (table.length - 1 > MAX_ROWS) return { ok: false, errors: [{ row: 0, code: 'TOO_LONG' }] };
  const keys = table[0] ? csvHeaderKeys(template, table[0]) : null;
  if (!keys) return { ok: false, errors: [{ row: 1, code: 'MISSING_COLUMN' }] };
  if (table.length < 2) return { ok: false, errors: [{ row: 0, code: 'EMPTY' }] };

  const errors: RowError[] = [];
  const rows = table.slice(1).map((cells, i) => {
    const line = i + 2;
    if (cells.length !== keys.length) errors.push({ row: line, code: 'BAD_FORMAT' });
    const values: Record<string, string> = {};
    keys.forEach((key, c) => {
      const value = (cells[c] ?? '').trim();
      if (isFormula(cells[c] ?? '')) errors.push({ row: line, column: key, code: 'FORMULA' });
      const optional = CSV_TEMPLATES[template][c]?.optional;
      if (!value && !optional) errors.push({ row: line, column: key, code: 'BAD_FORMAT' });
      values[key] = value;
    });
    return { line, values };
  });
  return errors.length ? { ok: false, errors } : { ok: true, rows };
}
