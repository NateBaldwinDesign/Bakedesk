/**
 * `order.submit`: a customer's request from the storefront (plan Sections 5.4, 6 and 10.1, P5-T01 part 3).
 * Anyone can call it, so the script trusts nothing it is sent: it re-reads the goods, recomputes every
 * price and checks the day, stock and abuse limits inside the lock.
 * Inspiration photos are saved after the request is written, so a refused request never fills the baker's Drive.
 * Questions can be for certain goods or categories (P5-T02).
 * A drop order uses the drop's pickup day and owes the full amount once the baker reviews it and sends its invoice (D-175).
 * A delivery order is checked against the baker's area, limit, fee and notes again here (DELIVERY-01).
 * With the test link's code (TEST-01) it makes a test order: no abuse limits, requests always on, test drops open, and
 * nothing counted against stock.
 */
import { newlySoldOut } from '../../src/logic/soldOut';
import { optionProblem, optionVariant } from '../../src/logic/goodOptions';
import { paymentDeadline, paymentOverdue, paymentPolicyDays } from '../../src/logic/paymentDeadline';
import { itemText } from '../../src/logic/printCenter';
import { offeredAddOns } from '../../src/logic/addOns';
import type { GoodRecord } from '../../src/logic/goodsContracts';
import { alertOwner } from './Alerts';
import { checkDate, checkGood, stockLeft } from '../../src/logic/availability';
import type { DeliveryResult } from '../../src/logic/deliveryContracts';
import type { Drop } from '../../src/logic/dropContracts';
import { dropGood, lockedGoodIds } from '../../src/logic/drops';
import type { Good, OrderLine } from '../../src/logic/model';
import { goodProblemText } from '../../src/logic/orderContracts';
import { questionsFor } from '../../src/logic/questions';
import { boolCell, centsToDollars } from '../../src/logic/sheetCells';
import { orderSubmitPayload, phoneDigits, requestDateText, MIN_FILL_MS, type OrderSubmitData, type OrderSubmitInput } from '../../src/logic/storefrontContracts';
import { deliveryAdjustment, orderTotals, unitPrice } from '../../src/logic/totals';
import { orderPhotosFolder } from './DriveFolders';
import { droppedQty, dropOpen, readDrops, testDropIds } from './Drops';
import { bookedDeliveries, checkArea, isDeliveryFull, offerFor } from './Delivery';
import { ShopError, type ShopEnv } from './Env';
import { readGoods } from './Goods';
import { bookedOrders, nextOrderNumber, readQuestions, replaceItems, upsertCustomer } from './OrderEditor';
import { readRules, shopToday } from './Schedule';
import { checkoutInvoice } from './Invoice';
import type { InvoiceData } from '../../src/logic/invoiceContracts';
import { sendRequestReceived } from './Notify';
import { newInvoiceToken } from './Payments';
import { changeTotalStock } from './Stock';
import { clearStorefrontCache, readSettings } from './Settings';
import { listAdjustments } from './SetupData';
import { appendRow, logLine, newId, parsePayload, updateRow } from './Table';
import { isTestCode } from './TestMode';

/** Plan Section 5.4: one request a minute per email or phone, and 60 a day for the whole shop. */
const PER_CONTACT_SECONDS = 60;
const PER_DAY = 60;
const DAY_MS = 24 * 60 * 60 * 1000;
/** At most this many request-received emails to one address a day (REQ-EMAIL-02), so the public form can't be used to flood someone. */
export const REQUEST_EMAILS_PER_DAY = 4;

const DROPPED: OrderSubmitData = { orderNumber: '', total: null, orderToken: '' };
const yes = (text: string | undefined) => boolCell.safeParse(text ?? '').data ?? false;
const dollars = (cents: number | null) => (cents === null ? '' : centsToDollars(cents));

function contactKeys(env: ShopEnv, customer: OrderSubmitInput['customer']): string[] {
  const keys: string[] = [];
  const email = customer.email.toLowerCase();
  const phone = phoneDigits(customer.phone);
  if (email !== '') keys.push(`submit:e:${env.sha256Hex(email)}`);
  if (phone.length >= 7) keys.push(`submit:p:${env.sha256Hex(phone)}`);
  return keys;
}

