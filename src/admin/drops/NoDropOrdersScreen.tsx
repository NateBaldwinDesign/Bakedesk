/** Orders without a drop: orders from before drops, kept in one list (NAV-DROPS-01). */
import { lazy, Suspense } from 'react';
import { Stack, Text, Title } from '@mantine/core';
import { BakeryLoader } from '../../components/BakeryLoader';
import { BackToDrops } from './dropParts';

const OrdersList = lazy(async () => ({ default: (await import('../orders/OrdersList')).OrdersList }));

export function NoDropOrdersScreen() {
  return (
    <Stack gap="section">
      <Stack gap="md">
        <BackToDrops />
        <Title order={1}>Orders without a drop</Title>
        <Text c="dimmed">Orders from before drops, or not tied to one.</Text>
      </Stack>
      <Suspense fallback={<BakeryLoader name="Loading your orders" />}>
        <OrdersList dropId={null} />
      </Suspense>
    </Stack>
  );
}
