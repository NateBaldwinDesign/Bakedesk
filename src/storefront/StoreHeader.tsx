import { lazy, Suspense, useState, type ReactNode } from 'react';
import { Anchor, Burger, Group, UnstyledButton } from '@mantine/core';
import { ShopBrand, type BrandLook } from '../components/ShopBrand';
import { useScrollSpy, useWindowScroll } from '@mantine/hooks';
import { DisplayToggles } from './DisplayToggles';
import classes from './Storefront.module.css';

export interface NavLink {
  id: string;
  label: string;
}

/** Sections the header can jump to carry this attribute, so the header can tell which one is on screen. */
export const NAV_TARGET = 'data-nav-target';
/** Roughly the sticky bar's height: a section counts as current once its top passes under the bar. */
const SPY_OFFSET = 96;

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

/**
 * The storefront's sticky top bar: logo, shop name, links to each section (SF-01) and the display switches (SF-04).
 * Phones get a menu button instead of the links, which opens them in a drawer. Its shadow fades in once the page scrolls.
 * The baker can hide the shop name when the logo already spells it out (SF-HEADER-01); the logo then carries the name.
 */
export function StoreHeader({
  name,
  links,
  homeHref,
  actions,
  ...look
}: {
  name: string;
  links: NavLink[];
  /** Makes the logo and name a link, as on the blog (BLOG-01). */
  homeHref?: string;
  /** Extra links before the display switches, such as the blog's link to the shop. */
  actions?: ReactNode;
} & BrandLook) {
  const [menuOpen, setMenuOpen] = useState(false);
  const spy = useScrollSpy({ selector: `[${NAV_TARGET}]`, offset: SPY_OFFSET, getValue: (element) => element.id });
  const current = spy.initialized ? spy.data[spy.active]?.id : undefined;
  const showNav = links.length > 1;
  const [scroll] = useWindowScroll();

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
          {showNav && (
            <nav aria-label="On this page" className={classes.navBar}>
              <NavLinks links={links} current={current} onPick={jumpTo} />
            </nav>
          )}
          {actions}
          <DisplayToggles />
          {showNav && (
            <Burger
              className={classes.menuButton}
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
            current={current}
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
