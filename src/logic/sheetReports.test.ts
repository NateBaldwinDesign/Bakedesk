import { describe, expect, it } from 'vitest';
import { TABS } from './schema';
import { columnLetter, SHEET_REPORT_TABS, sheetReportCells } from './sheetReports';

const headers = { Orders: [...TABS.Orders], OrderItems: [...TABS.OrderItems] };

describe('columnLetter', () => {
  it('counts like a spreadsheet', () => {
    expect([1, 26, 27, 52, 703].map(columnLetter)).toEqual(['A', 'Z', 'AA', 'AZ', 'AAA']);
  });
});

describe('sheetReportCells', () => {
  it('names both tabs', () => {
    expect(SHEET_REPORT_TABS).toEqual(['Report: Open Orders', 'Report: Bake List']);
  });

  it.each(SHEET_REPORT_TABS)('%s starts on the next 7 days, without requests or complete orders', (tab) => {
    const cells = sheetReportCells(tab, headers);
    expect(cells.slice(2, 6).map((row) => row.slice(0, 2))).toEqual([
      ['From', '=TODAY()'],
      ['To', '=TODAY()+6'],
      ['Include requests', 'FALSE'],
      ['Include complete', 'FALSE'],
    ]);
    expect(new Set(cells.map((row) => row.length)).size).toBe(1);
  });

  it('builds the Bake List from OrderItems by header, totalling quantity per item and variant', () => {
    const formula = sheetReportCells('Report: Bake List', headers).at(-1)?.[0] ?? '';
    // due_date J, order_status K, good_name D, variant E, qty F in the standard layout.
    expect(formula).toContain("{'OrderItems'!J2:J, 'OrderItems'!K2:K, 'OrderItems'!D2:D, 'OrderItems'!E2:E, IFERROR(VALUE('OrderItems'!F2:F), 0)}");
    expect(formula).toContain('group by Col3, Col4');
    expect(formula).toContain(`Col1 >= '"&TEXT(B3, "yyyy-mm-dd")&"'`);
    expect(formula).toContain(`Col2 matches '"&IF(B5, "Request|", "")&IF(B6, "Complete|", "")&"Pending Deposit|Confirmed|Paid'`);
    expect(formula.startsWith('=IFERROR(ARRAYFORMULA(QUERY(')).toBe(true);
    expect(formula.endsWith(', "Nothing to bake in these dates.")')).toBe(true);
  });

  it('builds Open Orders one row per item, looking up the customer on Orders', () => {
    const formula = sheetReportCells('Report: Open Orders', headers).at(-1)?.[0] ?? '';
    expect(formula).toContain("VLOOKUP('OrderItems'!A2:A, {'Orders'!A2:A, 'Orders'!F2:F}, 2, FALSE)");
    expect(formula).toContain("IFERROR(VALUE('OrderItems'!F2:F), 0), 'OrderItems'!I2:I, 'OrderItems'!K2:K}");
    expect(formula).toContain('order by Col1, Col2');
    expect(formula).toContain("label Col1 'Due date', Col2 'Customer', Col3 'Item', Col4 'Variant', Col5 'Qty', Col6 'Item note', Col7 'Status'");
  });

  it('follows the columns wherever the baker moved them', () => {
    const moved = { ...headers, OrderItems: ['my notes', ...TABS.OrderItems] };
    const formula = sheetReportCells('Report: Bake List', moved).at(-1)?.[0] ?? '';
    expect(formula).toContain("'OrderItems'!K2:K, 'OrderItems'!L2:L, 'OrderItems'!E2:E");
  });

  it('refuses when a column is missing', () => {
    expect(() => sheetReportCells('Report: Bake List', { ...headers, OrderItems: ['order_id'] })).toThrow('OrderItems has no due_date column.');
  });
});
