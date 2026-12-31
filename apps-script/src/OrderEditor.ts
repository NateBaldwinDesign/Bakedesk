/** `orders.editorData` and `orders.save`: the admin order editor (plan Sections 6 and 8, P3-T02 part 2). */
import { z } from 'zod';
import { checkDate, checkGood, stockLeft } from '../../src/logic/availability';
import { optionProblem, optionVariant, savedOptionItemName } from '../../src/logic/goodOptions';
import type { GoodRecord } from '../../src/logic/goodsContracts';
import { goodSchema, type DepositRule, type Good, type Order, type OrderLine } from '../../src/logic/model';
import {
  dateProblemText,
  goodProblemText,
  ordersEditorDataPayload,
  ordersSavePayload,
  QUESTION_TYPES,
  type EditorData,
  type EmailResult,
  type OrdersSaveData,
  type PaidSoFar,
  type FormQuestion,
} from '../../src/logic/orderContracts';
import { boolCell, centsToDollars, intCell, moneyCell, textCell } from '../../src/logic/sheetCells';
import { paymentStatus } from '../../src/logic/payments';
import { paymentDeadline, paymentPolicyDays } from '../../src/logic/paymentDeadline';
import { deliveryAdjustment, orderTotals, unitPrice } from '../../src/logic/totals';
import { amountDueNow } from '../../src/logic/invoice';
import { orderChanges } from '../../src/logic/orderChanges';
import { ShopError, type ShopEnv } from './Env';
import { readDrops } from './Drops';
import { bookedDeliveries, checkArea, isDeliveryFull, offerFor, shopDelivery } from './Delivery';
import { isDelivery } from './OrderPlace';
import { readGoods as readGoodRecords } from './Goods';
import { emailCustomer, longDay, orderEmailLook, orderLink, sendRequestReceived, updatedInvoiceEmail } from './Notify';
import { findOrder, itemsByOrder, orderRow, type OrderRow } from './Orders';
import { newInvoiceToken, paidSoFar } from './Payments';
import { readRules, shopToday } from './Schedule';
import { changeTotalStock, heldQty, qtyByGood, withHeldBack } from './Stock';
import { readSettings } from './Settings';
import { listAdjustments } from './SetupData';
import { appendRow, appendRows, checkTab, logLine, logSkipped, newId, parsePayload, readTable, updateRow, type TableRead } from './Table';
import { isMadeId } from '../../src/logic/newIds';

/* ---------- Reading the tabs ---------- */

/** The goods as the order logic sees them, without the catalog-only details. */
export function readOrderGoods(env: ShopEnv, action: string): TableRead<Good> {
  const read = readGoodRecords(env, action);
  return { rows: read.rows.map((good) => goodSchema.parse(good)), skipped: read.skipped };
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
  scope: textCell.transform((text) => SCOPE_WORDS[text.toLowerCase()] ?? text).pipe(z.enum(['all', 'good', 'category'])),
  scope_ids: textCell,
  sort: intCell,
  active: boolCell,
});

/** The Scope words the baker might type in the Sheet. */
const SCOPE_WORDS: Record<string, FormQuestion['scope']> = { '': 'all', all: 'all', good: 'good', goods: 'good', category: 'category', categories: 'category' };

/** Turns the `scope_ids` cell (IDs or names, split by commas or bars) into IDs; names the Sheet doesn't have are dropped. */
function scopeIds(cell: string, tab: 'Goods' | 'Categories', idColumn: 'good_id' | 'category_id', env: ShopEnv): string[] {
  const known = env.tabs
    .readRows(tab)
    .map((row) => ({ id: (row[idColumn] ?? '').trim(), name: (row.name ?? '').trim().toLowerCase() }))
    .filter((row) => row.id !== '');
  const ids = cell
    .split(/[|,]/)
    .map((part) => part.trim())
    .filter((part) => part !== '')
    .flatMap((part) => (known.find((row) => row.id === part) ?? known.find((row) => row.name === part.toLowerCase()))?.id ?? []);
  return [...new Set(ids)];
}

