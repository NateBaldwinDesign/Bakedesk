import { Drawer } from '@mantine/core';
import type { MenuLink } from '../siteMenu';
import { NavLinks, PageLinks, type NavLink } from './StoreHeader';

/**
 * The site menu on phones. On a page with sections it is one list (NAV-02): the sections, then Blog. On the blog: its
 * pages (NAV-03). A square-cornered panel from the side (SF-01, SF-08), loaded only when opened. Escape or the close
 * button shuts it and puts focus back on the menu button.
 */
export default function NavDrawer({
  name,
  links,
  pages,
  current,
  onFollow,
  onClose,
  onPick,
}: {
  name: string;
  links: NavLink[];
  pages: MenuLink[];
  current?: string;
  onFollow?: (href: string) => void;
  onClose: () => void;
  onPick: (id: string) => void;
}) {
  return (
    <Drawer opened onClose={onClose} position="right" size="75%" radius={0} title={name}>
      <nav aria-label={links.length > 0 ? 'Site' : 'Pages'}>
        {links.length > 0 && <NavLinks links={links} current={current} onPick={onPick} vertical />}
        {pages.length > 0 && <PageLinks links={pages} onFollow={onFollow} vertical />}
      </nav>
    </Drawer>
  );
}
