import { analyticsItem, type AnalyticsItem } from '../analytics';
import { cartEstimate, cartLines, type CartItem } from './cart';
import type { PublicGood } from '../logic/storefrontContracts';

/** The cart's goods and estimated value for an analytics event. Prices the baker sets count as zero. */
export function cartAnalytics(cart: readonly CartItem[], goods: readonly PublicGood[]): { items: AnalyticsItem[]; valueCents: number } {
  const lines = cartLines(cart, goods);
  return {
    items: lines.map((line) => analyticsItem({ ...line, option: cart[line.index]?.option })),
    valueCents: cartEstimate(lines).total,
  };
}
