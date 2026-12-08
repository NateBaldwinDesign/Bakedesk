/** One order as a tappable row, and a grouped list of them (a drop's Orders and Find an order). */
import { Badge, Card, Group, Stack, Text } from '@mantine/core';
import { IconChevronRight } from '@tabler/icons-react';
import { Link } from 'react-router';
import { adminPaths } from '../../logic/siteLinks';
import { clockTime, shortDate } from '../../components/dates/formatDate';
import { formatCents } from '../../components/formatMoney';
import { balanceOwed } from '../../logic/autoComplete';
import type { OrderSummary } from '../../logic/orderContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { OrderStatusBadge } from './OrderStatusBadge';
import classes from './OrdersList.module.css';

/** "Thu, Dec 24 · 2:00 PM", or a note when there is no due date. */
export function dueText(order: Pick<OrderSummary, 'dueDate' | 'dueTime'>): string {
  if (!order.dueDate) return 'No due date';
  return order.dueTime ? `${shortDate(order.dueDate)} · ${clockTime(order.dueTime)}` : shortDate(order.dueDate);
}

function balanceText(order: OrderSummary): string {
  if (order.balanceDue === null) return 'Not priced yet';
  if (order.status === 'Canceled') return 'Canceled';
  return order.balanceDue > 0 ? `${formatCents(order.balanceDue)} due` : order.total !== null && order.total > 0 ? 'Paid in full' : 'Needs review';
}

/** `dropName` names the order's drop, for lists that mix drops (NAV-DROPS-01). */
export function OrderRow({ order, dropName }: { order: OrderSummary; dropName?: string }) {
  return (
    <li className={classes.item}>
      <Link
        to={adminPaths.order(order.orderId)}
        aria-label={`Order ${order.orderNumber}, ${order.customerName}`}
        className={classes.row}
      >
        <Stack gap={2} className={classes.body}>
          <Group justify="space-between" wrap="nowrap" align="flex-start">
            <Text fw={600} style={{ overflowWrap: 'anywhere' }}>
              {order.customerName || 'No name'}
            </Text>
            <OrderStatusBadge status={order.status} />
          </Group>
          <Text size="sm">{dueText(order)}</Text>
          {dropName !== undefined && (
            <Text size="sm" c="dimmed" style={{ overflowWrap: 'anywhere' }}>
              {dropName}
            </Text>
          )}
          <Text size="sm" c="dimmed" style={{ overflowWrap: 'anywhere' }}>
            {order.itemSummary}
          </Text>
          <Group justify="space-between" gap="xs">
            <Text size="sm" fw={500}>
              {balanceText(order)}
            </Text>
            {order.isTest === true && (
              <Badge color={STATUS_COLOR.warning} variant="outline">
                Test order
              </Badge>
            )}
            {order.customerMarkedPaid && (
              <Badge color={STATUS_COLOR.warning} variant="outline">
                Says they paid
              </Badge>
            )}
            {order.paymentOverdue && <Badge color={STATUS_COLOR.error}>Payment overdue</Badge>}
            {order.total !== null && order.balanceDue !== null && order.balanceDue > 0 && order.balanceDue < order.total && (
              <Badge color={STATUS_COLOR.warning} variant="outline">Partly paid</Badge>
            )}
            {order.canceledByCustomer && (
              <Badge color={STATUS_COLOR.error} variant="outline">
                Canceled by customer
              </Badge>
            )}
            {balanceOwed(order) && (
              <Badge color={STATUS_COLOR.warning} variant="outline">
                Balance owed
              </Badge>
            )}
            {order.needsReminder.length > 0 && (
              <Badge color={STATUS_COLOR.warning} variant="outline">
                Needs reminder
              </Badge>
            )}
          </Group>
        </Stack>
        <IconChevronRight aria-hidden size={20} className={classes.chevron} />
      </Link>
    </li>
  );
}

/** Orders as one grouped list with inset dividers. */
export function OrderRows({
  orders,
  label,
  dropName,
}: {
  orders: readonly OrderSummary[];
  label: string;
  /** Names each order's drop, for lists that mix drops. */
  dropName?: (order: OrderSummary) => string;
}) {
  return (
    <Card withBorder padding={0} component="ul" className={classes.group} aria-label={label}>
      {orders.map((order) => (
        <OrderRow key={order.orderId} order={order} dropName={dropName?.(order)} />
      ))}
    </Card>
  );
}