const isTestRow = (row: Record<string, string>) => boolCell.safeParse(row.is_test ?? '').data === true;

function checkRateLimits(env: ShopEnv, keys: readonly string[]): void {
  if (keys.some((key) => env.cache.get(key) !== null)) {
    throw new ShopError('RATE_LIMITED', 'We just got an order from you. Please wait a minute before sending another.');
  }
  const since = env.now().getTime() - DAY_MS;
  const today = env.tabs
    .readRows('Orders')
    .filter((row) => (row.source ?? '').trim() === 'storefront' && !isTestRow(row) && Date.parse(row.created_at ?? '') >= since).length;
  if (today >= PER_DAY) {
    throw new ShopError('RATE_LIMITED', 'We’ve had a lot of orders today. Please try again tomorrow, or contact us directly.');
  }
}

/**
 * The answers to the questions this request is asked (shop-wide ones plus those for its goods or their categories),
 * in order, refusing missing required answers and unknown choices. Answers to other questions are dropped.
 * Questions are part of a customization request, so none are asked unless a good in it allows one (SF-CHECKOUT-01).
 */
function checkAnswers(env: ShopEnv, input: OrderSubmitInput): { label: string; value: string }[] {
  const given = new Map(input.answers.map((answer) => [answer.questionId, answer.value]));
  const goods = new Map(readGoods(env, 'order.submit').rows.map((good) => [good.goodId, good]));
  if (!input.lines.some((line) => goods.get(line.goodId)?.allowInspirationPhotos === true)) return [];
  const inRequest = input.lines.map((line) => ({ goodId: line.goodId, categoryId: goods.get(line.goodId)?.categoryId ?? '' }));
  return questionsFor(readQuestions(env).rows, inRequest).flatMap((question) => {
    const value = given.get(question.questionId) ?? '';
    if (value === '') {
      if (question.required) throw new ShopError('BAD_REQUEST', `Please answer “${question.label}”.`);
      return [];
    }
    if (question.type === 'choice' && !question.options.includes(value)) {
      throw new ShopError('BAD_REQUEST', `Please choose one of the answers for “${question.label}”.`);
    }
    return [{ label: question.label, value }];
  });
}

const STOCK_PROBLEMS = new Set(['not_sold', 'not_on_date', 'not_on_weekday', 'out_of_stock']);

/**
 * Prices each line from the Goods tab and checks it, including all lines of one good together against its stock.
 * Also says whether any chosen good takes inspiration photos.
 */
