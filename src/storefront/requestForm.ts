/**
 * The request form's rules (plan Section 10.1, P5-T01 part 3). These only guide the customer;
 * the shop script checks everything again when the request is sent.
 */
import { addDays, checkDate, checkGood } from '../logic/availability';
import { questionsFor } from '../logic/questions';
import { DEFAULT_PAYMENT_DAYS, paymentDeadline, paymentOverdue } from '../logic/paymentDeadline';
import { looksLikeEmail, phoneDigits, requestDateText, type FormQuestion, type OrderSubmitInput, type Ordering, type PublicDrop, type PublicGood } from '../logic/storefrontContracts';
import type { CartItem } from './cart';
import { asGood, bookedOrders } from './goodAction';
import { optionProblem } from '../logic/goodOptions';

export interface RequestValues {
  dueDate: string | null;
  fulfillment: 'pickup' | 'delivery';
  address: string;
  /** By question ID. */
  answers: Record<string, string>;
  notes: string;
  name: string;
  email: string;
  phone: string;
  termsAccepted: boolean;
  /** Inspiration photos as JPEG base64, already shrunk on the phone. */
  photos: string[];
  /** The hidden honeypot field. */
  website: string;
}

/** The booked counts as stand-in orders, so the shared availability rules can read them. */
/** Why the cart can't be requested for `date`, in customer words, or null when it can. */
export function dayProblem(date: string, ordering: Ordering, goods: readonly PublicGood[], cart: readonly CartItem[]): string | null {
  const orders = bookedOrders(ordering);
  const problem = checkDate(date, ordering.today, ordering.rules, orders);
  if (problem) return requestDateText(problem);
  if (paymentOverdue(paymentDeadline(date, ordering.paymentPolicyDays ?? DEFAULT_PAYMENT_DAYS), ordering.today)) return 'Ordering is closed for this date. Please choose another date or contact the shop.';

  const wanted = new Map<string, number>();
  for (const item of cart) wanted.set(item.goodId, (wanted.get(item.goodId) ?? 0) + item.qty);
  for (const [goodId, qty] of wanted) {
    const good = goods.find((candidate) => candidate.goodId === goodId);
    if (!good) continue;
    // Only date and stock problems matter here; the good sheet already checked quantities.
    const found = checkGood(asGood(good), { date, qty }, orders);
    if (found === 'not_on_date' || found === 'not_on_weekday') return `${good.name} isn’t offered that day.`;
    if (found === 'out_of_stock') return `${good.name} is sold out that day.`;
  }
  return null;
}

export const REQUEST_STEPS = ['day', 'handoff', 'details', 'contact', 'review'] as const;
export type RequestStep = (typeof REQUEST_STEPS)[number];
const DROP_STEPS: readonly RequestStep[] = ['details', 'contact', 'review'];

/**
 * A drop sets the day and pickup, so its order skips those steps (BK-02). The details step (questions, notes and
 * inspiration photos) shows only when a good in the cart allows customization requests (SF-CHECKOUT-01).
 */
export const stepsFor = (drop: PublicDrop | null, customizable: boolean): readonly RequestStep[] =>
  (drop ? DROP_STEPS : REQUEST_STEPS).filter((step) => customizable || step !== 'details');

export const EMPTY_VALUES: RequestValues = {
  dueDate: null,
  fulfillment: 'pickup',
  address: '',
  answers: {},
  notes: '',
  name: '',
  email: '',
  phone: '',
  termsAccepted: false,
  photos: [],
  website: '',
};

export const dropStartValues = (drop: PublicDrop): RequestValues => ({ ...EMPTY_VALUES, dueDate: drop.pickupDate, fulfillment: 'pickup' });

