/** The Schedule's List view and the rows it shares with the day sheet (SC-01). */
import { Alert, Button, Card, Group, Skeleton, Stack, Text, Title } from '@mantine/core';
import { IconCalendarEvent, IconChevronRight } from '@tabler/icons-react';
import { Link } from 'react-router';
import { longDate } from '../../components/dates/formatDate';
import { addDays } from '../../logic/availability';
import { ORDER_LIST_LIMIT, type OrderSummary } from '../../logic/orderContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { OrderRows } from '../orders/OrderRow';
import classes from './Schedule.module.css';
import { scheduleGroups, type ScheduleDrop, type ScheduleGroup } from './scheduleGroups';

export const ordersText = (count: number) => (count === 1 ? '1 order' : `${count} orders`);

/** Unfinished orders and upcoming drops, loaded for the Schedule. */
export interface Upcoming {
  orders: OrderSummary[];
  drops: ScheduleDrop[];
  /** More orders than one list holds. */
  truncated: boolean;
  pending: boolean;
  /** Plain-English reason the orders couldn't load, or null. */
  error: string | null;
  retry: () => void;
}

/** A tappable row for a drop picking up that day. */
export function DropPickupRow({ drop }: { drop: ScheduleDrop }) {
  return (
    <Card component={Link} to={`/admin/schedule/drops/${encodeURIComponent(drop.dropId)}`} aria-label={`Drop pickup: ${drop.name}`} padding="sm">
      <Group gap="sm" wrap="nowrap">
        <IconCalendarEvent aria-hidden size={22} className={classes.dropIcon} />
        <Stack gap={0} style={{ flex: 1, minWidth: 0 }}>
          <Text size="sm" c="dimmed">
            Drop pickup
          </Text>
          <Text fw={600} style={{ overflowWrap: 'anywhere' }}>
            {drop.name}
          </Text>
        </Stack>
        <IconChevronRight aria-hidden size={20} className={classes.chevron} />
      </Group>
    </Card>
  );
}

function groupHeading(group: ScheduleGroup, today: string): string {
  switch (group.kind) {
    case 'overdue':
      return 'Overdue';
    case 'undated':
      return 'No due date';
    case 'day':
      if (group.key === today) return `Today · ${longDate(group.key)}`;
      if (group.key === addDays(today, 1)) return `Tomorrow · ${longDate(group.key)}`;
      return longDate(group.key);
  }
}

function GroupSection({ group, today }: { group: ScheduleGroup; today: string }) {
  const heading = groupHeading(group, today);
  const id = `schedule-group-${group.key}`;
  return (
    <Stack component="section" gap="xs" aria-labelledby={id}>
      <Group justify="space-between" align="baseline" wrap="nowrap" gap="sm">
        <Title order={2} size="h4" id={id} className={group.kind === 'overdue' ? classes.overdue : undefined}>
          {heading}
        </Title>
        {group.orders.length > 0 && (
          <Text size="sm" c="dimmed" style={{ flexShrink: 0 }}>
            {ordersText(group.orders.length)}
          </Text>
        )}
      </Group>
      {group.drops.map((drop) => (
        <DropPickupRow key={drop.dropId} drop={drop} />
      ))}
      {group.orders.length > 0 && <OrderRows orders={group.orders} label={`Orders: ${heading}`} />}
    </Stack>
  );
}

/** Unfinished orders by the day they're due, nearest first, with overdue orders on top. */
export function ScheduleList({ upcoming, today }: { upcoming: Upcoming; today: string }) {
  if (upcoming.pending) {
    return (
      <Stack gap="sm" aria-label="Loading upcoming orders">
        <Skeleton height={24} width="40%" />
        <Skeleton height={112} />
        <Skeleton height={112} />
      </Stack>
    );
  }
  if (upcoming.error !== null) {
    return (
      <Alert color={STATUS_COLOR.error} title="Couldn’t load your orders">
        <Stack gap="sm" align="flex-start">
          <Text size="sm">{upcoming.error}</Text>
          <Button variant="light" onClick={upcoming.retry}>
            Try again
          </Button>
        </Stack>
      </Alert>
    );
  }
  const groups = scheduleGroups(upcoming.orders, upcoming.drops, today);
  if (groups.length === 0) {
    return <Text c="dimmed">Nothing coming up. New requests and orders you accept will show here by the day they’re due.</Text>;
  }
  return (
    // Three times the usual gap between days, so each day reads as its own block.
    <Stack gap="calc(var(--mantine-spacing-xl) * 3)">
      {groups.map((group) => (
        <GroupSection key={group.key} group={group} today={today} />
      ))}
      {upcoming.truncated && (
        <Text size="sm" c="dimmed">
          Showing the first {ORDER_LIST_LIMIT} orders. The Orders tab can search for the rest.
        </Text>
      )}
    </Stack>
  );
}
