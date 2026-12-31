import { describe, expect, it } from 'vitest';
import type { Ordering, PublicGood } from '../logic/storefrontContracts';
import { askedQuestions, calendarFile, checkoutDelivery, checkoutNotes, dayProblem, customizationAllowed, dropStartValues, EMPTY_VALUES, REQUEST_STEPS, requestPayload, stepProblem, stepsFor, type CheckoutDelivery, type RequestValues } from './requestForm';

const ordering: Ordering = {
  today: '2026-11-30',
  paymentPolicyDays: 0,
  rules: { paused: false, leadTimeDays: 2, maxOrdersPerDay: 2, bookingHorizonMonths: 1, blockedDates: ['2026-12-10'] },
  booked: [
    { date: '2026-12-04', orders: 2, goods: {} },
    { date: '2026-12-05', orders: 1, goods: { bread: 2 } },
  ],
  questions: [],
  pickupAddress: '',
  deliveryOn: false,
  requestsOn: true,
  termsText: '',
  termsRequired: false,
};

const good = (changes: Partial<PublicGood>): PublicGood => ({
  addOns: [], goodId: 'g',
  name: 'Good',
  categoryId: '',
  priceType: 'fixed',
  price: 100,
  unitLabel: '',
  minQty: null,
  maxQty: null,
  qtyStep: null,
  availableDates: [],
  availableWeekdays: [],
  stockMode: 'none',
  description: '',
  allergens: '',
  imageUrl: '',
  featured: false,
  allowInspirationPhotos: false,
  stockLeft: null,
  dailyStock: null,
  tagIds: [],
  ingredients: [],
  boxContents: [],
  comingSoon: false,
  inBoxes: [],
  ...changes,
});

const goods = [
  good({ goodId: 'pie', name: 'Pie' }),
  good({ goodId: 'bread', name: 'Bread', stockMode: 'per_date', dailyStock: 3 }),
  good({ goodId: 'fudge', name: 'Fudge', stockMode: 'total', stockLeft: 2 }),
  good({ goodId: 'friday', name: 'Friday Rolls', availableWeekdays: [5] }),
];
const item = (goodId: string, qty = 1) => ({ goodId, qty, itemNote: '' });

describe('dayProblem', () => {
  it('keeps choices in the submission and blocks missing, stale or over-limit options at review', () => {
    const menu = [good({ goodId: 'pie', name: 'Pie', options: ['Round', 'Square'], maxQty: 3 })];
    const cart = [{ ...item('pie'), option: 'Round' }];
    const values = { ...EMPTY_VALUES, dueDate: '2026-12-05' };
    expect(requestPayload(values, cart, 5000, false).lines[0]).toMatchObject({ option: 'Round' });
    expect(stepProblem('review', values, ordering, menu, cart)).toBeNull();
    expect(stepProblem('review', values, ordering, menu, [item('pie')])).toContain('Choose an option');
    expect(stepProblem('review', values, ordering, menu, [{ ...item('pie'), option: 'Old' }])).toContain('no longer offered');
    expect(stepProblem('review', values, ordering, menu, [
      { ...item('pie', 2), option: 'Round' }, { ...item('pie', 2), option: 'Square' },
    ])).toContain('at most 3');
  });

  it('allows the entire payment deadline day and closes the next day without claiming stock sold out', () => {
    expect(dayProblem('2026-12-03', { ...ordering, paymentPolicyDays: 3 }, goods, [item('pie')])).toBeNull();
    expect(dayProblem('2026-12-02', { ...ordering, paymentPolicyDays: 3 }, goods, [item('pie')])).toMatch(/Ordering is closed/);
  });
  it('follows the shop’s lead time, horizon, blocked days and daily limit', () => {
    const cart = [item('pie')];
    expect(dayProblem('2026-12-01', ordering, goods, cart)).toMatch(/can’t take/);
    expect(dayProblem('2026-12-02', ordering, goods, cart)).toBeNull();
    expect(dayProblem('2026-12-04', ordering, goods, cart)).toMatch(/filled up/);
    expect(dayProblem('2026-12-10', ordering, goods, cart)).toMatch(/can’t take/);
    expect(dayProblem('2026-12-31', ordering, goods, cart)).toMatch(/can’t take/);
    expect(dayProblem('2026-12-02', { ...ordering, rules: { ...ordering.rules, paused: true } }, goods, cart)).toMatch(/not taking/);
  });

  it('checks each good’s days and stock, adding up lines of the same good', () => {
    expect(dayProblem('2026-12-05', ordering, goods, [item('bread')])).toBeNull();
    expect(dayProblem('2026-12-05', ordering, goods, [item('bread'), item('bread')])).toBe('Bread is sold out that day.');
    expect(dayProblem('2026-12-06', ordering, goods, [item('bread', 2), item('bread')])).toBeNull();
    expect(dayProblem('2026-12-06', ordering, goods, [item('fudge', 3)])).toBe('Fudge is sold out that day.');
    expect(dayProblem('2026-12-03', ordering, goods, [item('friday')])).toBe('Friday Rolls isn’t offered that day.');
    expect(dayProblem('2026-12-04', { ...ordering, booked: [] }, goods, [item('friday')])).toBeNull();
  });
});

