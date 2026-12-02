import { describe, expect, it } from 'vitest';
import { seed } from '../../tests/seed';
import type { Good } from './model';
import { newlySoldOut } from './soldOut';

const choc = seed.goods.find((good) => good.goodId === 'choc') as Good;

describe('newlySoldOut (BK-06)', () => {
  it('names a total-stock good when the order takes the last of it', () => {
    const total: Good = { ...choc, stockMode: 'total', stock: 3 };
    expect(newlySoldOut([[total, 3]], '2026-12-19', seed.orders)).toEqual([{ goodId: 'choc', name: choc.name, date: null }]);
    expect(newlySoldOut([[total, 2]], '2026-12-19', seed.orders)).toEqual([]);
  });

  it('names the day for per-day stock when the order fills that day', () => {
    // Dec 19 already holds 3 of the 4 a day.
    const perDay: Good = { ...choc, stockMode: 'per_date', stock: 4 };
    expect(newlySoldOut([[perDay, 1]], '2026-12-19', seed.orders)).toEqual([{ goodId: 'choc', name: choc.name, date: '2026-12-19' }]);
    expect(newlySoldOut([[perDay, 1]], '2026-12-30', seed.orders)).toEqual([]);
  });

  it('says nothing for goods without stock, or already sold out before the order', () => {
    expect(newlySoldOut([[choc, 50]], '2026-12-19', seed.orders)).toEqual([]);
    expect(newlySoldOut([[{ ...choc, stockMode: 'total', stock: 0 }, 1]], '2026-12-19', seed.orders)).toEqual([]);
  });
});
