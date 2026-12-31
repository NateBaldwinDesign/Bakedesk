import { describe, expect, it } from 'vitest';
import { areaResult, lookupUrl, readLookup } from './addressLookup';

const SQUARE = [{ lat: 40, lng: -105 }, { lat: 40, lng: -104 }, { lat: 41, lng: -104 }, { lat: 41, lng: -105 }];
const AREA = { areas: [SQUARE], holes: [] };
const IN = { lat: 40.5, lng: -104.5 };
const OUT = { lat: 42, lng: -104.5 };

describe('the address lookup (DELIVERY-01)', () => {
  it('sends only the street address, safely encoded', () => {
    const url = new URL(lookupUrl('1 Main St #2 & Co, Denver, CO 80202'));
    expect(url.origin).toBe('https://geocoding.geo.census.gov');
    expect([...url.searchParams.keys()]).toEqual(['address', 'benchmark', 'format']);
    expect(url.searchParams.get('address')).toContain('1 Main St');
  });

  it('reads every match, an empty answer, and refuses anything else', () => {
    const reply = (matches: unknown) => JSON.stringify({ result: { addressMatches: matches } });
    expect(readLookup(reply([{ coordinates: { x: -104.5, y: 40.5 } }]))).toEqual([IN]);
    expect(readLookup(reply([]))).toEqual([]);
    expect(readLookup(reply([{ coordinates: { x: 'west' } }]))).toBeNull();
    expect(readLookup('<html>Busy</html>')).toBeNull();
  });

  it.each([
    ['unavailable', null],
    ['notFound', []],
    ['notFound', [IN, OUT]],
    ['inside', [IN, IN]],
    ['outside', [OUT]],
  ] as const)('answers %s for %j', (result, points) => {
    expect(areaResult(points, AREA)).toBe(result);
  });
});
