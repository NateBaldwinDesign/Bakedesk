/** The Orders list. Its own chunk so the admin's first load stays within budget (D-037). */
import { useEffect, useState } from 'react';
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Card,
  Group,
  SegmentedControl,
  Skeleton,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { useDebouncedValue } from '@mantine/hooks';
import { IconChevronRight, IconPlus, IconRefresh, IconSearch } from '@tabler/icons-react';
import { Link, useSearchParams } from 'react-router';
import { ApiError, friendlyError } from '../../api/client';
import { clockTime, shortDate } from '../../components/dates/formatDate';
import { formatCents } from '../../components/formatMoney';
import { balanceOwed } from '../../logic/autoComplete';
import { ORDER_LIST_LIMIT, type OrderSummary, type OrderView } from '../../logic/orderContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { useAdminContext } from '../shell/AdminShell';
import { useIsWideScreen } from '../shell/useIsWideScreen';
import { OrderStatusBadge } from './OrderStatusBadge';
import { useOrders } from './ordersApi';
import { ORDER_VIEW_LABELS, ORDER_VIEW_TITLES, readOrderView } from './orderViewParam';
import { SetupChecklist } from './SetupChecklist';
import classes from './OrdersList.module.css';

const errorText = (error: unknown) => (error instanceof ApiError ? error.message : friendlyError(error));

const EMPTY_TEXT: Record<OrderView, string> = {
  requests: 'No new requests. New requests from your storefront will show up here.',
  open: 'No open orders. Orders you accept will show up here.',
  complete: 'No finished orders yet.',
  all: 'No orders yet. New requests from your storefront will show up here.',
};

/** "Thu, Dec 24 · 2:00 PM", or a note when there is no due date. */
export function dueText(order: Pick<OrderSummary, 'dueDate' | 'dueTime'>): string {
  if (!order.dueDate) return 'No due date';
  return order.dueTime ? `${shortDate(order.dueDate)} · ${clockTime(order.dueTime)}` : shortDate(order.dueDate);
}

function balanceText(order: OrderSummary): string {
  if (order.balanceDue === null) return 'Not priced yet';
  if (order.status === 'Canceled') return 'Canceled';
  return order.balanceDue > 0 ? `${formatCents(order.balanceDue)} due` : 'Paid in full';
}

/** Shows the number of waiting requests on the Home Screen icon, where the phone supports it. */
function useAppBadge(count: number | undefined) {
  useEffect(() => {
    if (count === undefined || !('setAppBadge' in navigator)) return;
    const badge = count > 0 ? navigator.setAppBadge(count) : navigator.clearAppBadge();
    badge.catch(() => undefined);
  }, [count]);
}

function OrderRow({ order }: { order: OrderSummary }) {
  return (
    <li className={classes.item}>
      <Link
        to={`/admin/orders/${encodeURIComponent(order.orderId)}`}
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
          <Text size="sm" c="dimmed" style={{ overflowWrap: 'anywhere' }}>
            {order.itemSummary}
          </Text>
          <Group justify="space-between" gap="xs">
            <Text size="sm" fw={500}>
              {balanceText(order)}
            </Text>
            {order.customerMarkedPaid && (
              <Badge color={STATUS_COLOR.warning} variant="outline">
                Says they paid
              </Badge>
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

/** The Orders list: segments, search and order cards (plan Section 8). */
export function OrdersList() {
  const { shopId } = useAdminContext();
  // The list lives in the address, so the side navigation on wide screens can pick it too (D-043).
  const [searchParams, setSearchParams] = useSearchParams();
  const view = readOrderView(searchParams);
  const setView = (next: OrderView) => setSearchParams({ view: next }, { replace: true });
  const isWide = useIsWideScreen();
  const [search, setSearch] = useState('');
  const [debouncedSearch] = useDebouncedValue(search.trim(), 300);
  const orders = useOrders(shopId, view, debouncedSearch);
  useAppBadge(orders.data?.requestCount);

  const requestCount = orders.data?.requestCount ?? 0;
  const segments = [
    {
      value: 'requests',
      label: requestCount > 0 ? (
        <Group gap={4} justify="center" wrap="nowrap">
          {ORDER_VIEW_LABELS.requests}
          <Badge size="sm" circle aria-label={`${requestCount} new`}>
            {requestCount}
          </Badge>
        </Group>
      ) : (
        ORDER_VIEW_LABELS.requests
      ),
    },
    { value: 'open', label: ORDER_VIEW_LABELS.open },
    { value: 'complete', label: ORDER_VIEW_LABELS.complete },
    { value: 'all', label: ORDER_VIEW_LABELS.all },
  ];

  return (
    <Stack gap="md">
      <Group justify="space-between">
        <Title order={1}>{isWide ? ORDER_VIEW_TITLES[view] : 'Orders'}</Title>
        <Group gap="xs">
          <Button component={Link} to="/admin/orders/new" leftSection={<IconPlus aria-hidden size={18} />}>
            New order
          </Button>
          <ActionIcon
            variant="subtle"
            size={44}
            aria-label="Refresh orders"
            loading={orders.isFetching}
            onClick={() => void orders.refetch()}
          >
            <IconRefresh aria-hidden size={22} />
          </ActionIcon>
        </Group>
      </Group>
      {!isWide && (
        <SegmentedControl fullWidth data={segments} value={view} onChange={(value) => setView(value as OrderView)} aria-label="Which orders" />
      )}
      <TextInput
        type="search"
        label="Search orders"
        placeholder="Name, phone or order number"
        leftSection={<IconSearch aria-hidden size={18} />}
        value={search}
        maxLength={100}
        onChange={(event) => setSearch(event.currentTarget.value)}
      />
      {orders.isPending ? (
        <Stack gap="sm" aria-label="Loading orders">
          <Skeleton height={112} />
          <Skeleton height={112} />
          <Skeleton height={112} />
        </Stack>
      ) : orders.isError && !orders.data ? (
        <Alert color={STATUS_COLOR.error} title="Couldn’t load your orders">
          <Stack gap="sm" align="flex-start">
            <Text size="sm">{errorText(orders.error)}</Text>
            <Button variant="light" onClick={() => void orders.refetch()}>
              Try again
            </Button>
          </Stack>
        </Alert>
      ) : (
        <Stack gap="sm">
          {orders.data.problems.length > 0 && (
            <Alert color={STATUS_COLOR.warning} title="Some rows in your Orders tab couldn’t be read">
              <Stack gap={4}>
                {orders.data.problems.map((problem) => (
                  <Text key={problem} size="sm" style={{ overflowWrap: 'anywhere' }}>
                    {problem}
                  </Text>
                ))}
              </Stack>
            </Alert>
          )}
          {orders.data.orders.length === 0 ? (
            <Text c="dimmed">{debouncedSearch ? `No orders match “${debouncedSearch}”.` : EMPTY_TEXT[view]}</Text>
          ) : (
            <Card withBorder padding={0} component="ul" className={classes.group} aria-label="Orders">
              {orders.data.orders.map((order) => (
                <OrderRow key={order.orderId} order={order} />
              ))}
            </Card>
          )}
          {orders.data.truncated && (
            <Text size="sm" c="dimmed">
              Showing the first {ORDER_LIST_LIMIT} orders. Search to find others.
            </Text>
          )}
        </Stack>
      )}
    </Stack>
  );
}


/** The Orders tab's content: the setup checklist until the shop is ready, then the list. */
export function OrdersTab() {
  const { shopId } = useAdminContext();
  return (
    <Stack gap="lg">
      <SetupChecklist shopId={shopId} />
      <OrdersList />
    </Stack>
  );
}
