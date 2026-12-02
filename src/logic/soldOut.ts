/**
 * Sold-out alerts (BK-06): which goods an order just sold out. A good counts once, at the order that takes its last
 * one; a good already sold out can't be ordered, so it isn't named again until the baker restocks it.
 */
import { stockLeft } from './availability';
import type { Good, Order } from './model';

export interface SoldOut {
  goodId: string;
  name: string;
  /** The day that's full for per-day stock; null when the good's whole stock is gone. */
  date: string | null;
}

/** Goods in `used` (good and quantity ordered) that were in stock before this order and have none left after it. */
export function newlySoldOut(used: Iterable<readonly [Good, number]>, date: string, otherOrders: readonly Order[]): SoldOut[] {
  const soldOut: SoldOut[] = [];
  for (const [good, qty] of used) {
    const before = stockLeft(good, date, otherOrders);
    if (before === null || before <= 0 || qty < before) continue;
    soldOut.push({ goodId: good.goodId, name: good.name, date: good.stockMode === 'per_date' ? date : null });
  }
  return soldOut;
}
