/**
 * `order.submit`: a customer's request from the storefront (plan Sections 5.4, 6 and 10.1, P5-T01 part 3).
 * Anyone can call it, so the script trusts nothing it is sent: it re-reads the goods, recomputes every
 * price and checks the day, stock and abuse limits inside the lock.
 * Inspiration photos are saved after the request is written, so a refused request never fills the baker's Drive.
 * Questions can be for certain goods or categories (P5-T02). Instant invoices come with Phase 8.
 */
import { itemText } from '../../src/logic/printCenter';
import { alertOwner } from './Alerts';
import { checkDate, checkGood, stockLeft } from '../../src/logic/availability';
import type { Good, OrderLine } from '../../src/logic/model';
import { goodProblemText, variantText } from '../../src/logic/orderContracts';
import { questionsFor } from '../../src/logic/questions';
import { boolCell, centsToDollars } from '../../src/logic/sheetCells';
import { orderSubmitPayload, phoneDigits, requestDateText, MIN_FILL_MS, type OrderSubmitData, type OrderSubmitInput } from '../../src/logic/storefrontContracts';
import { orderTotals, unitPrice } from '../../src/logic/totals';
import { shopFolder } from './DriveFolders';
import { ShopError, type ShopEnv } from './Env';
import { readGoods } from './Goods';
import { bookedOrders, depositRule, nextOrderNumber, readQuestions, replaceItems, upsertCustomer } from './OrderEditor';
import { readRules, shopToday } from './Schedule';
import { newInvoiceToken } from './Payments';
import { changeTotalStock } from './Stock';
import { clearStorefrontCache, readSettings } from './Settings';
import { listAdjustments } from './SetupData';
import { appendRow, logLine, newId, parsePayload, updateRow } from './Table';

/** Plan Section 5.4: one request a minute per email or phone, and 60 a day for the whole shop. */
const PER_CONTACT_SECONDS = 60;
const PER_DAY = 60;
const DAY_MS = 24 * 60 * 60 * 1000;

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

function checkRateLimits(env: ShopEnv, keys: readonly string[]): void {
  if (keys.some((key) => env.cache.get(key) !== null)) {
    throw new ShopError('RATE_LIMITED', 'We just got a request from you. Please wait a minute before sending another.');
  }
  const since = env.now().getTime() - DAY_MS;
  const today = env.tabs
    .readRows('Orders')
    .filter((row) => (row.source ?? '').trim() === 'storefront' && Date.parse(row.created_at ?? '') >= since).length;
  if (today >= PER_DAY) {
    throw new ShopError('RATE_LIMITED', 'We’ve had a lot of requests today. Please try again tomorrow, or contact us directly.');
  }
}

/**
 * The answers to the questions this request is asked (shop-wide ones plus those for its goods or their categories),
 * in order, refusing missing required answers and unknown choices. Answers to other questions are dropped.
 */
