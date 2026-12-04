import { describe, expect, it } from 'vitest';
import { adminPaths, siteLink } from './siteLinks';

describe('adminPaths (D-136)', () => {
  it('puts the ID after ?, since GitHub Pages serves only fixed addresses', () => {
    expect(adminPaths.order('o1')).toBe('/admin/order?id=o1');
    expect(adminPaths.orderEdit('o1')).toBe('/admin/order/edit?id=o1');
    expect(adminPaths.good('g1')).toBe('/admin/good?id=g1');
    expect(adminPaths.drop('d1')).toBe('/admin/schedule/drop?id=d1');
  });

  it('escapes IDs', () => {
    expect(adminPaths.order('a&b c')).toBe('/admin/order?id=a%26b%20c');
  });
});

describe('siteLink', () => {
  it.each([
    ['https://shop.example/', 'https://shop.example/admin/orders'],
    ['https://shop.example', 'https://shop.example/admin/orders'],
    ['https://example.github.io/Bakedesk/', 'https://example.github.io/Bakedesk/admin/orders'],
  ])('joins %s and a path with one slash', (site, expected) => {
    expect(siteLink(site, '/admin/orders')).toBe(expected);
  });

  it('gives no link when the site address is not known', () => {
    expect(siteLink('', '/admin/orders')).toBe('');
    expect(siteLink('  ', '/admin/orders')).toBe('');
  });
});
