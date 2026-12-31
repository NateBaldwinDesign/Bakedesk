import { describe, expect, it } from 'vitest';
import { seed } from '../../tests/seed';
import type { Good } from './model';
import type { Drop } from './dropContracts';
import { dropDatesProblem, dropGood, dropsOverlap, dropSlugBase, dropState, holdingDrop, isDropSlug, lockedGoodIds, showingDrop, testDrop, withSlugs } from './drops';

const drop = (over: Partial<Drop> = {}): Drop => ({
  dropId: 'd1',
  name: 'Holiday drop',
  message: '',
  pickupDate: '2026-12-19',
  opensOn: '2026-12-05',
  closesOn: '2026-12-15',
  goods: [{ goodId: 'choc', minQty: null, maxQty: null, qty: null, featured: false }],
  ended: false,
  photoUrl: '',
  colors: null,
  ...over,
});

describe('dropState (BK-02)', () => {
  it('is upcoming before it opens, open through its last day, then closed', () => {
    expect(dropState(drop(), '2026-12-04')).toBe('upcoming');
    expect(dropState(drop(), '2026-12-05')).toBe('open');
    expect(dropState(drop(), '2026-12-15')).toBe('open');
    expect(dropState(drop(), '2026-12-16')).toBe('closed');
  });

  it('is closed once the baker ends it', () => {
    expect(dropState(drop({ ended: true }), '2026-12-10')).toBe('closed');
  });
});

describe('dropDatesProblem', () => {
  it('needs it to open before it closes, and close by pickup day', () => {
    expect(dropDatesProblem(drop())).toBeNull();
    expect(dropDatesProblem(drop({ closesOn: '2026-12-19' }))).toBeNull();
    expect(dropDatesProblem(drop({ opensOn: '2026-12-16' }))).toMatch(/open before/);
    expect(dropDatesProblem(drop({ closesOn: '2026-12-20' }))).toMatch(/pickup/);
    expect(dropDatesProblem(drop({ pickupFrom: '16:00', pickupUntil: '14:00' }))).toMatch(/later/);
  });
});

describe('dropGood', () => {
  const choc = seed.goods.find((good) => good.goodId === 'choc') as Good;
  const limited: Good = { ...choc, minQty: 2, maxQty: 12, availableDates: ['2026-12-01'], availableWeekdays: [1] };

  it('uses the drop’s min and max over the good’s, and sells on the pickup day whatever its own days', () => {
    const inDrop = dropGood(limited, { goodId: 'choc', minQty: 6, maxQty: null, qty: 40, featured: false });
    expect(inDrop).toMatchObject({ minQty: 6, maxQty: 12, availableDates: [], availableWeekdays: [] });
  });

  it('keeps the good’s own limits when the drop sets none', () => {
    expect(dropGood(limited, { goodId: 'choc', minQty: null, maxQty: null, qty: null, featured: false })).toMatchObject({ minQty: 2, maxQty: 12 });
  });

  it('sells a Hidden or not-for-sale good through the drop, but never an Archived one (BOX-03)', () => {
    const item = { goodId: 'choc', minQty: null, maxQty: null, qty: null, featured: false };
    expect(dropGood({ ...choc, status: 'Hidden', sellable: false }, item)).toMatchObject({ status: 'Active', sellable: true });
    expect(dropGood({ ...choc, status: 'Archived' }, item)).toMatchObject({ status: 'Archived' });
  });
});

describe('holdingDrop (BOX-03)', () => {
  it('is the upcoming or open drop a good is in, and none once that drop is over', () => {
    const drops = [drop({ dropId: 'old', ended: true }), drop()];
    expect(holdingDrop(drops, 'choc', '2026-12-01')?.dropId).toBe('d1');
    expect(holdingDrop(drops, 'choc', '2026-12-15')?.dropId).toBe('d1');
    expect(holdingDrop(drops, 'choc', '2026-12-16')).toBeNull();
    expect(holdingDrop(drops, 'lemon', '2026-12-10')).toBeNull();
  });
});

describe('lockedGoodIds', () => {
  it('holds goods in upcoming and open drops for the drop, and frees them once it closes', () => {
    const drops = [drop(), drop({ dropId: 'd2', goods: [{ goodId: 'lemon', minQty: null, maxQty: null, qty: null, featured: false }], ended: true })];
    expect([...lockedGoodIds(drops, '2026-12-01')]).toEqual(['choc']);
    expect([...lockedGoodIds(drops, '2026-12-10')]).toEqual(['choc']);
    expect([...lockedGoodIds(drops, '2026-12-16')]).toEqual([]);
  });
});

