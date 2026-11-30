import { Badge } from '@mantine/core';
import type { OrderStatus } from '../../logic/model';
import { STATUS_COLOR } from '../../theme/shopTheme';

function statusColor(status: OrderStatus): string {
  switch (status) {
    case 'Request':
      return STATUS_COLOR.info;
    case 'Pending Deposit':
      return STATUS_COLOR.warning;
    case 'Confirmed':
      return 'accent';
    case 'Paid':
      return STATUS_COLOR.success;
    case 'Complete':
      return 'neutral';
    case 'Canceled':
      return STATUS_COLOR.error;
  }
}

/** The order's status in words, with a matching color (never color alone). */
export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return (
    <Badge color={statusColor(status)} variant="light" style={{ flexShrink: 0 }}>
      {status}
    </Badge>
  );
}