/** Active questions in `sort` order, each with the goods or categories it's asked for. */
export function readQuestions(env: ShopEnv): TableRead<FormQuestion> {
  const read = readTable(env, 'FormQuestions', questionRow);
  const rows = read.rows
    .filter((row) => row.active && row.question_id !== '' && row.label !== '')
    .sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
    .map((row) => ({
      questionId: row.question_id,
      label: row.label,
      type: row.type,
      options: row.options.split('|').map(choiceLabel).filter((option) => option !== ''),
      required: row.required,
      scope: row.scope,
      scopeIds:
        row.scope === 'good'
          ? scopeIds(row.scope_ids, 'Goods', 'good_id', env)
          : row.scope === 'category'
            ? scopeIds(row.scope_ids, 'Categories', 'category_id', env)
            : [],
    }));
  return { rows, skipped: read.skipped };
}

/* ---------- Shared pieces ---------- */

export function depositRule(settings: Record<string, string>): DepositRule {
  const mode = (settings.deposit_mode ?? '').trim();
  const value = settings.deposit_value ?? '';
  if (mode === 'none') return { mode, value: 0 };
  if (mode === 'flat') return { mode, value: moneyCell.safeParse(value).data ?? 0 };
  const percent = Number(value.trim());
  return { mode: 'percent', value: value.trim() !== '' && percent >= 0 && percent <= 100 ? percent : 50 };
}

/** Orders that hold a day or stock, other than `skipId`, in the shape the availability logic reads. */
export function bookedOrders(env: ShopEnv, skipId: string): Order[] {
  const items = itemsByOrder(env);
  return readTable(env, 'Orders', orderRow)
    // Test orders never use up stock or a day's room (TEST-01).
    .rows.filter((row): row is OrderRow & { due_date: string } => row.order_id !== skipId && row.due_date !== null && !row.is_test)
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
        ...(line.addon_for === null ? {} : { addOnFor: line.addon_for }),
      })),
    }));
}

/* ---------- orders.editorData ---------- */

