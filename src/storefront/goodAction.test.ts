import { describe, expect, it } from 'vitest';
import type { Ordering, PublicGood } from '../logic/storefrontContracts';
import { goodAction } from './goodAction';

const ordering = (changes: Partial<Ordering['rules']> = {}, booked: Ordering['booked'] = []): Ordering => ({
  today: '2026-11-30',
  rules: { paused: false, leadTimeDays: 2, maxOrdersPerDay: null, bookingHorizonMonths: 1, blockedDates: [], ...changes },
  booked,
  questions: [],
  pickupAddress: '',
  deliveryOn: false,
  requestsOn: true,
  termsText: '',
  termsRequired: false,
});

const good = (changes: Partial<PublicGood> = {}): PublicGood => ({
  goodId: 'g',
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
  lookOnly: false,
  comingSoon: false,
  inBoxes: [],
  ...changes,
});

describe('goodAction (BK-03)', () => {
  it('offers ordering for a good that is open on some day, whatever its options', () => {
    expect(goodAction(good(), ordering())).toBe('order');
    expect(goodAction(good({ availableDates: ['2026-12-20'] }), ordering())).toBe('order');
  });

  it('asks for a message while the shop is paused, even for a good in stock', () => {
    expect(goodAction(good(), ordering({ paused: true }))).toBe('message');
  });

  it('asks for a message when the good’s dates are all outside the booking window or blocked', () => {
    expect(goodAction(good({ availableDates: ['2026-11-30'] }), ordering())).toBe('message');
    expect(goodAction(good({ availableDates: ['2027-03-01'] }), ordering())).toBe('message');
    expect(goodAction(good({ availableDates: ['2026-12-10'] }), ordering({ blockedDates: ['2026-12-10'] }))).toBe('message');
    expect(goodAction(good({ availableDates: ['2026-12-10'] }), ordering({ maxOrdersPerDay: 1 }, [{ date: '2026-12-10', orders: 1, goods: {} }]))).toBe('message');
  });

  it('says sold out when no stock is left in total or on any offered day', () => {
    expect(goodAction(good({ stockMode: 'total', stockLeft: 0 }), ordering())).toBe('sold_out');
    expect(goodAction(good({ stockMode: 'total', stockLeft: 2, minQty: 3 }), ordering())).toBe('sold_out');
    const bread = good({ goodId: 'bread', stockMode: 'per_date', dailyStock: 2, availableDates: ['2026-12-05'] });
    expect(goodAction(bread, ordering({}, [{ date: '2026-12-05', orders: 1, goods: { bread: 2 } }]))).toBe('sold_out');
    expect(goodAction(bread, ordering({}, [{ date: '2026-12-05', orders: 1, goods: { bread: 1 } }]))).toBe('order');
  });

  it('offers nothing to order or message for a good shown only because it comes in a box (BOX-02)', () => {
    expect(goodAction(good({ lookOnly: true }), ordering())).toBe('look_only');
    expect(goodAction(good({ lookOnly: true }), ordering({ paused: true }))).toBe('look_only');
  });

  it('offers only Message to order when the baker takes orders by message outside a drop (DR-01)', () => {
    expect(goodAction(good(), { ...ordering(), requestsOn: false })).toBe('message');
  });
});
