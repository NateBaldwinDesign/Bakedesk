/** Schedule > Drops: the baker's drops, open and upcoming first (BK-02, SC-01). */
import { Alert, Badge, Button, Card, Group, Stack, Text } from '@mantine/core';
import { IconPlus } from '@tabler/icons-react';
import { Link } from 'react-router';
import { adminPaths } from '../../logic/siteLinks';
import { ApiError, friendlyError } from '../../api/client';
import { shortDate } from '../../components/dates/formatDate';
import type { DropsListData } from '../../logic/dropContracts';
import { dropState, type DropState } from '../../logic/drops';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { ScheduleHeader } from '../schedule/ScheduleHeader';
import { useAdminContext } from '../shell/AdminShell';
import { needsScriptUpdate, useDrops } from './dropsApi';
import { BakeryLoader } from '../../components/BakeryLoader';
import { SectionSwitch } from '../settings/SectionSwitch';
import { TestLinkCard } from './TestLinkCard';

const wrap = { overflowWrap: 'anywhere' } as const;

const STATE_BADGE: Record<DropState, { label: string; color?: string; variant: 'light' | 'outline' }> = {
  open: { label: 'Open', color: STATUS_COLOR.success, variant: 'light' },
  upcoming: { label: 'Upcoming', variant: 'light' },
  closed: { label: 'Closed', color: 'neutral', variant: 'outline' },
};
const ORDER: Record<DropState, number> = { open: 0, upcoming: 1, closed: 2 };

export function dropsErrorText(error: unknown): string {
  if (needsScriptUpdate(error)) return 'Update your shop script to the newest version to use drops. The setup guide shows how.';
  // The script explains which drop clashes or which good is taken (DR-01).
  if (error instanceof ApiError && error.code === 'CONFLICT') return error.message;
  return friendlyError(error);
}

type ListedDrop = DropsListData['drops'][number];

function DropCard({ drop, today }: { drop: ListedDrop; today: string }) {
  const state = dropState(drop, today);
  const badge = STATE_BADGE[state];
  const ordered = Object.values(drop.ordered).reduce((sum, qty) => sum + qty, 0);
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

export function DropsScreen() {
  const { shopId } = useAdminContext();
  const drops = useDrops(shopId);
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
    const sorted = [...drops.data.drops].sort((a, b) => ORDER[dropState(a, today)] - ORDER[dropState(b, today)]);
    body = (
      <Stack gap="sm">
        {sorted.map((drop) => (
          <DropCard key={drop.dropId} drop={drop} today={today} />
        ))}
      </Stack>
    );
  }
  return (
    <Stack gap="section">
      <Stack gap="md">
        <ScheduleHeader
          page="drops"
          actions={
            <Button component={Link} to="/admin/schedule/drops/new" leftSection={<IconPlus aria-hidden size={18} />}>
              New drop
            </Button>
          }
        />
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
      {body}
      <TestLinkCard shopId={shopId} />
    </Stack>
  );
}
