/**
 * The Drops tab: the baker's drops (BK-02, NAV-DROPS-01, ADMIN-ORDERS-02). Current and upcoming drops show first;
 * past drops have their own tab (DROP-DELETE-01). Orders live on the Orders page.
 */
import { Alert, Badge, Button, Card, Group, SegmentedControl, Stack, Text, Title } from '@mantine/core';
import { IconPlus } from '@tabler/icons-react';
import { Link, useSearchParams } from 'react-router';
import { adminPaths } from '../../logic/siteLinks';
import { shortDate } from '../../components/dates/formatDate';
import { formatCents } from '../../components/formatMoney';
import type { DropsListData } from '../../logic/dropContracts';
import { dropState } from '../../logic/drops';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { useAdminContext } from '../shell/AdminShell';
import { useDrops } from './dropsApi';
import { dropsErrorText, STATE_BADGE } from './dropParts';
import { BakeryLoader } from '../../components/BakeryLoader';
import { SectionSwitch } from '../settings/SectionSwitch';
import { dropGroup, orderedCount, type DropGroup } from './dropPage';
import { DropThumbnail } from './DropMark';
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
      <Group gap="md" wrap="nowrap" align="flex-start">
      <DropThumbnail drop={drop} />
      <Stack gap={4} style={{ flex: 1, minWidth: 0 }}>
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
        {drop.sales !== undefined && <Text size="sm">Total sales {formatCents(drop.sales)}</Text>}
      </Stack>
      </Group>
    </Card>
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
        <SectionSwitch
          shopId={shopId}
          settingKey="ended_drop_pages_on"
          label="Keep ended drop pages up"
          description="On, an ended drop’s link shows that it has ended. Off sends the link to your home page."
        />
      </Stack>
      {body}
      <TestLinkCard shopId={shopId} />
    </Stack>
  );
}
