import { describe, expect, it } from 'vitest';
import { circleShape, deliveryAreaSchema, EMPTY_AREA, inDeliveryArea, readDeliveryArea } from './deliveryArea';

const square = (from: number, to: number) => [{ lat: from, lng: from }, { lat: from, lng: to }, { lat: to, lng: to }, { lat: to, lng: from }];

describe('inDeliveryArea (DELIVERY-01)', () => {
  const area = { areas: [square(0, 10), square(20, 30)], holes: [square(4, 6)] };
  it.each([
    ['inside the first area', 2, 2, true],
    ['inside the second area', 25, 25, true],
    ['on the edge', 0, 5, true],
    ['on a corner', 10, 10, true],
    ['between the areas', 15, 15, false],
    ['in a no-delivery patch', 5, 5, false],
    ['level with a corner but outside', 10, 12, false],
  ])('%s', (_name, lat, lng, inside) => {
    expect(inDeliveryArea({ lat, lng }, area)).toBe(inside);
  });

  it('follows a shape that bends inward', () => {
    const shape = [{ lat: 0, lng: 0 }, { lat: 0, lng: 10 }, { lat: 10, lng: 10 }, { lat: 2, lng: 5 }, { lat: 10, lng: 0 }];
    expect(inDeliveryArea({ lat: 8, lng: 5 }, { areas: [shape], holes: [] })).toBe(false);
    expect(inDeliveryArea({ lat: 1, lng: 5 }, { areas: [shape], holes: [] })).toBe(true);
  });
});

describe('circleShape', () => {
  it('reaches about the chosen number of miles each way', () => {
    const center = { lat: 34.54, lng: -112.47 };
    const area = { areas: [circleShape(center, 5)], holes: [] };
    expect(deliveryAreaSchema.safeParse(area).success).toBe(true);
    const milesNorth = (miles: number) => ({ ...center, lat: center.lat + miles / 69.055 });
    expect(inDeliveryArea(milesNorth(4.8), area)).toBe(true);
    expect(inDeliveryArea(milesNorth(5.2), area)).toBe(false);
    const milesEast = (miles: number) => ({ ...center, lng: center.lng + miles / (69.055 * Math.cos((center.lat * Math.PI) / 180)) });
    expect(inDeliveryArea(milesEast(4.8), area)).toBe(true);
    expect(inDeliveryArea(milesEast(5.2), area)).toBe(false);
  });
});

describe('readDeliveryArea', () => {
  it.each([undefined, '', 'nope', '[]', '{"areas":[[{"lat":1,"lng":1},{"lat":2,"lng":2}]],"holes":[]}', '{"areas":[[{"lat":1,"lng":1},{"lat":2,"lng":2},{"lat":3,"lng":3}]],"holes":[]}'])(
    'delivers nowhere for a blank or broken cell (%s)',
    (text) => expect(readDeliveryArea(text)).toEqual(EMPTY_AREA),
  );
});
