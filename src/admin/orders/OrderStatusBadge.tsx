import { Badge, type BadgeProps } from '@mantine/core';
import type { OrderStatus } from '../../logic/model';
import { STATUS_COLOR } from '../../theme/shopTheme';

/**
 * One color per stage (D-082). Open stages are filled so they stand out; finished ones (Complete, Canceled) are outlined.
 * Confirmed is neutral, not the accent: a warning orange can sit close to the accent, and the accent is kept for buttons.
 * It uses Mantine's `default` look (raised surface, body text, border): a filled gray has no matching text color and
 * turned white-on-light-gray in dark mode.
 */
export function statusStyle(status: OrderStatus): { color: string; variant: 'filled' | 'outline' | 'default' } {
  switch (status) {
    case 'Request':
      return { color: STATUS_COLOR.info, variant: 'filled' };
    case 'Pending Deposit':
      return { color: STATUS_COLOR.warning, variant: 'filled' };
    case 'Confirmed':
      return { color: 'neutral', variant: 'default' };
    case 'Paid':
      return { color: STATUS_COLOR.success, variant: 'filled' };
    case 'Complete':
      return { color: 'neutral', variant: 'outline' };
    case 'Canceled':
      return { color: STATUS_COLOR.error, variant: 'outline' };
  }
}

/** The order's status in words, with a matching color (never color alone). */
export function OrderStatusBadge({ status, size }: { status: OrderStatus; size?: BadgeProps['size'] }) {
  return (
    <Badge {...statusStyle(status)} size={size} style={{ flexShrink: 0 }}>
      {status}
    </Badge>
  );
}