function priceLines(
  env: ShopEnv,
  input: OrderSubmitInput,
  others: ReturnType<typeof bookedOrders>,
  sale: { drop: Drop | null; locked: ReadonlySet<string> },
): { lines: OrderLine[]; used: Map<Good, number>; photosAllowed: boolean } {
  const records = new Map(readGoods(env, 'order.submit').rows.map((good) => [good.goodId, good]));
  const goods = new Map<string, Good>(records);
  if (sale.drop) {
    for (const item of sale.drop.goods) {
      const good = records.get(item.goodId);
      if (good) goods.set(item.goodId, dropGood(good, item));
    }
  }
  const used = new Map<Good, number>();
  const lines: OrderLine[] = [];
  for (const line of input.lines) {
    const good = goods.get(line.goodId);
    if (!good) throw new ShopError('CONFLICT', 'Something in your cart isn’t on the menu anymore. Please check your cart.');
    const optionError = optionProblem(good, line.option);
    if (optionError) throw new ShopError('CONFLICT', `${optionError} Please remove it from your cart and add it again.`);
    if (sale.drop && !sale.drop.goods.some((item) => item.goodId === good.goodId)) {
      throw new ShopError('BAD_REQUEST', `${good.name} isn’t part of this drop. Please order it on its own.`);
    }
    if (!sale.drop && sale.locked.has(good.goodId)) {
      throw new ShopError('CONFLICT', `${good.name} is only sold in the drop right now. Please order it there.`);
    }
    const problem = checkGood(good, { date: input.dueDate, qty: line.qty }, others);
    if (problem) throw new ShopError(STOCK_PROBLEMS.has(problem) ? 'CONFLICT' : 'BAD_REQUEST', goodProblemText(problem, good));
    if (line.note !== '' && records.get(good.goodId)?.allowCustomerNotes !== true) {
      throw new ShopError('CONFLICT', `${good.name} doesn’t accept customer notes. Please remove it from your cart and add it again without a note.`);
    }
    used.set(good, (used.get(good) ?? 0) + line.qty);
    lines.push({ goodId: good.goodId, goodName: good.name, variant: line.option ? optionVariant(line.option) : '', qty: line.qty, unitPrice: unitPrice(good), itemNote: line.note });
    const lineNo = lines.length;
    const record = records.get(good.goodId);
    const chosen = chosenAddOns(record, (line.addOnIds ?? []).filter((id) => records.get(id)?.alwaysIncluded !== true), records);
    const gifts = includedAddOns(record, records).filter((addOn) => {
      const left = stockLeft(addOn, input.dueDate, others);
      return left === null || (used.get(addOn) ?? 0) + line.qty <= left;
    });
    const order = record?.addOnIds ?? [];
    const addOns = [...chosen, ...gifts].sort((a, b) => order.indexOf(a.goodId) - order.indexOf(b.goodId));
    for (const addOn of addOns) {
      used.set(addOn, (used.get(addOn) ?? 0) + line.qty);
      lines.push({ goodId: addOn.goodId, goodName: addOn.name, variant: '', qty: line.qty, unitPrice: unitPrice(addOn), itemNote: '', addOnFor: lineNo });
    }
  }
  for (const [good, qty] of used) {
    if (good.options?.length && good.maxQty !== null && qty > good.maxQty) {
      throw new ShopError('BAD_REQUEST', goodProblemText('too_many', good));
    }
    const left = stockLeft(good, input.dueDate, others);
    if (left !== null && qty > left) throw new ShopError('CONFLICT', goodProblemText('out_of_stock', good));
  }
  if (sale.drop) checkDropCounts(env, sale.drop, used);
  const photosAllowed = input.lines.some((line) => records.get(line.goodId)?.allowInspirationPhotos === true);
  return { lines, used, photosAllowed };
}

/**
 * The add-ons a customer ticked on a good (ADDON-01), checked against the Sheet: each must still be offered on that
 * good and Active. Their price comes from the Sheet, and they're the same number as the good.
 */
function chosenAddOns(good: GoodRecord | undefined, addOnIds: readonly string[], records: ReadonlyMap<string, GoodRecord>): GoodRecord[] {
  return addOnIds.map((addOnId) => {
    const addOn = records.get(addOnId);
    if (!good || !addOn || addOn.kind !== 'addon' || addOn.status !== 'Active' || !good.addOnIds.includes(addOnId)) {
      throw new ShopError('CONFLICT', `An add-on you chose${good ? ` for ${good.name}` : ''} isn’t offered anymore. Please check your cart.`);
    }
    if (addOn.price === null) throw new ShopError('CONFLICT', `${addOn.name} needs a price first. Please contact the shop.`);
    return addOn;
  });
}

/**
 * The free gifts a good comes with (ADDON-02): Active, Always included add-ons it offers. Added whether or not the
 * browser sent them; one that's run out is left off quietly rather than refusing the order.
 */
function includedAddOns(good: GoodRecord | undefined, records: ReadonlyMap<string, GoodRecord>): GoodRecord[] {
  return good ? offeredAddOns(good, [...records.values()]).filter((addOn) => addOn.alwaysIncluded === true) : [];
}

/** Each good's count in the drop, across all its orders so far. */
function checkDropCounts(env: ShopEnv, drop: Drop, used: ReadonlyMap<Good, number>): void {
  const ordered = droppedQty(env, testDropIds([drop])).get(drop.dropId) ?? {};
  for (const [good, qty] of used) {
    const cap = drop.goods.find((item) => item.goodId === good.goodId)?.qty ?? null;
    if (cap === null) continue;
    const left = Math.max(0, cap - (ordered[good.goodId] ?? 0));
    if (qty > left) {
      throw new ShopError('CONFLICT', left === 0 ? `${good.name} is sold out in this drop.` : `Only ${left} ${good.name} left in this drop. Please lower the amount.`);
    }
  }
}

