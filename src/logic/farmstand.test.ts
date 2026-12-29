import { describe, expect, it } from 'vitest';
import {
  canFarmstand,
  closeTimeOf,
  CLOSE_TIME_CHOICES,
  clockLabel,
  dateIn,
  endOfDayIn,
  instantIn,
  wallTimeIn,
  farmstandBannerText,
  farmstandNoticeBannerText,
  noticeClosedText,
  noticeIconFor,
  noticeProblem,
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

describe('closed notice (FS-NOTICE-01)', () => {
  const zone = 'America/Denver';
  // 9:00 AM Monday, December 21, in Denver.
  const now = new Date('2026-12-21T16:00:00Z');

  it('ends at 11:59:59 PM on its last day in the shop’s time zone', () => {
    expect(dateIn(now, zone)).toBe('2026-12-21');
    expect(dateIn(new Date('2026-12-22T05:00:00Z'), zone)).toBe('2026-12-21');
    expect(endOfDayIn('2026-12-21', zone).toISOString()).toBe('2026-12-22T06:59:59.000Z');
    expect(endOfDayIn('2026-07-04', zone).toISOString()).toBe('2026-07-05T05:59:59.000Z');
  });

  it('turns a day and time in the shop’s time zone into an instant and back, in winter and summer', () => {
    expect(instantIn('2026-12-21', '09:30', zone).toISOString()).toBe('2026-12-21T16:30:00.000Z');
    expect(instantIn('2026-07-04', '18:00', zone).toISOString()).toBe('2026-07-05T00:00:00.000Z');
    expect(wallTimeIn(new Date('2026-07-05T00:00:00Z'), zone)).toEqual({ date: '2026-07-04', time: '18:00' });
    expect(wallTimeIn(instantIn('2026-12-31', '23:45', zone), zone)).toEqual({ date: '2026-12-31', time: '23:45' });
  });

  it('says today, tomorrow, a weekday or a date', () => {
    const through = (date: string) => endOfDayIn(date, zone).toISOString();
    expect(noticeClosedText(through('2026-12-21'), now, zone)).toBe('Closed today');
    expect(noticeClosedText(through('2026-12-22'), now, zone)).toBe('Closed through tomorrow');
    expect(noticeClosedText(through('2026-12-24'), now, zone)).toBe('Closed through Thu');
    expect(noticeClosedText(through('2027-01-04'), now, zone)).toBe('Closed through Mon, Jan 4');
  });

  it('puts the reason in the banner, except for Other', () => {
    const until = endOfDayIn('2026-12-21', zone).toISOString();
    expect(farmstandNoticeBannerText({ reason: 'wind', until }, now, zone)).toBe('Farmstand closed today: too windy');
    expect(farmstandNoticeBannerText({ reason: 'away', until: endOfDayIn('2026-12-23', zone).toISOString() }, now, zone)).toBe(
      'Farmstand closed through Wed: we’re away',
    );
    expect(farmstandNoticeBannerText({ reason: 'other', until }, now, zone)).toBe('Farmstand closed today');
  });

  it('uses each reason’s own icon, and the baker’s pick for Other', () => {
    expect(noticeIconFor('rain', 'heart')).toBe('rain');
    expect(noticeIconFor('other', 'heart')).toBe('heart');
    expect(noticeIconFor('other', 'nonsense')).toBe('alert');
  });

  it('checks the message and the last day', () => {
    const ok = { reason: 'wind', message: '', through: '2026-12-21' };
    expect(noticeProblem(ok, '2026-12-21')).toBeNull();
    expect(noticeProblem({ ...ok, reason: 'other' }, '2026-12-21')).toContain('short message');
    expect(noticeProblem({ ...ok, message: 'x'.repeat(141) }, '2026-12-21')).toContain('140 characters');
    expect(noticeProblem({ ...ok, through: '2026-12-20' }, '2026-12-21')).toContain('today or a later day');
    expect(noticeProblem({ ...ok, through: '2027-03-01' }, '2026-12-21')).toContain('within 60 days');
  });
});
