import { Drawer, Stack, Text } from '@mantine/core';
import { useId } from 'react';
import type { MenuGroup, MenuLink } from '../siteMenu';
import { NavLinks, PageLinks, type NavLink } from './StoreHeader';
import classes from './Storefront.module.css';

/**
 * The site menu (NAV-01). On a page with sections it is one list (NAV-02): the sections, then the other pages. On the
 * blog: the Pages (phones only; wider screens have them in the bar) and the blog's categories. A square-cornered panel from the side (SF-01, SF-08),
 * loaded only when opened. Escape or the close button shuts it and puts focus back on the menu button.
 */
export default function NavDrawer({
  name,
  links,
  pages,
  groups,
  pagesFirst,
  current,
  onFollow,
  onClose,
  onPick,
}: {
  name: string;
  links: NavLink[];
  pages: MenuLink[];
  groups: MenuGroup[];
  pagesFirst: boolean;
  current?: string;
  onFollow?: (href: string) => void;
  onClose: () => void;
  onPick: (id: string) => void;
}) {
  const id = useId();
  if (links.length > 0) {
    return (
      <Drawer opened onClose={onClose} position="right" size="75%" radius={0} title={name}>
        <nav aria-label="Site">
          <NavLinks links={links} current={current} onPick={onPick} vertical />
          {pages.length > 0 && <PageLinks links={pages} onFollow={onFollow} vertical />}
        </nav>
      </Drawer>
    );
  }
  const pageNav = pages.length > 0 && (
    <nav aria-label="Pages" className={classes.menuPages}>
      <PageLinks links={pages} onFollow={onFollow} vertical />
    </nav>
  );
  return (
    <Drawer opened onClose={onClose} position="right" size="75%" radius={0} title={name}>
      <Stack gap="lg">
        {pagesFirst && pageNav}
        {groups.map((group, index) => (
          <nav key={group.title} aria-labelledby={`${id}-${index}`}>
            <Text id={`${id}-${index}`} className={classes.menuHeading}>
              {group.title}
            </Text>
            <PageLinks links={group.links} onFollow={onFollow} vertical />
          </nav>
        ))}
        {!pagesFirst && pageNav}
      </Stack>
    </Drawer>
  );
}