/** The open drop this order is for, checked against its day; null for a regular request. */
function dropFor(input: OrderSubmitInput, drops: readonly Drop[], today: string, test: boolean): Drop | null {
  if (!input.dropId) return null;
  const drop = drops.find((candidate) => candidate.dropId === input.dropId);
  if (!drop || !dropOpen(drop, today, test)) throw new ShopError('CONFLICT', 'This drop isn’t open for orders. Please check the shop page.');
  if (input.dueDate !== drop.pickupDate) throw new ShopError('BAD_REQUEST', 'Drop orders are for the drop’s pickup day. Please refresh the page.');
  return drop;
}

/** Whether a delivery order's address is in the area as saved now; null when there's nothing worth looking up. */
function deliveryAreaBefore(env: ShopEnv, input: OrderSubmitInput): { area: string; result: DeliveryResult } | null {
  if (input.fulfillment !== 'delivery' || input.address === '') return null;
  const settings = readSettings(env);
  const drop = input.dropId ? readDrops(env, 'order.submit').find((candidate) => candidate.dropId === input.dropId) : null;
  if (drop === undefined || !offerFor(settings, drop).offered) return null;
  return { area: settings.delivery_area_json ?? '', result: checkArea(env, settings, input.address) };
}

/** Checks everything about a delivery order (DELIVERY-01) and returns the real fee in cents. Call inside the lock, so two people can't take the last spot. */
function checkedDelivery(
  env: ShopEnv,
  settings: Record<string, string>,
  input: OrderSubmitInput,
  drop: Drop | null,
  checked: { area: string; result: DeliveryResult } | null,
): number {
  const offer = offerFor(settings, drop);
  if (!offer.offered) throw new ShopError('CONFLICT', 'Delivery isn’t available right now. Please choose pickup.');
  if (input.address === '') throw new ShopError('BAD_REQUEST', 'Please add the delivery address.');
  if (input.deliveryNotesAccepted !== true) throw new ShopError('BAD_REQUEST', 'Please read and tick the delivery notes before sending your order.');
  if (isDeliveryFull(offer, bookedDeliveries(env, testDropIds(drop ? [drop] : [])), drop?.dropId ?? '', input.dueDate)) {
    throw new ShopError('CONFLICT', 'Delivery just filled up. Pickup is still available.');
  }
  if (!checked || checked.area !== (settings.delivery_area_json ?? '') || checked.result === 'unavailable') {
    throw new ShopError('CONFLICT', 'We can’t check addresses right now. Please try again, or choose pickup.');
  }
  if (checked.result === 'notFound') throw new ShopError('CONFLICT', 'We couldn’t find that address. Please check it, or choose pickup.');
  if (checked.result !== 'inside') throw new ShopError('CONFLICT', 'We’re sorry, we don’t deliver there yet. Pickup is still available.');
  if (input.deliveryFee !== offer.fee) {
    throw new ShopError('CONFLICT', `The delivery fee is now ${offer.fee === 0 ? 'free' : `$${centsToDollars(offer.fee)}`}. Please check your total and send your order again.`);
  }
  return offer.fee;
}

/** Saves each photo in Drive, skipping any that fail (noted in the Log) so the request itself is never lost. */
function savePhotos(env: ShopEnv, folderId: string, orderNumber: string, photos: readonly string[]): string[] {
  return photos.flatMap((photo, index) => {
    try {
      return [env.drive.saveImage(folderId, `${orderNumber}-photo-${index + 1}.jpg`, photo)];
    } catch (error) {
      logLine(env, 'warn', 'order.submit', `Request ${orderNumber}: photo ${index + 1} couldn't be saved in Drive (${String(error)}).`);
      return [];
    }
  });
}

