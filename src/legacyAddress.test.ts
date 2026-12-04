import { describe, expect, it } from 'vitest';
import { orderTokenFromHash, upgradeHashAddress } from './legacyAddress';

describe('upgradeHashAddress (D-136)', () => {
  it.each([
    ['#/', '/'],
    ['#/admin', '/admin'],
    ['#/admin/orders?view=requests', '/admin/orders?view=requests'],
    ['#/admin/more/alerts', '/admin/more/alerts'],
    ['#/admin/orders/new', '/admin/orders/new'],
    ['#/admin/orders/o1', '/admin/order?id=o1'],
    ['#/admin/orders/o1/edit', '/admin/order/edit?id=o1'],
    ['#/admin/goods/g1?tab=recipe', '/admin/good?id=g1&tab=recipe'],
    ['#/admin/goods/new', '/admin/goods/new'],
    ['#/admin/goods/photo-check', '/admin/goods/photo-check'],
    ['#/admin/schedule/drops/d1', '/admin/schedule/drop?id=d1'],
    ['#/admin/schedule/drops/new', '/admin/schedule/drops/new'],
    ['#/admin/more/drops', '/admin/schedule/drops'],
    ['#/admin/more/drops/d1', '/admin/schedule/drop?id=d1'],
    ['#/good/g1', '/?good=g1'],
    ['#/good/p1?drop=d1', '/?good=p1&drop=d1'],
    ['#/?good=g1&drop=d1', '/?good=g1&drop=d1'],
    ['#/request', '/request'],
  ])('sends %s to %s', (hash, expected) => {
    expect(upgradeHashAddress(hash)).toBe(expected);
  });

  it('keeps encoded IDs encoded', () => {
    expect(upgradeHashAddress('#/admin/orders/a%26b')).toBe('/admin/order?id=a%26b');
  });

  it.each(['', '#', '#featured', '#/i/ABCDEFGHIJKLMNOPQRSTUVWX'])('leaves %s alone', (hash) => {
    expect(upgradeHashAddress(hash)).toBeNull();
  });
});

describe('orderTokenFromHash', () => {
  it('reads the private order code', () => {
    expect(orderTokenFromHash('#/i/ABCDEFGHIJKLMNOPQRSTUVWX')).toBe('ABCDEFGHIJKLMNOPQRSTUVWX');
  });

  it.each(['', '#/', '#/i/', '#/admin'])('finds none in %s', (hash) => {
    expect(orderTokenFromHash(hash)).toBeNull();
  });
});
