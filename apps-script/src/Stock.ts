/**
 * "Total" stock (a good's `stock` is how many are left): every order that isn't canceled holds its quantity,
 * whether it came from the storefront or the baker (P5-T02, D-059).
 */
import type { Good } from '../../src/logic/model';
import type { ShopEnv } from './Env';
import { readGoods } from './Goods';
import { itemsByOrder } from './Orders';
import { clearStorefrontCache } from './Settings';
import { logLine, updateRow } from './Table';

/** How many of each good an order holds, read from its OrderItems rows. */
export function heldQty(env: ShopEnv, orderId: string): Map<string, number> {
  return qtyByGood((itemsByOrder(env).get(orderId) ?? []).map((item) => ({ goodId: item.good_id, qty: item.qty ?? 0 })));
}

export function qtyByGood(lines: readonly { goodId: string; qty: number }[]): Map<string, number> {
  const byGood = new Map<string, number>();
  for (const line of lines) if (line.goodId !== '') byGood.set(line.goodId, (byGood.get(line.goodId) ?? 0) + line.qty);
  return byGood;
}

/** `before` with `held` added back to each total-stock good, so an order can be checked against its own stock. */
export function withHeldBack(goods: ReadonlyMap<string, Good>, held: ReadonlyMap<string, number>): Map<string, Good> {
  return new Map(
    [...goods].map(([id, good]) => [id, good.stockMode === 'total' && held.has(id) ? { ...good, stock: (good.stock ?? 0) + (held.get(id) ?? 0) } : good]),
  );
}

/**
 * Takes `change` from each total-stock good (a negative change gives stock back). Stock never goes below zero;
 * a shortfall is noted in the Log.
 */
export function changeTotalStock(env: ShopEnv, change: ReadonlyMap<string, number>, action: string, orderNumber: string): void {
  if ([...change.values()].every((qty) => qty === 0)) return;
  const now = env.now().toISOString();
  for (const good of readGoods(env, action).rows) {
    const qty = change.get(good.goodId) ?? 0;
    if (good.stockMode !== 'total' || qty === 0) continue;
    const left = (good.stock ?? 0) - qty;
    if (left < 0) logLine(env, 'warn', action, `Order ${orderNumber} needs ${-left} more ${good.name} than you have in stock, so stock is now 0.`);
    updateRow(env, 'Goods', 'good_id', good.goodId, { stock: String(Math.max(0, left)), updated_at: now });
  }
  clearStorefrontCache(env);
}