function checkAnswers(env: ShopEnv, input: OrderSubmitInput): { label: string; value: string }[] {
  const given = new Map(input.answers.map((answer) => [answer.questionId, answer.value]));
  const goods = new Map(readGoods(env, 'order.submit').rows.map((good) => [good.goodId, good]));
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
): { lines: OrderLine[]; used: Map<Good, number>; photosAllowed: boolean } {
  const records = new Map(readGoods(env, 'order.submit').rows.map((good) => [good.goodId, good]));
  const goods: Map<string, Good> = records;
  const used = new Map<Good, number>();
  const lines = input.lines.map((line): OrderLine => {
    const good = goods.get(line.goodId);
    if (!good) throw new ShopError('CONFLICT', 'Something in your request isn’t on the menu anymore. Please check your request.');
    const choices = Object.fromEntries(Object.entries(line.choices).filter(([, label]) => label !== ''));
    const problem = checkGood(good, { date: input.dueDate, qty: line.qty, choices }, others);
    if (problem) throw new ShopError(STOCK_PROBLEMS.has(problem) ? 'CONFLICT' : 'BAD_REQUEST', goodProblemText(problem, good));
    used.set(good, (used.get(good) ?? 0) + line.qty);
    return {
      goodId: good.goodId,
      goodName: good.name,
      variant: variantText(good.options, choices),
      qty: line.qty,
      unitPrice: good.priceType === 'fixed' ? unitPrice(good, choices) : null,
      itemNote: line.note,
    };
  });
  for (const [good, qty] of used) {
    const left = stockLeft(good, input.dueDate, others);
    if (left !== null && qty > left) throw new ShopError('CONFLICT', goodProblemText('out_of_stock', good));
  }
  const photosAllowed = input.lines.some((line) => records.get(line.goodId)?.allowInspirationPhotos === true);
  return { lines, used, photosAllowed };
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

  const written = env.withLock(() => {
    const settings = readSettings(env);
    const today = shopToday(env, settings);
    const keys = contactKeys(env, input.customer);
    checkRateLimits(env, keys);

    const others = bookedOrders(env, '');
    const dateProblem = checkDate(input.dueDate, today, readRules(env, settings), others);
    if (dateProblem) throw new ShopError('UNAVAILABLE_DATE', requestDateText(dateProblem));

    if (input.fulfillment === 'delivery') {
      if (!yes(settings.delivery_on)) throw new ShopError('BAD_REQUEST', 'We only offer pickup right now. Please choose pickup.');
      if (input.address === '') throw new ShopError('BAD_REQUEST', 'Please add the delivery address.');
    }
    if (yes(settings.terms_required) && !input.termsAccepted) {
      throw new ShopError('BAD_REQUEST', 'Please agree to the terms before sending your request.');
    }
    const answers = checkAnswers(env, input);
    const { lines, used, photosAllowed } = priceLines(env, input, others);

    const automatic = listAdjustments(env).adjustments.filter((adjustment) => adjustment.active && adjustment.autoApply);
    const totals = orderTotals(lines, automatic, depositRule(settings));
    const now = env.now().toISOString();
    const orderId = newId(env, 'ord');
    const orderNumber = nextOrderNumber(env, settings, today);
    const orderToken = newInvoiceToken(env);
    appendRow(env, 'Orders', {
      order_id: orderId,
      order_number: orderNumber,
      status: 'Request',
      source: 'storefront',
      customer_id: upsertCustomer(env, input.customer, today),
      customer_name: input.customer.name,
      customer_email: input.customer.email,
      customer_phone: input.customer.phone,
      due_date: input.dueDate,
      fulfillment: input.fulfillment,
      address: input.fulfillment === 'delivery' ? input.address : '',
      answers_json: JSON.stringify(answers),
      customer_notes: input.notes,
      subtotal: dollars(totals?.subtotal ?? null),
      adjustments_json: JSON.stringify(totals?.applied ?? []),
      total: dollars(totals?.total ?? null),
      deposit_required: dollars(totals?.depositRequired ?? null),
      amount_paid: dollars(0),
      balance_due: dollars(totals?.total ?? null),
      invoice_token: orderToken,
      created_at: now,
      updated_at: now,
    });
    replaceItems(env, orderId, lines, input.dueDate, 'Request');

    changeTotalStock(env, new Map([...used].map(([good, qty]) => [good.goodId, qty])), 'order.submit', orderNumber);
    for (const key of keys) env.cache.put(key, '1', PER_CONTACT_SECONDS);
    clearStorefrontCache(env);
    logLine(env, 'info', 'order.submit', `New request ${orderNumber} from ${input.customer.name} on the storefront.`);
    const photoFolder = photosAllowed && input.photos.length > 0 ? shopFolder(env, 'drive_inspiration_id', ['Photos', 'Inspiration']) : null;
    return { orderId, orderNumber, orderToken, total: totals?.total ?? null, photoFolder, lines };
  });

  const { orderId, orderNumber, orderToken, total, photoFolder, lines } = written;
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
  });
  return { orderNumber, total, orderToken };
}