export function submitOrder(payload: unknown, env: ShopEnv): OrderSubmitData {
  const input = parsePayload(orderSubmitPayload, payload);
  if (input.website.trim() !== '' || input.elapsedMs < MIN_FILL_MS) return DROPPED;

  // Looked up before the lock, so a slow answer never holds up other orders (DELIVERY-01).
  const checkedArea = deliveryAreaBefore(env, input);
  const written = env.withLock(() => {
    const settings = readSettings(env);
    const today = shopToday(env, settings);
    const test = isTestCode(settings, input.testCode);
    const keys = test ? [] : contactKeys(env, input.customer);
    if (!test) checkRateLimits(env, keys);

    const others = bookedOrders(env, '');
    const drops = readDrops(env, 'order.submit');
    const drop = dropFor(input, drops, today, test);
    if (!drop && !test && !yes(settings.storefront_requests)) {
      throw new ShopError('BAD_REQUEST', 'We’re taking orders by message right now. Tap Message to order on any item.');
    }
    // Test mode works while the shop is paused, so the baker can try things before opening (TEST-01).
    const rules = test ? { ...readRules(env, settings), paused: false } : readRules(env, settings);
    // A drop has its own day, so only a pause stops it; lead time, full days and blocked dates are for requests.
    const dateProblem = drop ? (rules.paused ? 'paused' : null) : checkDate(input.dueDate, today, rules, others);
    if (dateProblem) throw new ShopError('UNAVAILABLE_DATE', requestDateText(dateProblem));
    const paymentDueDate = paymentDeadline(input.dueDate, paymentPolicyDays(settings.payment_policy_days));
    if (paymentOverdue(paymentDueDate, today)) {
      throw new ShopError('UNAVAILABLE_DATE', `Ordering is closed for this ${input.fulfillment === 'delivery' ? 'delivery' : 'pickup'} date. Please choose another date or contact the shop.`);
    }

    const deliveryFee = input.fulfillment === 'delivery' ? checkedDelivery(env, settings, input, drop, checkedArea) : null;
    if (yes(settings.terms_required) && !input.termsAccepted) {
      throw new ShopError('BAD_REQUEST', 'Please agree to the terms before sending your request.');
    }
    const answers = checkAnswers(env, input);
    const { lines, used, photosAllowed } = priceLines(env, input, others, { drop, locked: lockedGoodIds(drops, today) });

    const automatic = listAdjustments(env).adjustments.filter((adjustment) => adjustment.active && adjustment.autoApply);
    const totals = orderTotals(lines, [...automatic, ...deliveryAdjustment(deliveryFee)], { mode: 'percent', value: 100 });
    if (drop && totals === null) throw new ShopError('CONFLICT', 'Something in this drop needs a price first. Please contact the shop.');
    const status = 'Request';
    const now = env.now().toISOString();
    const orderId = newId(env, 'ord');
    const orderNumber = nextOrderNumber(env, settings, today);
    const orderToken = newInvoiceToken(env);
    appendRow(env, 'Orders', {
      order_id: orderId,
      order_number: orderNumber,
      status,
      source: 'storefront',
      customer_id: upsertCustomer(env, input.customer, today),
      customer_name: input.customer.name,
      customer_email: input.customer.email,
      customer_phone: input.customer.phone,
      due_date: input.dueDate,
      fulfillment: input.fulfillment,
      address: input.fulfillment === 'delivery' ? input.address : '',
      delivery_fee: dollars(deliveryFee),
      delivery_notes_accepted_at: deliveryFee === null ? '' : now,
      answers_json: JSON.stringify(answers),
      // Notes come only with a customization request (SF-CHECKOUT-01).
      customer_notes: photosAllowed ? input.notes : '',
      subtotal: dollars(totals?.subtotal ?? null),
      adjustments_json: JSON.stringify(totals?.applied ?? []),
      total: dollars(totals?.total ?? null),
      deposit_required: dollars(totals?.depositRequired ?? null),
      amount_paid: dollars(0),
      balance_due: dollars(totals?.total ?? null),
      invoice_token: orderToken,
      invoice_sent_at: totals !== null && totals.total > 0 ? now : '',
      invoice_first_viewed_at: '',
      payment_due_date: paymentDueDate,
      drop_id: drop?.dropId ?? '',
      is_test: test,
      created_at: now,
      updated_at: now,
    });
    replaceItems(env, orderId, lines, input.dueDate, status);

    // A test order uses up no stock, so it never sells anything out (TEST-01).
    const soldOut = test ? [] : newlySoldOut(used, input.dueDate, others);
    if (!test) {
      changeTotalStock(env, new Map([...used].map(([good, qty]) => [good.goodId, qty])), 'order.submit', orderNumber);
      for (const key of keys) env.cache.put(key, '1', PER_CONTACT_SECONDS);
      clearStorefrontCache(env);
    }
    const kind = drop ? `drop order (${drop.name})` : 'request';
    logLine(env, 'info', 'order.submit', `New ${test ? `test ${kind}` : kind} ${orderNumber} from ${input.customer.name} on the storefront.`);
    const photoFolder = photosAllowed && input.photos.length > 0 ? orderPhotosFolder(env, orderNumber) : null;
    return { orderId, orderNumber, orderToken, total: totals?.total ?? null, paymentDueDate, photoFolder, lines, soldOut, dropName: drop?.name ?? '', test };
  });

  const { orderId, orderNumber, orderToken, total, paymentDueDate, photoFolder, lines, soldOut, dropName, test } = written;
  if (photoFolder) {
    const fileIds = savePhotos(env, photoFolder, orderNumber, input.photos);
    try {
      if (fileIds.length > 0) env.withLock(() => updateRow(env, 'Orders', 'order_id', orderId, { photo_file_ids: fileIds.join(',') }));
    } catch (error) {
      // The request is already saved, so the customer still gets their order number.
      logLine(env, 'warn', 'order.submit', `Request ${orderNumber}: its photos are in Drive (${fileIds.join(', ')}) but couldn't be added to the order (${String(error)}).`);
    }
  }
  alertOwner(env, {
    kind: 'request',
    orderId,
    orderNumber,
    customerName: input.customer.name,
    dueDate: input.dueDate,
    items: lines.map((line) => ({ qty: line.qty, text: itemText(line) })),
    total,
    dropName,
    test,
  });
  if (soldOut.length > 0) alertOwner(env, { kind: 'soldOut', goods: soldOut });
  emailRequestReceived(env, { email: input.customer.email, name: input.customer.name, dueDate: input.dueDate, paymentDueDate, orderNumber, orderToken, total, lines, test });
  return { orderNumber, total, orderToken, invoice: paymentDetails(env, orderNumber, orderToken, total) };
}