/** What still needs doing before the customer can leave `step`, or null. */
export function stepProblem(
  step: RequestStep,
  values: RequestValues,
  ordering: Ordering,
  goods: readonly PublicGood[],
  cart: readonly CartItem[],
): string | null {
  switch (step) {
    case 'day':
      return values.dueDate ? dayProblem(values.dueDate, ordering, goods, cart) : 'Choose a day.';
    case 'handoff':
      return values.fulfillment === 'delivery' && values.address.trim() === '' ? 'Add the delivery address.' : null;
    case 'details': {
      const missing = askedQuestions(ordering, goods, cart).find((question) => question.required && !(values.answers[question.questionId] ?? '').trim());
      return missing ? `Answer “${missing.label}”.` : null;
    }
    case 'contact': {
      const email = values.email.trim();
      if (!values.name.trim()) return 'Add your name.';
      if (!email && phoneDigits(values.phone).length < 7) return 'Add an email or a phone number so the baker can reach you.';
      if (email && !looksLikeEmail(email)) return 'Check your email address.';
      return ordering.termsRequired && !values.termsAccepted ? 'Please agree to the terms.' : null;
    }
    case 'review': {
      const quantities = new Map<string, number>();
      for (const item of cart) {
        const good = goods.find((good) => good.goodId === item.goodId);
        if (!good) continue;
        const problem = optionProblem(good, item.option);
        if (problem) return `${problem} Remove it from your cart and add it again.`;
        quantities.set(good.goodId, (quantities.get(good.goodId) ?? 0) + item.qty);
      }
      for (const good of goods) {
        if (good.options?.length && good.maxQty !== null && (quantities.get(good.goodId) ?? 0) > good.maxQty) {
          return `Choose at most ${good.maxQty} ${good.name} across all options.`;
        }
      }
      return null;
    }
  }
}

/** The questions this request is asked: shop-wide ones plus those for the goods in the cart or their categories. */
export function askedQuestions(ordering: Ordering, goods: readonly PublicGood[], cart: readonly CartItem[]): FormQuestion[] {
  const categories = new Map(goods.map((good) => [good.goodId, good.categoryId]));
  return questionsFor(
    ordering.questions,
    cart.map((item) => ({ goodId: item.goodId, categoryId: categories.get(item.goodId) ?? '' })),
  );
}

/** True when a good in the request allows customization requests (questions, notes and inspiration photos). */
export function customizationAllowed(goods: readonly PublicGood[], cart: readonly CartItem[]): boolean {
  const ids = new Set(cart.map((item) => item.goodId));
  return goods.some((good) => good.allowInspirationPhotos && ids.has(good.goodId));
}

export function requestPayload(
  values: RequestValues,
  cart: readonly CartItem[],
  elapsedMs: number,
  customizable: boolean,
  dropId?: string,
): OrderSubmitInput {
  return {
    ...(dropId ? { dropId } : {}),
    customer: { name: values.name.trim(), email: values.email.trim(), phone: values.phone.trim() },
    dueDate: values.dueDate ?? '',
    fulfillment: values.fulfillment,
    address: values.fulfillment === 'delivery' ? values.address.trim() : '',
    lines: cart.map((item) => ({ goodId: item.goodId, qty: item.qty, note: item.itemNote, ...(item.option ? { option: item.option } : {}), ...(item.addOnIds?.length ? { addOnIds: item.addOnIds } : {}) })),
    answers: customizable
      ? Object.entries(values.answers)
          .filter(([, value]) => value.trim() !== '')
          .map(([questionId, value]) => ({ questionId, value: value.trim() }))
      : [],
    notes: customizable ? values.notes.trim() : '',
    termsAccepted: values.termsAccepted,
    photos: customizable ? values.photos : [],
    website: values.website,
    elapsedMs,
  };
}

const icsText = (text: string) => text.replace(/[\\;,]/g, (match) => `\\${match}`).replace(/\r?\n/g, '\\n');
const icsDate = (date: string) => date.replace(/-/g, '');

/** An all-day calendar event (.ics) for the request's day. */
export function calendarFile(event: { shopName: string; orderNumber: string; date: string; place: string; now: Date }): string {
  const stamp = event.now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//BakeDesk//Request//EN',
    'BEGIN:VEVENT',
    `UID:${event.orderNumber || event.date}-${stamp}@bakedesk`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${icsDate(event.date)}`,
    `DTEND;VALUE=DATE:${icsDate(addDays(event.date, 1))}`,
    `SUMMARY:${icsText(`${event.shopName} order ${event.orderNumber}`.trim())}`,
    ...(event.place.trim() ? [`LOCATION:${icsText(event.place.trim())}`] : []),
    'DESCRIPTION:Waiting for the baker to confirm.',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return `${lines.join('\r\n')}\r\n`;
}
