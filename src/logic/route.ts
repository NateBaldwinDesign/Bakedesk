/**
 * Delivery routes (CAL-02): putting a day's delivery stops in driving order and building Google Maps
 * Directions links for them. Google picks the order (in the shop script); this file only applies it.
 */
import { fingerprint } from './fingerprint';

/** Stops Google is asked to sort in one lookup; Google's limit is 25 including start and end. */
export const MAX_ROUTE_STOPS = 23;

/** Stops between the start and end of one link. Google Maps in a phone browser takes only 3. */
export const LINK_STOPS = 3;

/** `stops` in the order Google gave (each number is a stop's place in `stops`), or unchanged if that order doesn't fit. */
export function applyRouteOrder<T>(stops: readonly T[], order: readonly number[] | null): T[] {
  if (!order || order.length !== stops.length) return [...stops];
  const seen = new Set(order);
  if (seen.size !== stops.length || order.some((place) => !Number.isInteger(place) || place < 0 || place >= stops.length)) return [...stops];
  return order.map((place) => stops[place] as T);
}

// A | separates stops in the link, so it can't appear inside one.
const clean = (address: string) => address.replace(/\|/g, ' ').replace(/\s+/g, ' ').trim();

// Built by hand: the shop script has no URL class.
function link(points: readonly string[], fromHere: boolean): string {
  const origin = fromHere ? null : (points[0] ?? null);
  const waypoints = points.slice(fromHere ? 0 : 1, -1);
  const parts: Array<[string, string]> = [['api', '1']];
  if (origin !== null) parts.push(['origin', origin]);
  parts.push(['destination', points[points.length - 1] ?? '']);
  if (waypoints.length > 0) parts.push(['waypoints', waypoints.join('|')]);
  parts.push(['travelmode', 'driving']);
  return `https://www.google.com/maps/dir/?${parts.map(([name, value]) => `${name}=${encodeURIComponent(value)}`).join('&')}`;
}

/**
 * Google Maps driving directions from `home` through each stop in order and back home. Long routes are split
 * into parts; each part starts where the last one ended. With no home address the route starts at the first stop,
 * and a lone stop starts from wherever the phone is.
 */
export function directionsLinks(home: string, addresses: readonly string[]): string[] {
  const stops = addresses.map(clean).filter((address) => address !== '');
  if (stops.length === 0) return [];
  const start = clean(home);
  if (!start && stops.length === 1) return [link(stops, true)];
  const points = start ? [start, ...stops, start] : stops;
  const links: string[] = [];
  for (let first = 0; first < points.length - 1; first += LINK_STOPS + 1) {
    links.push(link(points.slice(first, first + LINK_STOPS + 2), false));
  }
  return links;
}

/** Names one route, so a sorted order can be reused until home or a stop changes. */
export const routeKey = (home: string, addresses: readonly string[]): string => fingerprint(JSON.stringify([clean(home), ...addresses.map(clean)]));
