/**
 * The live report tabs `setup` adds to the shop's Sheet (plan Section 9.4, P4-T02): date cells at the
 * top and one QUERY formula below, so the baker can print straight from Google Sheets.
 * Column letters come from the Sheet's own headers when the tab is made.
 */

export const SHEET_REPORT_TABS = ['Report: Open Orders', 'Report: Bake List'] as const;
export type SheetReportTab = (typeof SHEET_REPORT_TABS)[number];

export interface SheetReportHeaders {
  Orders: readonly string[];
  OrderItems: readonly string[];
  Payments: readonly string[];
}

/** 1 → A, 27 → AA. */
export function columnLetter(position: number): string {
  let letters = '';
  for (let n = position; n > 0; n = Math.floor((n - 1) / 26)) {
    letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters;
  }
  return letters;
}

function columnOf(headers: SheetReportHeaders, tab: keyof SheetReportHeaders) {
  return (name: string) => {
    const index = headers[tab].indexOf(name);
    if (index < 0) throw new Error(`${tab} has no ${name} column.`);
    const letter = columnLetter(index + 1);
    return `'${tab}'!${letter}2:${letter}`;
  };
}

/** The QUERY's where clause, reading the date and switch cells. Col1 is the due date and `status` the status column. */
const whereClause = (status: string, paid: string) =>
  `where Col1 >= '"&TEXT(B3, "yyyy-mm-dd")&"' and Col1 <= '"&TEXT(B4, "yyyy-mm-dd")&"' ` +
  `and ${paid} = 1 and ${status} <> 'Canceled' and (${status} <> 'Complete' or ${status} = '"&IF(B6, "Complete", "Paid")&"')`;

function paymentColumns(headers: SheetReportHeaders) {
  const item = columnOf(headers, 'OrderItems');
  const order = columnOf(headers, 'Orders');
  const payment = columnOf(headers, 'Payments');
  const lookup = (column: string) => `VLOOKUP(${item('order_id')}, {${order('order_id')}, ${order(column)}}, 2, FALSE)`;
  const total = `IFERROR(VALUE(${lookup('total')}), 0)`;
  const sums = `QUERY({${payment('order_id')}, IFERROR(VALUE(${payment('amount')}), 0)}, "select Col1, sum(Col2) where Col1 is not null group by Col1 label sum(Col2) ''", 0)`;
  const paid = `IFERROR(VLOOKUP(${item('order_id')}, ${sums}, 2, FALSE), 0)`;
  const savedStatus = `IFERROR(${lookup('status')}, "Canceled")`;
  const realOrder = `(UPPER(IFERROR(${lookup('is_test')}, "")) <> "TRUE")`;
  return {
    status: `IF(${savedStatus} = "Canceled", "Canceled", IF(${savedStatus} = "Complete", "Complete", "Paid"))`,
    covered: `(${total} > 0) * (${paid} >= ${total}) * ${realOrder}`,
  };
}

function bakeListFormula(headers: SheetReportHeaders): string {
  const item = columnOf(headers, 'OrderItems');
  const payment = paymentColumns(headers);
  const data = `{${item('due_date')}, ${payment.status}, ${item('good_name')}, ${item('variant')}, IFERROR(VALUE(${item('qty')}), 0), ${payment.covered}}`;
  const query =
    `"select Col3, Col4, sum(Col5) ${whereClause('Col2', 'Col6')} group by Col3, Col4 order by Col3, Col4 ` +
    `label Col3 'Item', Col4 'Variant', sum(Col5) 'Qty'"`;
  return `=IFERROR(ARRAYFORMULA(QUERY(${data}, ${query}, 0)), "Nothing to bake in these dates.")`;
}

function openOrdersFormula(headers: SheetReportHeaders): string {
  const item = columnOf(headers, 'OrderItems');
  const order = columnOf(headers, 'Orders');
  const payment = paymentColumns(headers);
  const customer = `IFERROR(VLOOKUP(${item('order_id')}, {${order('order_id')}, ${order('customer_name')}}, 2, FALSE), "")`;
  const data =
    `{${item('due_date')}, ${customer}, ${item('good_name')}, ${item('variant')}, IFERROR(VALUE(${item('qty')}), 0), ` +
    `${item('item_note')}, ${payment.status}, ${payment.covered}}`;
  const query =
    `"select Col1, Col2, Col3, Col4, Col5, Col6, Col7 ${whereClause('Col7', 'Col8')} order by Col1, Col2 ` +
    `label Col1 'Due date', Col2 'Customer', Col3 'Item', Col4 'Variant', Col5 'Qty', Col6 'Item note', Col7 'Status'"`;
  return `=IFERROR(ARRAYFORMULA(QUERY(${data}, ${query}, 0)), "No orders are due in these dates.")`;
}

/** Every cell of a new report tab, row by row, all rows the same width. Formulas start with "=". */
export function sheetReportCells(tab: SheetReportTab, headers: SheetReportHeaders): string[][] {
  const formula = tab === 'Report: Bake List' ? bakeListFormula(headers) : openOrdersFormula(headers);
  return [
    [tab === 'Report: Bake List' ? 'Bake List' : 'Open Orders', ''],
    ['', ''],
    ['From', '=TODAY()'],
    ['To', '=TODAY()+6'],
    ['Payment rule', 'Full payment verified only'],
    ['Include complete', 'FALSE'],
    ['Type other dates in B3 and B4, or TRUE in B6 for paid complete orders. Print with File > Print.', ''],
    ['', ''],
    [formula, ''],
  ];
}