export function getEditorData(payload: unknown, env: ShopEnv): EditorData {
  const { orderId } = parsePayload(ordersEditorDataPayload, payload);
  const settings = readSettings(env);
  const today = shopToday(env, settings);
  const goods = readGoodRecords(env, 'orders.editorData');
  const records = goods.rows;
  const customers = readTable(env, 'Customers', customerRow);
  const questions = readQuestions(env);
  logSkipped(env, 'orders.editorData', customers);
  logSkipped(env, 'orders.editorData', questions);

  const dateCounts: Record<string, number> = {};
  for (const order of bookedOrders(env, orderId)) {
    if (order.status === 'Canceled' || order.dueDate < today) continue;
    dateCounts[order.dueDate] = (dateCounts[order.dueDate] ?? 0) + 1;
  }

  return {
    today,
    goods: records
      .filter((good) => good.kind !== 'addon' && good.status !== 'Archived')
      .map((good) => ({ ...goodSchema.parse(good), imageUrl: good.imageUrl, kind: good.kind })),
    ...editorAddOns(records),
    adjustments: listAdjustments(env)
      .adjustments.filter((adjustment) => adjustment.active)
      .map(({ adjId, name, kind, mode, amount, taxable, autoApply }) => ({ adjId, name, kind, mode, amount, taxable, autoApply })),
    questions: questions.rows,
    customers: customers.rows
      .filter((row) => row.customer_id !== '' && row.name !== '')
      .map((row) => ({ customerId: row.customer_id, name: row.name, email: row.email, phone: row.phone }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    deposit: { mode: 'percent', value: 100 },
    rules: readRules(env, settings),
    dateCounts,
    problems: [...goods.skipped, ...customers.skipped, ...questions.skipped],
    deliveryFees: {
      shop: shopDelivery(settings).fee,
      drops: Object.fromEntries(
        (env.tabs.headers('Drops') === null ? [] : readDrops(env, 'orders.editorData')).flatMap((drop) => (typeof drop.deliveryFee === 'number' ? [[drop.dropId, drop.deliveryFee]] : [])),
      ),
    },
  };
}

/** Every add-on that isn't Archived, and which add-ons each good offers (ADDON-01). */
function editorAddOns(records: readonly GoodRecord[]): Pick<EditorData, 'addOns' | 'addOnOptions'> {
  const addOnOptions: Record<string, string[]> = {};
  for (const good of records) if (good.kind !== 'addon' && good.addOnIds.length > 0) addOnOptions[good.goodId] = good.addOnIds;
  return {
    addOns: records
      .filter((good) => good.kind === 'addon' && good.status !== 'Archived')
      .map((good) => ({ addOnId: good.goodId, name: good.name, price: good.price, status: good.status })),
    addOnOptions,
  };
}

/* ---------- orders.save ---------- */

const digits = (text: string) => text.replace(/\D/g, '');
const dollars = (cents: number | null) => (cents === null ? '' : centsToDollars(cents));

/** Cents the customer already paid on a new order; refuses choices the order can't support. */
function paidUpfront(paidSoFar: PaidSoFar, total: number | null, deposit: number | null): number {
  switch (paidSoFar) {
    case 'none':
      return 0;
    case 'deposit':
      if (total === null || deposit === null) throw new ShopError('BAD_REQUEST', 'Price every item before recording a deposit.');
      if (deposit <= 0) throw new ShopError('BAD_REQUEST', 'This order has no deposit. Choose “Paid in full” or “Nothing yet”.');
      return deposit;
    case 'full':
      if (total === null) throw new ShopError('BAD_REQUEST', 'Price every item before marking it paid.');
      return total;
  }
}

/** The customer's ID, matched by email or phone and kept up to date; blank when there's nothing to match on. */
export function upsertCustomer(env: ShopEnv, customer: { name: string; email: string; phone: string }, today: string): string {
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
export function nextOrderNumber(env: ShopEnv, settings: Record<string, string>, today: string): string {
  const count = Math.max(0, intCell.safeParse(settings.order_counter ?? '').data ?? 0) + 1;
  const index = env.tabs.readRows('Settings').findIndex((row) => (row.key ?? '').trim() === 'order_counter');
  if (index >= 0) env.tabs.updateCells('Settings', index, { value: String(count) });
  else appendRow(env, 'Settings', { key: 'order_counter', value: String(count), public: false });
  return `${today.slice(0, 4)}-${String(count).padStart(4, '0')}`;
}

export function replaceItems(env: ShopEnv, orderId: string, lines: OrderLine[], dueDate: string, status: string): void {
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
      addon_for: line.addOnFor ?? '',
    })),
  );
}

/** The drop a saved order belongs to: '' for no drop. `undefined` keeps an edited order's drop (ORDER-ONEOFF-01). */
function chosenDrop(env: ShopEnv, dropId: string | null | undefined, existing: { drop_id: string } | null): string {
  if (dropId === undefined) {
    if (existing) return existing.drop_id;
    throw new ShopError('BAD_REQUEST', 'Choose a drop, or No drop.');
  }
  if (dropId === null) return '';
  if (dropId !== existing?.drop_id && !readDrops(env, 'orders.save').some((drop) => drop.dropId === dropId)) {
    throw new ShopError('BAD_REQUEST', 'That drop isn’t in your Sheet anymore. Reload and choose another.');
  }
  return dropId;
}

/** The order being edited; null for a new order, which may bring the ID the baker's phone made for it (D-215). */
function savedOrder(env: ShopEnv, orderId: string | undefined, isNew: boolean): OrderRow | null {
  if (orderId === undefined) return null;
  if (isNew) {
    checkTab(env, 'Orders');
    if (!env.tabs.readRows('Orders').some((row) => (row.order_id ?? '').trim() === orderId)) {
      if (!isMadeId('ord', orderId)) throw new ShopError('BAD_REQUEST', 'That new order’s ID isn’t valid.');
      return null;
    }
  }
  return findOrder(env, orderId);
}

