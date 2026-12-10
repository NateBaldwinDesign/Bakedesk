/**
 * A drop's mark: its first custom hero icon, or the Drop icon, in the drop's own accent color (ADMIN-ORDERS-02). Used
 * as the Drops list thumbnail and as the drop badge on each order.
 */
import { createElement } from 'react';
import { Badge, ThemeIcon } from '@mantine/core';
import { IconCalendarEvent, type Icon, type IconProps } from '@tabler/icons-react';
import type { Drop } from '../../logic/dropContracts';
import { HERO_ICON_GLYPHS } from '../../components/heroIconGlyphs';

type MarkedDrop = Pick<Drop, 'name' | 'colors' | 'heroIcons'>;

/** The drop's first custom hero icon, or the Drop icon when it uses the shop's. */
export function dropGlyph(drop: Pick<Drop, 'heroIcons'>): Icon {
  const first = drop.heroIcons?.[0];
  return first ? HERO_ICON_GLYPHS[first] : IconCalendarEvent;
}

function DropGlyph({ drop, ...props }: IconProps & { drop: Pick<Drop, 'heroIcons'> }) {
  return createElement(dropGlyph(drop), props);
}

/** The drop's accent color, or the shop's when the drop has none. */
const dropColor = (drop: MarkedDrop) => drop.colors?.accent ?? 'accent';

export function DropThumbnail({ drop }: { drop: MarkedDrop }) {
  return (
    <ThemeIcon size={48} radius="md" color={dropColor(drop)} autoContrast aria-hidden data-drop-thumbnail>
      <DropGlyph drop={drop} size={26} stroke={1.75} />
    </ThemeIcon>
  );
}

export function DropBadge({ drop }: { drop: MarkedDrop }) {
  return (
    <Badge
      color={dropColor(drop)}
      autoContrast
      leftSection={<DropGlyph drop={drop} aria-hidden size={14} stroke={2} />}
      styles={{ label: { overflow: 'visible', whiteSpace: 'normal', overflowWrap: 'anywhere' } }}
      h="auto"
      mih={22}
    >
      {drop.name || 'Drop'}
    </Badge>
  );
}
