import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  boolCell, cellText, centsToDollars, dateCell, describeIssues, intCell, jsonCell, moneyCell, sheetDateText, textCell, timeCell, toCell,
} from './sheetCells';

const bad = (schema: z.ZodType, text: string) => schema.safeParse(text).success;

describe('reading cells', () => {
  it('reads yes/no the ways a baker might type it', () => {
    for (const yes of ['TRUE', 'true', 'Yes', 'y', '1']) expect(boolCell.parse(yes)).toBe(true);
    for (const no of ['FALSE', 'no', 'N', '0', '', ' ']) expect(boolCell.parse(no)).toBe(false);
    expect(bad(boolCell, 'maybe')).toBe(false);
  });

  it('reads money as integer cents', () => {
    expect(moneyCell.parse('12.5')).toBe(1250);
    expect(moneyCell.parse('$1,200')).toBe(120000);
    expect(moneyCell.parse('0.07')).toBe(7);
    expect(moneyCell.parse('-3.10')).toBe(-310);
    expect(moneyCell.parse('')).toBeNull();
    for (const text of ['12.345', 'twelve', '1,20', '$']) expect(bad(moneyCell, text)).toBe(false);
  });

  it('reads whole numbers, dates and times', () => {
    expect(intCell.parse('1,000')).toBe(1000);
    expect(intCell.parse('')).toBeNull();
    expect(bad(intCell, '2.5')).toBe(false);
    expect(dateCell.parse('2026-2-3')).toBe('2026-02-03');
    expect(bad(dateCell, '2026-02-30')).toBe(false);
    expect(bad(dateCell, '12/24/2026')).toBe(false);
    expect(timeCell.parse('9:05')).toBe('09:05');
    expect(bad(timeCell, '24:00')).toBe(false);
    expect(textCell.parse('  Scone  ')).toBe('Scone');
  });

  it('reads JSON cells against a shape, with a fallback for blank', () => {
    const links = jsonCell(z.array(z.object({ label: z.string() })), []);
    expect(links.parse('')).toEqual([]);
    expect(links.parse('[{"label":"Instagram"}]')).toEqual([{ label: 'Instagram' }]);
    expect(bad(links, '[{"name":1}]')).toBe(false);
    expect(bad(links, '{oops')).toBe(false);
  });

  it('keeps only the meaningful part of a date value Sheets made from typing', () => {
    expect(sheetDateText('1899-12-30 09:30')).toBe('09:30');
    expect(sheetDateText('2026-12-24 00:00')).toBe('2026-12-24');
    expect(sheetDateText('2026-12-24 14:05')).toBe('2026-12-24 14:05');
  });

  it('turns raw Sheet values into the text the readers expect', () => {
    const format = (date: Date) => date.toISOString().slice(0, 16).replace('T', ' ');
    expect(cellText(true, format)).toBe('TRUE');
    expect(cellText(12.5, format)).toBe('12.5');
    expect(cellText(null, format)).toBe('');
    expect(cellText(new Date('2026-12-24T00:00:00Z'), format)).toBe('2026-12-24');
    expect(cellText(new Date('1899-12-30T09:30:00Z'), format)).toBe('09:30');
  });

  it('names the row and every bad cell in one plain message', () => {
    const row = z.object({ price: moneyCell, active: boolCell });
    const result = row.safeParse({ price: 'ten', active: 'maybe' });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(describeIssues('Goods', 7, result.error.issues)).toBe(
        'Goods row 7 was skipped: price "ten" should be an amount like 12.50; active "maybe" should be TRUE or FALSE.',
      );
    }
  });
});

describe('writing cells', () => {
  it('writes booleans, numbers and blanks the Sheet way', () => {
    expect(toCell(true)).toBe('TRUE');
    expect(toCell(false)).toBe('FALSE');
    expect(toCell(3)).toBe('3');
    expect(toCell(null)).toBe('');
  });

  it('blocks text that would become a formula', () => {
    for (const text of ['=SUM(A1)', '+1', '-1', '@me']) expect(toCell(text)).toBe(`'${text}`);
    expect(toCell('Lemon tart')).toBe('Lemon tart');
  });

  it('writes cents as dollars with two decimals', () => {
    expect(centsToDollars(1250)).toBe('12.50');
    expect(centsToDollars(7)).toBe('0.07');
    expect(centsToDollars(-310)).toBe('-3.10');
  });
});
