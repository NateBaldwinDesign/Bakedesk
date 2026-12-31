/**
 * The menus of the two sites, kept apart by audience (NAV-03, D-259): the shop (drops and farmstand) is
 * for local customers and its menu jumps to sections on the page, ending with Blog. The blog is for readers anywhere and
 * its menu goes page to page (`src/blog/blogMenu.ts`). A link that crosses from one site to the other opens a new tab.
 * The landing page belongs to both, so its menu is only the way into each, in the same tab (LANDING-01, D-270).
 */
import { OUR_STORY_SLUG } from './logic/blogContracts';
import type { SiteConfig } from './siteConfig';

/** A link in the site menu. `current` marks the page you're on (`page`) or the part of the site you're in (`true`). */
export interface MenuLink {
  label: string;
  href: string;
  current?: 'page' | 'true';
  /** An address inside the shop app, which can open without reloading the page. */
  internal?: boolean;
  /** Goes to the other site (shop to blog, or blog to shop), so it opens a new tab and says so (NAV-03). */
  newTab?: boolean;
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

/** The shop's one page link, after its section jumps: Blog, in a new tab (NAV-03). None without a blog. */
export function shopMenuPages(blog: string | null): MenuLink[] {
  return blog === null ? [] : [{ label: 'Blog', href: blog, newTab: true }];
}

/** The landing page is the front door to both sites, so its two links stay in this tab (LANDING-01). */
export function landingMenuPages(blog: string | null, farmstand: string | null): MenuLink[] {
  return [
    ...(blog !== null ? [{ label: 'Blog', href: blog }] : []),
    ...(farmstand !== null ? [{ label: 'Farmstand', href: farmstand, internal: farmstand.startsWith('/') }] : []),
  ];
}

/**
 * The footer's links, one shared set under the shop, drop pages, the landing page and the blog (FOOTER-01, D-255):
 * Farmstand, Blog, Our story once it's published, and the site's Privacy page. Baker sign-in follows, added by each
 * footer. `site` says which site the footer is on: links to the other one open a new tab (NAV-03), except on the
 * landing page, which belongs to both (LANDING-01). Farmstand goes to
 * the farmstand's own page while a drop is open; otherwise the shop sends it home, where the farmstand is.
 */
export function footerLinks({
  site,
  shopOrigin,
  blog,
  storyUrl,
}: {
  site: 'shop' | 'blog' | 'landing';
  shopOrigin: string;
  blog: string | null;
  storyUrl: string;
}): MenuLink[] {
  const shopLink = site === 'blog' ? { newTab: true } : shopOrigin === '' ? { internal: true } : {};
  const blogLink = site === 'shop' ? { newTab: true } : {};
  return [
    { label: 'Farmstand', href: `${shopOrigin}/farmstand`, ...shopLink },
    ...(blog !== null ? [{ label: 'Blog', href: blog, ...blogLink }] : []),
    ...(storyUrl !== '' ? [{ label: 'Our story', href: storyUrl, ...blogLink }] : []),
    ...(blog !== null ? [{ label: 'Privacy', href: `${blog}privacy/`, ...blogLink }] : []),
  ];
}

/** Where the Read our full story button goes: the published Our story page, or nowhere (empty) without it (PAGES-01). */
export function storyHref(blog: string | null, published: readonly Pick<MenuPage, 'slug'>[]): string {
  return blog !== null && published.some((page) => page.slug === OUR_STORY_SLUG) ? `${blog}${OUR_STORY_SLUG}/` : '';
}
