/** Changes the baker can make to a delivery area without dragging on the map (DELIVERY-01). */
import { AREA_LIMITS, type DeliveryArea, type MapPoint } from '../../logic/deliveryArea';

export type ShapeKind = 'areas' | 'holes';
export interface ShapeRef {
  kind: ShapeKind;
  index: number;
}
export type Direction = 'north' | 'south' | 'east' | 'west';

const MILES_PER_DEGREE = 69.055;
const HEADING: Record<Direction, [lat: number, lng: number]> = { north: [1, 0], south: [-1, 0], east: [0, 1], west: [0, -1] };

export function movePoint(point: MapPoint, direction: Direction, miles: number): MapPoint {
  const [lat, lng] = HEADING[direction];
  const degrees = miles / MILES_PER_DEGREE;
  return { lat: point.lat + lat * degrees, lng: point.lng + (lng * degrees) / Math.cos((point.lat * Math.PI) / 180) };
}

export const moveShape = (shape: readonly MapPoint[], direction: Direction, miles: number): MapPoint[] =>
  shape.map((point) => movePoint(point, direction, miles));

export function shapeCenter(shape: readonly MapPoint[]): MapPoint {
  const lats = shape.map((point) => point.lat);
  const lngs = shape.map((point) => point.lng);
  return { lat: (Math.min(...lats) + Math.max(...lats)) / 2, lng: (Math.min(...lngs) + Math.max(...lngs)) / 2 };
}

/** Bigger or smaller, staying where it is. */
export function scaleShape(shape: readonly MapPoint[], by: number): MapPoint[] {
  const center = shapeCenter(shape);
  return shape.map((point) => ({ lat: center.lat + (point.lat - center.lat) * by, lng: center.lng + (point.lng - center.lng) * by }));
}

/** A new corner halfway between this one and the next. */
export function addCorner(shape: readonly MapPoint[], index: number): MapPoint[] {
  const here = shape[index];
  const next = shape[(index + 1) % shape.length];
  if (!here || !next || shape.length >= AREA_LIMITS.points) return [...shape];
  return [...shape.slice(0, index + 1), { lat: (here.lat + next.lat) / 2, lng: (here.lng + next.lng) / 2 }, ...shape.slice(index + 1)];
}

/** A shape keeps at least 3 corners. */
export const removeCorner = (shape: readonly MapPoint[], index: number): MapPoint[] =>
  shape.length <= 3 ? [...shape] : shape.filter((_, i) => i !== index);

export const shapeAt = (area: DeliveryArea, ref: ShapeRef | null): MapPoint[] | undefined => (ref ? area[ref.kind][ref.index] : undefined);

export const changeShape = (area: DeliveryArea, ref: ShapeRef, shape: MapPoint[]): DeliveryArea => ({
  ...area,
  [ref.kind]: area[ref.kind].map((old, i) => (i === ref.index ? shape : old)),
});

export const removeShape = (area: DeliveryArea, ref: ShapeRef): DeliveryArea => ({ ...area, [ref.kind]: area[ref.kind].filter((_, i) => i !== ref.index) });

export const shapeName = (area: DeliveryArea, { kind, index }: ShapeRef): string => {
  const name = kind === 'areas' ? 'Delivery area' : 'No delivery here';
  return area[kind].length > 1 ? `${name} ${index + 1}` : name;
};
