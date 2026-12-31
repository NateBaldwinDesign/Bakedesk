/**
 * The US Census Bureau address lookup (DELIVERY-01): free, no key. Only the street address is ever sent.
 * Kept in one place so another lookup can replace it.
 */
import { z } from 'zod';
import { lookupText } from './delivery';
import { inDeliveryArea, type DeliveryArea, type MapPoint } from './deliveryArea';
import type { DeliveryResult } from './deliveryContracts';

export const lookupUrl = (address: string): string =>
  `https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?address=${encodeURIComponent(lookupText(address))}&benchmark=Public_AR_Current&format=json`;

const replySchema = z.object({
  result: z.object({ addressMatches: z.array(z.object({ coordinates: z.object({ x: z.number(), y: z.number() }) })) }),
});

/** Every place the lookup found, or null when its answer isn't one we can read. */
export function readLookup(text: string): MapPoint[] | null {
  try {
    const parsed = replySchema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data.result.addressMatches.map(({ coordinates }) => ({ lat: coordinates.y, lng: coordinates.x })) : null;
  } catch {
    return null;
  }
}

/** Matches that disagree about the area count as not found, so nobody is promised delivery on a guess. */
export function areaResult(points: readonly MapPoint[] | null, area: DeliveryArea): Extract<DeliveryResult, 'inside' | 'outside' | 'notFound' | 'unavailable'> {
  if (points === null) return 'unavailable';
  const inside = points.filter((point) => inDeliveryArea(point, area)).length;
  if (points.length === 0 || (inside > 0 && inside < points.length)) return 'notFound';
  return inside > 0 ? 'inside' : 'outside';
}
