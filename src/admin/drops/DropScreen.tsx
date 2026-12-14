/** One drop's page: its details, with a link to its orders (NAV-DROPS-01, ADMIN-ORDERS-02). */
import { lazy, Suspense, type ReactNode } from 'react';
import { Alert, Badge, Button, Group, Stack, Text, Title } from '@mantine/core';
import { IconReceipt } from '@tabler/icons-react';
import { Link, useSearchParams } from 'react-router';
import { BakeryLoader } from '../../components/BakeryLoader';
import { shortDate } from '../../components/dates/formatDate';
import { formatCents } from '../../components/formatMoney';
import type { DropsListData } from '../../logic/dropContracts';
import { dropState } from '../../logic/drops';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { useAdminContext } from '../shell/AdminShell';
import { orderedCount } from './dropPage';
import { useDrops } from './dropsApi';
import { BackToDrops, dropsErrorText, STATE_BADGE } from './dropParts';

const DropEditor = lazy(async () => ({ default: (await import('./DropEditorScreen')).DropEditor }));

type ListedDrop = DropsListData['drops'][number];

const wrap = { overflowWrap: 'anywhere' } as const;

/** The drop's dates, state, order count and total sales, and a link to its orders. */
function DropHeader({ drop, today }: { drop: ListedDrop; today: string }) {
  const badge = STATE_BADGE[dropState(drop, today)];
  return (
    <Stack gap={4}>
      <Group gap="xs">
        <Badge color={badge.color} variant={badge.variant}>
          {badge.label}
        </Badge>
        {drop.test === true && (
          <Badge color={STATUS_COLOR.warning} variant="outline">
            Test
          </Badge>
        )}
      </Group>
      <Text size="sm">Pickup {shortDate(drop.pickupDate)}</Text>
      <Text size="sm" c="dimmed">
        Orders {shortDate(drop.opensOn)} to {shortDate(drop.closesOn)} · {orderedCount(drop)} ordered
      </Text>
      {drop.sales !== undefined && (
        <Stack gap={0} mt="xs" role="group" aria-label="Total sales">
          <Text size="sm" c="dimmed">
            Total sales
          </Text>
          <Text fz="xl" fw={700}>
            {formatCents(drop.sales)}
          </Text>
          <Text size="xs" c="dimmed">
            Based on recorded payments, less refunds
          </Text>
        </Stack>
      )}
      <Button
        component={Link}
        to={`/admin/orders?drop=${encodeURIComponent(drop.dropId)}`}
        variant="default"
        size="compact-sm"
        leftSection={<IconReceipt aria-hidden size={16} />}
        mt="xs"
        style={{ alignSelf: 'flex-start' }}
      >
        See orders
      </Button>
    </Stack>
  );
}

/** The page frame for loading and error states. */
function DropFrame({ title, header, children }: { title: ReactNode; header?: ReactNode; children: ReactNode }) {
  return (
    <Stack gap="section">
      <Stack gap="md" className="bd-no-print">
        <BackToDrops />
        <Title order={1} style={wrap}>
          {title}
        </Title>
        {header}
      </Stack>
      {children}
    </Stack>
  );
}

export function DropScreen() {
  const { shopId } = useAdminContext();
  const [params] = useSearchParams();
  const dropId = params.get('id') ?? '';
  const drops = useDrops(shopId);

  if (!drops.data) {
    return (
      <DropFrame title="Drop">
        {drops.isError ? (
          <Alert color={STATUS_COLOR.error} title="Couldn’t load the drop">
            <Stack gap="sm" align="flex-start">
              <Text size="sm">{dropsErrorText(drops.error)}</Text>
              <Button variant="light" onClick={() => void drops.refetch()}>
                Try again
              </Button>
            </Stack>
          </Alert>
        ) : (
          <BakeryLoader name="Loading the drop" />
        )}
      </DropFrame>
    );
  }
  const { today } = drops.data;
  const drop = drops.data.drops.find((listed) => listed.dropId === dropId);
  if (!drop) {
    return (
      <DropFrame title="Drop not found">
        <Text>This drop isn’t in your Sheet anymore.</Text>
      </DropFrame>
    );
  }
  return (
    <Suspense fallback={<BakeryLoader name="Loading the drop" />}>
      <DropEditor dropId={drop.dropId} header={<DropHeader drop={drop} today={today} />} />
    </Suspense>
  );
}
