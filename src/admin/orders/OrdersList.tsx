/** The Orders list. Its own chunk so the admin's first load stays within budget (D-037). */
import { useEffect, useState } from 'react';
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Group,
  SegmentedControl,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { useDebouncedValue } from '@mantine/hooks';
import { IconPlus, IconRefresh, IconSearch } from '@tabler/icons-react';
import { Link, useSearchParams } from 'react-router';
import { ApiError, friendlyError } from '../../api/client';
import { ORDER_LIST_LIMIT, type OrderView } from '../../logic/orderContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { useAdminContext } from '../shell/AdminShell';
import { useIsWideScreen } from '../shell/useIsWideScreen';
import { DeleteTestOrders } from './DeleteTestOrders';
import { OrderRows } from './OrderRow';
import { useOrders } from './ordersApi';
import { ORDER_VIEW_LABELS, ORDER_VIEW_TITLES, readOrderView } from './orderViewParam';
import { SetupChecklist } from './SetupChecklist';
import { BakeryLoader } from '../../components/BakeryLoader';

const errorText = (error: unknown) => (error instanceof ApiError ? error.message : friendlyError(error));

const EMPTY_TEXT: Record<OrderView, string> = {
  requests: 'No unpaid orders. Orders waiting for payment or pricing will show up here.',
  open: 'No open orders. Orders with full payment verified will show up here.',
  complete: 'No finished orders yet.',
  all: 'No orders yet. New requests from your storefront will show up here.',
};

/** Shows the number of waiting requests on the Home Screen icon, where the phone supports it. */
function useAppBadge(count: number | undefined) {
  useEffect(() => {
    if (count === undefined || !('setAppBadge' in navigator)) return;
    const badge = count > 0 ? navigator.setAppBadge(count) : navigator.clearAppBadge();
    badge.catch(() => undefined);
  }, [count]);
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
    <Stack gap="section">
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
      </Stack>
      {(orders.data?.overdueCount ?? 0) > 0 && (
        <Alert color={STATUS_COLOR.error} title={`${orders.data?.overdueCount} ${orders.data?.overdueCount === 1 ? 'order has' : 'orders have'} overdue payment`} role="alert">
          <Stack gap="sm" align="flex-start">
            <Text size="sm">Check payment accounts, then record any payment received or cancel these orders. Do not fulfill unpaid orders.</Text>
            <Button variant="light" onClick={() => setView('requests')}>Review Requests</Button>
          </Stack>
        </Alert>
      )}
      {orders.isPending ? (
        <BakeryLoader name="Loading orders" />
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
            <OrderRows orders={orders.data.orders} label="Orders" />
          )}
          {orders.data.truncated && (
            <Text size="sm" c="dimmed">
              Showing the first {ORDER_LIST_LIMIT} orders. Search to find others.
            </Text>
          )}
          {orders.data.orders.some((order) => order.isTest === true) && <DeleteTestOrders shopId={shopId} />}
        </Stack>
      )}
    </Stack>
  );
}


/** The Orders tab's content: the setup checklist until the shop is ready, then the list. */
export function OrdersTab() {
  const { shopId } = useAdminContext();
  return (
    <Stack gap="section">
      <SetupChecklist shopId={shopId} />
      <OrdersList />
    </Stack>
  );
}
