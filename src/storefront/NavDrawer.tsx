import { Drawer } from '@mantine/core';
import { NavLinks, type NavLink } from './StoreHeader';

/** The phone menu: the same section links as the header bar, in a square-cornered panel from the side (SF-01, SF-08). Loaded only when opened. */
export default function NavDrawer({
  name,
  links,
  current,
  onClose,
  onPick,
}: {
  name: string;
  links: NavLink[];
  current?: string;
  onClose: () => void;
  onPick: (id: string) => void;
}) {
  return (
    <Drawer opened onClose={onClose} position="right" size="75%" radius={0} title={name}>
      <nav aria-label="Menu links">
        <NavLinks links={links} current={current} onPick={onPick} vertical />
      </nav>
    </Drawer>
  );
}
