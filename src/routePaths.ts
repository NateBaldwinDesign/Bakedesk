/**
 * Every address the app answers, without the leading slash. The build writes a copy of the app page at each one, so
 * GitHub Pages serves them as real pages (D-136). `src/routes.test.tsx` fails if this list and the routes drift apart.
 */
export const ROUTE_PATHS = [
  'request',
  'admin',
  'admin/orders',
  'admin/orders/new',
  'admin/order',
  'admin/order/edit',
  'admin/schedule',
  'admin/schedule/drops',
  'admin/schedule/drops/new',
  'admin/schedule/drop',
  'admin/goods',
  'admin/goods/photo-check',
  'admin/goods/bulk',
  'admin/goods/new',
  'admin/good',
  'admin/print',
  'admin/more',
  'admin/more/messages',
  'admin/more/reviews',
  'admin/more/storefront',
  'admin/more/brand',
  'admin/more/categories',
  'admin/more/payments',
  'admin/more/alerts',
  'admin/more/calendar',
  'admin/more/emails',
  'admin/more/backups',
  'admin/more/appearance',
] as const;
