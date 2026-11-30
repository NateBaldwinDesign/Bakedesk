import { describe, expect, it } from 'vitest';
import { seed } from '../../tests/seed';
import type { AvailabilityRules, Good, Order } from './model';
import { addDays, addMonths, checkDate, dateInTimezone, checkGood, remainingCapacity, stockLeft } from './availability';

const rules: AvailabilityRules = { paused: false, leadTimeDays: 3, maxOrdersPerDay: 3, bookingHorizonMonths: 3, blockedDates: ['2026-12-25'] };
const today = '2026-12-01';
const good = (id: string): Good => {
  const found = seed.goods.find((g) => g.goodId === id);
  if (!found) throw new Error(id);
  return found;
};

describe('dateInTimezone', () => {
  it("gives the shop's own date, not the server's", () => {
    const lateEvening = new Date('2026-12-02T04:30:00Z');
    expect(dateInTimezone(lateEvening, 'America/Denver')).toBe('2026-12-01');
    expect(dateInTimezone(lateEvening, 'Europe/London')).toBe('2026-12-02');
  });

  it('falls back to UTC for a time zone it does not know', () => {
    expect(dateInTimezone(new Date('2026-12-02T04:30:00Z'), 'Not/AZone')).toBe('2026-12-02');
  });
});

describe('date math', () => {
  it('adds days and months across month ends', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addMonths('2026-11-30', 3)).toBe('2027-02-28');
    expect(addMonths('2026-01-15', 1)).toBe('2026-02-15');
  });
});

describe('checkDate', () => {
  it('allows a date inside the lead time and booking horizon', () => {
    expect(checkDate('2026-12-04', today, rules, [])).toBeNull();
    expect(checkDate('2027-03-01', today, rules, [])).toBeNull();
  });

  it('explains why a date is not orderable', () => {
    expect(checkDate('2026-12-03', today, rules, [])).toBe('too_soon');
    expect(checkDate('2027-03-02', today, rules, [])).toBe('too_far');
    expect(checkDate('2026-12-25', today, rules, [])).toBe('blocked');
    expect(checkDate('2026-12-10', today, { ...rules, paused: true }, [])).toBe('paused');
  });

  it('counts requests toward the daily cap but not canceled orders', () => {
    // Dec 19 has A, B (open) and E (canceled); the cap is 3.
    expect(remainingCapacity('2026-12-19', rules, seed.orders)).toBe(1);
    expect(checkDate('2026-12-19', today, rules, seed.orders)).toBeNull();
    // Dec 20 has C (paid) and D (request).
    expect(checkDate('2026-12-20', today, { ...rules, maxOrdersPerDay: 2 }, seed.orders)).toBe('full');
    expect(remainingCapacity('2026-12-20', { ...rules, maxOrdersPerDay: null }, seed.orders)).toBeNull();
  });
});

describe('checkGood', () => {
  const ask = (over: Partial<{ date: string; qty: number; choices: Record<string, string> }> = {}) => ({
    date: '2026-12-19', qty: 1, choices: { Flavor: 'Plain' }, ...over,
  });

  it('accepts a sellable good with a valid choice', () => {
    expect(checkGood(good('sour'), ask(), seed.orders)).toBeNull();
  });

  it('refuses hidden, unsellable and off-day goods', () => {
    expect(checkGood({ ...good('sour'), status: 'Hidden' }, ask(), [])).toBe('not_sold');
    expect(checkGood({ ...good('sour'), sellable: false }, ask(), [])).toBe('not_sold');
    expect(checkGood({ ...good('sour'), availableDates: ['2026-12-20'] }, ask(), [])).toBe('not_on_date');
    // 2026-12-19 is a Saturday (6).
    expect(checkGood({ ...good('sour'), availableWeekdays: [5] }, ask(), [])).toBe('not_on_weekday');
    expect(checkGood({ ...good('sour'), availableWeekdays: [6] }, ask(), [])).toBeNull();
  });

  it('checks the minimum, maximum and step', () => {
    const boxed = { ...good('choc'), minQty: 2, maxQty: 6, qtyStep: 2 };
    expect(checkGood(boxed, ask({ qty: 1, choices: {} }), [])).toBe('too_few');
    expect(checkGood(boxed, ask({ qty: 8, choices: {} }), [])).toBe('too_many');
    expect(checkGood(boxed, ask({ qty: 3, choices: {} }), [])).toBe('wrong_step');
    expect(checkGood(boxed, ask({ qty: 4, choices: {} }), [])).toBeNull();
  });

  it('needs every required option, and only real choices', () => {
    expect(checkGood(good('sour'), ask({ choices: {} }), [])).toBe('missing_option');
    expect(checkGood(good('sour'), ask({ choices: { Flavor: 'Garlic' } }), [])).toBe('unknown_option');
  });

  it('keeps stock per day, with requests reserving it and canceled orders releasing it', () => {
    const perDay: Good = { ...good('choc'), stockMode: 'per_date', stock: 4 };
    // Dec 19: A has 2, B has 1, canceled E's 3 don't count.
    expect(stockLeft(perDay, '2026-12-19', seed.orders)).toBe(1);
    expect(checkGood(perDay, ask({ qty: 2, choices: {} }), seed.orders)).toBe('out_of_stock');
    expect(checkGood(perDay, ask({ qty: 1, choices: {} }), seed.orders)).toBeNull();
  });

  it('reads total stock as what is left, and ignores stock when it is off', () => {
    expect(stockLeft({ ...good('choc'), stockMode: 'total', stock: 5 }, '2026-12-19', seed.orders)).toBe(5);
    expect(stockLeft(good('choc'), '2026-12-19', seed.orders)).toBeNull();
    const none: Order[] = [];
    expect(checkGood({ ...good('choc'), stockMode: 'total', stock: 0 }, ask({ choices: {} }), none)).toBe('out_of_stock');
  });
});
