/**
 * The customer's request cart (plan Section 10.1). Prices here are estimates for display;
 * the shop script recomputes everything when the request is sent.
 */
import { z } from 'zod';
import type { PublicDrop, PublicGood } from '../logic/storefrontContracts';
import { unitPrice } from '../logic/totals';
import type { QtyRules } from './qtyRules';

export const cartItemSchema = z.object({
  goodId: z.string(),
  qty: z.number().int().positive(),
  itemNote: z.string(),
});
export type CartItem = z.infer<typeof cartItemSchema>;
export const cartSchema = z.array(cartItemSchema);

export { qtyRules, type QtyRules } from './qtyRules';

/** The nearest allowed quantity: on a step from the minimum, and inside the range. */
export function snapQty(qty: number, rules: QtyRules): number {
  if (!Number.isFinite(qty)) return rules.min;
  const steps = Math.max(0, Math.round((qty - rules.min) / rules.step));
  const snapped = rules.min + steps * rules.step;
  return rules.max !== null && snapped > rules.max ? Math.max(rules.min, rules.max) : snapped;
}

function joinNotes(first: string, second: string): string {
  if (!second || first === second) return first;
  return first ? `${first}; ${second}` : second;
}

/** Adds an item, or adds its quantity to the line with the same good (owner choice). */
export function addToCart(cart: readonly CartItem[], added: CartItem): CartItem[] {
  const at = cart.findIndex((line) => line.goodId === added.goodId);
  if (at === -1) return [...cart, added];
  return cart.map((line, index) =>
    index === at ? { ...line, qty: line.qty + added.qty, itemNote: joinNotes(line.itemNote, added.itemNote) } : line,
  );
}

export const changeQty = (cart: readonly CartItem[], index: number, qty: number): CartItem[] =>
  cart.map((line, at) => (at === index ? { ...line, qty } : line));

export const removeFromCart = (cart: readonly CartItem[], index: number): CartItem[] =>
  cart.filter((_, at) => at !== index);

export interface CartLine {
  /** Place in the cart, for changing or removing it. */
  index: number;
  good: PublicGood;
  name: string;
  qty: number;
  itemNote: string;
  /** Null when the baker sets the price. */
  unitPrice: number | null;
  lineTotal: number | null;
}

/** Cart items joined to today's menu. Goods no longer on the menu are left out. */
export function cartLines(cart: readonly CartItem[], goods: readonly PublicGood[]): CartLine[] {
  return cart.flatMap((item, index) => {
    const good = goods.find((candidate) => candidate.goodId === item.goodId);
    if (!good) return [];
    const price = unitPrice(good);
    return [
      {
        index,
        good,
        name: good.name,
        qty: item.qty,
        itemNote: item.itemNote,
        unitPrice: price,
        lineTotal: price === null ? null : price * item.qty,
      },
    ];
  });
}

/** How many items, the estimated total of the priced lines, and whether the baker must price any. */
export function cartEstimate(lines: readonly CartLine[]): { count: number; total: number; needsBaker: boolean } {
  return {
    count: lines.reduce((sum, line) => sum + line.qty, 0),
    total: lines.reduce((sum, line) => sum + (line.lineTotal ?? 0), 0),
    needsBaker: lines.some((line) => line.lineTotal === null),
  };
}

/** The drop a drop order is for: the one selling its first good (a good is in one open drop at a time). */
export function cartDrop(drops: readonly PublicDrop[], cart: readonly CartItem[]): PublicDrop | null {
  const first = cart[0];
  return (first && drops.find((drop) => drop.goods.some((good) => good.goodId === first.goodId))) ?? null;
}

/** Adds to the drop order, or starts it over when the good is from a different (or ended) drop. */
export function addToDropCart(drops: readonly PublicDrop[], cart: readonly CartItem[], added: CartItem): CartItem[] {
  const current = cartDrop(drops, cart);
  return current?.goods.some((good) => good.goodId === added.goodId) ? addToCart(cart, added) : [added];
}
