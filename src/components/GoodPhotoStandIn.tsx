import { Center, type CenterProps } from '@mantine/core';
import { IconBread, IconCake, IconCandy, IconCherry, IconChefHat, IconCookie, IconGift, IconPizza } from '@tabler/icons-react';
import type { GoodIconKind } from '../logic/goodIcon';
import classes from './GoodPhotoStandIn.module.css';

const ICONS = {
  box: IconGift,
  cookie: IconCookie,
  cake: IconCake,
  pie: IconCherry,
  bread: IconBread,
  candy: IconCandy,
  pizza: IconPizza,
  bakery: IconChefHat,
} as const satisfies Record<GoodIconKind, unknown>;

/**
 * Shown where a good's photo would be when it has none: an icon for its kind, like a cookie or a loaf, on a soft
 * accent tint (PHOTO-ICON-01, D-143). It fills its space, so wrap it in an AspectRatio or give it a height.
 */
export function GoodPhotoStandIn({ kind, iconSize = 48, className, ...props }: { kind: GoodIconKind; iconSize?: number } & CenterProps) {
  const Icon = ICONS[kind];
  return (
    <Center data-stand-in={kind} className={className ? `${classes.standIn} ${className}` : classes.standIn} {...props}>
      <Icon size={iconSize} stroke={1.5} aria-hidden />
    </Center>
  );
}
