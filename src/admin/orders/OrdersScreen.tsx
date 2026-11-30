import { lazy, Suspense } from 'react';
import { Text } from '@mantine/core';

// Loads just after the admin shell, so the admin's first load stays within budget (D-037).
const OrdersTab = lazy(async () => ({ default: (await import('./OrdersList')).OrdersTab }));

/** Orders tab: the setup checklist until the shop is ready, then the Orders list (plan Section 8). */
export function OrdersScreen() {
  return (
    <Suspense fallback={<Text c="dimmed">Loading orders…</Text>}>
      <OrdersTab />
    </Suspense>
  );
}