/**
 * Prices fixed goods from the Goods tab (never from the request), checks the date and each item against
 * the shop's rules, and saves only when there are no warnings or the baker chose to save anyway.
 */
export function saveOrder(payload: unknown, env: ShopEnv): OrdersSaveData {
  const input = parsePayload(ordersSavePayload, payload);
  // Looked up before the lock, so a slow answer never holds up other orders.
  const areaWarning = deliveryAreaWarning(env, input);
  return env.withLock((): OrdersSaveData => {
    const settings = readSettings(env);
    const today = shopToday(env, settings);
    const existing = savedOrder(env, input.orderId, input.isNew === true);
    // The phone sent this new order before and it saved; answer the same without saving or emailing again (D-215).
    if (existing && input.isNew) return { saved: true, orderId: existing.order_id, orderNumber: existing.order_number, warnings: [], email: 'off' };
    // A new order picks a drop or no drop; an edit may move it (NAV-DROPS-01, ORDER-ONEOFF-01).
    const dropId = chosenDrop(env, input.dropId, existing);
    if (!existing && input.paidSoFar === 'deposit') throw new ShopError('BAD_REQUEST', 'Create the order with Nothing yet, then record the actual partial payment on its order page.');
    // A test order never holds stock (TEST-01).
    const holdsStock = existing?.status !== 'Canceled' && existing?.is_test !== true;
    const held = existing && holdsStock ? heldQty(env, existing.order_id) : new Map<string, number>();
    // The order's own stock counts as available while it's being edited.
    const goods = withHeldBack(new Map(readOrderGoods(env, 'orders.save').rows.map((good) => [good.goodId, good])), held);
    const others = bookedOrders(env, input.orderId ?? '');
    const warnings: string[] = [];
    // Keep saved choice snapshots and their agreed prices, including legacy price-changing choices.
    const oldItems = existing ? (itemsByOrder(env).get(existing.order_id) ?? []) : [];
    const savedVariants = new Map(
      oldItems
        .filter((item) => item.variant !== '')
        .map((item) => [`${item.good_id}\n${item.variant}`, item.unit_price]),
    );

    if (existing === null || existing.due_date !== input.dueDate) {
      const rules = readRules(env, settings);
      const problem = checkDate(input.dueDate, today, rules, others);
      if (problem) warnings.push(dateProblemText(problem, rules));
    }

    const records = new Map(readGoodRecords(env, 'orders.save').rows.map((good) => [good.goodId, good]));
    const keptAddOns = addOnsOnOrder(oldItems);
    const addOnQty = new Map<string, number>();
    const lines: OrderLine[] = [];
    input.lines.forEach((line, index) => {
      if (line.goodId === null) {
        lines.push({ goodId: null, goodName: line.name, variant: '', qty: line.qty, unitPrice: line.unitPrice, itemNote: line.itemNote });
        return;
      }
      const good = goods.get(line.goodId);
      if (!good) {
        throw new ShopError('BAD_REQUEST', `Item ${index + 1} isn’t in your Goods tab anymore. Remove it and add it again.`);
      }
      const problem = checkGood(good, { date: input.dueDate, qty: line.qty }, others);
      // The baker may add Hidden and not-for-sale goods to an order she adds herself (ORDER-ONEOFF-01).
      if (problem && !(problem === 'not_sold' && good.status !== 'Archived')) warnings.push(goodProblemText(problem, good));
      const saved = line.option === undefined ? savedVariants.get(`${good.goodId}\n${line.variant}`) : undefined;
      if (saved === undefined) {
        const problem = optionProblem(good, line.option);
        if (problem) throw new ShopError('BAD_REQUEST', problem);
      }
      lines.push({
        goodId: good.goodId,
        goodName: good.name,
        variant: line.option ? optionVariant(line.option) : saved === undefined ? '' : line.variant,
        qty: line.qty,
        unitPrice: good.priceType === 'fixed' ? (saved ?? unitPrice(good)) : line.unitPrice,
        itemNote: line.itemNote,
      });
      const lineNo = lines.length;
      for (const addOnId of line.addOnIds) {
        const addOn = records.get(addOnId);
        const priced = goods.get(addOnId);
        if (!addOn || !priced || addOn.kind !== 'addon') {
          throw new ShopError('BAD_REQUEST', `An add-on on item ${index + 1} isn’t in your Goods tab anymore. Take it off and try again.`);
        }
        // An add-on already on this good stays, even if it's now Hidden or no longer offered; a new one must be offered.
        const offered = addOn.status === 'Active' && (records.get(good.goodId)?.addOnIds ?? []).includes(addOnId);
        if (!offered && !keptAddOns.has(`${good.goodId}\n${addOnId}`)) {
          throw new ShopError('BAD_REQUEST', `${addOn.name} isn’t offered on ${good.name}. Add it to the good’s Add-on options first.`);
        }
        addOnQty.set(addOnId, (addOnQty.get(addOnId) ?? 0) + line.qty);
        lines.push({ goodId: addOn.goodId, goodName: addOn.name, variant: '', qty: line.qty, unitPrice: unitPrice(priced), itemNote: '', addOnFor: lineNo });
      }
    });
    for (const good of goods.values()) {
      if (!good.options?.length) continue;
      const qty = lines.filter((line) => line.goodId === good.goodId).reduce((sum, line) => sum + line.qty, 0);
      if (good.maxQty !== null && qty > good.maxQty) warnings.push(goodProblemText('too_many', good));
      const left = stockLeft(good, input.dueDate, others);
      if (left !== null && qty > left) warnings.push(goodProblemText('out_of_stock', good));
    }
    for (const [addOnId, qty] of addOnQty) {
      const addOn = goods.get(addOnId);
      const left = addOn ? stockLeft(addOn, input.dueDate, others) : null;
      if (addOn && left !== null && qty > left) warnings.push(goodProblemText('out_of_stock', addOn));
    }

    warnings.push(...areaWarning, ...deliveryLimitWarning(env, settings, input, dropId, existing));

    if (warnings.length > 0 && !input.override) {
      return { saved: false, orderId: existing?.order_id ?? '', orderNumber: existing?.order_number ?? '', warnings };
    }

    const adjustments = listAdjustments(env).adjustments;
    const chosen = input.adjustmentIds.map((id) => {
      const found = adjustments.find((adjustment) => adjustment.adjId === id);
      if (!found) throw new ShopError('BAD_REQUEST', 'One of the taxes, fees or discounts is no longer in your Sheet. Reload and try again.');
      return found;
    });
    const deliveryFee = input.fulfillment !== 'delivery' ? null : input.deliveryFee !== undefined ? input.deliveryFee : (existing?.delivery_fee ?? null);
    const totals = orderTotals(lines, [...chosen, ...deliveryAdjustment(deliveryFee)], { mode: 'percent', value: 100 });
    const deposit = totals?.total ?? null;
    const upfront = existing ? 0 : paidUpfront(input.paidSoFar, totals?.total ?? null, deposit);
    const amountPaid = existing ? paidSoFar(env, existing.order_id) : upfront;
    const status = paymentStatus(existing?.status ?? 'Request', totals?.total ?? null, amountPaid);
    const paymentDueDate = input.paymentDueDate !== undefined
      ? input.paymentDueDate
      : existing ? existing.payment_due_date : paymentDeadline(input.dueDate, paymentPolicyDays(settings.payment_policy_days));
    const now = env.now().toISOString();

    const values = {
      status,
      customer_id: upsertCustomer(env, input.customer, today),
      customer_name: input.customer.name,
      customer_email: input.customer.email,
      customer_phone: input.customer.phone,
      due_date: input.dueDate,
      payment_due_date: paymentDueDate ?? '',
      ...(existing && paymentDueDate !== existing.payment_due_date ? { payment_reminded_at: '', payment_overdue_alerted_at: '' } : {}),
      // A new date needs its own "ready for pickup" email (DROP-PICKUP-01).
      ...(existing && existing.pickup_ready_sent_at !== '' && input.dueDate !== existing.due_date ? { pickup_ready_sent_at: '' } : {}),
      due_time: input.dueTime,
      fulfillment: input.fulfillment,
      address: input.address,
      delivery_fee: dollars(deliveryFee),
      answers_json: JSON.stringify(input.answers.filter((answer) => answer.value !== '')),
      customer_notes: input.customerNotes,
      internal_notes: input.internalNotes,
      subtotal: dollars(totals?.subtotal ?? null),
      adjustments_json: JSON.stringify(totals?.applied ?? []),
      total: dollars(totals?.total ?? null),
      deposit_required: dollars(existing ? existing.deposit_required : deposit),
      amount_paid: dollars(amountPaid),
      balance_due: totals === null ? '' : dollars(totals.total - amountPaid),
      ...(status === 'Paid' && existing?.status !== 'Paid' ? { paid_at: now } : status === 'Request' ? { paid_at: '' } : {}),
      updated_at: now,
      ...(existing && dropId !== existing.drop_id ? { drop_id: dropId } : {}),
    };

    let orderId: string;
    let orderNumber: string;
    let invoiceToken = existing?.invoice_token ?? '';
    if (existing) {
      orderId = existing.order_id;
      orderNumber = existing.order_number;
      updateRow(env, 'Orders', 'order_id', orderId, values);
    } else {
      orderId = input.orderId ?? newId(env, 'ord');
      orderNumber = nextOrderNumber(env, settings, today);
      invoiceToken = newInvoiceToken(env);
      appendRow(env, 'Orders', {
        ...values,
        order_id: orderId,
        order_number: orderNumber,
        drop_id: dropId,
        source: 'manual',
        invoice_token: invoiceToken,
        invoice_sent_at: totals !== null && totals.total > 0 ? now : '',
        created_at: now,
      });
      if (upfront > 0) {
        appendRow(env, 'Payments', {
          payment_id: newId(env, 'pay'),
          order_id: orderId,
          date: today,
          amount: centsToDollars(upfront),
          method: input.paidMethod,
          note: 'Recorded when the order was added',
          created_at: now,
        });
      }
    }
    if (holdsStock) {
      const change = qtyByGood(lines.map((line) => ({ goodId: line.goodId ?? '', qty: line.qty })));
      for (const [goodId, qty] of held) change.set(goodId, (change.get(goodId) ?? 0) - qty);
      changeTotalStock(env, change, 'orders.save', orderNumber);
    }
    replaceItems(env, orderId, lines, input.dueDate, status);
    logLine(env, 'info', 'orders.save', `${existing ? 'Changed' : 'Added'} order ${orderNumber} for ${input.customer.name}.`);
    const email = existing
      ? emailUpdatedInvoice(env, settings, input, existing, oldItems, lines, totals?.total ?? null, deposit)
      : input.email
        ? sendRequestReceived(env, settings, {
          email: input.customer.email,
          name: input.customer.name,
          dueDate: input.dueDate,
          paymentDueDate: paymentDueDate ?? '',
          orderNumber,
          orderToken: invoiceToken,
          total: totals?.total ?? null,
          lines,
          test: false,
        }, input.siteUrl)
        : 'off';
    return { saved: true, orderId, orderNumber, warnings, email };
  });
}