/** Payment details for checkout, so the customer doesn't wait for a second call (PAY-CHECKOUT-03). The order is already saved, so a problem here only falls back to that call. */
function paymentDetails(env: ShopEnv, orderNumber: string, orderToken: string, total: number | null): InvoiceData | undefined {
  if (total === null || total <= 0) return undefined;
  try {
    return checkoutInvoice(env, orderToken);
  } catch (error) {
    logLine(env, 'warn', 'order.submit', `Couldn’t include the payment details for order ${orderNumber}; checkout will load them instead. ${error instanceof Error ? error.message : ''}`.trim());
    return undefined;
  }
}

/** Tells the customer their request arrived (REQ-EMAIL-01), test orders too. A problem is logged; the order still stands. */
function emailRequestReceived(
  env: ShopEnv,
  order: { email: string; name: string; dueDate: string; paymentDueDate: string; orderNumber: string; orderToken: string; total: number | null; lines: OrderLine[]; test: boolean },
): void {
  if (order.email === '') return;
  if (!order.test && requestsToAddressToday(env, order.email) > REQUEST_EMAILS_PER_DAY) {
    logLine(env, 'warn', 'notify', `Didn’t email the request-received note for order ${order.orderNumber}: that address already had ${REQUEST_EMAILS_PER_DAY} today.`);
    return;
  }
  const settings = readSettings(env);
  sendRequestReceived(env, settings, order, (settings.site_url ?? '').trim());
}

/** Storefront requests (not test orders) from this email in the last 24 hours, counting the one just saved. */
function requestsToAddressToday(env: ShopEnv, email: string): number {
  const address = email.trim().toLowerCase();
  const since = env.now().getTime() - DAY_MS;
  return env.tabs
    .readRows('Orders')
    .filter((row) => (row.source ?? '').trim() === 'storefront' && !isTestRow(row) && (row.customer_email ?? '').trim().toLowerCase() === address && Date.parse(row.created_at ?? '') >= since).length;
}