describe('dropsOverlap (DR-01: one drop at a time)', () => {
  it('overlaps when one drop opens before the other’s pickup day', () => {
    expect(dropsOverlap(drop(), drop({ opensOn: '2026-12-19', closesOn: '2026-12-20', pickupDate: '2026-12-21' }))).toBe(true);
    expect(dropsOverlap(drop(), drop({ opensOn: '2026-11-20', closesOn: '2026-11-30', pickupDate: '2026-12-05' }))).toBe(true);
  });

  it('doesn’t overlap when one is picked up before the other opens', () => {
    expect(dropsOverlap(drop(), drop({ opensOn: '2026-12-20', closesOn: '2026-12-22', pickupDate: '2026-12-23' }))).toBe(false);
    expect(dropsOverlap(drop(), drop({ opensOn: '2026-11-01', closesOn: '2026-11-02', pickupDate: '2026-12-04' }))).toBe(false);
  });
});

describe('showingDrop (DR-01)', () => {
  const later = drop({ dropId: 'd2', opensOn: '2026-12-20', closesOn: '2026-12-22', pickupDate: '2026-12-23' });

  it('shows the open drop first, else the soonest upcoming one, else none', () => {
    expect(showingDrop([later, drop()], '2026-12-01')).toEqual({ drop: drop(), state: 'upcoming' });
    expect(showingDrop([later, drop()], '2026-12-10')).toEqual({ drop: drop(), state: 'open' });
    expect(showingDrop([later, drop()], '2026-12-16')).toEqual({ drop: later, state: 'upcoming' });
    expect(showingDrop([later, drop()], '2026-12-24')).toBeNull();
  });

  it('prefers an open drop over an upcoming one with a sooner pickup', () => {
    const open = drop({ dropId: 'd3', opensOn: '2026-11-01', closesOn: '2026-12-25', pickupDate: '2026-12-26' });
    expect(showingDrop([drop(), open], '2026-12-01')).toEqual({ drop: open, state: 'open' });
  });

  it('skips ended drops', () => {
    expect(showingDrop([drop({ ended: true })], '2026-12-10')).toBeNull();
  });
});

describe('test drops (TEST-01)', () => {
  const test = drop({ dropId: 't1', test: true });

  it('never show to customers, lock goods or hold goods', () => {
    expect(showingDrop([test], '2026-12-10')).toBeNull();
    expect(lockedGoodIds([test], '2026-12-10').size).toBe(0);
    expect(holdingDrop([test], 'choc', '2026-12-10')).toBeNull();
    expect(showingDrop([test, drop({ dropId: 'd9' })], '2026-12-10')?.drop.dropId).toBe('d9');
  });

  it('testDrop picks the newest test drop that is not ended or past pickup', () => {
    const older = drop({ dropId: 't0', test: true, pickupDate: '2026-11-01', opensOn: '2026-10-01', closesOn: '2026-10-30' });
    const newer = drop({ dropId: 't2', test: true, pickupDate: '2027-01-10', opensOn: '2027-01-01', closesOn: '2027-01-05' });
    expect(testDrop([drop(), test, newer], '2026-12-10')?.dropId).toBe('t2');
    expect(testDrop([older], '2026-12-10')).toBeNull();
    expect(testDrop([drop({ test: true, ended: true })], '2026-12-10')).toBeNull();
    expect(testDrop([drop()], '2026-12-10')).toBeNull();
  });
});

describe('drop short names (SITE-02)', () => {
  it('makes a short name from the name and the pickup year', () => {
    expect(dropSlugBase('Holiday Pies!', '2026-12-19')).toBe('holiday-pies-2026');
    expect(dropSlugBase('Holiday Drop 2026', '2026-12-19')).toBe('holiday-drop-2026');
    expect(dropSlugBase('  Crème brûlée & Co.  ', '2027-02-01')).toBe('creme-brulee-co-2027');
    expect(dropSlugBase('!!!', '2027-02-01')).toBe('drop-2027');
  });

  it('keeps saved short names and gives each drop a different one', () => {
    const named = withSlugs([
      { dropId: 'a', name: 'Pies', pickupDate: '2026-12-19', slug: '' },
      { dropId: 'b', name: 'Pies', pickupDate: '2026-11-01', slug: 'pies-2026' },
      { dropId: 'c', name: 'Pies', pickupDate: '2026-10-01', slug: '' },
    ]);
    expect(named.map((drop) => drop.slug)).toEqual(['pies-2026-2', 'pies-2026', 'pies-2026-3']);
  });

  it('checks a short name from an address', () => {
    expect(isDropSlug('holiday-pies-2026')).toBe(true);
    expect(isDropSlug('Holiday')).toBe(false);
    expect(isDropSlug('../admin')).toBe(false);
    expect(isDropSlug('')).toBe(false);
    expect(isDropSlug('a'.repeat(81))).toBe(false);
  });
});
