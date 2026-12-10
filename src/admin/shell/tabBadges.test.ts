import { describe, expect, it } from 'vitest';
import { isTabActive } from './tabBadges';

describe('isTabActive (NAV-DROPS-01, ADMIN-ORDERS-02)', () => {
  it.each([
    ['/admin/drops', '/admin/drops', true],
    ['/admin/drops', '/admin/drop', true],
    ['/admin/drops', '/admin/drops/none', true],
    ['/admin/drops', '/admin/orders', false],
    ['/admin/drops', '/admin/order', false],
    ['/admin/orders', '/admin/orders', true],
    ['/admin/orders', '/admin/orders/new', true],
    ['/admin/orders', '/admin/order', true],
    ['/admin/orders', '/admin/print', true],
    ['/admin/orders', '/admin/drop', false],
    ['/admin/drops', '/admin/goods', false],
    ['/admin/inbox', '/admin/inbox/reviews', true],
    ['/admin/goods', '/admin/goods/archived', true],
    ['/admin/goods', '/admin/goodsx', false],
    ['/admin/more', '/admin/drops', false],
  ])('keeps %s lit at %s: %s', (to, pathname, lit) => {
    expect(isTabActive(to, pathname)).toBe(lit);
  });
});
