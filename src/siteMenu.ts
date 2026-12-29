/**
 * The site menu's Pages, the same on the shop, drop pages, the landing page and the blog (NAV-01, D-241): Shop (the
 * shop's home: the open drop, or the farmstand and menu when no drop is open), Farmstand (only while a drop is open,
 * when the farmstand has its own page), Blog, then the blog's Pages that show in the menu, such as Our story (PAGES-01).
 */
import { OUR_STORY_SLUG } from './logic/blogContracts';
import type { StorefrontData } from './logic/storefrontContracts';
import type { SiteConfig } from './siteConfig';

export type SitePageKey = 'shop' | 'farmstand' | 'blog';

/** A link in the site menu. `current` marks the page you're on (`page`) or the part of the site you're in (`true`). */
export interface MenuLink {
  label: string;
  href: string;
  current?: 'page' | 'true';
  /** An address inside the shop app, which can open without reloading the page. */
  internal?: boolean;
}

/** A titled list of links in the menu, such as the blog's categories. */
export interface MenuGroup {
  title: string;
  links: MenuLink[];
}

/**
 * True while a drop is open and the farmstand has its own page (SITE-01): the drop takes over the shop's home, so the
 * farmstand moves to `/farmstand`. Uses the same rule as the storefront, so the menu never links to a page that sends
 * visitors home.
 */
export function farmstandHasPage(data: Pick<StorefrontData, 'drops' | 'farmstand'>): boolean {
  const drop = data.drops?.[0];
  return drop?.state === 'open' && !drop.hideFarmstand && data.farmstand !== null;
}

/** Where the blog is: `/blog/` on the landing domain it lives on, or the full address from the shop. Null without a landing domain. */
export function blogHref(site: Pick<SiteConfig, 'landingHosts'>, onLandingHost: boolean): string | null {
  if (onLandingHost) return '/blog/';
  const host = site.landingHosts[0];
  return host ? `https://${host}/blog/` : null;
}

/** A blog Page that shows in the site menu (PAGES-01): its web address inside the blog and its title. */
export interface MenuPage {
  slug: string;
  title: string;
}

/**
 * The site's Pages in menu order. `shopOrigin` is empty on the shop itself (its links stay inside the app) and the
 * shop's address elsewhere. `current` names the page you're on, or the blog while reading any of its pages.
 * `menuPages` follow Blog and need the blog's address; `currentPage` marks the one you're reading.
 */
export function sitePages({
  shopOrigin,
  blog,
  farmstand,
  current,
  menuPages = [],
  currentPage,
}: {
  shopOrigin: string;
  blog: string | null;
  farmstand: boolean;
  current?: { key: SitePageKey; exact: boolean };
  menuPages?: readonly MenuPage[];
  currentPage?: string;
}): MenuLink[] {
  const inApp = shopOrigin === '' ? { internal: true } : {};
  const pages: [SitePageKey, MenuLink][] = [
    ['shop', { label: 'Shop', href: `${shopOrigin}/`, ...inApp }],
    ...(farmstand ? [['farmstand', { label: 'Farmstand', href: `${shopOrigin}/farmstand`, ...inApp }] as [SitePageKey, MenuLink]] : []),
    ...(blog !== null ? [['blog', { label: 'Blog', href: blog }] as [SitePageKey, MenuLink]] : []),
  ];
  const site = pages.map(([key, page]): MenuLink => (current?.key === key ? { ...page, current: current.exact ? 'page' : 'true' } : page));
  if (blog === null) return site;
  const extra = menuPages.map((page): MenuLink => {
    const link = { label: page.title, href: `${blog}${page.slug}/` };
    return page.slug === currentPage ? { ...link, current: 'page' } : link;
  });
  return [...site, ...extra];
}

/**
 * The footer's links, the same under the shop, drop pages, the landing page and the blog (FOOTER-01, D-255): Shop,
 * Blog, Our story once it's published, and the site's Privacy page. Baker sign-in follows, added by each footer.
 */
export function footerLinks({ shopOrigin, blog, storyUrl }: { shopOrigin: string; blog: string | null; storyUrl: string }): MenuLink[] {
  const inApp = shopOrigin === '' ? { internal: true } : {};
  return [
    { label: 'Shop', href: `${shopOrigin}/`, ...inApp },
    ...(blog !== null ? [{ label: 'Blog', href: blog }] : []),
    ...(storyUrl !== '' ? [{ label: 'Our story', href: storyUrl }] : []),
    ...(blog !== null ? [{ label: 'Privacy', href: `${blog}privacy/` }] : []),
  ];
}

/** Where the Read our full story button goes: the published Our story page, or nowhere (empty) without it (PAGES-01). */
export function storyHref(blog: string | null, published: readonly Pick<MenuPage, 'slug'>[]): string {
  return blog !== null && published.some((page) => page.slug === OUR_STORY_SLUG) ? `${blog}${OUR_STORY_SLUG}/` : '';
}
