/**
 * What an email or order page says about handing over one order: its time, the private pickup address and the hand-over
 * note (DROP-PICKUP-01, DELIVERY-01).
 */
import type { Drop } from '../../src/logic/dropContracts';
import { pickupInstructionsFor, showsPickupPlace, type PickupPlace } from '../../src/logic/pickupPlace';
import { orderPickupTimes, type PickupTimes } from '../../src/logic/pickupTimes';
import { readDrops } from './Drops';
import type { ShopEnv } from './Env';
import { readGoods } from './Goods';
import type { ItemRow, OrderRow } from './Orders';

export const isDelivery = (row: Pick<OrderRow, 'fulfillment'>): boolean => row.fulfillment.toLowerCase() === 'delivery';

export const pickupTimesFor = (row: OrderRow, drop: Drop | undefined): PickupTimes =>
  orderPickupTimes({ dueDate: row.due_date, dueTime: row.due_time, delivery: isDelivery(row) }, drop);

/** The order's drop, if it has one that's still in the Sheet. */
export const dropOf = (env: ShopEnv, row: OrderRow, action: string): Drop | undefined =>
  row.drop_id === '' || env.tabs.headers('Drops') === null ? undefined : readDrops(env, action).find((drop) => drop.dropId === row.drop_id);

/**
 * The pickup address and instructions, only for a pickup order that's paid in full and not finished. `status` must be
 * worked out from the recorded payments. Undefined for everyone else, and when the baker has set neither.
 */
export function pickupPlaceFor(settings: Record<string, string>, row: OrderRow, status: string, drop: Drop | undefined): PickupPlace | undefined {
  if (!showsPickupPlace({ status, delivery: isDelivery(row) })) return undefined;
  const place = { address: (settings.default_pickup_address ?? '').trim(), instructions: pickupInstructionsFor(settings.pickup_instructions, drop) };
  return place.address === '' && place.instructions === '' ? undefined : place;
}

/** Goods marked "Hand to customer in person". */
export const handOverGoods = (env: ShopEnv, action: string): ReadonlySet<string> =>
  new Set(readGoods(env, action).rows.filter((good) => good.handToCustomer === true).map((good) => good.goodId));

/** Whether a delivery order holds something that can't be left at the door. */
export const needsHandOver = (row: OrderRow, items: ReadonlyMap<string, readonly ItemRow[]>, goods: ReadonlySet<string>): boolean =>
  isDelivery(row) && (items.get(row.order_id) ?? []).some((item) => goods.has(item.good_id));
