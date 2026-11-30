/** `orders.editorData` and `orders.save`: the admin order editor (plan Sections 6 and 8, P3-T02 part 2). */
import { z } from 'zod';
import { checkDate, checkGood } from '../../src/logic/availability';
import { goodSchema, optionGroupSchema, type DepositRule, type Good, type Order, type OrderLine } from '../../src/logic/model';
import {
  dateProblemText,
  goodProblemText,
  ordersEditorDataPayload,
  ordersSavePayload,
  QUESTION_TYPES,
  variantText,
  type EditorData,
  type OrdersSaveData,
} from '../../src/logic/orderContracts';
import { boolCell, centsToDollars, dateCell, intCell, jsonCell, moneyCell, textCell } from '../../src/logic/sheetCells';
import { orderTotals, unitPrice } from '../../src/logic/totals';
import { ShopError, type ShopEnv } from './Env';
import { findOrder, itemsByOrder, orderRow, type OrderRow } from './Orders';
import { readRules, shopToday } from './Schedule';
import { readSettings } from './Settings';
import { listAdjustments } from './SetupData';
import { appendRow, appendRows, logLine, logSkipped, newId, parsePayload, readTable, updateRow, type TableRead } from './Table';

/* ---------- Reading the tabs ---------- */

const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const listOf = (text: string) => text.split(/[,|]/).map((part) => part.trim()).filter((part) => part !== '');

/** A Goods row typed by hand: blank status means Active, blank sellable means yes, blank price type follows the price. */
const goodRow = z
  .object({
    good_id: textCell,
    name: textCell,
    category_id: textCell,
    status: textCell,
    sellable: textCell,
    price_type: textCell,
    price: moneyCell,
    unit_label: textCell,
    pieces_per_unit: intCell,
    min_qty: intCell,
    max_qty: intCell,
    qty_step: intCell,
    options_json: jsonCell(z.array(optionGroupSchema), []),
    available_dates: textCell,
    available_weekdays: textCell,
    stock_mode: textCell,
    stock: intCell,
  })
  .transform((row, ctx): Good => {
    const bad = (column: string, message: string) => ctx.addIssue({ code: 'custom', path: [column], message });
    const status = ['Active', 'Hidden', 'Archived'].find((word) => word.toLowerCase() === (row.status || 'active').toLowerCase());
    if (!status) bad('status', 'should be Active, Hidden or Archived');
    const sellable = row.sellable === '' ? true : boolCell.safeParse(row.sellable).data;
    if (sellable === undefined) bad('sellable', 'should be TRUE or FALSE');
    const priceType = (row.price_type || (row.price === null ? 'variable' : 'fixed')).toLowerCase();
    if (!['fixed', 'variable', 'none'].includes(priceType)) bad('price_type', 'should be fixed, variable or none');
    const dates = listOf(row.available_dates).map((text) => dateCell.safeParse(text).data ?? null);
    if (dates.includes(null)) bad('available_dates', 'should be dates like 2026-12-24, separated by commas');
    const weekdays = listOf(row.available_weekdays).map((text) => {
      const word = text.toLowerCase();
      return /^[0-6]$/.test(word) ? Number(word) : WEEKDAYS.indexOf(word.slice(0, 3));
    });
    if (weekdays.some((day) => day < 0)) bad('available_weekdays', 'should be days like Mon, Fri or 0 to 6');
    const stockMode = (row.stock_mode || 'none').toLowerCase();
    if (!['none', 'total', 'per_date'].includes(stockMode)) bad('stock_mode', 'should be none, total or per_date');
    return {
      goodId: row.good_id,
      name: row.name,
      categoryId: row.category_id,
      status: (status ?? 'Active') as Good['status'],
      sellable: sellable ?? false,
      priceType: priceType as Good['priceType'],
      price: row.price,
      unitLabel: row.unit_label,
      piecesPerUnit: row.pieces_per_unit,
      minQty: row.min_qty,
      maxQty: row.max_qty,
      qtyStep: row.qty_step,
      options: row.options_json,
      availableDates: dates.filter((date): date is string => date !== null),
      availableWeekdays: weekdays,
      stockMode: stockMode as Good['stockMode'],
      stock: row.stock,
    };
  })
  .pipe(goodSchema);

