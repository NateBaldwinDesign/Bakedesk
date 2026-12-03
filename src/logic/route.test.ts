import { describe, expect, it } from 'vitest';
import { applyRouteOrder, directionsLinks, LINK_STOPS, routeKey } from './route';

const params = (link: string) => Object.fromEntries(new URL(link).searchParams);

describe('applyRouteOrder', () => {
  it('puts the stops in the order Google gave', () => {
    expect(applyRouteOrder(['a', 'b', 'c'], [2, 0, 1])).toEqual(['c', 'a', 'b']);
  });

  it.each([
    ['no order', null],
    ['the wrong length', [0, 1]],
    ['a repeated stop', [0, 0, 1]],
    ['an unknown stop', [0, 1, 3]],
  ])('keeps the order it was given for %s', (_, order) => {
    expect(applyRouteOrder(['a', 'b', 'c'], order)).toEqual(['a', 'b', 'c']);
  });
});

describe('directionsLinks', () => {
  it('drives from home through every stop and back home', () => {
    const [link, ...rest] = directionsLinks('1 Home St', ['2 A Ave', '3 B Rd']);
    expect(rest).toEqual([]);
    expect(link?.startsWith('https://www.google.com/maps/dir/?api=1&')).toBe(true);
    expect(params(link ?? '')).toEqual({
      api: '1',
      origin: '1 Home St',
      destination: '1 Home St',
      waypoints: '2 A Ave|3 B Rd',
      travelmode: 'driving',
    });
  });

  it(`splits into parts of at most ${LINK_STOPS} stops between start and end, each part starting where the last ended`, () => {
    const stops = ['s1', 's2', 's3', 's4', 's5'];
    const links = directionsLinks('home', stops).map(params);
    expect(links).toEqual([
      { api: '1', origin: 'home', destination: 's4', waypoints: 's1|s2|s3', travelmode: 'driving' },
      { api: '1', origin: 's4', destination: 'home', waypoints: 's5', travelmode: 'driving' },
    ]);
  });

  it('starts at the first stop when there is no home address, and at the phone’s location for a single stop', () => {
    expect(directionsLinks('', ['a', 'b']).map(params)).toEqual([{ api: '1', origin: 'a', destination: 'b', travelmode: 'driving' }]);
    expect(directionsLinks(' ', ['a']).map(params)).toEqual([{ api: '1', destination: 'a', travelmode: 'driving' }]);
  });

  it('skips blank addresses and makes no link without any', () => {
    expect(directionsLinks('home', ['', '  '])).toEqual([]);
    expect(directionsLinks('home', ['', 'a']).map(params)).toEqual([{ api: '1', origin: 'home', destination: 'home', waypoints: 'a', travelmode: 'driving' }]);
  });

  it('encodes addresses so a | or & in one can’t break the link', () => {
    const [link] = directionsLinks('home', ['5 A & B St|Unit 2']);
    expect(params(link ?? '').waypoints).toBe('5 A & B St Unit 2');
  });
});

describe('routeKey', () => {
  it('changes when home or any stop changes, not with spacing', () => {
    const key = routeKey('home', ['a', 'b']);
    expect(routeKey(' home ', ['a ', 'b'])).toBe(key);
    expect(routeKey('home', ['b', 'a'])).not.toBe(key);
    expect(routeKey('elsewhere', ['a', 'b'])).not.toBe(key);
  });
});
