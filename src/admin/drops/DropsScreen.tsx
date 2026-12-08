/**
 * The Drops tab: find an order, the baker's drops and orders without a drop (BK-02, NAV-DROPS-01). Current and
 * upcoming drops show first; past drops have their own tab (DROP-DELETE-01).
 */
import { useState } from 'react';
import { Alert, Badge, Button, Card, Group, SegmentedControl, Stack, Text, TextInput, Title } from '@mantine/core';
import { useDebouncedValue } from '@mantine/hooks';
import { IconChevronRight, IconPlus, IconSearch } from '@tabler/icons-react';
import { Link, useSearchParams } from 'react-router';
import { adminPaths } from '../../logic/siteLinks';
import { friendlyError } from '../../api/client';
import { shortDate } from '../../components/dates/formatDate';
import type { DropsListData } from '../../logic/dropContracts';
import { dropState } from '../../logic/drops';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { OrderRows } from '../orders/OrderRow';
import { useOrders } from '../orders/ordersApi';
import { SetupChecklist } from '../orders/SetupChecklist';
import { useAdminContext } from '../shell/AdminShell';
import { useDrops } from './dropsApi';
import { dropsErrorText, STATE_BADGE } from './dropParts';
import { BakeryLoader } from '../../components/BakeryLoader';
import { SectionSwitch } from '../settings/SectionSwitch';
import { dropGroup, orderedCount, type DropGroup } from './dropPage';
import { TestLinkCard } from './TestLinkCard';

const wrap = { overflowWrap: 'anywhere' } as const;

const GROUPS: { group: Exclude<DropGroup, 'past'>; title: string }[] = [
  { group: 'current', title: 'Current' },
  { group: 'upcoming', title: 'Upcoming' },
];

type DropsTab = 'now' | 'past';

type ListedDrop = DropsListData['drops'][number];

function DropCard({ drop, today }: { drop: ListedDrop; today: string }) {
  const state = dropState(drop, today);
  const badge = STATE_BADGE[state];
  const ordered = orderedCount(drop);
  return (
    <Card component={Link} to={adminPaths.drop(drop.dropId)} aria-label={drop.name}>
      <Stack gap={4}>
        <Group justify="space-between" wrap="nowrap" align="flex-start">
          <Text fw={600} style={wrap}>
            {drop.name}
          </Text>
          <Group gap={4} wrap="nowrap">
            {drop.test === true && (
              <Badge color={STATUS_COLOR.warning} variant="outline">
                Test
              </Badge>
            )}
            <Badge color={badge.color} variant={badge.variant}>
              {badge.label}
            </Badge>
          </Group>
        </Group>
        <Text size="sm">Pickup {shortDate(drop.pickupDate)}</Text>
        <Text size="sm" c="dimmed">
          Orders {shortDate(drop.opensOn)} to {shortDate(drop.closesOn)} · {ordered} ordered
        </Text>
      </Stack>
    </Card>
  );
}

/** Searches every drop's orders by name, phone or order number. */
function FindOrder({ shopId, drops }: { shopId: string; drops: readonly ListedDrop[] }) {
  const [search, setSearch] = useState('');
  const [debounced] = useDebouncedValue(search.trim(), 300);
  const found = useOrders(shopId, 'all', debounced, undefined, debounced !== '');
  const dropName = (order: { dropId: string }) =>
    order.dropId ? (drops.find((drop) => drop.dropId === order.dropId)?.name ?? 'Drop') : 'No drop';
  return (
    <Stack gap="sm">
      <TextInput
        type="search"
        label="Find an order"
        placeholder="Name, phone or order number"
        leftSection={<IconSearch aria-hidden size={18} />}
        value={search}
        onChange={(event) => setSearch(event.currentTarget.value)}
      />
      {debounced !== '' &&
        (found.isPending ? (
          <Text size="sm" c="dimmed">
            Looking…
          </Text>
        ) : found.isError ? (
          <Alert color={STATUS_COLOR.error} title="Couldn’t search your orders">
            {friendlyError(found.error)}
          </Alert>
        ) : found.data.orders.length === 0 ? (
          <Text size="sm" c="dimmed">
            No orders match “{debounced}”.
          </Text>
        ) : (
          <OrderRows orders={found.data.orders} label="Orders found" dropName={dropName} />
        ))}
    </Stack>
  );
}