const values: RequestValues = {
  dueDate: '2026-12-05',
  fulfillment: 'pickup',
  address: '1 Main St, Mesa, AZ 85201',
  addressParts: { street: '1 Main St', city: 'Mesa', state: 'AZ', zip: '85201' },
  outsideAddress: '',
  deliveryNotesAccepted: true,
  answers: { q1: 'Morning', q2: '' },
  notes: ' Thanks ',
  name: ' Ada ',
  email: 'ada@example.com',
  phone: '',
  termsAccepted: true,
  photos: ['/9j/one'],
  website: '',
};

describe('requestPayload', () => {
  it('sends only what the shop script needs, and no address for pickup', () => {
    expect(requestPayload(values, [{ goodId: 'pie', qty: 2, itemNote: 'Hi' }], 12_345, true)).toEqual({
      customer: { name: 'Ada', email: 'ada@example.com', phone: '' },
      dueDate: '2026-12-05',
      fulfillment: 'pickup',
      address: '',
      lines: [{ goodId: 'pie', qty: 2, note: 'Hi' }],
      answers: [{ questionId: 'q1', value: 'Morning' }],
      notes: 'Thanks',
      termsAccepted: true,
      photos: ['/9j/one'],
      website: '',
      elapsedMs: 12_345,
    });
    expect(requestPayload({ ...values, fulfillment: 'delivery' }, [], 0, false, undefined, 800)).toMatchObject({
      address: '1 Main St, Mesa, AZ 85201', deliveryFee: 800, deliveryNotesAccepted: true,
    });
  });

  it('sends the add-ons chosen on each line (ADDON-01)', () => {
    expect(requestPayload(values, [{ goodId: 'pie', qty: 2, itemNote: '', addOnIds: ['gift'] }], 0, false).lines).toEqual([
      { goodId: 'pie', qty: 2, note: '', addOnIds: ['gift'] },
    ]);
  });

  it('sends no answers, notes or photos when no chosen good allows customization (SF-CHECKOUT-01)', () => {
    expect(requestPayload(values, [], 0, false)).toMatchObject({ answers: [], notes: '', photos: [] });
  });
});

describe('customizationAllowed', () => {
  it('is true only when a good in the request allows customization requests', () => {
    const cake = good({ goodId: 'cake', allowInspirationPhotos: true });
    expect(customizationAllowed([...goods, cake], [item('pie'), item('cake')])).toBe(true);
    expect(customizationAllowed([...goods, cake], [item('pie')])).toBe(false);
    expect(customizationAllowed(goods, [item('cake')])).toBe(false);
  });
});