/**
 * The baker may deliver anywhere she likes, so an address outside her area is only a warning (DELIVERY-01). An address
 * already on the order isn't looked up again.
 */
function deliveryAreaWarning(env: ShopEnv, input: z.output<typeof ordersSavePayload>): string[] {
  if (input.fulfillment !== 'delivery' || input.address === '' || input.override) return [];
  const settings = readSettings(env);
  if (!shopDelivery(settings).hasArea) return [];
  const saved = input.orderId === undefined ? undefined : env.tabs.readRows('Orders').find((row) => (row.order_id ?? '').trim() === input.orderId);
  if (saved && (saved.fulfillment ?? '').trim().toLowerCase() === 'delivery' && (saved.address ?? '').trim() === input.address) return [];
  switch (checkArea(env, settings, input.address)) {
    case 'inside':
      return [];
    case 'outside':
      return ['This address is outside your delivery area.'];
    case 'notFound':
      return ['We couldn’t find this address, so check it’s right.'];
    case 'unavailable':
      return ['We couldn’t check whether this address is in your delivery area.'];
  }
}

/** A plain warning when the drop, or the day, already has as many deliveries as the baker set. */
function deliveryLimitWarning(env: ShopEnv, settings: Record<string, string>, input: z.output<typeof ordersSavePayload>, dropId: string, existing: OrderRow | null): string[] {
  if (input.fulfillment !== 'delivery' || existing?.is_test === true) return [];
  const same = existing !== null && isDelivery(existing) && existing.drop_id === dropId && (dropId !== '' || existing.due_date === input.dueDate);
  if (same) return [];
  const drop = dropId === '' ? null : readDrops(env, 'orders.save').find((candidate) => candidate.dropId === dropId);
  const offer = offerFor(settings, drop);
  if (!isDeliveryFull(offer, bookedDeliveries(env, new Set(), existing?.order_id), dropId, input.dueDate)) return [];
  return [`${dropId === '' ? 'That day' : 'This drop'} already has all of its deliveries (${offer.limit}).`];
}

