/**
 * What a good's card and sheet offer (BK-03, D-083): **order** it, **sold out**, or **message** the baker for
 * availability. A good shown only because it comes in a box is **look only** (BOX-02): nothing to order or message.
 * Goods always show on the storefront; only this changes. The script still checks every request.
 */
import { addDays, addMonths, checkDate, checkGood } from '../logic/availability';
import type { Good, Order } from '../logic/model';
import type { Ordering, PublicGood } from '../logic/storefrontContracts';
import { qtyRules } from './cart';

export type GoodAction = 'order' | 'sold_out' | 'message' | 'look_only';

/** The storefront's booked days as stand-in orders, so the shared availability rules can count them. */
export function bookedOrders(ordering: Ordering): Order[] {
  return ordering.booked.flatMap((day) =>
    Array.from({ length: Math.max(1, day.orders) }, (_, index) => ({
      orderId: `${day.date}-${index}`,
      orderNumber: '',
      status: 'Request' as const,
      customerName: '',
      customerPhone: '',
      dueDate: day.date,
      dueTime: '',
      fulfillment: 'pickup' as const,
      address: '',
      customerNotes: '',
      internalNotes: '',
      total: null,
      amountPaid: 0,
      lines:
        index === 0
          ? Object.entries(day.goods).map(([goodId, qty]) => ({ goodId, goodName: '', variant: '', qty, unitPrice: null, itemNote: '' }))
          : [],
    })),
  );
}

export const asGood = (good: PublicGood): Good => ({
  ...good,
  status: 'Active',
  sellable: true,
  piecesPerUnit: null,
  stock: good.stockMode === 'total' ? good.stockLeft : good.dailyStock,
});

/**
 * `order` when some open day in the booking window offers the good with enough stock; `sold_out` when it is offered
 * but none is left; `message` when the shop is paused, takes orders by message outside drops (DR-01), or no open day offers it. Pass `orders` to reuse them across goods.
 */
export function goodAction(good: PublicGood, ordering: Ordering, orders: readonly Order[] = bookedOrders(ordering)): GoodAction {
  if (good.lookOnly) return 'look_only';
  const { today, rules } = ordering;
  if (rules.paused || !ordering.requestsOn) return 'message';
  const qty = qtyRules(good);
  if (qty.max !== null && qty.max < qty.min) return 'sold_out';
  // Options and steps don't change whether a day works, so leave them out of the check.
  const plain = { ...asGood(good), qtyStep: null, maxQty: null };
  const last = addMonths(today, rules.bookingHorizonMonths);
  let offered = false;
  for (let date = addDays(today, rules.leadTimeDays); date <= last; date = addDays(date, 1)) {
    if (checkDate(date, today, rules, orders) !== null) continue;
    const problem = checkGood(plain, { date, qty: qty.min }, orders);
    if (problem === null) return 'order';
    if (problem === 'out_of_stock') offered = true;
  }
  return offered ? 'sold_out' : 'message';
}
