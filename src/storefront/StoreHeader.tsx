import { lazy, Suspense, useState } from 'react';
import { Burger, Group, Image, Title, UnstyledButton } from '@mantine/core';
import { useScrollSpy } from '@mantine/hooks';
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
 * The storefront's sticky top bar: logo, shop name and links to each section (SF-01).
 * Phones get a menu button instead of the links, which opens them in a drawer.
 */
export function StoreHeader({ name, logoUrl, links }: { name: string; logoUrl: string; links: NavLink[] }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const spy = useScrollSpy({ selector: `[${NAV_TARGET}]`, offset: SPY_OFFSET, getValue: (element) => element.id });
  const current = spy.initialized ? spy.data[spy.active]?.id : undefined;
  const showNav = links.length > 1;

  return (
    <header className={classes.header}>
      <Group className={classes.headerInner} gap="md" wrap="nowrap" justify="space-between">
        <Group gap="sm" wrap="nowrap" miw={0}>
          {logoUrl && <Image src={logoUrl} alt="" w={48} h={48} fit="contain" radius="sm" className={classes.logo} />}
          <Title order={1} className={classes.shopName}>
            {name}
          </Title>
        </Group>
        {showNav && (
          <>
            <nav aria-label="On this page" className={classes.navBar}>
              <NavLinks links={links} current={current} onPick={jumpTo} />
            </nav>
            <Burger
              className={classes.menuButton}
              opened={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
            />
          </>
        )}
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
