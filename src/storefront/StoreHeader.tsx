import { lazy, Suspense, useState, type CSSProperties } from 'react';
import { Box, Burger, Group, Image, Text, UnstyledButton } from '@mantine/core';
import { pngSize } from '../logic/headerLogo';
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

/** An SVG logo shown in one color: its saved outline filled with the baker's color (SF-HEADER-03). */
export interface LogoTint {
  mask: string;
  color: string;
}

const LOGO_HEIGHT = 48;

/** One header logo. `name` is its alt text and title, blank when the shop name shows beside it. */
function HeaderLogoImage({
  src,
  name,
  wide,
  tint,
  darkHidden,
  lightHidden,
}: {
  src: string;
  name: string;
  wide: boolean;
  tint?: LogoTint;
  darkHidden?: boolean;
  lightHidden?: boolean;
}) {
  const size = tint && pngSize(tint.mask);
  if (tint && size) {
    const width = wide ? Math.round((LOGO_HEIGHT * size.width) / size.height) : LOGO_HEIGHT;
    // The color is the baker's own choice, passed in as a CSS variable; the outline is a PNG from the Sheet, not markup.
    const style = { '--bd-logo-tint': tint.color, '--bd-logo-mask': `url("data:image/png;base64,${tint.mask}")`, width, height: LOGO_HEIGHT } as CSSProperties;
    return (
      <Box
        component="span"
        role={name ? 'img' : undefined}
        aria-label={name || undefined}
        aria-hidden={name ? undefined : true}
        title={name || undefined}
        className={classes.logoTinted}
        style={style}
        darkHidden={darkHidden}
        lightHidden={lightHidden}
      />
    );
  }
  return (
    <Image
      src={src}
      alt={name}
      title={name || undefined}
      w={wide ? 'auto' : 48}
      h={48}
      fit="contain"
      radius="sm"
      className={wide ? classes.logoWide : classes.logo}
      data-wide={wide || undefined}
      darkHidden={darkHidden}
      lightHidden={lightHidden}
    />
  );
}

/**
 * The storefront's sticky top bar: logo, shop name, links to each section (SF-01) and the display switches (SF-04).
 * Phones get a menu button instead of the links, which opens them in a drawer. Its shadow fades in once the page scrolls.
 * The baker can hide the shop name when the logo already spells it out (SF-HEADER-01); the logo then carries the name.
 */
export function StoreHeader({
  name,
  logoUrl,
  links,
  darkLogoUrl,
  tint,
  darkTint,
  showName = true,
  wide = false,
  darkWide = false,
}: {
  name: string;
  logoUrl: string;
  links: NavLink[];
  showName?: boolean;
  /** A separate header logo, which may be wider than it is tall. */
  wide?: boolean;
  /** A different logo for dark mode (SF-HEADER-02). */
  darkLogoUrl?: string;
  darkWide?: boolean;
  tint?: LogoTint;
  darkTint?: LogoTint;
}) {
  const nameShown = showName || !logoUrl;
  const [menuOpen, setMenuOpen] = useState(false);
  const spy = useScrollSpy({ selector: `[${NAV_TARGET}]`, offset: SPY_OFFSET, getValue: (element) => element.id });
  const current = spy.initialized ? spy.data[spy.active]?.id : undefined;
  const showNav = links.length > 1;
  const [scroll] = useWindowScroll();

  return (
    <header className={classes.header} data-scrolled={scroll.y > 0 || undefined}>
      <Group className={classes.headerInner} gap="md" wrap="nowrap" justify="space-between">
        <Group gap="sm" wrap="nowrap" miw={0}>
          {/* The logo is silent beside the visible name, so screen readers hear the name once. */}
          {logoUrl && (
            <HeaderLogoImage src={logoUrl} name={nameShown ? '' : name} wide={wide} tint={tint} darkHidden={!!darkLogoUrl} />
          )}
          {logoUrl && darkLogoUrl && <HeaderLogoImage src={darkLogoUrl} name={nameShown ? '' : name} wide={darkWide} tint={darkTint} lightHidden />}
          {/* Plain text, not a heading: the hero holds the page's one H1 (D-098). */}
          {nameShown && <Text className={classes.shopName}>{name}</Text>}
        </Group>
        <Group gap="xs" wrap="nowrap" flex="none">
          {showNav && (
            <nav aria-label="On this page" className={classes.navBar}>
              <NavLinks links={links} current={current} onPick={jumpTo} />
            </nav>
          )}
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
