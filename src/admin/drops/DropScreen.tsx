/** One drop's page: its Orders, Bake & print and Details tabs (NAV-DROPS-01). */
import { lazy, Suspense, type ReactNode } from 'react';
import { Alert, Badge, Button, Group, SegmentedControl, Stack, Text, Title } from '@mantine/core';
import { useNavigate, useSearchParams } from 'react-router';
import { BakeryLoader } from '../../components/BakeryLoader';
import { shortDate } from '../../components/dates/formatDate';
import type { DropsListData } from '../../logic/dropContracts';
import { dropState } from '../../logic/drops';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { useAdminContext } from '../shell/AdminShell';
import { DROP_TAB_LABELS, DROP_TABS, dropTabPath, orderedCount, readDropTab, type DropTab } from './dropPage';
import { useDrops } from './dropsApi';
import { BackToDrops, dropsErrorText, STATE_BADGE } from './dropParts';

const DropEditor = lazy(async () => ({ default: (await import('./DropEditorScreen')).DropEditor }));
const OrdersList = lazy(async () => ({ default: (await import('../orders/OrdersList')).OrdersList }));
const PrintScreen = lazy(async () => ({ default: (await import('../print/PrintScreen')).PrintScreen }));
const DeliveryRoute = lazy(async () => ({ default: (await import('../schedule/DeliveryRoute')).DeliveryRoute }));

type ListedDrop = DropsListData['drops'][number];

const wrap = { overflowWrap: 'anywhere' } as const;

/** The drop's dates, state and order count, then its tabs. */
function DropHeader({ drop, today, tab }: { drop: ListedDrop; today: string; tab: DropTab }) {
  const navigate = useNavigate();
  const badge = STATE_BADGE[dropState(drop, today)];
  return (
    <Stack gap="md">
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
      </Stack>
      <SegmentedControl
        fullWidth
        aria-label="Drop pages"
        value={tab}
        onChange={(value) => void navigate(dropTabPath(drop.dropId, value as DropTab), { replace: true })}
        data={DROP_TABS.map((value) => ({ value, label: DROP_TAB_LABELS[value] }))}
      />
    </Stack>
  );
}

function TabContent({ shopId, drop, tab }: { shopId: string; drop: ListedDrop; tab: Exclude<DropTab, 'details'> }) {
  switch (tab) {
    case 'orders':
      return <OrdersList dropId={drop.dropId} />;
    case 'bake':
      return (
        <Stack gap="section">
          <PrintScreen drop={{ dropId: drop.dropId, name: drop.name, pickupDate: drop.pickupDate }} />
          <div className="bd-no-print">
            <DeliveryRoute shopId={shopId} date={drop.pickupDate} />
          </div>
        </Stack>
      );
  }
}

/** The page frame the Orders and Bake & print tabs share with loading and error states. */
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
  const tab = readDropTab(params, drop, today);
  const header = <DropHeader drop={drop} today={today} tab={tab} />;
  if (tab === 'details')
    return (
      <Suspense fallback={<BakeryLoader name="Loading the drop" />}>
        <DropEditor dropId={drop.dropId} header={header} />
      </Suspense>
    );
  return (
    <DropFrame title={drop.name || 'Drop'} header={header}>
      <Suspense fallback={<BakeryLoader name="Loading" />}>
        <TabContent shopId={shopId} drop={drop} tab={tab} />
      </Suspense>
    </DropFrame>
  );
}
