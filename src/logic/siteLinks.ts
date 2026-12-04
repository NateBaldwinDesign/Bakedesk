/**
 * Site addresses (D-136). GitHub Pages serves only fixed addresses, so a page about one record takes its ID after `?`.
 * Customer order links stay `#/i/CODE` (see `orderLink` in email.ts) so the code never reaches the web host.
 */
const withId = (path: string, id: string) => `${path}?id=${encodeURIComponent(id)}`;

export const adminPaths = {
  order: (orderId: string) => withId('/admin/order', orderId),
  orderEdit: (orderId: string) => withId('/admin/order/edit', orderId),
  good: (goodId: string) => withId('/admin/good', goodId),
  drop: (dropId: string) => withId('/admin/schedule/drop', dropId),
};

/** Joins the saved site address (the site's home page) and an app path; empty when the address isn't known. */
export function siteLink(siteUrl: string, path: string): string {
  const site = siteUrl.trim().replace(/\/+$/, '');
  return site === '' ? '' : `${site}${path}`;
}
