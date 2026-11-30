import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { boolCell, intCell, moneyCell, textCell } from '../../src/logic/sheetCells';
import { appendRow, logLine, logSkipped, readTable, updateRow } from './Table';
import { runSetup } from './Setup';
import { makeTestEnv } from './testEnv';

const categoryRow = z.object({ category_id: textCell, name: textCell, sort: intCell, active: boolCell });
const ready = () => {
  const env = makeTestEnv();
  runSetup(env, '0.3.0');
  return env;
};

describe('readTable', () => {
  it('reads rows by header name, whatever the column order, ignoring extra columns', () => {
    const env = makeTestEnv();
    env.sheet.set('Categories', {
      headers: ['my notes', 'active', 'name', 'sort', 'category_id', 'description', 'created_at', 'updated_at'],
      rows: [['hi', 'yes', ' Cookies ', '2', 'c1', '', '', '']],
    });
    expect(readTable(env, 'Categories', categoryRow)).toEqual({
      rows: [{ category_id: 'c1', name: 'Cookies', sort: 2, active: true }],
      skipped: [],
    });
  });

  it('skips blank rows quietly and bad rows with a note naming the row and cell', () => {
    const env = ready();
    appendRow(env, 'Categories', { category_id: 'c1', name: 'Cookies', sort: 1, active: true });
    env.tabs.appendRows('Categories', [{}]);
    env.tabs.appendRows('Categories', [{ category_id: 'c2', name: 'Pies', sort: 'two', active: 'TRUE' }]);
    const read = readTable(env, 'Categories', categoryRow);
    expect(read.rows.map((row) => row.name)).toEqual(['Cookies']);
    expect(read.skipped).toEqual(['Categories row 4 was skipped: sort "two" should be a whole number.']);

    env.withLock(() => logSkipped(env, 'categories.list', read));
    expect(env.tabs.readRows('Log')).toEqual([
      { ts: '2026-11-30T12:00:00.000Z', level: 'warn', action: 'categories.list', message: read.skipped[0] },
    ]);
  });

  it('explains a missing tab or column instead of reading the wrong cells', () => {
    const env = makeTestEnv();
    expect(() => readTable(env, 'Goods', categoryRow)).toThrow('The Goods tab is missing from your Sheet. Run setup');
    env.sheet.set('Categories', { headers: ['category_id', 'name'], rows: [] });
    expect(() => readTable(env, 'Categories', categoryRow)).toThrow('missing the column description, sort, active');
  });
});

describe('appendRow and updateRow', () => {
  it('writes cells the Sheet way and blocks formulas', () => {
    const env = ready();
    appendRow(env, 'Payments', { payment_id: 'p1', amount: '12.50', note: '=HYPERLINK("x")' });
    expect(env.tabs.readRows('Payments')[0]).toMatchObject({ payment_id: 'p1', amount: '12.50', note: `'=HYPERLINK("x")`, method: '' });
    const money = z.object({ amount: moneyCell });
    expect(readTable(env, 'Payments', money).rows).toEqual([{ amount: 1250 }]);
  });

  it("changes only the named cells of the matching row, keeping the baker's own columns", () => {
    const env = ready();
    env.tabs.addColumns('Categories', ['my notes']);
    env.tabs.appendRows('Categories', [
      { category_id: 'c1', name: 'Cookies', active: 'TRUE', 'my notes': 'best seller' },
      { category_id: 'c2', name: 'Pies', active: 'TRUE' },
    ]);
    expect(updateRow(env, 'Categories', 'category_id', 'c2', { active: false, sort: 3 })).toBe(true);
    const rows = env.tabs.readRows('Categories');
    expect(rows[1]).toMatchObject({ name: 'Pies', active: 'FALSE', sort: '3' });
    expect(rows[0]).toMatchObject({ name: 'Cookies', active: 'TRUE', 'my notes': 'best seller' });
    expect(updateRow(env, 'Categories', 'category_id', 'nope', { active: false })).toBe(false);
  });

  it('adds a Log row with the time, level and action', () => {
    const env = ready();
    logLine(env, 'info', 'settings.save', 'Accent color changed');
    expect(env.tabs.readRows('Log')).toEqual([
      { ts: '2026-11-30T12:00:00.000Z', level: 'info', action: 'settings.save', message: 'Accent color changed' },
    ]);
  });
});
