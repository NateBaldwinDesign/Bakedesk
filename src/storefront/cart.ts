/**
 * The customer's request cart (plan Section 10.1). Prices here are estimates for display;
 * the shop script recomputes everything when the request is sent.
 */
import { z } from 'zod';
import { variantText } from '../logic/orderContracts';
import type { PublicDrop, PublicGood } from '../logic/storefrontContracts';
import { unitPrice } from '../logic/totals';

export const cartItemSchema = z.object({
  goodId: z.string(),
  choices: z.record(z.string(), z.string()),
  qty: z.number().int().positive(),
  itemNote: z.string(),
});
export type CartItem = z.infer<typeof cartItemSchema>;
export const cartSchema = z.array(cartItemSchema);

export interface QtyRules {
  min: number;
  step: number;
  /** Null when there is no top. Below `min` means none can be added. */
  max: number | null;
}

/** The quantity stepper's range: the good's minimum, maximum and step, capped by the stock left. */
export function qtyRules(good: Pick<PublicGood, 'minQty' | 'maxQty' | 'qtyStep' | 'stockLeft'>): QtyRules {
  const step = good.qtyStep ?? 1;
  const min = good.minQty && good.minQty > 0 ? good.minQty : step;
  const caps = [good.maxQty, good.stockLeft].filter((cap): cap is number => cap !== null);
  if (caps.length === 0) return { min, step, max: null };
  const cap = Math.min(...caps);
  return { min, step, max: cap < min ? cap : min + Math.floor((cap - min) / step) * step };
}

/** The nearest allowed quantity: on a step from the minimum, and inside the range. */
export function snapQty(qty: number, rules: QtyRules): number {
  if (!Number.isFinite(qty)) return rules.min;
  const steps = Math.max(0, Math.round((qty - rules.min) / rules.step));
  const snapped = rules.min + steps * rules.step;
  return rules.max !== null && snapped > rules.max ? Math.max(rules.min, rules.max) : snapped;
}

const sameChoices = (a: Readonly<Record<string, string>>, b: Readonly<Record<string, string>>) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((key) => (a[key] ?? '') === (b[key] ?? ''));
};

function joinNotes(first: string, second: string): string {
  if (!second || first === second) return first;
  return first ? `${first}; ${second}` : second;
}

/** Adds an item, or adds its quantity to a line with the same good and options (owner choice). */
export function addToCart(cart: readonly CartItem[], added: CartItem): CartItem[] {
  const at = cart.findIndex((line) => line.goodId === added.goodId && sameChoices(line.choices, added.choices));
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
  variant: string;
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
    const price = unitPrice(good, item.choices);
    return [
      {
        index,
        good,
        name: good.name,
        variant: variantText(good.options, item.choices),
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
