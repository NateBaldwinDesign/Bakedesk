/**
 * Delivery (DELIVERY-01): what each drop or day offers, how many deliveries are taken, and whether an address is in the
 * baker's area. `delivery.check` is public, so it answers one word and never the area, a distance or the baker's home.
 * Addresses are never saved or logged here; answers are remembered briefly under a scrambled key.
 */
import { areaResult } from '../../src/logic/addressLookup';
import { deliveryFull, deliveryOffer, lookupText, type DeliveryOffer, type ShopDelivery } from '../../src/logic/delivery';
import { readDeliveryArea } from '../../src/logic/deliveryArea';
import {
  deliveryCheckPayload,
  deliveryFindAddressPayload,
  type DeliveryCheckData,
  type DeliveryFindAddressData,
  type DeliveryResult,
} from '../../src/logic/deliveryContracts';
import type { Drop } from '../../src/logic/dropContracts';
import { boolCell, intCell, moneyCell } from '../../src/logic/sheetCells';
import { dropOpen, readDrops, testDropIds } from './Drops';
import type { ShopEnv } from './Env';
import { isDelivery } from './OrderPlace';
import { orderRow } from './Orders';
import { shopToday } from './Schedule';
import { readSettings } from './Settings';
import { parsePayload, readTable } from './Table';
import { isTestCode } from './TestMode';

const REMEMBER_SECONDS = 60 * 60;
/** New lookups for the whole shop. Past these, customers can still choose pickup. */
export const LOOKUPS_PER_MINUTE = 20;
export const LOOKUPS_PER_DAY = 300;
const DAY_SECONDS = 6 * 60 * 60;

export function shopDelivery(settings: Record<string, string>): ShopDelivery {
  return {
    on: boolCell.safeParse(settings.delivery_on ?? '').data ?? false,
    hasArea: readDeliveryArea(settings.delivery_area_json).areas.length > 0,
    fee: moneyCell.safeParse(settings.delivery_fee ?? '').data ?? 0,
    limit: intCell.safeParse(settings.delivery_limit ?? '').data ?? null,
  };
}

export interface BookedDeliveries {
  /** By drop ID. */
  drops: Map<string, number>;
  /** By date, for orders outside a drop. */
  days: Map<string, number>;
}

/** Deliveries already taken. Canceled orders don't count, and test orders count only in a drop still marked Test. */
export function bookedDeliveries(env: ShopEnv, testDrops: ReadonlySet<string>, skipId = ''): BookedDeliveries {
  const booked: BookedDeliveries = { drops: new Map(), days: new Map() };
  for (const row of readTable(env, 'Orders', orderRow).rows) {
    if (!isDelivery(row) || row.status === 'Canceled' || (skipId !== '' && row.order_id === skipId)) continue;
    if (row.is_test && !testDrops.has(row.drop_id)) continue;
    const [counts, key] = row.drop_id !== '' ? [booked.drops, row.drop_id] : [booked.days, row.due_date ?? ''];
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return booked;
}

export const isDeliveryFull = (offer: DeliveryOffer, booked: BookedDeliveries, dropId: string, date: string): boolean =>
  deliveryFull(offer.limit, (dropId !== '' ? booked.drops.get(dropId) : booked.days.get(date)) ?? 0);

function countLookup(env: ShopEnv): boolean {
  const now = env.now();
  const counts: [string, number, number][] = [
    [`dlv:m:${Math.floor(now.getTime() / 60_000)}`, LOOKUPS_PER_MINUTE, 120],
    [`dlv:d:${now.toISOString().slice(0, 10)}`, LOOKUPS_PER_DAY, DAY_SECONDS],
  ];
  const used = counts.map(([key]) => Number(env.cache.get(key) ?? '0'));
  if (counts.some(([, max], index) => (used[index] ?? 0) >= max)) return false;
  counts.forEach(([key, , seconds], index) => env.cache.put(key, String((used[index] ?? 0) + 1), seconds));
  return true;
}

/** Whether an address is in the saved area. The area is part of the key, so changing it forgets old answers. */
export function checkArea(env: ShopEnv, settings: Record<string, string>, address: string): Exclude<DeliveryResult, 'full'> {
  const area = readDeliveryArea(settings.delivery_area_json);
  if (area.areas.length === 0) return 'unavailable';
  const key = `dlv:a:${env.sha256Hex(`${JSON.stringify(area)}\n${lookupText(address).toLowerCase()}`)}`;
  const known = env.cache.get(key);
  if (known === 'inside' || known === 'outside' || known === 'notFound') return known;
  if (!countLookup(env)) return 'unavailable';
  const result = areaResult(env.lookupAddress(address), area);
  if (result !== 'unavailable') env.cache.put(key, result, REMEMBER_SECONDS);
  return result;
}

/** What delivery is for this drop, or for a regular request when there's none. */
export const offerFor = (settings: Record<string, string>, drop: Drop | null | undefined): DeliveryOffer => deliveryOffer(shopDelivery(settings), drop);

/** delivery.check: can this address be delivered to? */
export function checkDelivery(payload: unknown, env: ShopEnv): DeliveryCheckData {
  const input = parsePayload(deliveryCheckPayload, payload);
  if (input.website.trim() !== '') return { result: 'unavailable' };
  const settings = readSettings(env);
  const test = isTestCode(settings, input.testCode);
  let drop: Drop | null = null;
  if (input.dropId !== '') {
    const drops = readDrops(env, 'delivery.check');
    drop = drops.find((candidate) => candidate.dropId === input.dropId) ?? null;
    if (!drop || !dropOpen(drop, shopToday(env, settings), test)) return { result: 'unavailable' };
  }
  const offer = offerFor(settings, drop);
  if (!offer.offered) return { result: 'unavailable' };
  if (drop && isDeliveryFull(offer, bookedDeliveries(env, testDropIds([drop])), drop.dropId, '')) return { result: 'full' };
  return { result: checkArea(env, settings, input.address) };
}

/** delivery.findAddress: where an address is, for the baker's map and for testing an area before saving it. */
export function findAddress(payload: unknown, env: ShopEnv): DeliveryFindAddressData {
  return { points: env.lookupAddress(parsePayload(deliveryFindAddressPayload, payload).address) };
}
