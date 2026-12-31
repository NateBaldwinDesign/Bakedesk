import { lazy, Suspense, useCallback, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Anchor, Burger, Group, UnstyledButton } from '@mantine/core';
import { ShopBrand, type BrandLook } from '../components/ShopBrand';
import { useWindowScroll } from '@mantine/hooks';
import { DisplayToggles } from './DisplayToggles';
import { NEW_TAB, NewTabMark } from '../components/NewTabMark';
import type { MenuLink } from '../siteMenu';
import classes from './Storefront.module.css';

export interface NavLink {
  id: string;
  label: string;
}

/** Sections the header can jump to carry this attribute, so the header can tell which one is on screen. */
export const NAV_TARGET = 'data-nav-target';
/** Roughly the sticky bar's height: a section counts as current once its top passes under the bar. */
const SPY_OFFSET = 96;

const watchPage = (onChange: () => void) => {
  window.addEventListener('scroll', onChange, { passive: true });
  window.addEventListener('resize', onChange);
  return () => {
    window.removeEventListener('scroll', onChange);
    window.removeEventListener('resize', onChange);
  };
};

/**
 * The section on screen: the one whose top is nearest the bar. In the hero, before the first section reaches the bar,
 * it's none, so the first link doesn't look like the place you're already at (NAV-04).
 */
function sectionOnScreen(noHero: boolean): string | undefined {
  const sections = [...document.querySelectorAll(`[${NAV_TARGET}]`)];
  const first = sections[0];
  if (!first) return undefined;
  // Where a jump to it stops, which is lower on phones with a notch, with a little room for rounding.
  const jumpStop = (parseFloat(getComputedStyle(first).scrollMarginTop) || 0) + 8;
  if (!noHero && first.getBoundingClientRect().top > Math.max(SPY_OFFSET, jumpStop)) return undefined;
  const distance = (section: Element) => Math.abs(section.getBoundingClientRect().top - SPY_OFFSET);
  return sections.reduce((nearest, section) => (distance(section) <= distance(nearest) ? section : nearest)).id;
}

const NavDrawer = lazy(() => import('./NavDrawer'));

export const jumpTo = (id: string) => document.getElementById(id)?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });

/** The tab-style links, shared by the bar (tablet and up) and the phone menu. */
export function NavLinks({ links, current, onPick, vertical = false }: { links: NavLink[]; current?: string; onPick: (id: string) => void; vertical?: boolean }) {
  return (
    <ul className={vertical ? classes.navListVertical : classes.navList}>
      {links.map((link) => (
        <li key={link.id}>
          <UnstyledButton className={classes.navLink} aria-current={link.id === current ? 'location' : undefined} onClick={() => onPick(link.id)}>
            {link.label}
          </UnstyledButton>
        </li>
      ))}
    </ul>
  );
}

/** Real links to other pages (the shop's Blog, the blog's pages and categories), shared by the bar and the menu (NAV-01, NAV-03). */
export function PageLinks({
  links,
  onFollow,
  vertical = false,
}: {
  links: MenuLink[];
  /** Opens an address inside the shop app without reloading the page. */
  onFollow?: (href: string) => void;
  vertical?: boolean;
}) {
  return (
    <ul className={vertical ? classes.navListVertical : classes.navList}>
      {links.map((link) => (
        <li key={link.href}>
          <a
            href={link.href}
            className={classes.navLink}
            aria-current={link.current}
            {...(link.newTab ? NEW_TAB : {})}
            onClick={(event) => {
              if (!link.internal || !onFollow || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
              event.preventDefault();
              onFollow(link.href);
            }}
          >
            {link.label}
            {link.newTab && <NewTabMark />}
          </a>
        </li>
      ))}
    </ul>
  );
}

/**
 * The site's sticky top bar: logo, shop name, the site's menu and the display switches (SF-04), on the shop, drop
 * pages, the landing page and the blog; each site passes its own menu (NAV-03). Its shadow fades in once the page scrolls.
 * - On a page with sections (the shop, drop pages, the farmstand, the landing page), the menu is one list (NAV-02): the
 *   page's own sections (Menu, About, Reviews, Contact), then Blog. Only the section on screen is marked, and
 *   none in the hero (NAV-04). In the bar on large screens, in the menu below that.
 * - On a page without sections (the blog), its pages (Home, categories, Our story) sit in the bar from tablet size up.
 * The baker can hide the shop name when the logo already spells it out (SF-HEADER-01); the logo then carries the name.
 */
export function StoreHeader({
  name,
  links,
  pages = [],
  onFollow,
  homeHref,
  noHero = false,
  actions,
  ...look
}: {
  name: string;
  /** The page's own sections, only those with something to show. */
  links: NavLink[];
  pages?: MenuLink[];
  /** Opens an address inside the shop app without reloading the page. */
  onFollow?: (href: string) => void;
  /** Makes the logo and name a link, as on the blog (BLOG-01). */
  homeHref?: string;
  /** The page starts right in its first section, so that one is marked from the top (FS-PAGE-01). */
  noHero?: boolean;
  /** Extra controls before the display switches. */
  actions?: ReactNode;
} & BrandLook) {
  const [menuOpen, setMenuOpen] = useState(false);
  const current = useSyncExternalStore(watchPage, useCallback(() => sectionOnScreen(noHero), [noHero]), () => undefined);
  const hasJumps = links.length > 0;
  // With sections, the sections show where you are: drop the page you're on and any second "you are here" mark.
  const otherPages = hasJumps
    ? pages
        .filter((page) => page.current !== 'page' && !links.some((link) => link.label === page.label))
        .map((page): MenuLink => ({
          label: page.label,
          href: page.href,
          internal: page.internal,
          newTab: page.newTab,
        }))
    : pages;
  const hasMenu = hasJumps || pages.length > 0;
  const [scroll] = useWindowScroll();
  const follow = onFollow
    ? (href: string) => {
        setMenuOpen(false);
        onFollow(href);
      }
    : undefined;

  return (
    <header className={classes.header} data-scrolled={scroll.y > 0 || undefined}>
      <Group className={classes.headerInner} gap="md" wrap="nowrap" justify="space-between">
        {/* Plain text, not a heading: the hero holds the page's one H1 (D-098). */}
        {homeHref ? (
          <Anchor href={homeHref} underline="never" c="inherit" miw={0}>
            <ShopBrand name={name} look={look} />
          </Anchor>
        ) : (
          <ShopBrand name={name} look={look} />
        )}
        <Group gap="xs" wrap="nowrap" flex="none">
          {hasJumps ? (
            <nav aria-label="Site" className={classes.navBar}>
              <NavLinks links={links} current={current} onPick={jumpTo} />
              {otherPages.length > 0 && <PageLinks links={otherPages} onFollow={follow} />}
            </nav>
          ) : (
            pages.length > 0 && (
              <nav aria-label="Pages" className={classes.pagesBar}>
                <PageLinks links={pages} onFollow={follow} />
              </nav>
            )
          )}
          {actions}
          <DisplayToggles />
          {hasMenu && (
            <Burger
              className={classes.menuButton}
              data-jumps={hasJumps || undefined}
              opened={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
            />
          )}
        </Group>
      </Group>
      {menuOpen && (
        <Suspense fallback={null}>
          <NavDrawer
            name={name}
            links={links}
            pages={otherPages}
            current={current}
            onFollow={follow}
            onClose={() => setMenuOpen(false)}
            onPick={(id) => {
              setMenuOpen(false);
              jumpTo(id);
            }}
          />
        </Suspense>
      )}
    </header>
  );
}
