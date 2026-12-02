import { describe, expect, it } from 'vitest';
import { seed } from '../../tests/seed';
import type { Good } from './model';
import type { Drop } from './dropContracts';
import { dropDatesProblem, dropGood, dropState, lockedGoodIds } from './drops';

const drop = (over: Partial<Drop> = {}): Drop => ({
  dropId: 'd1',
  name: 'Holiday drop',
  message: '',
  pickupDate: '2026-12-19',
  opensOn: '2026-12-05',
  closesOn: '2026-12-15',
  goods: [{ goodId: 'choc', minQty: null, maxQty: null, qty: null }],
  ended: false,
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
  });
});

describe('dropGood', () => {
  const choc = seed.goods.find((good) => good.goodId === 'choc') as Good;
  const limited: Good = { ...choc, minQty: 2, maxQty: 12, availableDates: ['2026-12-01'], availableWeekdays: [1] };

  it('uses the drop’s min and max over the good’s, and sells on the pickup day whatever its own days', () => {
    const inDrop = dropGood(limited, { goodId: 'choc', minQty: 6, maxQty: null, qty: 40 });
    expect(inDrop).toMatchObject({ minQty: 6, maxQty: 12, availableDates: [], availableWeekdays: [] });
  });

  it('keeps the good’s own limits when the drop sets none', () => {
    expect(dropGood(limited, { goodId: 'choc', minQty: null, maxQty: null, qty: null })).toMatchObject({ minQty: 2, maxQty: 12 });
  });
});

describe('lockedGoodIds', () => {
  it('holds goods in upcoming and open drops for the drop, and frees them once it closes', () => {
    const drops = [drop(), drop({ dropId: 'd2', goods: [{ goodId: 'lemon', minQty: null, maxQty: null, qty: null }], ended: true })];
    expect([...lockedGoodIds(drops, '2026-12-01')]).toEqual(['choc']);
    expect([...lockedGoodIds(drops, '2026-12-10')]).toEqual(['choc']);
    expect([...lockedGoodIds(drops, '2026-12-16')]).toEqual([]);
  });
});
