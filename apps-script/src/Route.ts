/**
 * Delivery routes (CAL-02): `route.get` for the Schedule, and the driving order the calendar's Deliveries
 * event uses. Google Maps sorts the stops; if it can't, stops stay in time order and the route still works.
 */
import { CALENDAR_STATUSES, deliveryOrder, type CalendarOrder } from '../../src/logic/calendar';
import { routeGetPayload, type RouteData } from '../../src/logic/routeContracts';
import { applyRouteOrder, directionsLinks, MAX_ROUTE_STOPS } from '../../src/logic/route';
import type { ShopEnv } from './Env';
import { handOverGoods } from './OrderPlace';
import { calendarOrders, itemsByOrder } from './Orders';
import { readSettings } from './Settings';
import { logLine, parsePayload } from './Table';

type Stop = Pick<CalendarOrder, 'orderId' | 'address'>;

/**
 * `stops` in Google's driving order from `home` and back, or null when there's nothing to sort or Google can't.
 * Stops with no address follow the rest.
 */
export function sortStops<T extends Stop>(env: ShopEnv, home: string, stops: readonly T[], action: string): T[] | null {
  const placed = stops.filter((stop) => stop.address.trim() !== '');
  if (!home.trim() || placed.length < 2 || placed.length > MAX_ROUTE_STOPS) return null;
  try {
    const order = env.maps.bestOrder(home.trim(), placed.map((stop) => stop.address.trim()));
    const sorted = applyRouteOrder(placed, order);
    return [...sorted, ...stops.filter((stop) => stop.address.trim() === '')];
  } catch (error) {
    try {
      logLine(env, 'warn', action, `Google Maps couldn’t sort the delivery stops: ${error instanceof Error ? error.message : String(error)}`);
    } catch {
      // The Log tab may be unavailable too; time order still works.
    }
    return null;
  }
}

const isDelivery = (order: CalendarOrder) => order.fulfillment === 'delivery';

/** Each day's calendar deliveries as order IDs in driving order, for days Google could sort. */
export function deliveryRoutes(env: ShopEnv, home: string, orders: readonly CalendarOrder[], action: string): Record<string, string[]> {
  const byDay = new Map<string, CalendarOrder[]>();
  for (const order of orders) {
    if (isDelivery(order) && CALENDAR_STATUSES.includes(order.status)) byDay.set(order.dueDate, [...(byDay.get(order.dueDate) ?? []), order]);
  }
  const routes: Record<string, string[]> = {};
  for (const [date, stops] of byDay) {
    const sorted = sortStops(env, home, deliveryOrder(stops), action);
    if (sorted) routes[date] = sorted.map((stop) => stop.orderId);
  }
  return routes;
}

/** route.get: one day's deliveries that are agreed (not requests or canceled), in driving order. */
export function getRoute(payload: unknown, env: ShopEnv): RouteData {
  const { date } = parsePayload(routeGetPayload, payload);
  const home = readSettings(env).default_pickup_address?.trim() ?? '';
  const stops = deliveryOrder(
    calendarOrders(env, 'route.get').filter((order) => isDelivery(order) && order.dueDate === date && order.status !== 'Request' && order.status !== 'Canceled'),
  );
  const sorted = sortStops(env, home, stops, 'route.get');
  const ordered = sorted ?? stops;
  const items = itemsByOrder(env);
  const handOver = handOverGoods(env, 'route.get');
  return {
    date,
    home,
    stops: ordered.map(({ orderId, orderNumber, customerName, dueTime, address }) => ({
      orderId,
      orderNumber,
      customerName,
      dueTime,
      address,
      ...((items.get(orderId) ?? []).some((item) => handOver.has(item.good_id)) ? { handOver: true } : {}),
    })),
    links: directionsLinks(home, ordered.map((stop) => stop.address)),
    sorted: sorted !== null,
  };
}
