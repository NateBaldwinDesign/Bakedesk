/** One drop's page: its details, with a link to its orders (NAV-DROPS-01, ADMIN-ORDERS-02). */
import { lazy, Suspense, useState, type ReactNode } from 'react';
import { Alert, Badge, Button, Group, Stack, Text, Title } from '@mantine/core';
import { IconMail, IconReceipt } from '@tabler/icons-react';
import { Link, useSearchParams } from 'react-router';
import { BakeryLoader } from '../../components/BakeryLoader';
import { shortDate } from '../../components/dates/formatDate';
import { formatCents } from '../../components/formatMoney';
import type { DropsListData } from '../../logic/dropContracts';
import { dropState } from '../../logic/drops';
import { pickupTimeText } from '../../logic/pickupTimes';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { useAdminContext } from '../shell/AdminShell';
import { orderedCount } from './dropPage';
import { useDrops } from './dropsApi';
import { BackToDrops, dropsErrorText, STATE_BADGE } from './dropParts';

const DropEditor = lazy(async () => ({ default: (await import('./DropEditorScreen')).DropEditor }));
const DropEmailSheet = lazy(async () => ({ default: (await import('./DropEmailSheet')).DropEmailSheet }));

type ListedDrop = DropsListData['drops'][number];

const wrap = { overflowWrap: 'anywhere' } as const;

/** The drop's dates, state, order count and total sales, a link to its orders and a way to email its customers. */
function DropHeader({ shopId, drop, today }: { shopId: string; drop: ListedDrop; today: string }) {
  const [emailing, setEmailing] = useState(false);
  const time = pickupTimeText(drop);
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
      <Text size="sm">Pickup {shortDate(drop.pickupDate)}{time && `, ${time}`}</Text>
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
      <Group gap="sm" mt="xs">
        <Button
          component={Link}
          to={`/admin/orders?drop=${encodeURIComponent(drop.dropId)}`}
          variant="default"
          size="compact-sm"
          leftSection={<IconReceipt aria-hidden size={16} />}
        >
          See orders
        </Button>
        <Button variant="default" size="compact-sm" leftSection={<IconMail aria-hidden size={16} />} onClick={() => setEmailing(true)}>
          Email customers
        </Button>
      </Group>
      {emailing && (
        <Suspense fallback={null}>
          <DropEmailSheet shopId={shopId} drop={drop} onClose={() => setEmailing(false)} />
        </Suspense>
      )}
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
      <DropEditor dropId={drop.dropId} header={<DropHeader shopId={shopId} drop={drop} today={today} />} />
    </Suspense>
  );
}
