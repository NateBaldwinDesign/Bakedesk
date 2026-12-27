/** The Orders page. Its own chunk so the admin's first load stays within budget (D-037). */
import { useEffect, useState } from 'react';
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Group,
  NativeSelect,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { useDebouncedValue } from '@mantine/hooks';
import { IconPlus, IconPrinter, IconRefresh, IconSearch } from '@tabler/icons-react';
import { Link, useSearchParams } from 'react-router';
import { ApiError, friendlyError } from '../../api/client';
import { ORDER_LIST_LIMIT, type OrderView } from '../../logic/orderContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { useAdminContext } from '../shell/AdminShell';
import type { DropsListData } from '../../logic/dropContracts';
import { useDrops } from '../drops/dropsApi';
import { dropFilterOf, readDropChoice, type DropChoice } from '../drops/dropPage';
import { DeleteTestOrders } from './DeleteTestOrders';
import { OrderRows, type OrderDrop } from './OrderRow';
import { SetupChecklist } from './SetupChecklist';
import { LowEmailsAlert } from '../settings/EmailsLeft';
import { useOrders } from './ordersApi';
import { newOrderPath, ORDER_VIEW_LABELS, readOrderView } from './orderViewParam';
import { BakeryLoader } from '../../components/BakeryLoader';

const errorText = (error: unknown) => (error instanceof ApiError ? error.message : friendlyError(error));

const EMPTY_TEXT: Record<OrderView, string> = {
  requests: 'No unpaid orders. Orders waiting for payment or pricing will show up here.',
  open: 'No open orders. Orders with full payment verified will show up here.',
  complete: 'No finished orders yet.',
  all: 'No orders yet. New requests from your storefront will show up here.',
};

/** Shows the number of waiting requests on the Home Screen icon, where the phone supports it. */
export function useAppBadge(count: number | undefined) {
  useEffect(() => {
    if (count === undefined || !('setAppBadge' in navigator)) return;
    const badge = count > 0 ? navigator.setAppBadge(count) : navigator.clearAppBadge();
    badge.catch(() => undefined);
  }, [count]);
}

/** "Filter by drop" choices: every order, each drop (newest pickup first), then orders without a drop. */
function dropOptions(drops: DropsListData['drops']) {
  return [
    { value: 'all', label: 'All orders' },
    ...drops.map((drop) => ({ value: drop.dropId, label: drop.test === true ? `${drop.name} (test)` : drop.name || 'Drop' })),
    { value: 'none', label: 'No drop' },
  ];
}

/**
 * The Orders page (plan Section 8, ADMIN-ORDERS-02): segments, search, the drop filter and order cards. It starts on
 * the drop that's open right now; the baker's own filter choice lives in the address.
 */
export function OrdersTab() {
  const { shopId } = useAdminContext();
  // The segment and drop filter live in the address, so a link can open them (D-043).
  const [searchParams, setSearchParams] = useSearchParams();
  const view = readOrderView(searchParams);
  const setParam = (key: string, value: string) =>
    setSearchParams(
      (current) => {
        const params = new URLSearchParams(current);
        params.set(key, value);
        return params;
      },
      { replace: true },
    );
  const setView = (next: OrderView) => setParam('view', next);
  const drops = useDrops(shopId);
  // Without a filter in the address, wait for the drops to know which one is open; a failed load shows every order.
  const waiting = !searchParams.get('drop') && drops.isPending;
  const choice: DropChoice = readDropChoice(searchParams, drops.data);
  const dropId = dropFilterOf(choice);
  const [search, setSearch] = useState('');
  const [debouncedSearch] = useDebouncedValue(search.trim(), 300);
  const orders = useOrders(shopId, view, debouncedSearch, dropId, !waiting);
  useAppBadge(orders.data?.requestCount);
  const dropOf = (order: { dropId: string }): OrderDrop | undefined =>
    order.dropId ? (drops.data?.drops.find((drop) => drop.dropId === order.dropId) ?? { name: 'Drop', colors: null }) : undefined;
  const options = dropOptions(drops.data?.drops ?? []);
  if (!options.some((option) => option.value === choice)) options.splice(1, 0, { value: choice, label: 'Drop' });
  const printPath = typeof dropId === 'string' ? `/admin/print?drop=${encodeURIComponent(dropId)}` : '/admin/print';

  const requestCount = orders.data?.dropRequestCount ?? orders.data?.requestCount ?? 0;
  const overdueCount = orders.data?.dropOverdueCount ?? orders.data?.overdueCount ?? 0;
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
      <SetupChecklist shopId={shopId} />
      <LowEmailsAlert shopId={shopId} />
      <Stack gap="md">
        <Group justify="space-between" wrap="nowrap">
          <Title order={1}>Orders</Title>
          <Group gap="xs" wrap="nowrap">
            <Button component={Link} to={newOrderPath(dropId ?? null)} leftSection={<IconPlus aria-hidden size={18} />}>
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
        <Button
          component={Link}
          to={printPath}
          variant="default"
          size="compact-sm"
          leftSection={<IconPrinter aria-hidden size={16} />}
          style={{ alignSelf: 'flex-start' }}
        >
          Bake & print
        </Button>
        <SegmentedControl fullWidth data={segments} value={view} onChange={(value) => setView(value as OrderView)} aria-label="Which orders" />
        <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="sm">
          <TextInput
            type="search"
            label="Search orders"
            placeholder="Name, phone or order number"
            leftSection={<IconSearch aria-hidden size={18} />}
            value={search}
            maxLength={100}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
          <NativeSelect
            label="Filter by drop"
            data={options}
            value={choice}
            onChange={(event) => setParam('drop', event.currentTarget.value)}
          />
        </SimpleGrid>
      </Stack>
      {overdueCount > 0 && (
        <Alert color={STATUS_COLOR.error} title={`${overdueCount} ${overdueCount === 1 ? 'order has' : 'orders have'} overdue payment`} role="alert">
          <Stack gap="sm" align="flex-start">
            <Text size="sm">Check payment accounts, then record any payment received or cancel these orders. Do not fulfill unpaid orders.</Text>
            <Button variant="light" onClick={() => setView('requests')}>Review Requests</Button>
          </Stack>
        </Alert>
      )}
      {waiting || orders.isPending ? (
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
            <OrderRows orders={orders.data.orders} label="Orders" dropOf={dropOf} />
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