function readGoods(env: ShopEnv, action: string): TableRead<Good> {
  const read = readTable(env, 'Goods', goodRow);
  logSkipped(env, action, read);
  return { rows: read.rows.filter((good) => good.goodId !== ''), skipped: read.skipped };
}

const customerRow = z.object({ customer_id: textCell, name: textCell, email: textCell, phone: textCell });

/** A question's choices without their "+5" price add-ons, which come with the order form (D-038). */
const choiceLabel = (option: string) => option.replace(/\s*\+\s*\$?\d+(\.\d{1,2})?\s*$/, '').trim();

const questionRow = z.object({
  question_id: textCell,
  label: textCell,
  type: textCell.transform((text) => text.toLowerCase() || 'text').pipe(z.enum(QUESTION_TYPES)),
  options: textCell,
  required: boolCell,
  scope: textCell,
  sort: intCell,
  active: boolCell,
});

/* ---------- Shared pieces ---------- */

function depositRule(settings: Record<string, string>): DepositRule {
  const mode = (settings.deposit_mode ?? '').trim();
  const value = settings.deposit_value ?? '';
  if (mode === 'none') return { mode, value: 0 };
  if (mode === 'flat') return { mode, value: moneyCell.safeParse(value).data ?? 0 };
  const percent = Number(value.trim());
  return { mode: 'percent', value: value.trim() !== '' && percent >= 0 && percent <= 100 ? percent : 50 };
}

/** Orders that hold a day or stock, other than `skipId`, in the shape the availability logic reads. */
function bookedOrders(env: ShopEnv, skipId: string): Order[] {
  const items = itemsByOrder(env);
  return readTable(env, 'Orders', orderRow)
    .rows.filter((row): row is OrderRow & { due_date: string } => row.order_id !== skipId && row.due_date !== null)
    .map((row) => ({
      orderId: row.order_id,
      orderNumber: row.order_number,
      status: row.status,
      customerName: row.customer_name,
      customerPhone: row.customer_phone,
      dueDate: row.due_date,
      dueTime: row.due_time,
      fulfillment: 'pickup',
      address: '',
      customerNotes: '',
      internalNotes: '',
      total: row.total,
      amountPaid: row.amount_paid ?? 0,
      lines: (items.get(row.order_id) ?? []).map((line) => ({
        goodId: line.good_id || null,
        goodName: line.good_name,
        variant: line.variant,
        qty: line.qty ?? 0,
        unitPrice: line.unit_price,
        itemNote: line.item_note,
      })),
    }));
}

/* ---------- orders.editorData ---------- */

