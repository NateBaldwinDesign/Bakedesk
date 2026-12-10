/**
 * Bake & print (ADMIN-ORDERS-02): the Print Center for one drop, or for dates. It starts on the drop that's open right
 * now, unless the address names a drop (`?drop=`) or dates (`?from=`).
 */
import { lazy, Suspense } from 'react';
import { Button, NativeSelect, Stack, Title } from '@mantine/core';
import { IconChevronLeft } from '@tabler/icons-react';
import { Link, useSearchParams } from 'react-router';
import { BakeryLoader } from '../../components/BakeryLoader';
import type { DropsListData } from '../../logic/dropContracts';
import { openDropId } from '../drops/dropPage';
import { useDrops } from '../drops/dropsApi';
import { useAdminContext } from '../shell/AdminShell';
import { PrintScreen } from './PrintScreen';

const DeliveryRoute = lazy(async () => ({ default: (await import('../schedule/DeliveryRoute')).DeliveryRoute }));

/** The value of the "By date" choice. */
const BY_DATE = 'dates';

/** The address's drop, else dates when the address has dates, else the open drop, else dates. */
export function printChoice(params: URLSearchParams, data: DropsListData | undefined): string {
  const named = params.get('drop');
  if (named) return named;
  if (params.get('from')) return BY_DATE;
  return openDropId(data) ?? BY_DATE;
}

export function PrintPage() {
  const { shopId } = useAdminContext();
  const drops = useDrops(shopId);
  const [params, setParams] = useSearchParams();
  const choice = printChoice(params, drops.data);
  const drop = drops.data?.drops.find((listed) => listed.dropId === choice);
  const choose = (value: string) =>
    setParams(
      (current) => {
        const updated = new URLSearchParams(current);
        updated.set('drop', value);
        return updated;
      },
      { replace: true },
    );
  const waiting = !params.get('drop') && !params.get('from') && drops.isPending;
  return (
    <Stack gap="section">
      <Stack gap="md" className="bd-no-print">
        <Button
          component={Link}
          to="/admin/orders"
          variant="subtle"
          leftSection={<IconChevronLeft aria-hidden size={20} />}
          mih={44}
          px="xs"
          style={{ alignSelf: 'flex-start' }}
        >
          Back to Orders
        </Button>
        <Title order={1}>Bake & print</Title>
        <NativeSelect
          label="Print for"
          value={drop ? drop.dropId : BY_DATE}
          onChange={(event) => choose(event.currentTarget.value)}
          data={[
            { value: BY_DATE, label: 'By date' },
            ...(drops.data?.drops ?? []).map((listed) => ({
              value: listed.dropId,
              label: listed.test === true ? `${listed.name} (test)` : listed.name || 'Drop',
            })),
          ]}
        />
      </Stack>
      {waiting ? (
        <BakeryLoader name="Loading your drops" />
      ) : drop ? (
        <Stack gap="section" key={drop.dropId}>
          <PrintScreen drop={{ dropId: drop.dropId, name: drop.name, pickupDate: drop.pickupDate }} />
          <div className="bd-no-print">
            <Suspense fallback={<BakeryLoader name="Loading" />}>
              <DeliveryRoute shopId={shopId} date={drop.pickupDate} />
            </Suspense>
          </div>
        </Stack>
      ) : (
        <PrintScreen key={BY_DATE} />
      )}
    </Stack>
  );
}
