/**
 * The delivery area the baker draws (DELIVERY-01): shapes to deliver in, and "no delivery" patches inside them.
 * Points are latitude and longitude. The shape stays private; customers only learn yes or no.
 */
import { z } from 'zod';

export interface MapPoint {
  lat: number;
  lng: number;
}

export const AREA_LIMITS = { shapes: 10, points: 100, miles: 50 } as const;

const round = (value: number) => Math.round(value * 100_000) / 100_000;
const pointSchema = z.object({ lat: z.number().min(-85).max(85).transform(round), lng: z.number().min(-180).max(180).transform(round) });
const shapeSchema = z
  .array(pointSchema)
  .min(3, 'Each area needs at least 3 corners.')
  .max(AREA_LIMITS.points, `Use ${AREA_LIMITS.points} corners or fewer in each area.`)
  .refine((points) => Math.abs(shapeSize(points)) > 1e-9, 'One of the areas is too small. Move its corners apart.');

export const deliveryAreaSchema = z.object({
  areas: z.array(shapeSchema).max(AREA_LIMITS.shapes),
  holes: z.array(shapeSchema).max(AREA_LIMITS.shapes),
});
export type DeliveryArea = z.infer<typeof deliveryAreaSchema>;

export const EMPTY_AREA: DeliveryArea = { areas: [], holes: [] };

/** The saved area, or an empty one when it's blank or unreadable, so a broken cell never delivers everywhere. */
export function readDeliveryArea(text: string | undefined): DeliveryArea {
  try {
    const parsed = deliveryAreaSchema.safeParse(JSON.parse(text ?? ''));
    if (parsed.success) return parsed.data;
  } catch {
    // Blank or unreadable.
  }
  return EMPTY_AREA;
}

const pairs = (shape: readonly MapPoint[]): [MapPoint, MapPoint][] => shape.map((point, i) => [point, shape[(i + 1) % shape.length] ?? point]);

const shapeSize = (shape: readonly MapPoint[]) => pairs(shape).reduce((sum, [a, b]) => sum + a.lng * b.lat - b.lng * a.lat, 0) / 2;

const EDGE = 1e-9;

function onEdge(point: MapPoint, a: MapPoint, b: MapPoint): boolean {
  const cross = (b.lng - a.lng) * (point.lat - a.lat) - (b.lat - a.lat) * (point.lng - a.lng);
  if (Math.abs(cross) > EDGE) return false;
  return (
    point.lat >= Math.min(a.lat, b.lat) - EDGE && point.lat <= Math.max(a.lat, b.lat) + EDGE &&
    point.lng >= Math.min(a.lng, b.lng) - EDGE && point.lng <= Math.max(a.lng, b.lng) + EDGE
  );
}

/** Whether a point is in a shape. The edge counts as inside. */
export function inShape(point: MapPoint, shape: readonly MapPoint[]): boolean {
  let inside = false;
  for (const [a, b] of pairs(shape)) {
    if (onEdge(point, a, b)) return true;
    if (a.lat > point.lat !== b.lat > point.lat && point.lng < ((b.lng - a.lng) * (point.lat - a.lat)) / (b.lat - a.lat) + a.lng) inside = !inside;
  }
  return inside;
}

export const inDeliveryArea = (point: MapPoint, area: DeliveryArea): boolean =>
  area.areas.some((shape) => inShape(point, shape)) && !area.holes.some((shape) => inShape(point, shape));

const MILES_PER_DEGREE = 69.055;

/** A circle as corners the baker can then drag. */
export function circleShape(center: MapPoint, miles: number, corners = 16): MapPoint[] {
  return Array.from({ length: corners }, (_, i) => {
    const angle = (2 * Math.PI * i) / corners;
    const lat = (miles / MILES_PER_DEGREE) * Math.cos(angle);
    const lng = ((miles / MILES_PER_DEGREE) * Math.sin(angle)) / Math.cos((center.lat * Math.PI) / 180);
    return { lat: round(center.lat + lat), lng: round(center.lng + lng) };
  });
}
