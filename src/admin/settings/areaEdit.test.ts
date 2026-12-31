import { describe, expect, it } from 'vitest';
import { circleShape, inShape } from '../../logic/deliveryArea';
import { addCorner, changeShape, movePoint, moveShape, removeCorner, removeShape, scaleShape, shapeCenter, shapeName } from './areaEdit';

const square = [{ lat: 0, lng: 0 }, { lat: 0, lng: 2 }, { lat: 2, lng: 2 }, { lat: 2, lng: 0 }];

describe('delivery area changes (DELIVERY-01)', () => {
  it('moves a point by miles, wider in longitude away from the equator', () => {
    const start = { lat: 34.54, lng: -112.47 };
    expect(movePoint(start, 'north', 1).lat - start.lat).toBeCloseTo(0.01448, 4);
    expect(start.lat - movePoint(start, 'south', 1).lat).toBeCloseTo(0.01448, 4);
    expect(movePoint(start, 'east', 1).lng - start.lng).toBeCloseTo(0.01758, 4);
    expect(start.lng - movePoint(start, 'west', 1).lng).toBeCloseTo(0.01758, 4);
  });

  it('moves and resizes a whole shape around its middle', () => {
    expect(shapeCenter(moveShape(square, 'north', 69.055)).lat).toBeCloseTo(2);
    const bigger = scaleShape(circleShape({ lat: 34.54, lng: -112.47 }, 5), 1.2);
    expect(shapeCenter(bigger).lat).toBeCloseTo(34.54, 3);
    expect(inShape(movePoint({ lat: 34.54, lng: -112.47 }, 'north', 5.8), bigger)).toBe(true);
  });

  it('adds a corner after another, including the last, and keeps at least 3', () => {
    expect(addCorner(square, 0)[1]).toEqual({ lat: 0, lng: 1 });
    expect(addCorner(square, 3)[4]).toEqual({ lat: 1, lng: 0 });
    expect(removeCorner(square, 1)).toHaveLength(3);
    expect(removeCorner(square.slice(0, 3), 1)).toHaveLength(3);
  });

  it('changes and removes only the chosen shape', () => {
    const area = { areas: [square, square], holes: [square] };
    expect(changeShape(area, { kind: 'areas', index: 1 }, []).areas).toEqual([square, []]);
    expect(removeShape(area, { kind: 'holes', index: 0 })).toEqual({ areas: [square, square], holes: [] });
    expect(shapeName(area, { kind: 'areas', index: 1 })).toBe('Delivery area 2');
    expect(shapeName(area, { kind: 'holes', index: 0 })).toBe('No delivery here');
  });
});
