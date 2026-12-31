/**
 * The page titles this site shows (D-140). The shop name for the Home Screen and app text is `displayName` in
 * package.json; the built-in colors are `SITE_THEME_INPUT` in src/logic/theme.ts.
 */
export const STOREFRONT_TITLE = 'Shop Annathan Farms';
/** The landing page belongs to the shop and the blog, so its title names neither (LANDING-01). */
export const LANDING_TITLE = 'Annathan Farms';
export const ADMIN_TITLE = 'Annathan Farms - Admin';
/** The blog admin's title, on the landing address's `/admin` pages (BLOG-05). */
export const BLOG_ADMIN_TITLE = 'Annathan Farms - Blog admin';

/**
 * The browser tab title for an address: the admin's for `/admin` pages, the landing page's or the shop's for
 * customer pages. `landingHost` says the page is on the landing address, where `/admin` is the blog admin.
 */
export function pageTitle(pathname: string, landingHost = false): string {
  const path = pathname.replace(/^\/+/, '');
  if (path !== 'admin' && !path.startsWith('admin/')) return landingHost || path === 'landing' ? LANDING_TITLE : STOREFRONT_TITLE;
  return landingHost ? BLOG_ADMIN_TITLE : ADMIN_TITLE;
}
