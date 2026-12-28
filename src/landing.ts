import type { PublicGood } from './logic/storefrontContracts';
import type { SiteConfig } from './siteConfig';

/** True for `/admin` and every page under it. */
export const isAdminPath = (pathname: string) => /^\/admin(\/|$)/.test(pathname);

/** True for `/blog` and every page under it: static pages built at deploy time (BLOG-03). */
export const isBlogPath = (pathname: string) => /^\/blog(\/|$)/.test(pathname);

/** True on the landing page's own address (annathanfarms.com), where `/` is the landing page (SITE-04). */
export const isLandingHost = (hostname: string, site: SiteConfig) => site.landingHosts.includes(hostname.toLowerCase());

/**
 * On the landing host, every address other than the landing page itself (drop pages, the farmstand, admin, order
 * links) moves to the same address on the shop, so carts, sign-in and saved menus stay on one site (SITE-04).
 * `/admin` there is the blog admin, so it stays (BLOG-05, D-232). So do `/blog` addresses: the app only opens there when
 * a post isn't built yet, and then it says so instead of sending the reader to the shop (BLOG-07).
 */
export function landingRedirect(
  where: { hostname: string; pathname: string; search: string; hash: string },
  site: SiteConfig,
): string | null {
  if (!isLandingHost(where.hostname, site)) return null;
  if (where.pathname === '/' && !where.hash.startsWith('#/')) return null;
  if (isAdminPath(where.pathname) || isBlogPath(where.pathname)) return null;
  return `${site.shopOrigin}${where.pathname}${where.search}${where.hash}`;
}

/** The landing page's menu preview: the baker's featured goods first, then the rest in menu order. */
export function landingPreview(goods: readonly PublicGood[], count: number): PublicGood[] {
  return [...goods.filter((good) => good.featured), ...goods.filter((good) => !good.featured)].slice(0, count);
}