/** "goodId\naddOnId" for each add-on already on the order, so the baker can keep one that's no longer offered. */
function addOnsOnOrder(items: readonly { good_id: string; addon_for: number | null }[]): Set<string> {
  return new Set(
    items.flatMap((item) => {
      const parent = item.addon_for === null ? undefined : items[item.addon_for - 1];
      return parent ? [`${parent.good_id}\n${item.good_id}`] : [];
    }),
  );
}

/**
 * Emails the customer what changed (OR-04, D-115), only when the baker asked, the order isn't canceled or unpriced,
 * and something the customer sees changed. It no longer waits for the invoice to have been sent (ORDER-EMAIL-01).
 */
function emailUpdatedInvoice(
  env: ShopEnv,
  settings: ReturnType<typeof readSettings>,
  input: z.output<typeof ordersSavePayload>,
  was: OrderRow,
  oldItems: { good_name: string; variant: string; qty: number | null }[],
  lines: OrderLine[],
  total: number | null,
  deposit: number | null,
): EmailResult {
  if (!input.email || was.status === 'Canceled' || total === null) return 'off';
  const changes = orderChanges(
    {
      dueDate: was.due_date,
      dueTime: was.due_time,
      fulfillment: was.fulfillment,
      address: was.address,
      items: oldItems.map((item) => ({ name: savedOptionItemName(item.good_name, item.variant), qty: item.qty ?? 0 })),
      total: was.total,
      deposit: was.deposit_required,
    },
    {
      dueDate: input.dueDate,
      dueTime: input.dueTime,
      fulfillment: input.fulfillment,
      address: input.address,
      items: lines.map((line) => ({ name: savedOptionItemName(line.goodName, line.variant), qty: line.qty })),
      total,
      deposit: was.deposit_required,
    },
  );
  if (input.paymentDueDate !== undefined && input.paymentDueDate !== was.payment_due_date) {
    changes.push(['Payment deadline', input.paymentDueDate ? longDay(input.paymentDueDate) : 'Not set']);
  }
  if (changes.length === 0) return 'off';
  const look = orderEmailLook(env, settings, was);
  const deadline = input.paymentDueDate !== undefined ? input.paymentDueDate : was.payment_due_date;
  const content = updatedInvoiceEmail(look, {
    customerName: input.customer.name,
    orderNumber: was.order_number,
    changes,
    total,
    amountDue: amountDueNow({ total, deposit, paid: paidSoFar(env, was.order_id) }),
    paymentDueDate: deadline,
    paymentOverdue: Boolean(deadline && deadline < shopToday(env, settings)),
    link: orderLink(input.siteUrl, was.invoice_token),
  });
  return emailCustomer(env, input.customer.email, look, content, `the updated invoice for order ${was.order_number}`);
}
