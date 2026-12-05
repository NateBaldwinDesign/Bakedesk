import { describe, expect, it } from 'vitest';
import {
  canFarmstand,
  closeTimeOf,
  CLOSE_TIME_CHOICES,
  clockLabel,
  farmstandBannerText,
  farmstandItemNote,
  isFarmstandOpen,
  openUntilFor,
  parseFarmstandItems,
} from './farmstand';

describe('parseFarmstandItems', () => {
  it('reads the saved list in the baker’s order', () => {
    const text = JSON.stringify([
      { goodId: 'g2', status: 'available', qty: 3 },
      { goodId: 'g1', status: 'sold_out', qty: null },
    ]);
    expect(parseFarmstandItems(text)).toEqual([
      { goodId: 'g2', status: 'available', qty: 3 },
      { goodId: 'g1', status: 'sold_out', qty: null },
    ]);
  });

  it('skips broken rows and repeats instead of failing', () => {
    const text = JSON.stringify([
      { goodId: 'g1', status: 'available', qty: null },
      { goodId: 'g1', status: 'coming_soon', qty: null },
      { goodId: '', status: 'available', qty: null },
      { goodId: 'g2', status: 'gone', qty: null },
      { goodId: 'g3', status: 'available', qty: -1 },
      'junk',
      { goodId: 'g4', status: 'coming_soon' },
    ]);
    expect(parseFarmstandItems(text)).toEqual([
      { goodId: 'g1', status: 'available', qty: null },
      { goodId: 'g4', status: 'coming_soon', qty: null },
    ]);
  });

  it('treats blank or unreadable text as no items', () => {
    expect(parseFarmstandItems('')).toEqual([]);
    expect(parseFarmstandItems(undefined)).toEqual([]);
    expect(parseFarmstandItems('{not json')).toEqual([]);
    expect(parseFarmstandItems('{"goodId":"g1"}')).toEqual([]);
  });
});

describe('closeTimeOf', () => {
  it('keeps a saved time and falls back to 6 PM', () => {
    expect(closeTimeOf('17:30')).toBe('17:30');
    expect(closeTimeOf('')).toBe('18:00');
    expect(closeTimeOf('25:00')).toBe('18:00');
    expect(closeTimeOf('6pm')).toBe('18:00');
    expect(closeTimeOf(undefined)).toBe('18:00');
  });

  it('offers every half hour as a choice', () => {
    expect(CLOSE_TIME_CHOICES).toHaveLength(48);
    expect(CLOSE_TIME_CHOICES[0]).toEqual({ value: '00:00', label: '12:00 AM' });
    expect(CLOSE_TIME_CHOICES.find((c) => c.value === '18:00')?.label).toBe('6:00 PM');
    expect(CLOSE_TIME_CHOICES[47]).toEqual({ value: '23:30', label: '11:30 PM' });
  });
});

describe('openUntilFor', () => {
  it('opens until today’s closing time in the shop’s time zone', () => {
    // 9:00 AM in Phoenix (no daylight saving, UTC-7).
    const now = new Date('2026-06-10T16:00:00Z');
    expect(openUntilFor(now, '18:00', 'America/Phoenix').toISOString()).toBe('2026-06-11T01:00:00.000Z');
  });

  it('follows daylight saving', () => {
    // Denver is UTC-6 in June and UTC-7 in January.
    expect(openUntilFor(new Date('2026-06-10T16:00:00Z'), '18:00', 'America/Denver').toISOString()).toBe(
      '2026-06-11T00:00:00.000Z',
    );
    expect(openUntilFor(new Date('2026-01-10T16:00:00Z'), '18:00', 'America/Denver').toISOString()).toBe(
      '2026-01-11T01:00:00.000Z',
    );
  });

  it('stays open until the end of the day when opened after closing time', () => {
    // 7:00 PM in Phoenix with a 6 PM close.
    const now = new Date('2026-06-11T02:00:00Z');
    expect(openUntilFor(now, '18:00', 'America/Phoenix').toISOString()).toBe('2026-06-11T06:59:59.000Z');
  });

  it('uses UTC when the time zone is unknown', () => {
    const now = new Date('2026-06-10T08:00:00Z');
    expect(openUntilFor(now, '18:00', 'Not/AZone').toISOString()).toBe('2026-06-10T18:00:00.000Z');
  });
});

describe('isFarmstandOpen', () => {
  const now = new Date('2026-06-10T16:00:00Z');
  it('is open only before the open-until time', () => {
    expect(isFarmstandOpen('2026-06-10T16:00:01Z', now)).toBe(true);
    expect(isFarmstandOpen('2026-06-10T16:00:00Z', now)).toBe(false);
    expect(isFarmstandOpen('2026-06-10T15:00:00Z', now)).toBe(false);
  });
  it('is closed when blank or unreadable', () => {
    expect(isFarmstandOpen('', now)).toBe(false);
    expect(isFarmstandOpen('soon', now)).toBe(false);
  });
});

describe('farmstandItemNote', () => {
  it('says sold out, coming soon or how many are left', () => {
    expect(farmstandItemNote({ status: 'sold_out', qty: null })).toEqual({ kind: 'soldOut', label: 'Sold out' });
    expect(farmstandItemNote({ status: 'available', qty: 0 })).toEqual({ kind: 'soldOut', label: 'Sold out' });
    expect(farmstandItemNote({ status: 'coming_soon', qty: 4 })).toEqual({ kind: 'comingSoon', label: 'Coming soon' });
    expect(farmstandItemNote({ status: 'available', qty: 3 })).toEqual({ kind: 'count', label: '3 left' });
    expect(farmstandItemNote({ status: 'available', qty: null })).toBeNull();
  });
});

describe('farmstandBannerText', () => {
  it('says whether the farmstand is open', () => {
    expect(farmstandBannerText(true)).toBe('Farmstand is currently open!');
    expect(farmstandBannerText(false)).toBe('Farmstand is closed, come back soon!');
  });
});

describe('clockLabel', () => {
  it('writes a time of day the way people say it', () => {
    expect(clockLabel('2026-06-11T01:00:00Z', 'America/Phoenix')).toBe('6:00 PM');
    expect(clockLabel('2026-06-11T06:59:59Z', 'America/Phoenix')).toBe('11:59 PM');
    expect(clockLabel('nope', 'America/Phoenix')).toBe('');
  });
});

describe('canFarmstand', () => {
  it('takes Active goods with a set price only', () => {
    expect(canFarmstand({ status: 'Active', priceType: 'fixed', price: 500 })).toBe(true);
    expect(canFarmstand({ status: 'Hidden', priceType: 'fixed', price: 500 })).toBe(false);
    expect(canFarmstand({ status: 'Active', priceType: 'variable', price: 500 })).toBe(false);
    expect(canFarmstand({ status: 'Active', priceType: 'fixed', price: null })).toBe(false);
  });
});