export function getEditorData(payload: unknown, env: ShopEnv): EditorData {
  const { orderId } = parsePayload(ordersEditorDataPayload, payload);
  const settings = readSettings(env);
  const today = shopToday(env, settings);
  const goods = readGoods(env, 'orders.editorData');
  const customers = readTable(env, 'Customers', customerRow);
  const questions = readTable(env, 'FormQuestions', questionRow);
  logSkipped(env, 'orders.editorData', customers);
  logSkipped(env, 'orders.editorData', questions);

  const dateCounts: Record<string, number> = {};
  for (const order of bookedOrders(env, orderId)) {
    if (order.status === 'Canceled' || order.dueDate < today) continue;
    dateCounts[order.dueDate] = (dateCounts[order.dueDate] ?? 0) + 1;
  }

  return {
    today,
    goods: goods.rows.filter((good) => good.status === 'Active' && good.sellable),
    adjustments: listAdjustments(env)
      .adjustments.filter((adjustment) => adjustment.active)
      .map(({ adjId, name, kind, mode, amount, taxable, autoApply }) => ({ adjId, name, kind, mode, amount, taxable, autoApply })),
    questions: questions.rows
      .filter((row) => row.active && row.question_id !== '' && row.label !== '' && ['', 'all'].includes(row.scope.toLowerCase()))
      .sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
      .map((row) => ({
        questionId: row.question_id,
        label: row.label,
        type: row.type,
        options: row.options.split('|').map(choiceLabel).filter((option) => option !== ''),
        required: row.required,
      })),
    customers: customers.rows
      .filter((row) => row.customer_id !== '' && row.name !== '')
      .map((row) => ({ customerId: row.customer_id, name: row.name, email: row.email, phone: row.phone }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    deposit: depositRule(settings),
    rules: readRules(env, settings),
    dateCounts,
    problems: [...goods.skipped, ...customers.skipped, ...questions.skipped],
  };
}

/* ---------- orders.save ---------- */

type SaveInput = z.infer<typeof ordersSavePayload>;

const digits = (text: string) => text.replace(/\D/g, '');
const dollars = (cents: number | null) => (cents === null ? '' : centsToDollars(cents));

/** The customer's ID, matched by email or phone and kept up to date; blank when there's nothing to match on. */
function upsertCustomer(env: ShopEnv, customer: SaveInput['customer'], today: string): string {
  const email = customer.email.toLowerCase();
  const phone = digits(customer.phone);
  if (email === '' && phone.length < 7) return '';
  const now = env.now().toISOString();
  const match = readTable(env, 'Customers', customerRow).rows.find(
    (row) =>
      row.customer_id !== '' &&
      ((email !== '' && row.email.toLowerCase() === email) || (phone.length >= 7 && digits(row.phone) === phone)),
  );
  if (match) {
    updateRow(env, 'Customers', 'customer_id', match.customer_id, {
      name: customer.name,
      email: customer.email || match.email,
      phone: customer.phone || match.phone,
      updated_at: now,
    });
    return match.customer_id;
  }
  const customerId = newId(env, 'cus');
  appendRow(env, 'Customers', {
    customer_id: customerId,
    name: customer.name,
    email: customer.email,
    phone: customer.phone,
    first_order_date: today,
    created_at: now,
    updated_at: now,
  });
  return customerId;
}

/** The next readable order number, like 2026-0042, from the private `order_counter` setting. Call inside the lock. */
function nextOrderNumber(env: ShopEnv, settings: Record<string, string>, today: string): string {
  const count = Math.max(0, intCell.safeParse(settings.order_counter ?? '').data ?? 0) + 1;
  const index = env.tabs.readRows('Settings').findIndex((row) => (row.key ?? '').trim() === 'order_counter');
  if (index >= 0) env.tabs.updateCells('Settings', index, { value: String(count) });
  else appendRow(env, 'Settings', { key: 'order_counter', value: String(count), public: false });
  return `${today.slice(0, 4)}-${String(count).padStart(4, '0')}`;
}

function replaceItems(env: ShopEnv, orderId: string, lines: OrderLine[], dueDate: string, status: string): void {
  const rows = env.tabs.readRows('OrderItems');
  for (let index = rows.length - 1; index >= 0; index -= 1) {
    if ((rows[index]?.order_id ?? '').trim() === orderId) env.tabs.deleteRow('OrderItems', index);
  }
  appendRows(
    env,
    'OrderItems',
    lines.map((line, index) => ({
      order_id: orderId,
      line_no: index + 1,
      good_id: line.goodId ?? '',
      good_name: line.goodName,
      variant: line.variant,
      qty: line.qty,
      unit_price: dollars(line.unitPrice),
      line_total: line.unitPrice === null ? '' : dollars(line.unitPrice * line.qty),
      item_note: line.itemNote,
      due_date: dueDate,
      order_status: status,
    })),
  );
}

/**
 * Prices fixed goods from the Goods tab (never from the request), checks the date and each item against
 * the shop's rules, and saves only when there are no warnings or the baker chose to save anyway.
 */
export function saveOrder(payload: unknown, env: ShopEnv): OrdersSaveData {
  const input = parsePayload(ordersSavePayload, payload);
  return env.withLock((): OrdersSaveData => {
    const settings = readSettings(env);
    const today = shopToday(env, settings);
    const existing = input.orderId === undefined ? null : findOrder(env, input.orderId);
    const goods = new Map(readGoods(env, 'orders.save').rows.map((good) => [good.goodId, good]));
    const others = bookedOrders(env, input.orderId ?? '');
    const warnings: string[] = [];

    if (existing === null || existing.due_date !== input.dueDate) {
      const rules = readRules(env, settings);
      const problem = checkDate(input.dueDate, today, rules, others);
      if (problem) warnings.push(dateProblemText(problem, rules));
    }

    const lines = input.lines.map((line, index): OrderLine => {
      if (line.goodId === null) {
        return { goodId: null, goodName: line.name, variant: '', qty: line.qty, unitPrice: line.unitPrice, itemNote: line.itemNote };
      }
      const good = goods.get(line.goodId);
      if (!good) {
        throw new ShopError('BAD_REQUEST', `Item ${index + 1} isn’t in your Goods tab anymore. Remove it and add it again.`);
      }
      const choices = Object.fromEntries(Object.entries(line.choices).filter(([, label]) => label !== ''));
      const problem = checkGood(good, { date: input.dueDate, qty: line.qty, choices }, others);
      if (problem === 'unknown_option') throw new ShopError('BAD_REQUEST', goodProblemText(problem, good));
      if (problem) warnings.push(goodProblemText(problem, good));
      return {
        goodId: good.goodId,
        goodName: good.name,
        variant: variantText(good.options, choices),
        qty: line.qty,
        unitPrice: good.priceType === 'fixed' ? unitPrice(good, choices) : line.unitPrice,
        itemNote: line.itemNote,
      };
    });

    if (warnings.length > 0 && !input.override) {
      return { saved: false, orderId: existing?.order_id ?? '', orderNumber: existing?.order_number ?? '', warnings };
    }

    const adjustments = listAdjustments(env).adjustments;
    const chosen = input.adjustmentIds.map((id) => {
      const found = adjustments.find((adjustment) => adjustment.adjId === id);
      if (!found) throw new ShopError('BAD_REQUEST', 'One of the taxes, fees or discounts is no longer in your Sheet. Reload and try again.');
      return found;
    });
    const totals = orderTotals(lines, chosen, depositRule(settings));
    const deposit = totals === null ? null : input.depositOverride === null ? totals.depositRequired : Math.min(input.depositOverride, totals.total);
    const amountPaid = existing?.amount_paid ?? 0;
    const status = existing?.status ?? (input.alreadyAgreed ? 'Confirmed' : 'Request');
    const now = env.now().toISOString();

    const values = {
      status,
      customer_id: upsertCustomer(env, input.customer, today),
      customer_name: input.customer.name,
      customer_email: input.customer.email,
      customer_phone: input.customer.phone,
      due_date: input.dueDate,
      due_time: input.dueTime,
      fulfillment: input.fulfillment,
      address: input.address,
      answers_json: JSON.stringify(input.answers.filter((answer) => answer.value !== '')),
      customer_notes: input.customerNotes,
      internal_notes: input.internalNotes,
      subtotal: dollars(totals?.subtotal ?? null),
      adjustments_json: JSON.stringify(totals?.applied ?? []),
      total: dollars(totals?.total ?? null),
      deposit_required: dollars(deposit),
      amount_paid: dollars(amountPaid),
      balance_due: totals === null ? '' : dollars(totals.total - amountPaid),
      updated_at: now,
    };

    let orderId: string;
    let orderNumber: string;
    if (existing) {
      orderId = existing.order_id;
      orderNumber = existing.order_number;
      updateRow(env, 'Orders', 'order_id', orderId, values);
    } else {
      orderId = newId(env, 'ord');
      orderNumber = nextOrderNumber(env, settings, today);
      appendRow(env, 'Orders', { ...values, order_id: orderId, order_number: orderNumber, source: 'manual', created_at: now });
    }
    replaceItems(env, orderId, lines, input.dueDate, status);
    logLine(env, 'info', 'orders.save', `${existing ? 'Changed' : 'Added'} order ${orderNumber} for ${input.customer.name}.`);
    return { saved: true, orderId, orderNumber, warnings };
  });
}