describe('calendarFile', () => {
  it('makes an all-day event with the details escaped', () => {
    const text = calendarFile({
      shopName: 'Crumb, Co; Bakes',
      orderNumber: '2026-0001',
      date: '2026-12-31',
      place: '12 Oak Lane',
      now: new Date('2026-11-30T12:00:00Z'),
    });
    expect(text).toContain('DTSTART;VALUE=DATE:20261231\r\n');
    expect(text).toContain('DTEND;VALUE=DATE:20270101\r\n');
    expect(text).toContain('SUMMARY:Crumb\\, Co\\; Bakes order 2026-0001\r\n');
    expect(text).toContain('LOCATION:12 Oak Lane\r\n');
    expect(text).toContain('DTSTAMP:20261130T120000Z\r\n');
    expect(text.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(calendarFile({ shopName: 'A', orderNumber: '', date: '2026-12-01', place: '', now: new Date(0) })).not.toContain('LOCATION');
  });
});

describe('stepProblem', () => {
  const blank: RequestValues = {
    dueDate: null, fulfillment: 'pickup', address: '', addressParts: { street: '', city: '', state: '', zip: '' }, outsideAddress: '',
    deliveryNotesAccepted: false, answers: {}, notes: '',
    name: '', email: '', phone: '', termsAccepted: false, photos: [], website: '',
  };
  const asked: Ordering = {
    ...ordering,
    questions: [{ questionId: 'q1', label: 'Pickup time', type: 'text', options: [], required: true, scope: 'all', scopeIds: [] }],
    termsRequired: true,
  };
  const cart = [item('pie')];

  it('needs a day that works for the whole request', () => {
    expect(stepProblem('day', blank, asked, goods, cart)).toBe('Choose a day.');
    expect(stepProblem('day', { ...blank, dueDate: '2026-12-04' }, asked, goods, cart)).toMatch(/filled up/);
    expect(stepProblem('day', { ...blank, dueDate: '2026-12-02' }, asked, goods, cart)).toBeNull();
  });

  const offer: CheckoutDelivery = { fee: 800, full: false, from: '', until: '' };
  const checked: RequestValues = { ...blank, fulfillment: 'delivery', address: values.address, addressParts: values.addressParts };

  it('needs a checked address for delivery, and a new check once it changes (DELIVERY-01)', () => {
    expect(stepProblem('handoff', blank, asked, goods, cart, offer)).toBeNull();
    expect(stepProblem('handoff', { ...checked, address: '' }, asked, goods, cart, offer)).toMatch(/Check your address first/);
    expect(stepProblem('handoff', checked, asked, goods, cart, offer)).toBeNull();
    expect(stepProblem('handoff', { ...checked, addressParts: { ...checked.addressParts, street: '2 Main St' } }, asked, goods, cart, offer)).toMatch(/Check your address first/);
  });

  it('stops delivery that is full or gone', () => {
    expect(stepProblem('handoff', checked, asked, goods, cart, { ...offer, full: true })).toMatch(/Delivery is full/);
    expect(stepProblem('handoff', checked, asked, goods, cart, null)).toMatch(/isn’t available right now/);
    const full: Ordering = { ...asked, deliveryFullDates: ['2026-12-02'] };
    expect(stepProblem('day', { ...checked, dueDate: '2026-12-02' }, full, goods, cart, offer)).toMatch(/Delivery is full that day/);
    expect(stepProblem('day', { ...blank, dueDate: '2026-12-02' }, full, goods, cart, offer)).toBeNull();
  });

  it('needs the delivery notes ticked before sending, unless there are none', () => {
    expect(stepProblem('review', checked, asked, goods, cart, offer)).toBe('Please read and tick the delivery notes.');
    expect(stepProblem('review', { ...checked, deliveryNotesAccepted: true }, asked, goods, cart, offer)).toBeNull();
    expect(stepProblem('review', checked, { ...asked, deliveryNotes: [] }, goods, cart, offer)).toBeNull();
    expect(stepProblem('review', blank, asked, goods, cart, offer)).toBeNull();
  });

  it('adds the hand-over note only for a good that needs it', () => {
    const cake = good({ goodId: 'cake', handToCustomer: true });
    expect(checkoutNotes({ ...asked, deliveryNotes: [] }, [...goods, cake], [item('cake')])).toHaveLength(1);
    expect(checkoutNotes({ ...asked, deliveryNotes: [] }, [...goods, cake], cart)).toEqual([]);
  });

  it('needs every required answer', () => {
    expect(stepProblem('details', blank, asked, goods, cart)).toBe('Answer “Pickup time”.');
    expect(stepProblem('details', { ...blank, answers: { q1: '9am' } }, asked, goods, cart)).toBeNull();
  });

  it('asks a question for certain goods or categories only when one is in the request (P5-T02)', () => {
    const scoped: Ordering = {
      ...ordering,
      questions: [
        { questionId: 'q2', label: 'Bread slicing', type: 'text', options: [], required: true, scope: 'good', scopeIds: ['bread'] },
        { questionId: 'q3', label: 'Cake message', type: 'text', options: [], required: true, scope: 'category', scopeIds: ['cakes'] },
      ],
    };
    const withCake = [...goods, good({ goodId: 'cake', name: 'Cake', categoryId: 'cakes' })];
    expect(askedQuestions(scoped, withCake, [item('pie')])).toEqual([]);
    expect(stepProblem('details', blank, scoped, withCake, [item('pie')])).toBeNull();
    expect(stepProblem('details', blank, scoped, withCake, [item('pie'), item('bread')])).toBe('Answer “Bread slicing”.');
    expect(askedQuestions(scoped, withCake, [item('cake')]).map((question) => question.label)).toEqual(['Cake message']);
  });

  it('needs a name, a way to reach the customer, and the terms when required', () => {
    expect(stepProblem('contact', blank, asked, goods, cart)).toBe('Add your name.');
    expect(stepProblem('contact', { ...blank, name: 'Ada' }, asked, goods, cart)).toBe('Add an email or a phone number so the baker can reach you.');
    expect(stepProblem('contact', { ...blank, name: 'Ada', phone: '555' }, asked, goods, cart)).toBe('Add an email or a phone number so the baker can reach you.');
    expect(stepProblem('contact', { ...blank, name: 'Ada', email: 'not-an-email' }, asked, goods, cart)).toBe('Check your email address.');
    expect(stepProblem('contact', { ...blank, name: 'Ada', phone: '555 123 4567' }, asked, goods, cart)).toBe('Please agree to the terms.');
    expect(stepProblem('contact', { ...blank, name: 'Ada', email: 'ada@example.com', termsAccepted: true }, asked, goods, cart)).toBeNull();
  });
});

describe('drop orders (BK-02)', () => {
  const drop = { dropId: 'd1', name: 'Pies', message: '', state: 'open' as const, opensOn: '2026-11-28', closesOn: '2026-12-05', pickupDate: '2026-12-07', goods: [], photoUrl: '', featured: [], theme: null };

  it('skips the day and pickup steps, since the drop sets them', () => {
    expect(stepsFor(drop, true)).toEqual(['details', 'contact', 'review']);
    expect(stepsFor(null, true)).toEqual(REQUEST_STEPS);
  });

  it('skips the details step when no good in the cart allows customization (SF-CHECKOUT-01)', () => {
    expect(stepsFor(drop, false)).toEqual(['contact', 'review']);
    expect(stepsFor(null, false)).toEqual(['day', 'handoff', 'contact', 'review']);
  });

  it('asks pickup or delivery first when there is delivery (DELIVERY-01)', () => {
    expect(stepsFor(drop, true, true)).toEqual(['handoff', 'details', 'contact', 'review']);
    expect(stepsFor(null, false, true)).toEqual(['handoff', 'day', 'contact', 'review']);
  });

  it('uses the drop’s own delivery, not the shop’s, and none from an older script', () => {
    const on: Ordering = { ...ordering, deliveryOn: true, deliveryFee: 500 };
    expect(checkoutDelivery(on, null)).toEqual({ fee: 500, full: false, from: '', until: '' });
    expect(checkoutDelivery(on, drop)).toBeNull();
    expect(checkoutDelivery(ordering, { ...drop, delivery: { fee: 0, full: true, from: '14:00', until: '' } })).toMatchObject({ fee: 0, full: true });
    expect(checkoutDelivery({ ...ordering, deliveryOn: true }, null)).toBeNull();
  });

  it('starts on the drop’s pickup day, for pickup', () => {
    expect(dropStartValues(drop)).toMatchObject({ dueDate: '2026-12-07', fulfillment: 'pickup' });
  });

  it('sends the drop with the order', () => {
    const values = { ...dropStartValues(drop), name: 'Ada', email: 'ada@example.com' };
    expect(requestPayload(values, [], 9000, false, 'd1')).toMatchObject({ dropId: 'd1', dueDate: '2026-12-07', fulfillment: 'pickup' });
    expect(requestPayload(values, [], 9000, false)).not.toHaveProperty('dropId');
  });
});