export function DropsScreen() {
  const { shopId } = useAdminContext();
  const drops = useDrops(shopId);
  // The tab lives in the address, so Back returns to it (D-043).
  const [params, setParams] = useSearchParams();
  const tab: DropsTab = params.get('show') === 'past' ? 'past' : 'now';
  const setTab = (next: DropsTab) =>
    setParams(
      (current) => {
        const updated = new URLSearchParams(current);
        if (next === 'past') updated.set('show', 'past');
        else updated.delete('show');
        return updated;
      },
      { replace: true },
    );
  let body;
  if (drops.isPending) {
    body = (
      <BakeryLoader name="Loading your drops" />
    );
  } else if (drops.isError && !drops.data) {
    body = (
      <Alert color={STATUS_COLOR.error} title="Couldn’t load your drops">
        <Stack gap="sm" align="flex-start">
          <Text size="sm">{dropsErrorText(drops.error)}</Text>
          <Button variant="light" onClick={() => void drops.refetch()}>
            Try again
          </Button>
        </Stack>
      </Alert>
    );
  } else if (drops.data.drops.length === 0) {
    body = <Text c="dimmed">No drops yet. A drop sells chosen goods for one pickup day, and customers pay after you review their order and send an invoice.</Text>;
  } else {
    const { today } = drops.data;
    const past = drops.data.drops.filter((drop) => dropGroup(drop, today) === 'past');
    const tabs = (
      <SegmentedControl
        fullWidth
        aria-label="Which drops"
        value={tab}
        onChange={(value) => setTab(value === 'past' ? 'past' : 'now')}
        data={[
          { value: 'now', label: 'Current & upcoming' },
          { value: 'past', label: past.length > 0 ? `Past (${past.length})` : 'Past' },
        ]}
      />
    );
    let list;
    if (tab === 'past') {
      list =
        past.length === 0 ? (
          <Text c="dimmed">No past drops yet. A drop moves here after its pickup day.</Text>
        ) : (
          <Stack gap="sm" component="section" aria-label="Past">
            {past.map((drop) => (
              <DropCard key={drop.dropId} drop={drop} today={today} />
            ))}
          </Stack>
        );
    } else {
      const groups = GROUPS.map(({ group, title }) => ({ group, title, drops: drops.data.drops.filter((drop) => dropGroup(drop, today) === group) }));
      list = groups.every((group) => group.drops.length === 0) ? (
        <Text c="dimmed">No current or upcoming drops. Tap New drop to plan one.</Text>
      ) : (
        groups.map(({ group, title, drops: inGroup }) =>
          inGroup.length === 0 ? null : (
            <Stack key={group} gap="sm" component="section" aria-label={title}>
              <Title order={2} size="h4">
                {title}
              </Title>
              {inGroup.map((drop) => (
                <DropCard key={drop.dropId} drop={drop} today={today} />
              ))}
            </Stack>
          ),
        )
      );
    }
    body = (
      <Stack gap="lg">
        {tabs}
        {list}
      </Stack>
    );
  }
  return (
    <Stack gap="section">
      <Stack gap="md">
        <Group justify="space-between" wrap="nowrap">
          <Title order={1}>Drops</Title>
          <Button component={Link} to="/admin/drops/new" leftSection={<IconPlus aria-hidden size={18} />}>
            New drop
          </Button>
        </Group>
        <Text size="sm" c="dimmed">
          Sell chosen goods for one pickup day. Review each order in Requests, then send its invoice.
        </Text>
        <SectionSwitch
          shopId={shopId}
          settingKey="section_upcoming_drop_on"
          label="Show coming soon drops on storefront"
          description="Off hides a drop until it opens. An open drop always shows."
        />
      </Stack>
      <SetupChecklist shopId={shopId} />
      <FindOrder shopId={shopId} drops={drops.data?.drops ?? []} />
      {body}
      <Card component={Link} to="/admin/drops/none" aria-label="Orders without a drop">
        <Group justify="space-between" wrap="nowrap">
          <Stack gap={2}>
            <Text fw={600}>Orders without a drop</Text>
            <Text size="sm" c="dimmed">
              Orders from before drops, or not tied to one.
            </Text>
          </Stack>
          <IconChevronRight aria-hidden size={20} />
        </Group>
      </Card>
      <TestLinkCard shopId={shopId} />
    </Stack>
  );
}
