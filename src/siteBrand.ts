/**
 * The page titles this site shows (D-140). The shop name for the Home Screen and app text is `displayName` in
 * package.json; the built-in colors are `SITE_THEME_INPUT` in src/logic/theme.ts.
 */
export const STOREFRONT_TITLE = 'Shop Annathan Farms';
export const ADMIN_TITLE = 'Annathan Farms - Admin';

/** The browser tab title for an address: the admin's for `/admin` pages, the shop's for every customer page. */
export function pageTitle(pathname: string): string {
  const path = pathname.replace(/^\/+/, '');
  return path === 'admin' || path.startsWith('admin/') ? ADMIN_TITLE : STOREFRONT_TITLE;
}
